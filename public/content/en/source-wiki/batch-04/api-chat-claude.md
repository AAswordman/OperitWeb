# Claude Suppliers

## Overview

- `ClaudeProvider` It is the supplier's implementation of connecting Anthropic Claude in the cloud Chat API. `AIService` interface, the class is declared as `open` Can be inherited.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L43)
- In a word: put inside `PromptTurn` The history is converted into JSON of the Anthropic Messages API, POST is sent using OkHttp, and the SSE/JSON response is parsed into a text stream and spitted to the upper layer.
- Why it’s a separate page: Anthropic’s format is different from OpenAI’s – system messages go to the top `system` Parameters instead of stuffing messages; images are base64 embedded content blocks; streams are SSE events (`message_start` / `content_block_delta` / `message_stop`); the usage field is called `input_tokens` / `output_tokens`. This class covers all these differences and is incidentally compatible with OpenAI-style third-party relay endpoints.

## A quick look at AI

- **core symbols**：`ClaudeProvider`(Supplier implementation),`sendMessage`(main entrance),`createRequestBody`(request assembly),`createRequest`(HTTP send),`buildSerializedHistory`(Historical serialization),`buildMessagesAndCountTokens`(message + token estimate),`parseAnthropicUsage` / `applyAnthropicUsage`(Usage analysis and accounting),`applyStableCacheBreakpoints`(prompt cache breakpoint),`cancelStreaming`(Cancellation),`testConnection`(Connectivity test).
- **main entrance**：`sendMessage`(ClaudeProvider.kt:1299), passing in chat history, model parameters, tool definitions, etc., and returning a text stream.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1299`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1299)
- **Data flow in one sentence**:PromptTurn History → Serialize to Anthropic messages + system JSON → OkHttp POST → SSE/JSON Streaming Parsing → Text Streaming.

## core mechanism

### Historical serialization

- `buildSerializedHistory` Xian Jing `StructuredToolCallBridge.compileHistoryForProvider` Compilation history.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:716`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L716)
- System type messages are connected with "\\n\\n" and put in `systemBlocks`, and finally go to the top `system` parameters instead of messages.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:725`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L725)
- In non-tool mode, ASSISTANT / TOOL\_CALL is mapped to "assistant", and the rest is mapped to "user".
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:966`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L966)
- `preserveThinkInHistory=false` remove thinking content from ASSISTANT history.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:848`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L848)
- Image links are converted to content blocks with type=image and source as base64; audio and video links will be removed and a warning will be issued (Claude format currently only supports images).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:526`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L526)
- Empty messages will be filled with "\[Empty\]" text blocks to avoid sending an empty content array.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:542`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L542)

### Tool Call (XML Bridge,`enableToolCall` gated)

- When the switch is closed,`parseXmlToolCalls` Returns directly to the original text without any conversion.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:349`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L349)
- XML tool calls in history converted to `tool_use`, id is in the form of `toolu_<工具名>_<hash>_<序号>`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:377`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L377)
- The tool is defined by `buildToolDefinitionsForClaude` Generated, including name, description, input\_schema.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L435)
- streaming `content_block_start` The tool\_use generates random tag names and emits an XML start tag.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1700`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1700)
- `content_block_start` created when `StreamingJsonXmlConverter`, convert the tool parameter JSON stream into XML and send it out.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1708`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1708)
- Tool results match unfinished tool\_use by name, generating `tool_result` Block; unmatched blocks are processed as placeholder content.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:926`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L926)

### Prompt Cache and Token Count

- `applyStableCacheBreakpoints` Set cache breakpoints on the last item of tools, the last block of system, and the content block of the last message, and return the number of breakpoints.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:636`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L636)
- Breakpoint object type is ephemeral; add when 1 hour cache is enabled `ttl=1h`; existing `cache_control` blocks will not be overwritten.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:605`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L605)
- `parseAnthropicUsage` Usage is valid based on whether the field exists - an explicit all-zero payload is considered observed and is not filtered by "\>0".
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:176`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L176)
- Cache input token value priority:`cache_read_input_tokens` > `input_tokens_details.cached_tokens` > `cached_tokens`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:187`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L187)
- `applyAnthropicUsage` Write the analysis results into `TokenCacheManager`（`updateActualTokens`）。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:260`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L260)
- `applyAnthropicUsage` callback `onTokensUpdated` Report token count.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:275`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L275)
- `calculateInputTokens` use `updateState=false` Make estimates without polluting the actual counting status.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1062`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1062)

### Request assembly and delivery

- `createRequestBody` write `model` with `stream` field.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1073`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1073)
- `max_tokens` Priority: Model parameters \> Request body existing value \> Official value parsed by model name.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1084`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1084)
- The official values can be found in the table by model name prefix: opus-4 series 32000, sonnet-4 / 3-7-sonnet 64000, 3-5 series 8192, 3-haiku 4096, and 4096.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1144)
- `addParameters` Map common parameters such as temperature, top\_p, top\_k, max\_tokens, etc.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1163`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1163)
- Request head strap `x-api-key`、`anthropic-version: 2023-06-01`、`Content-Type: application/json`, plus user-defined headers.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1231`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1231)
- end point meridian `EndpointCompleter.completeEndpoint` Completion; URL and request header are processed before logging. `HttpLogSanitizer` Desensitization.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1223`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1223)

### Response parsing and compatibility

- Use first `peekBody(4096)` Read ahead to determine whether the response is JSON or SSE.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1468`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1468)
- 4xx response throw `HttpStatusException`, bring the status code into the unified retry loop.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1451`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1451)
- When pure JSON (non-SSE) is received under stream and is multi-line JSONL, OpenAI compatible parsing is performed.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1471`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1471)
- SSE events:`message_start` Apply usage (without overwriting the output token);`content_block_delta` Process text/think/tool parameter increments;`message_stop` Confirm complete.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1691`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1691)
- thinking content blocks are only converted to `<think>` The mark is issued.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1352`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1352)
- `redacted_thinking` The block is discarded directly.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1358`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1358)
- The non-SSE JSON line buffer limit is 2 million characters, and no additional characters will be added if the limit is exceeded.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1621`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1621)

### Retry, Cancel and Test

- Retry preset `onRetryAccepted`(Trigger ROLLBACK to roll back the received text), press `LlmRetryPolicy.nextDelayMs` Back off and wait.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1286`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1286)
- The cancellation exception is thrown directly without retrying; retrying is stopped when the manual cancellation flag is true.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1263`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1263)
- `cancelStreaming` Set the manual cancel flag first and then close it `activeResponse` Interrupt stream reading and finally cancel `activeCall`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:124`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L124)
- A network interruption error is thrown when the streaming is not confirmed to be completed; a connection timeout error is thrown when the final failure occurs and the last exception is carried.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1993`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1993)
- `testConnection` Send a "Hi" short message to verify complete connection and authentication; the cancellation exception is propagated unchanged.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:2057`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L2057)
- `getModelsList` entrust `ModelListFetcher.getModelsList`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:2040`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L2040)

## key symbols

| symbol | Description |
|---|---|
| `ClaudeProvider` | Anthropic Claude vendor implementation (`AIService`，`open` class) |
| `sendMessage` | Main entrance: send messages and return text stream, including retry/cancel/usage callbacks |
| `createRequestBody` | Assembling the Anthropic Messages request JSON |
| `createRequest` | Complete the endpoint, add authentication header, and initiate OkHttp POST |
| `buildSerializedHistory` | PromptTurn history → messages + systemBlocks |
| `buildMessagesAndCountTokens` | Serialization + cache breakpoints + input token estimation |
| `parseAnthropicUsage` / `applyAnthropicUsage` | Usage analysis and token settlement |
| `applyStableCacheBreakpoints` | Three stable prompt cache breakpoints |
| `parseXmlToolCalls` / `parseXmlToolResults` | XML ↔ Claude tool format bridge |
| `buildToolDefinitionsForClaude` | Tool definition (including input\_schema) generation |
| `cancelStreaming` | Interrupt current streaming |
| `HttpStatusException` | API exception with status code |
| `testConnection` / `getModelsList` | Connectivity Test/Model List |

## call chain

1. **input**: call `sendMessage`, passing in callbacks such as chat history, model parameters, tool definitions, etc.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1299`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1299)
2. **Process**：
   - Each time the message is sent, the manual cancellation flag and output token count are reset first.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1316`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1316)
   - `createRequestBody` Assemble request JSON (including thinking configuration, tools definition, max\_tokens parsing).
     [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1073`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1073)
   - `createRequest` Complete endpoints, add `x-api-key` Wait for the request header,`client.newCall` Make a request.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1223`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1223)
   - The response is parsed by SSE event streaming (or fallback parsed by JSON/OpenAI compatible format), and the usage is accounted for in real time.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1468`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1468)
   - unusual move `handleRetryableError` Determine retry/cancel/terminate, and roll back the received text before retrying.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1286`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1286)
3. **output**: Text increment real-time emit composed of text stream return; callback after success `onUsageFinalized` and record the final output.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt:1995`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt#L1995)

## Source

- Source code:`~/workspace/Operit` @ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`（v1.12.2）
- Single file:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProvider.kt`(2080 lines, 100% read)
- Classes and Structures:`:43` / `:49` / `:59`;Cancel:`:124`;Usage analysis:`:176` / `:260` / `:275`
- Historical serialization:`:716` / `:725`;Cache breakpoint:`:636`;Request assembly:`:1073` / `:1223`
- Response parsing:`:1468` / `:1691`;Retry:`:1286`;Main entrance:`:1299`
- List of facts:`api-chat-claude.facts.json`(126 items); Code walkthrough:`api-chat-claude.quality.json`(5 items)
