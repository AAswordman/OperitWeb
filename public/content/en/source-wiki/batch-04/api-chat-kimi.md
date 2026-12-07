## Overview

- `KimiProvider` It is a chat provider class for Operit to interface with Moonshot (Kimi K2.5 API).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L19)
- it inherits from `OpenAIProvider`, adopts the OpenAI Chat Completions compatible protocol; logic such as sending, streaming parsing, and retry are all in the parent class. This class is only responsible for assembling the request body.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L35)
- Class document declaration: when thinking is turned on `reasoning_content` Processing mirrors the behavior of \[\[api-chat-deepseek\|DeepSeek provider\]\].
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L20)
- Default configuration:`providerType` for `ApiProviderType.MOONSHOT`，`supportsVision`/`supportsAudio`/`supportsVideo` with `enableToolCall` The default is all off.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L28)

## A quick look at AI

Core symbol list:

- `KimiProvider` — Kimi K2.5 (Moonshot) Chat Provider,`OpenAIProvider` of `open` Subclass
- `createRequestBody` — Rewrite: Press the thinking switch to request JSON in two parts
- `applyThinkingParams` — Local functions: meridian `ThinkingConfigurationApplier` Inject thinking parameters
- `buildMessagesWithReasoning` — Private: Convert history to messages array, handle reasoning\_content and tool\_calls pairing
- `queueToolCalls` — Tool call teaming: text/inference splicing, assigning local sequence id
- `emitQueuedToolCallsIfNeeded` —Put the saved assistant messages to disk at once
- `flushOpenToolCallsAsUnmatched` — Unmatched tool\_calls are converted to placeholder tool messages
- `sendMessage` — After rewriting, delegate directly to the parent class without changing the sending logic.

Main entrance:`sendMessage(context, chatHistory, …)`(actually sent in the parent class); the request body entry is createRequestBody (see core mechanism).
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:481`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L481)

Data flow in one sentence: internal `PromptTurn` History → thinking dual branch JSON (model/stream/parameters/tools/thinking configuration) → buildMessagesWithReasoning to messages array (XML → tool\_calls, reasoning\_content injection, unmatched flushing) → sent by the parent class.

## core mechanism

### Request body double branch (createRequestBody)

- `createRequestBody` is overwritten, internally pressed `enableThinking` Divided into two branches.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L51)
- Close the branch: take the parent class directly `createRequestBodyInternal` The result; streaming time compensation `stream_options`（`include_usage=true`), go through it again and return after thinking about parameter injection.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L75)
- Open branch: handwriting `model` with `stream` fields, streaming is also supplemented `stream_options`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:85`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L85)
- write only `isEnabled` model parameters:`INT`/`FLOAT`/`STRING`/`BOOLEAN` Force transfer by type.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:98`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L98)
- `OBJECT` Type by first character `{`/`[` Parsed into JSON object/array; failure logged `AppLogger.w` Warn and fallback to original string.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L107)
- `effectiveEnableToolCall` request `enableToolCall` True and the tools list is not empty.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L125)
- Write when tool is enabled `tools` array sum `tool_choice`（`auto`）。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L131)

### Think about parameter injection

- local function `applyThinkingParams` tune `ThinkingConfigurationApplier.apply`, pass in the providerType name, model name, and the value saved during construction `configuredApiEndpoint`, think about configuration and switches.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L61)

### Message array with reasoning\_content (buildMessagesWithReasoning)

- Used before traversing history `comparableContentForTurn(turn, preserveThinkInHistory=true)` Take comparable content; token statistics are also fixed `preserveThinkInHistory=true`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:265`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L265)
- ASSISTANT round:`ChatUtils.extractThinkingContent` Remove the thinking tag content,`parseXmlToolCalls` Extract XML tool from text, call package tool via `wrapPackageToolCallsWithProxy` packaging.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:290`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L290)
- When there is a tool call, save it first: the text and reasoning content are spliced according to line breaks, and each toolCall is deeply copied and then allocated. `generatedToolCallId` Generated local sequence id.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:202`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L202)
- Register simultaneously `StructuredToolCallBridge.OpenToolCall`(callId + tool name) for subsequent matching of tool results by name.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L206)
- Zanfa assistant message strap `reasoning_content` Field; when text is empty `content` Set to null.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:220`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L220)
- TOOL\_RESULT round: first save the assistant messages sent, and then use `parseXmlToolResults` Analyze tool results.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:354`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L354)
- The results `StructuredToolCallBridge.consumeMatchingToolCalls` Pair with outstanding calls by name.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:360`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L360)
- The result of the hit is `role: tool` The message is sent with the correct number `tool_call_id`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:368`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L368)
- Boundary flushing: SYSTEM/USER arrives, new toolCalls arrive but old calls have no results, and when the history traversal ends, unmatched calls are `flushOpenToolCallsAsUnmatched` First put it into the disk and store it in the queue, and then convert it into a placeholder tool message (for reasons such as system\_boundary and history\_end).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:237`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L237)
- The content of the placeholder message comes from `StructuredToolCallBridge.unmatchedToolResultContent`, record a warning log with unmatched quantity before flushing.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:250`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L250)
- When the tool is not called, the history is directly transferred to the role message; the ASSISTANT round still removes the thinking and brings it `reasoning_content`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:444`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L444)

### Request logs and desensitization

- Log the complete request body before returning to the thinking branch: first `tools` Replace the array with `[N tools omitted for brevity]` Placeholder.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:152`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L152)
- Again `sanitizeImageDataForLogging` Desensitized image data, finally `logLargeString` Output in chunks, tag is `KimiProvider`, prefix `Final Kimi K2.5 request body:`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L156)

## key symbols

| symbol | Responsibilities |
|---|---|
| `KimiProvider` | Kimi K2.5 (Moonshot) chat provider,`OpenAIProvider` of `open` Subclass |
| `createRequestBody` | Rewrite: thinking dual branches to request JSON |
| `applyThinkingParams` | Local function: warp `ThinkingConfigurationApplier` Inject thinking parameters |
| `buildMessagesWithReasoning` | Private: history to messages, reasoning\_content paired with tool\_calls |
| `queueToolCalls` | Tool call queue: text/inference splicing, assigning local sequence id and registering OpenToolCall |
| `emitQueuedToolCallsIfNeeded` | Put the saved assistant messages into disk at once |
| `flushOpenToolCallsAsUnmatched` | Unmatched tool\_calls are converted to placeholder tool messages |
| `sendMessage` | Delegate directly after rewriting `super.sendMessage`, do not change the sending logic |
| `configuredApiEndpoint` | The endpoint saved during construction is used for parameter injection. |

## call chain

1. **input**：`sendMessage` received inside `PromptTurn` History and model parameters are directly delegated to the parent class `super.sendMessage`(This class does not change the sending logic).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:481`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L481)
2. **Process**：`createRequestBody` Press the thinking switch to request JSON in two branches (see core mechanism: dual branch/thinking injection/tool switch). The history is preprocessed and converted into a messages array: XML tool calls are translated into tool\_calls, reasoning content is injected into reasoning\_content, and unsuitable calls are converted into placeholder messages at the boundary.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L51)
3. **output**: Request for physical experience `createJsonRequestBody` Convert it to RequestBody and submit it to the parent class for issuance; the thinking branch records the desensitized complete request into a block log before returning.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt:159`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt#L159)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/KimiProvider.kt`(512 lines, 100% read)
