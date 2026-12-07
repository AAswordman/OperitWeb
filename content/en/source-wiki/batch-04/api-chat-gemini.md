# Gemini Suppliers

## Overview

`GeminiProvider` It is a supplier implementation of the Google Gemini cloud model in Operit. it implements `AIService` Interface: The upper layer throws in the chat history, which is responsible for assembling it into JSON that the Gemini REST API can understand, sending it out, and then parsing the streamed SSE line by line into text, thinking blocks, and tool calls, and spitting it back to the upper layer.

In a word: it is the translator between the "Internal Unified Chat Protocol" and the "Gemini Private Wire Protocol".

It only does one thing: encapsulate `PromptTurn` List (System/Users/Assistants/Tool Calls/Tool Results) translated into Gemini's `contents` + `systemInstruction` + `generationConfig`, POST to `v1beta/models/<模型>:streamGenerateContent`, and then flip the response back.

## A quick look at AI

- Core symbols:`GeminiProvider`(main category),`sendMessage`(main entrance),`createRequestBody`(Assembly request),`createRequest`(Assembling HTTP),`processStreamingResponse` / `processNonStreamingResponse`(parse response),`extractContentFromJson`(extract content),`buildContentsAndCountTokens`(History to contents),`GeminiThinkingConfig`(Thinking about configuration),`HttpStatusException`(Exception with status code).
- Main entrance:`sendMessage(context, chatHistory, modelParameters, enableThinking, stream, availableTools, ...)`, return `Stream<String>`。
- Data flow in one sentence:`List<PromptTurn>` → `contents`/`systemInstruction`/`generationConfig` JSON → POST `.../v1beta/models/<model>:streamGenerateContent?key=...` → SSE line parsing → text/`</think>`/XML tool call → `Stream<String>`。

## core mechanism

### Request assembly

`createRequestBody` Assemble the four parts in a fixed order:`tools`、`systemInstruction`、`contents`、`generationConfig`。

- `tools`：`enableToolCall` When tools are available, use `ToolPrompt` Convert to `function_declarations`(name+description+JSON Schema);`enableGoogleSearch` When it is true, add an empty one `googleSearch` Tools. If neither of them is satisfied, don’t take them. `tools` field.
- `systemInstruction`: System messages are picked out separately, and multiple ones are spelled out with double line breaks. `{parts:[{text}]}`. This is a requirement of the Gemini protocol. System prompts cannot be mixed with `contents` inside.
- `contents`: by `buildContentsAndCountTokens` Generate, see below.
- `generationConfig`：`temperature`→`temperature`、`top_p`→`topP`、`top_k`→`topK`、`max_tokens`→`maxOutputTokens`。`ParameterCategory.OTHER` The OBJECT parameters are directly linked to the request root, and the rest are `generationConfig`。

Think configuration by `applyGeminiThinkingConfiguration` Apply at the end: write according to model mapping `thinkingConfig`, the caller turns off thinking when forcing `includeThoughts=false`, but the inference-required model still retains its level.

### Historical Translation (`buildContentsAndCountTokens`）

This is the most complex piece. The internal history is written using XML markup tools called (`<随机标签名 name="工具名">`), and Gemini needs to be native `functionCall`/`functionResponse` Part, so two-way translation is required:

1. Xian Jing `StructuredToolCallBridge.compileHistoryForProvider` Compilation history.
2. Press in turn `PromptTurnKind` Distribution:
   - ASSISTANT/TOOL\_CALL Wheel: Use `parseXmlToolCalls` Convert XML to `{name, args}` The functionCall object is queued; the text part is saved. After saving enough at one time, `emitQueuedFunctionCallsIfNeeded` Put together in one go `model` role news,`thoughtSignature` Only hang the first Part.
   - TOOL\_RESULT wheel: use `parseXmlToolResults` Convert to `{name, response:{result}}`, consumed by pairing the name with the previously queued open functionCall, to form `user` Character news.
   - USER/SUMMARY wheel: directly spelled `user` Character news.
3. Open calls that cannot be matched (for example, the assistant calls twice in succession and the result is missing) will be converted into "unmatched" processing, and the name will be filled in. `unmatched_function` Or the original name to ensure that no structure is lost on the wire.
4. Picture/audio video link by `buildPartsArray` Convert to `inline_data` Part（`mime_type`+`data`), the text starts with Part.

The token count is calculated easily: before translation, the meta-information and thought content of the thought signature are stripped off to ensure consistent estimation.

### Streaming response parsing (`processStreamingResponse`）

SSE reads line by line:

1. `data: ` The first line is the JSON block,`[DONE]` mark the end.
2. Not `data:` If the lines are cut off JSON, collect them in segments according to the depth of curly brackets/square brackets, then parse them completely - compatible with proxy or gateway blocking.
3. Each piece of JSON `extractContentFromJson` Extraction (see below), text increment `emit` to downstream;`receivedContent` The full amount is accumulated and used to retry the rollback.
4. If the server does not give a termination confirmation when the stream ends (`streamCompletionConfirmed`), throw a "network interruption" error directly, and prevent half of the content from getting through.
5. If there is zero content in the whole process, a space will be sent to ensure that the downstream receives at least one event.

### Content extraction (`extractContentFromJson`）

1. Look first `error` Field, throw it away if it exists `IOException`。
2. Extract first `usageMetadata`（`promptTokenCount`/`cachedContentTokenCount`/`candidatesTokenCount`), then process `candidates`. The order is intentional: there are no candidates when the prompt is intercepted, but the usage cannot be missed.
3. There are no candidates but there are `promptFeedback` → Throw `PromptBlockedException`(Do not retry).
4. `finishReason` Falling into 20 final sets → This round is completed and confirmed.
5. Processed Part by Part:
   - `thought: true` text package `<think>`/`</think>` Tag, see if it is output `includeThoughtsInOutput`。
   - `functionCall` Convert back to XML: random tag name (to prevent conflict with text tags) + parameter history `StreamingJsonXmlConverter` Stream XML. Part level `thoughtSignature` Collect them and append them as base64 meta information tags for the next round of history to bring back.
   - `inline_data` Picture: Decoding the disk to `Downloads/Operit/output images`, insert markdown image mark into the text, alt is `gemini_image_序号`, the address is the uri of the downloaded file.
6. When you open Google Search, put `groundingMetadata` The search terms and source URL are spelled out `<search>` block, placed at the front of the content.

### Retry and Cancel

`sendMessage` Main loop:

- upper limit `LlmRetryPolicy.MAX_RETRY_ATTEMPTS`, interval `LlmRetryPolicy.nextDelayMs` Exponential backoff.
- Send a SAVEPOINT event before each request; send ROLLBACK before retrying and clear the received content. When the downstream sees the rollback, the displayed text will be withdrawn - "atomic retry", which will not put the two halves of the content together.
- Cancellation, user cancellation exception, prompt intercepted: throw directly without retrying.
- HTTP 4xx throws status code `HttpStatusException`(for unified retry log distinction), 5xx/network error normal `IOException`。
- `cancelStreaming`: Off response, cancel call, set manual cancellation flag, three times in a row.

### Journaling and desensitization

`DEBUG` Hardcoded true, the request body is logged to logcat. Do two things before hitting:`tools` Replace the array with `[N tools omitted for brevity]`, the image base64 is replaced with a length placeholder. API Key is spelled in the URL `?key=` In the query parameters, the request header log is `HttpLogSanitizer` Desensitization.

## key symbols

| symbol | Description |
|---|---|
| `GeminiProvider` | Main class, implementation `AIService`, the constructor defaults to `providerType=GOOGLE` |
| `sendMessage` | Main entrance, return `Stream<String>`, including retry loop |
| `createRequestBody` | Assemble tools/systemInstruction/contents/generationConfig |
| `createRequest` | Assemble OkHttp request, the URL is in the form `.../v1beta/models/<model>:streamGenerateContent?key=...` |
| `buildContentsAndCountTokens` | Historical translation + token estimation |
| `processStreamingResponse` | SSE line-by-line parsing |
| `processNonStreamingResponse` | Full package of JSON parsing |
| `extractContentFromJson` | Single block JSON extracted text/thoughts/tool calls/pictures/usage |
| `GeminiThinkingConfig` | ThinkConfiguration(`includeThoughts`/`thinkingLevel`/`thinkingBudget`） |
| `applyGeminiThinkingConfiguration` | Apply the top-level functions of the thinking contract |
| `buildGeminiFunctionCallPart` | structural zone `thoughtSignature` functionCall Part |
| `parseXmlToolCalls` / `parseXmlToolResults` | XML tool call/results and Gemini format conversion |
| `buildToolDefinitionsForGemini` | `ToolPrompt` turn `function_declarations` |
| `HttpStatusException` | bring `statusCode` API exception |
| `PromptBlockedException` | prompt is intercepted and will not be retried. |
| `terminalFinishReasons` | Collection of 20 Ending Reasons |
| `determineBaseUrl` | Parse the base URL from the endpoint and fall back to the official address if it fails. |

## call chain

1. **input**：`sendMessage(context, chatHistory: List<PromptTurn>, modelParameters, enableThinking, stream, availableTools, ...)` Called; resets the cancellation flag and output token count, and sends the SAVEPOINT event.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt:1164`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt#L1164)
2. **Process**：
   - `createRequestBody` Translate history into `contents`, system message commission `systemInstruction`, parameter mapping into `generationConfig`, apply thinking configuration and output JSON request body.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt:1349`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt#L1349)
   - `createRequest` spell out `$baseUrl/v1beta/models/$modelName:streamGenerateContent?key=...`, OkHttp is executed synchronously.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt:1476`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt#L1476)
   - `processStreamingResponse` Parse SSE line by line:`extractContentFromJson` Extract text/`<think>`/XML tool call/picture, increment `emit`;fail to go `handleRetryableError` Try again. ROLLBACK clears the received content before retrying.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt:1528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt#L1528)
3. **output**：`Stream<String>` spit out text block by block; call after success `onUsageFinalized`, the dosage is `onUsageReported` Press attempt to report.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt:1315`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt#L1315)

## Source

- Main file:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiProvider.kt`(Line 2252, 100% read)
- Class declaration:`:134`;Think about configuration:`:49`、`:94`;Request assembly:`:1349`;HTTP assembly:`:1476`;Streaming analysis:`:1528`;Content extraction:`:1904`
- Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）
