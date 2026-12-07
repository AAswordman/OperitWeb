# Token statistics and usage reporting

## Overview

- This page covers `api/chat/llmprovider/TokenTrackingAIService.kt`: Add the token usage tracking decorator to large model requests, merge the usage snapshots returned by the provider, and store them in the database for cost statistics and usage display.
- In a word: create one per request `RequestTracker`, combine the usage reported by the provider during the streaming process (can be multiple times, distinguished by retry attempt) into one, and only take**The successful attempt** snapshot, converted into `TokenUsageRecordEntity` write in `TokenUsageRepository`；`recordTokenUsage=false` Direct transparent transmission without tracking.
- usage snapshot(`ProviderUsageSnapshot`) refers to the usage data returned by the provider: input token, cache hit token, output token, inference token, etc.; attempt refers to the number of attempts in a request (retry will generate multiple attempts).

## A quick look at AI

- **core symbols**：`TokenTrackingAIService`(usage tracking decorator),`RequestTracker`(single request tracker),`TrackingStream` / `TrackingRevisableStream`(packaging flow),`TokenUsageRepository`(dropped into the library),`TokenUsageRecordEntity`(Load entity).
- **main entrance**：`TokenTrackingAIService.sendMessage(..., recordTokenUsage, ...)`; Usage arrival callback `onUsageReported`, complete callback `onUsageFinalized`;drop into the library `persist(repository, request, request.finish())`。
- **Data flow in one sentence**：`sendMessage` press `recordTokenUsage` Decide whether to hang a tracking hook → provider’s usage callback is `RequestTracker` Press attempt to merge → after the stream collection is completed `finish()` Convert snapshots of successful attempts into entities → `Dispatchers.IO` Dropped (exactly once).

## core mechanism

### Decorators and switches

- Class KDoc: Only logs "successful formal inference requests with provider confirmed usage".[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L27)
- `TokenTrackingAIService(delegate, context, configId) : AIService`, the structure is obtained `TokenUsageRepository.getInstance(context.applicationContext)`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L28)
- `inputTokenCount` / `cachedInputTokenCount` / `outputTokenCount` / `providerModel` Four properties are delegated directly.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L38)
- `cancelStreaming()` Add 1 to the generation, cancel active requests one by one, and then adjust the original service cancellation.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L44)
- Create one each time a request is sent `RequestTracker(configId, providerModel)`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L76)
- `recordTokenUsage=false` The original service is directly transparently transmitted without any tracking hooks.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:93`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L93)
- `recordTokenUsage=true` time packaging `onUsageReported`: first `request.onUsage(usage, attempt)` Then forward it to the original observer.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L120)
- Simultaneous packaging `onUsageFinalized`: first `request.onSuccess(attempt)` Forward again.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L127)
- Observer forwarding is explosion-proof:`CancellationException` Throw them as they are, and log other exceptions and swallow them (the same applies to the two forwarding functions).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L150)

### Stream packaging and collection

- `wrapStream`:The inner layer is `TextStreamEventCarrier` use `TrackingRevisableStream`(reserved `eventChannel`), otherwise use `TrackingStream`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:178`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L178)
- `collect` Process:`onStarted()` → `throwIfCancelled()` → Inner layer collection → `ensureActive()` → `persist(repository, request, request.finish())` → `finally onFinished()`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:198`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L198)
- `onStarted` Compare within lock to cancel generational:expiration then `request.cancel()`, and then add the request `activeRequests`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L78)
- `onFinished` Move the request out of the lock `activeRequests`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L87)

### Usage Consolidation (RequestTracker)

- `attempts` Yes `linkedMapOf<Int, ProviderUsageSnapshot>`；`onUsage` The key is `attempt.coerceAtLeast(1)`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:244`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L244)
- `merge`: new snapshot `completeSnapshot=true` Then replace it as a whole; otherwise, fill in the old value with the new value in the non-empty field.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:317`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L317)
- `onSuccess(attempt)` record `successfulAttempt`（`coerceAtLeast(1)`）。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:256`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L256)
- `finish()`: Returns null (will not be dropped in the database) if it has been cancelled, there is no successful attempt, and the snapshot has no known fields.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L270)
- `finish()` request `providerModel` for `"provider:model"` Format:`require(separator > 0 && separator < lastIndex)`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:279`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L279)
- Reasoning token storage caliber:`reasoningIncludedInOutput == false` Used when `saturatedAdd` Incorporate the inference token into the persistent output to keep the total amount and cost caliber intact.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:283`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L283)
- When all token fields are null `finish()` Return null.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:292`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L292)
- Dropped entity:`occurredAtMs=startedAtMs`、`configId`, provider/model is split by colon,`requestCount=1`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:300`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L300)
- `cacheWriteTokens` only in `cacheWriteSeparateBilling=true` When it falls into the library, otherwise it is recorded as 0.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:308`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L308)

### Dropped into inventory exactly once

- `markPersisted()` use `compareAndSet(false, true)` Ensure that a single request is dropped into the database only once.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:315`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L315)
- Luoku ran in `Dispatchers.IO + NonCancellable`;On failure, only the log is recorded and not thrown.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:344`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L344)
- `saturatedAdd` Clamped on addition overflow `Long.MAX_VALUE`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:357`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L357)

## key symbols

| symbol | Responsibilities |
|---|---|
| `TokenTrackingAIService` | token usage tracking decorator |
| `RequestTracker` | Single request usage consolidation and inventory entity conversion |
| `TrackingStream` / `TrackingRevisableStream` | Packaging flow, triggering dropout when collection is completed |
| `TokenUsageRepository` | Usage warehousing (single case) |
| `TokenUsageRecordEntity` | Entity dropped into the library: time/configuration/provider/model/various tokens |
| `ProviderUsageSnapshot` | Usage snapshot reported by provider (input/caching/output/inference) |

## call chain

1. **input**：`sendMessage(..., recordTokenUsage=true, onUsageReported, onUsageFinalized)`; Created for this request `RequestTracker`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L76)
2. **Process**: During the streaming process, the usage callback of the provider is `request.onUsage` Merge by attempt (`merge`); when completed `request.onSuccess` Note the successful attempt; both user observers forward as usual (exception isolation).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L120)
3. **output**: After the stream collection is completed `request.finish()` Take a snapshot of a successful attempt → Convert `TokenUsageRecordEntity`(The inference token is merged into the output, and cache writes are processed according to the billing flag) → `Dispatchers.IO + NonCancellable` Dropped into the library,`compareAndSet` Guaranteed exactly once.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:198`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L198)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt`
