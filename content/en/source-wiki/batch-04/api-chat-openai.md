## Overview

`OpenAIProvider` It is the chat provider class in Operit that implements the OpenAI Chat Completions interface, and is also the base class for all OpenAI compatible interface providers (`open class`). It is responsible for one thing: unifying the internal chat history (`PromptTurn` list) into an HTTP request in OpenAI format, and then spit out the server's SSE (Server-Sent Events, server push events) streaming response or one-time JSON response block by block to the upper layer.

Internal chat uses its own XML tool calling format (`<tool name="...">`), and the OpenAI ecosystem uses `tool_calls` JSON format. This class does bidirectional translation in the middle, so the upper-layer code can be connected to models that support native Tool Call such as GPT, Claude, Qwen, etc. without changing it.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L88)

## A quick look at AI

Core symbol list:

- `OpenAIProvider` — OpenAI Interface Chat Provider,`AIService` Implementation class
- `sendMessage` — Main entrance: send message and return text stream `Stream<String>`
- `createRequestBodyInternal` — Request JSON (model/stream/parameters/tools/messages)
- `buildMessagesAndCountTokens` — Convert history to OpenAI messages and count input tokens
- `processStreamingResponse` — SSE streaming response processing (data: row/\[DONE\])
- `processResponseChunk` — Single response block: delta (streaming) / message (non-streaming) two branches
- `parseXmlToolCalls` / `convertToolCallsToXml` — XML tool calls and OpenAI tool\_calls bidirectional conversion
- `processToolCallChunk` / `mergeCanonicalArgs` — Streaming tool\_calls incremental accumulation and merging
- `handleRetryableError` — Unified handling of retryable errors (backoff delay + atomic rollback)
- `tokenCacheManager` — token counter
- `useResponsesApi` — Subclasses can override and switch to the Responses API protocol

Main entrance:`sendMessage(context, chatHistory, modelParameters, enableThinking, stream, availableTools, …)`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:3207`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L3207)

Data flow in one sentence: internal `PromptTurn` History → Convert OpenAI messages (including XML→tool\_calls conversion) → OkHttp sends request → SSE/JSON response is parsed block by block (including tool\_calls→XML conversion) → Text stream is emitted to the upper layer.

## core mechanism

### Request assembly

Request body `createRequestBodyInternal` Assembling: write first `model` and `stream` field, and then enable the `ModelParameter` Write as INT/FLOAT/STRING/BOOLEAN/OBJECT type; when OBJECT type parsing fails, a warning will be recorded and passed as the original string to avoid crash.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:609`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L609)

`includeUsageInStream` When it is true and it is a streaming request, it will be added `stream_options.include_usage=true`, allowing the server to return the usage in the stream.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:621`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L621)

`createRequestBody` After spelling JSON, you will also go through `ThinkingConfigurationApplier.apply` Configure thinking (`thinkingConfigurations`/`thinkingOptionId`) is applied, the subclass behavior can be overridden.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:577`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L577)

### Tool Call bidirectional conversion

`enableToolCall` Defaults to false; it is only really enabled if it is true and a non-empty tool list is passed in (`effectiveEnableToolCall`). Request to bring the body with you after enabling it `tools` array sum `tool_choice: "auto"`, let the model decide whether to use the tool or not.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:671`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L671)

Before sending:`parseXmlToolCalls` Use regular expressions to extract XML tool calls from history and convert them to OpenAI `tool_calls`(including deterministic call id), remove the tool label from the text; tool names with colons (such as `pkg:tool`) will be `wrapPackageToolCallsWithProxy` packaged into `package_proxy` call.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1729`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1729)

After receiving:`convertToolCallsToXml` Convert the returned tool\_calls back to XML (parameter values are XML escaped), and the upper layer continues to use the old logic to parse. In streaming increments, name and arguments can be reached at different deltas.`processToolCallChunk` Accumulate by index,`mergeCanonicalArgs` By default, incremental append is performed, and when a prefix extended snapshot is encountered, the entire snapshot is replaced.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1967`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1967)

in history `TOOL_RESULT` Pair with unfinished tool\_call by name, generate with `tool_call_id` of `role: "tool"` Message; if not worthy, placeholder results are uniformly generated at the boundary.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1145`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1145)

### multimodal input

four `protected` switch `supportsVision`/`supportsAudio`/`supportsVideo`/`supportsFiles` The default is all false, and subclasses are opened on demand.`buildContentField` Convert media links in text to OpenAI format: audio →`input_audio`, video →`video_url`, file→`input_file`(with filename and file\_data), picture→`image_url`（data URI）。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:893`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L893)

Media types that are not supported by the current Provider will be removed and a warning will be recorded; after all removal, an omitted prompt will be returned by type, and a warning will be returned when there is no content at all. `[Empty]`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:940`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L940)

### Streaming response processing

`processStreamingResponse` Read line by line, process only `data:` line at the beginning. received `[DONE]` Flush the image buffer, close all unclosed tool calls, and close the think tag; when the stream ends, a network interruption exception is thrown without confirmation of completion.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:3107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L3107)

Thinking content included in `<think>` Output in tags; once the text starts to be output, all subsequent inference content will be ignored (hard cutting strategy).
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:2908`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L2908)

The picture returned by the server (`data` array `b64_json`/`url`, or `image_generation.` event) will be downloaded/decoded and saved to the Download directory. `Operit/output images`, and then emit it into the stream in the form of a Markdown image link.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:454`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L454)

### Retry and Cancel

`sendMessage` use `LlmRetryPolicy.MAX_RETRY_ATTEMPTS` Do a capped retry loop. Pass before each retry `emitter.emitRollback(requestSavepointId)` Atomic rollback of the content received in this round, so users cannot see repeated text; the retry interval is `LlmRetryPolicy.nextDelayMs` backoff delay.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:3238`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L3238)

User cancellation and coroutine cancellation are directly thrown without retrying;`enableRetry=false` Errors can also be thrown directly when retrying. HTTP 4xx will throw status code `HttpStatusException`, the remaining failures are ordinary `IOException`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:3319`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L3319)

`cancelStreaming` put `isManuallyCancelled` Set true, close the active Response, and call the uncancelled Call `cancel()`, the running stream will be converted to `UserCancellationException`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:244`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L244)

### Authentication and endpoints

`createRequest` use `EndpointCompleter.completeEndpoint(apiEndpoint, providerType)` Complete endpoint URL;`applyAuthenticationHeaders` Added when apiKey is not empty `Authorization: Bearer <key>`；`customHeaders` Append one by one. Request to be marked `LlmRequestTraceContext` tag, the log can be tracked by requestId.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1816`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1816)

Request header log passing `HttpLogSanitizer.headersForLog` Desensitization; replace the tools field in the request body log with `[N tools omitted for brevity]`, the image base64 is `sanitizeImageDataForLogging` Replace with placeholder.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1851`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1851)

### Token Count and Usage

`tokenCacheManager` is a public counter.`inputTokenCount`/`outputTokenCount`/`cachedInputTokenCount` The three attributes read it directly;`sendMessage` Start by clearing the output count to zero. usage after returning `applyUsageToCounters` Update actual input/cached input/output tokens.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L127)

`providerModel` Return `供应商名:模型名` format identifier (e.g. `OPENAI:gpt-4o`）。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:140`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L140)

### Connectivity test

`testConnection` Use a SYSTEM prompt word plus "Hi" to initiate a streaming request without retrying, and if successful, the success copy will be returned;`CancellationException` Propagate as it is, without any guarantee of failure.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:265`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L265)

Model list goes `ModelListFetcher.getModelsList`, passing apiKey, endpoint and provider type.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:256`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L256)

### Responses API (subclass extension point)

`useResponsesApi` Default false. After switching to true, the parameter name is `OpenAIResponsesPayloadAdapter.mapParameterNameForResponses` Mapping, requesting body scripture `convertChatRequestToResponsesRequest` Conversion, streaming events go `processResponsesStreamingEvent`(Processing `response.output_text.delta`、`response.reasoning_text.delta`、`response.function_call_arguments.delta`、`response.completed` and other events).
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:2579`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L2579)

## key symbols

| symbol | Responsibilities |
|---|---|
| `OpenAIProvider` | OpenAI interface chat provider,`AIService` realize,`open` can be inherited |
| `sendMessage` | Main entrance: Build request → Send → Process response → Return text stream with retry |
| `createRequestBodyInternal` | Request JSON: model/stream/parameters/tools/messages |
| `buildMessagesAndCountTokens` | Convert history to OpenAI messages + input token count |
| `buildToolDefinitions` | `ToolPrompt` List to OpenAI function tool definition |
| `parseXmlToolCalls` | XML tool calls → OpenAI tool\_calls |
| `convertToolCallsToXml` | OpenAI tool\_calls → XML (back to the upper layer) |
| `processStreamingResponse` | SSE row loop: data: parse / \[DONE\] end |
| `processResponseChunk` | Single response block: delta and message branches |
| `processResponsesStreamingEvent` | Responses protocol streaming event distribution |
| `processToolCallChunk` | Streaming tool\_calls are accumulated incrementally by index |
| `mergeCanonicalArgs` | Parameter incremental merging: append or snapshot replacement |
| `handleRetryableError` | Retryable errors: backoff delay + atomic rollback + retry count |
| `cancelStreaming` | User cancellation: turn off Response, cancel Call |
| `testConnection` | Connectivity detection: SYSTEM + "Hi" and perform a flow test |
| `getModelsList` | Pull model list via ModelListFetcher |
| `tokenCacheManager` | TokenCacheManager: input/output/cache token count |
| `HttpStatusException` | API exception with HTTP status code |
| `StreamEmitter` | Stream emitter: content/thoughts/tags/savepoint/rollback |
| `StreamingState` | Stream processing state: tool accumulator, image buffer, think mark |

## call chain

1. **input**：`sendMessage(context, chatHistory, …)` received inside `PromptTurn` History → `createRequestBody` Pin request JSON → `createRequest` Complete endpoints, add `Bearer` Authentication headers and custom headers → OkHttp `Call` initiate (`Dispatchers.IO`）。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:3207`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L3207)
2. **Process**: Streaming walking `processStreamingResponse` Parse line by line `data:`(tool\_calls incremental accumulation, thinking/text diversion, picture placement), non-streaming fetching `choices[0].message`; tool\_calls convert back to XML; press on failure `handleRetryableError` Back off and retry, and atomically roll back the received content before retrying.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:3107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L3107)
3. **output**：`StreamEmitter` Emit the text/thinking/tool XML block by block to the upper layer,`Stream<String>` by `withEventChannel` Return with event channel; call after success `onUsageFinalized`, usage `applyUsageToCounters` Update token count.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:3507`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L3507)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt`(Line 3509, 100% read)
