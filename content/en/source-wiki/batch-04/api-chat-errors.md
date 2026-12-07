# Error/limit/retry

## Overview

- This page covers `api/chat/llmprovider/` Below are 6 files related to "Don't blow up the cloud API, and exit gracefully if it hangs": request current limit decorator, sliding window current limiter, concurrent semaphore registry, exponential backoff retry strategy, HTTP status code exception contract.
- In a word: Every request sent to a large model first goes through two doors——**current limiting door**(Maximum N times per minute, wait if exceeded) and**Concurrency gate**(A maximum of M are flying at the same time, and if more are exceeded, they will be queued); both doors support midway cancellation; 429 current limit will be suppressed when multi-key polling occurs; retry uses exponential backoff (1s→2s→4s→8s→16s, upper limit 5 times).
- Rate limit refers to the upper limit of the number of requests per unit time; concurrency refers to the upper limit of the number of requests being executed at the same time. The two are orthogonal: the limiting tube "frequency", the concurrent tube "number flying at the same time".

## A quick look at AI

- **core symbols**：`RateLimitedAIService`(current limiting decorator),`SlidingWindowRateLimiter`(sliding window current limiter),`RateLimiterRegistry`(Current limiter can be reused by key),`RequestConcurrencyRegistry`(Concurrent semaphores are reused by key),`LlmRetryPolicy`(exponential backoff),`HttpStatusCodeException`(Status code contract),`shouldSuppressKeyPoolRateLimitNotice`(Multikey 429 prompt suppressed).
- **main entrance**：`RateLimitedAIService.sendMessage(...)`(Decorated unified sending entrance); current limit waiting `awaitRateLimit()`; concurrent wait `acquireConcurrency(semaphore)`;retry delay `LlmRetryPolicy.nextDelayMs(retryAttempt)`。
- **Data flow in one sentence**：`MultiServiceManager` Create/reuse current limiters and semaphores according to model configuration and package them out `RateLimitedAIService` → every time `sendMessage` First pass the sliding window current limit and then grab the concurrent semaphore → adjust the real large model service → finally release the semaphore.

## core mechanism

### Rate limiting decorator (RateLimitedAIService)

- `RateLimitedAIService(delegate, rateLimiter?, concurrencySemaphore?)` use `AIService by delegate` Delegate all methods except send/cancel to the original service.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L14)
- `queuedRequests`（`ConcurrentHashMap.newKeySet<AtomicBoolean>`) records queued requests,`cancellationEpoch` Counting cancels generations.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L19)
- `cancelStreaming()` Increase the epoch by 1 and mark all queued requests as canceled, and then adjust the cancellation of the original service.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L23)
- Take a snapshot before constructing a cold flow `requestEpoch`(Cancel generation).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L46)
- Cold flows can also be canceled before collection starts: register one at startup `AtomicBoolean` And compare epochs within the lock, and mark cancellation if the generation has changed.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L50)
- `throwIfCancelled()` Throws when cancel flag is true `CancellationException("AI request was cancelled")`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L59)
- The sending sequence is: check and cancel → wait for current limit → check and cancel → wait for concurrency → check and cancel → send the original service.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L84)
- `awaitRateLimit()` cycle tune `limiter.tryAcquire()`: Return to wait milliseconds \>0 `delay(min(retryAfterMs, 50ms))`,\<=0 is released directly.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L63)
- `acquireConcurrency()` cycle tune `semaphore.tryAcquire()`: Set successfully `concurrencyAcquired=true`, failed `delay(50ms)`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L73)
- `finally` Block: Release only when the semaphore is obtained, and remove the request within the lock `queuedRequests`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:114`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L114)
- Cancel polling interval constant `CANCELLATION_POLL_INTERVAL_MS = 50L`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:123`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L123)
- `onUsageFinalized` The callback is wrapped in a layer: first `throwIfCancelled()` Adjust the user callback again to avoid reporting after cancellation.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L105)

### Sliding window rate limiter (SlidingWindowRateLimiter)

- Construction parameters `maxRequestsPerMinute` with `windowMs`(Default 60\_000L, a 60 second window).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt#L8)
- `tryAcquire` first `mutex.withLock` Old timestamps that are earlier than the window are eliminated within the window.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt#L18)
- If the window is full, the remaining milliseconds (lower limit 1ms) until the oldest record expires are returned; if the window is not full, the current timestamp is recorded and 0 is returned.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt#L23)
- `maxRequestsPerMinute <= 0` time `tryAcquire` Return 0 directly, that is, no current limit.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt#L16)
- `acquire()` Is the blocking version: loop `tryAcquire` + `delay` Until released.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt#L36)

### Registry: reuse by key (RateLimiterRegistry / RequestConcurrencyRegistry)

- `RateLimiterRegistry` Is an object singleton, internal `ConcurrentHashMap<String, SlidingWindowRateLimiter>`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimiterRegistry.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimiterRegistry.kt#L5)
- `getOrCreate(key, maxRequestsPerMinute)` To require quota \>0, use `compute` Atomization: If it already exists and has the same configuration, it will be reused, and if the configuration changes, it will be rebuilt.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimiterRegistry.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimiterRegistry.kt#L8)
- `RequestConcurrencyRegistry` Is an object singleton; private `Entry(maxConcurrentRequests, semaphore)`;map is `ConcurrentHashMap<String, Entry>`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RequestConcurrencyRegistry.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RequestConcurrencyRegistry.kt#L6)
- `getOrCreate(key, maxConcurrentRequests)` Requires the number of concurrency to be \>0, returns shared by key `Semaphore`, configuration changes and reconstruction `Entry`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RequestConcurrencyRegistry.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RequestConcurrencyRegistry.kt#L14)

### Assembly (MultiServiceManager)

- Configure assembly by model:`requestLimitPerMinute` / `maxConcurrentRequests` by `coerceAtLeast(0)`。[`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt:320`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt#L320)
- When both quotas are 0, the original service is returned directly without current-limiting packaging.[`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt:323`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt#L323)
- The keys for current limiting and concurrency are taken from `config.id`(Same model configuration shares the same current limiter/semaphore).[`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt:331`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt#L331)

### Retry policy (LlmRetryPolicy)

- `LlmRetryPolicy` is an internal object,`MAX_RETRY_ATTEMPTS = 5`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlmRetryPolicy.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlmRetryPolicy.kt#L4)
- `RETRY_BASE_DELAY_MS = 1_000L`，`RETRY_MAX_DELAY_MS = 16_000L`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlmRetryPolicy.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlmRetryPolicy.kt#L5)
- `nextDelayMs(retryAttempt)` is exponential backoff:`base * 2^(attempt-1)`, attempt lower limit 1, exponential upper limit 4, total upper limit 16 seconds (sequence 1s/2s/4s/8s/16s/16s…).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlmRetryPolicy.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlmRetryPolicy.kt#L8)

### 429 prompt suppression (HttpStatusCodeException)

- `HttpStatusCodeException` It is an internal interface with only one attribute `val statusCode: Int`, for HTTP exception implementation of each provider.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/HttpStatusCodeException.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/HttpStatusCodeException.kt#L5)
- `shouldSuppressKeyPoolRateLimitNotice`:Exception is not `HttpStatusCodeException` Or if the status code is not 429, false will be returned directly.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/HttpStatusCodeException.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/HttpStatusCodeException.kt#L9)
- When the number of candidate keys is \>1, suppress the 429 intermediate prompt (multi-key polling will then try other keys), and record a warning log strip `candidateKeyCount`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/HttpStatusCodeException.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/HttpStatusCodeException.kt#L17)

## key symbols

| symbol | Responsibilities |
|---|---|
| `RateLimitedAIService` | Current limiting + concurrent decorator, queuing before sending, support cancellation |
| `SlidingWindowRateLimiter` | sliding window current limiter,`tryAcquire` Wait milliseconds to return |
| `RateLimiterRegistry` | Singleton registry for reusing current limiter by key |
| `RequestConcurrencyRegistry` | Singleton registry that reuses and sends semaphores by key |
| `LlmRetryPolicy` | Exponential backoff retry delay calculation (maximum 5 times/16s) |
| `HttpStatusCodeException` | HTTP status code exception contract (`statusCode`） |
| `shouldSuppressKeyPoolRateLimitNotice` | Suppress 429 intermediate prompt when polling with multiple keys |
| `CANCELLATION_POLL_INTERVAL_MS` | Cancel polling interval 50ms |

## call chain

1. **input**：`MultiServiceManager` Get the model configuration `requestLimitPerMinute` / `maxConcurrentRequests`（`coerceAtLeast(0)`), if both are 0, the original service will be returned directly.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt:320`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt#L320)
2. **Process**: Press `config.id` Get (or create) the current limiter and semaphore from the two registries and package out `RateLimitedAIService`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt:331`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt#L331)
3. **Process**: Each time you send a snapshot, cancel the generation (`requestEpoch`）→ `awaitRateLimit()` Wait for the sliding window to be released → `acquireConcurrency()` Grab the semaphore → each step can be `cancelStreaming()` Interrupt.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L46)
4. **output**: The original adjustment service is actually sent;`finally` Release the semaphore and cancel the queued request; failure to retry is determined by the upper layer `LlmRetryPolicy.nextDelayMs` Back off (max 5 times).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt:114`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt#L114)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimitedAIService.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RateLimiterRegistry.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/SlidingWindowRateLimiter.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/RequestConcurrencyRegistry.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlmRetryPolicy.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/HttpStatusCodeException.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/enhance/MultiServiceManager.kt`(assembly caller)
