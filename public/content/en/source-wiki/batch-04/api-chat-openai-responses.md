# OpenAI Responses Supplier

## Overview

`OpenAIResponsesProvider` is OpenAI **Responses API** Supplier implementation.

Let’s talk about the background first. There are two "dialects" for chatting with big models in the App: one is the classic Chat Completions (`messages` array), the other is the newer Responses API (`input` Arrays, structured output items).`OpenAIResponsesProvider` Inherited from `OpenAIProvider`, specifically responsible for translating the unified chat format within the App into a format that the Responses API can understand, and then translating the responses from the Responses API back.

It only does format adaptation and does not directly send network requests. The real HTTP is sent in the parent class.

## A quick look at AI

- **core symbols**：`OpenAIResponsesProvider`(Supplier category),`OpenAIResponsesPayloadAdapter`(Single case: request/response format converter),`UsageCounts`(token count),`ParsedResponseOutput`(parsed response)
- **main entrance**：`createRequestBody(...)`(Assembly request body),`OpenAIResponsesPayloadAdapter.toResponsesRequest(...)`(chat style to Responses style),`OpenAIResponsesPayloadAdapter.parseNonStreamingResponse(...)`(parsing non-streaming responses)
- **Data flow in one sentence**: Internal chat history → `createRequestBody` Generate chat style JSON → `toResponsesRequest` Convert to Responses style (including input/tools/reasoning) → Send to Responses API → `parseNonStreamingResponse` Split the output array into text/inference/tool calls/usage.

## core mechanism

### Request assembly: first generate according to the old format, and then translate it as a whole

`createRequestBody` Don’t build JSON from scratch. It adjusts the parent class first `createRequestBodyInternal` Generate a request in Chat Completions style and then translate it into Responses style.

Translation rules (`toResponsesRequest`）：
- `max_tokens` → `max_output_tokens`（`mapParameterNameForResponses` Only recognize this mapping)
- `response_format` → move in `text.format`
- top level `reasoning_effort` → move in `reasoning.effort`(If it already exists, it will not be overwritten)
- `tools` Array → Responses style flat tool definition
- `messages` array → `input` Array, original field deleted

[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:247`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L247)

### thinking switch

Think configuration by `ThinkingConfigurationApplier.apply` For unified application, pass in the supplier type id, model name, endpoint, etc.

`enableThinking=false` when, it will be used first `ChatUtils.stripOpenAiResponsesReasoningMetaTurns` Peel off the inference meta-rounds in history to avoid repeatedly sending the inference tags of the previous round to the model.

[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:114`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L114)

### prompt cache key: Calculate a stable fingerprint by yourself

Responses API support `prompt_cache_key` Do prompt word caching. Supplier at `customizeFinalRequestObject` Automatically appended here:

- Only supplier type is `OPENAI_RESPONSES` It is only added, other compatible suppliers do not add it.
- Already included in the request `prompt_cache_key` Just skip it, don’t cover it
- Key algorithm: Take the first user message of system/developer/ as the "anchor", spell the model name, tool call switch, and tool definition, do SHA-256, take the first 48 digits of hex, and prefix `operit_resp_`
- Returns null if the message is empty and there is no tool definition, no attachment

[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L130)

### Inference replay: Hide encrypted content in history markers

Multiple rounds of reasoning in the Responses API require replaying the reasoning items of the previous round (including `encrypted_content`, the encrypted reasoning content sent by the model). Method:

1. When parsing the response,`createReasoningMetadataTag` put `{reasoning_id, encrypted_content, summary}` Make Base64, wrap it into a tag string inside the app, and mix it into the chat history
2. During the next round of assembly requests,`appendReasoningItemsFromAssistantMessage` Extract these tokens from history, decode them and restore them to `{type:"reasoning", id, encrypted_content, summary}` put in `input`
3. `web_search_call` In the same way, this type of output item can be `createOutputItemMetadataTag` / `appendOutputItemsFromAssistantMessage` Playback

If decoding fails, only a warning log will be recorded and no exception will be thrown.

[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:645`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L645)

### Response parsing: distributed by output item type

`parseNonStreamingResponse` Traverse the response `output` Array:

| output item type | Process |
|---|---|
| `message` | Ordinary text `textChunks`；`phase` for `commentary`(Ignore case) Time advance `reasoningChunks` juxtapose `reasoningObserved=true` |
| `reasoning` | set `reasoningObserved=true`, generate metadata tags,`summary` text into `reasoningChunks` |
| `function_call` | Convert to chat style tool\_call(`convertFunctionCallItemToChatToolCall`） |
| `web_search_call` | Generate output item metadata tags |

Dosage (`usage`) by `parseUsageCounts` parse, compatible `prompt_tokens`/`input_tokens` There are two sets of field names; it is judged to be valid based on the "existence" of the field rather than "greater than 0", and all-zero payloads are also observed (there are comments from review P1-5 in the code).

[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:302`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L302)

### Message conversion details

- `tool` Role message (with `tool_call_id`）→ `{type:"function_call_output", call_id, output}`
- `assistant` in the news `tool_calls` → `{type:"function_call", name, arguments, call_id?}`
- `system` role → mapped to `developer`(The name of Responses API)
- Text segments are uniformly converted to `input_text`, and strip the protocol control markup inside the App
- Pictures/audio/files/video segments are converted to `input_image` / `input_audio` / `input_file` / `input_video`；`input_file` request `file_data` and `filename` None are empty

[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:423`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L423)

## key symbols

| symbol | Description |
|---|---|
| `OpenAIResponsesProvider` | Supplier class, inheritance `OpenAIProvider`，`useResponsesApi=true` |
| `OpenAIResponsesPayloadAdapter` | Singleton object, request/response format converter |
| `UsageCounts` | token count:`totalInputTokens`、`actualInputTokens`、`cachedInputTokens`、`outputTokens`（`actualInputTokens = total - cached`, lower limit 0) |
| `ParsedResponseOutput` | Analysis results:`textChunks`、`reasoningChunks`, two types of metadata tag lists,`reasoningObserved`、`toolCalls`、`usage` |
| `createRequestBody` | Main entrance: Assembling Responses style request body |
| `toResponsesRequest` | chat-style JSON → Responses-style JSON |
| `parseNonStreamingResponse` | Parse non-streaming responses |
| `mapParameterNameForResponses` | Parameter name mapping (currently only `max_tokens`→`max_output_tokens`） |
| `buildPromptCacheKey` | generate `prompt_cache_key` fingerprint |
| `ThinkingConfigurationApplier` | Think about configuration application (external class) |

## call chain

1. **input**：`createRequestBody(context, chatHistory, modelParameters, enableThinking, stream, availableTools, preserveThinkInHistory)` Receive internal chat history.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L49)
2. **Process**: The parent class first generates request JSON in chat style;`toResponsesRequest` Translated into Responses style (`input`/`tools`/`reasoning`/`text.format`）；`ThinkingConfigurationApplier` Apply thinking configuration;`customizeFinalRequestObject` additional `prompt_cache_key`;Request body recording log (tools omitted, image data cleaning).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L64)
3. **output**:return `RequestBody` Sent to Responses API; non-streaming responses are `parseNonStreamingResponse` Split it into text blocks, reasoning blocks, tool calls, and usage counts, and return them to the upper layer.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt:302`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt#L302)

## Source

- Main file:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesProvider.kt`(Line 791, 100% read)
- Class definition and inheritance:`:18`；`useResponsesApi`：`:47`
- Request assembly:`:49`–`:94`;Think about configuration:`:109`–`:124`;Cache key:`:126`–`:193`
- Format converter:`:195`–`:791`;Usage analysis:`:221`–`:245`;Request translation:`:247`–`:300`;Response analysis:`:302`–`:385`
- Source code version: Operit `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`（v1.12.2）
