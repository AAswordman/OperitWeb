# DeepSeek Supplier

## Overview

`DeepseekProvider` It is the API provider in Operit that connects to the DeepSeek model (Provider: a layer responsible for translating internal chat requests into a format that a certain model API can understand, sending them out, and then translating the responses back).

it inherits `OpenAIProvider`, reuse most of the logic of the OpenAI compatible protocol, and only focus on processing DeepSeek-specific `reasoning_content` Parameters (reasoning content: the thinking process of the model before giving a formal answer).
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L25)

Two protocols are installed in one file:

- Chat Completions Protocol (`/chat/completions` style, go `DeepseekProvider`）。
- Responses protocol (`/responses` style, go `DeepseekResponsesProvider`）。

The caller does not need to worry about which suffix of the endpoint address is used for automatic routing.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L69)

## A quick look at AI

Core symbols:`DeepseekProvider`、`DeepseekResponsesProvider`、`DeepseekRouting.protocolFor`、`DeepseekResponsesPayloadAdapter`、`buildMessagesWithReasoning`、`reasoning_content`。

Main entrance: companion objects `create()` Two Providers are routed according to endpoint; the request body is composed of their own `createRequestBody` Assemble.

Data flow in one sentence: internal `PromptTurn` History → Extract thinking tags `reasoning_content`(or converted to an input array of responses) → Make an HTTP request → The output entries of responses are parsed back to text/inference/tool calls by type.

## core mechanism

### Endpoint selection (required reading for access)

- To access DeepSeek in Operit, you must select the right endpoint: use one of the two official endpoints provided by DeepSeek, and cannot pretend to be another general OpenAI compatible interface - the configuration page is `DEEPSEEK` The supplier only prepared these two options.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L76)
- The default endpoint is `https://api.deepseek.com/v1/chat/completions`, take the Chat Completions protocol.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L75)
- Another option is `https://api.deepseek.com/v1/responses`, adopts the Responses protocol (supports responses exclusive capabilities such as network search).
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L82)
- Which endpoint you choose determines which path the code takes:`create()` press `DeepseekRouting.protocolFor(config.apiEndpoint)` Result instantiation `DeepseekProvider` or `DeepseekResponsesProvider`, there is no such thing as "automatic adaptation of universal interfaces".
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L65)
- Determination rules only look at the endpoint suffix: normalization (remove spaces, remove `#` suffix, truncate query/fragment, and remove the trailing slash) followed by `/responses` At the end (ignoring case), use Responses, otherwise always use Chat Completions.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:572`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L572)

### Dual protocol routing

- factory method press `DeepseekRouting.protocolFor` The return value selects the protocol branch.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L69)
- `CHAT_COMPLETIONS` go `DeepseekProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L71)
- `RESPONSES` go `DeepseekResponsesProvider`, and put `config.enableDeepSeekWebSearch` Pass it on.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L90)
- `protocolFor` First normalize the endpoint: trim, go `#` Suffix, truncate query and fragment, and remove trailing slashes.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:568`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L568)
- After standardization `/responses` end (ignoring case) go `RESPONSES`, otherwise go `CHAT_COMPLETIONS`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:574`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L574)
- protocol enumeration `DeepseekApiProtocol` only `CHAT_COMPLETIONS` and `RESPONSES` two values.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:558`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L558)

### DSML protocol description (remarks)

- DSML is DeepSeek's official internal tool protocol (its native tool calls the tag format), which inherently has the risk of tags leaking into the text.
- Operit only recognizes its own internal XML protocol:`ChatMarkupRegex.toolCallPattern` Match only `<tool … name="…">…</tool …>` Form tags, DSML tags are not within the matching range.
  [`app/src/main/java/com/ai/assistance/operit/util/ChatMarkupRegex.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/ChatMarkupRegex.kt#L27)
- `parseXmlToolCalls` The logic is: if the regular hit is successful, it will be converted into tool\_calls and the tag will be removed from the text; if it is not hit, it will be returned as is, and the raw tag will be left directly in the text.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1729`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1729)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1733`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1733)
- `DeepseekProvider` In the Assemble ASSISTANT round (`:348`) and TOOL\_CALL history (`:379`) will go when `parseXmlToolCalls`, so once the model spits out DSML tags, it will leak into the reply body and contaminate multiple rounds of history; after contamination, subsequent tool calls will continue to parse exceptions and can only be rolled back, regenerated, or reset by opening a new conversation.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:348`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L348)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:379`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L379)

### Request body assembly (Chat Completions)

- `createRequestBody` was rewritten specifically for `reasoning_content` service.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L105)
- Request body fixation belt `model`、`stream`;Added during streaming `stream_options.include_usage=true`(Let the server return the token usage).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:133`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L133)
- Thinking related parameters are given by `ThinkingConfigurationApplier.apply` Inject the request body.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:139`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L139)
- The comment states that Thinking Mode is enabled by default and must be explicitly sent thinking.type=disabled when disabled.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:136`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L136)
- only `isEnabled` The model parameters are written into the request body.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L144)
- `INT`/`FLOAT`/`STRING`/`BOOLEAN` press `valueType` Force transfer writing;`OBJECT` First try to parse as `JSONObject`/`JSONArray`, failure will fall back to the original string and a warning will be recorded.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:162`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L162)
- Requirements for tool calls to actually take effect `enableToolCall` is true and the tools list is not empty (`effectiveEnableToolCall`）。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:179`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L179)
- Write after enabling `tools` array sum `tool_choice=auto`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:186`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L186)
- Chat history `prepareHistoryForProvider` preprocessing.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:192`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L192)
- `calculateAndStoreInputTokens` Fixed when statistics input token `preserveThinkInHistory=true`(Thinking content in history is also included).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:195`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L195)
- The message array consists of private `buildMessagesWithReasoning` Assemble.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L219)
- put in request log `tools` Arrays are replaced with placeholder text to avoid screen swiping.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:205`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L205)
- Called before logging `sanitizeImageDataForLogging` Desensitized image data.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:208`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L208)

### Reasoning content and tool call orchestration

- `ASSISTANT` round of thinking tag content by `ChatUtils.extractThinkingContent` Take it apart and send it separately.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:347`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L347)
- Use empty assistant content `[Empty]` Placeholder.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:367`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L367)
- The id of the tool call is given by `generatedToolCallId` Generated locally by serial number.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:259`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L259)
- `emitQueuedToolCallsIfNeeded` Send the saved assistant text, reasoning content and tool\_calls at once.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:271`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L271)
- Messages collected are always sent with `reasoning_content` field.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:275`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L275)
- Unmatched tool\_calls at boundaries are represented by `flushOpenToolCallsAsUnmatched` Convert it to a placeholder message to avoid the "call but no result" break in the request.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:294`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L294)
- The traversal ends with `history_end` One last flush for cause.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:534`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L534)
- `TOOL_RESULT` by `StructuredToolCallBridge.consumeMatchingToolCalls` Matches outstanding calls.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:417`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L417)
- The matching result is `tool_call_id` Correspondingly issued.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:425`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L425)
- Unmatched results only record a warning log, and the content is discarded.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:432`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L432)
- `sendMessage` direct commission `super.sendMessage`, no rewriting will be done.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:554`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L554)

### Responses protocol adaptation

- `DeepseekResponsesProvider` of `useResponsesApi` Fixed to true.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1290`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1290)
- `bufferResponsesOutputTextUntilItemDone` Fixed to true (output text is batched by entry).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1291`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1291)
- `toResponsesRequest` put `max_tokens` rewritten as `max_output_tokens`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:585`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L585)
- `response_format` move to `text.format` below.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:591`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L591)
- `reasoning_effort` move to `reasoning.effort`, will not overwrite if there is already a value.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:789`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L789)
- chat style `messages` The array is converted into responses `input` array.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:607`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L607)
- `role=tool` message converted into `function_call_output` entry.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:851`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L851)
- `system` The role is mapped to `developer`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:922`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L922)
- Text content blocks are uniformly converted into `input_text`, the picture block is converted into `input_image`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:960`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L960)
- Output array of non-streaming responses by entry `type` Distribution processing.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:628`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L628)
- `phase` for `commentary` of `message` Converted into metadata tags and not treated as second paragraph thought block.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:632`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L632)
- `reasoning` Type entry collection `reasoning_text` Text block.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:669`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L669)
- `function_call` Items `convertFunctionCallItemToChatToolCall` Switch back to chat style.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:682`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L682)
- `createReasoningMetadataTag` It is required that the entry has a non-empty id and the content contains `reasoning_text`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:719`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L719)
- Inference metadata payload `Base64` Generate playable tags after encoding.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:733`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L733)
- commentary replayed as `reasoning_text` rather than `output_text`, otherwise DeepSeek returns 400.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1189`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1189)
- `isResponsesCommentaryMessage` to `phase` equal to `commentary`(ignoring case) shall prevail.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1294`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1294)
- Use it first when closing thinking `ChatUtils.stripOpenAiResponsesReasoningMetaTurns` Clean up inference metadata rounds in history.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1328`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1328)

### Internet search

- `customizeFinalRequestObject` in `enableWebSearch` Called when true `appendWebSearchTool`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1359`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1359)
- `appendWebSearchTool` Set only if the tool already exists `tool_choice` It is auto and will not be added repeatedly.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1400)
- `formatResponsesWebSearchDisplayXml` only handle `web_search_call` type.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1369`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1369)
- Search results are rendered as `<search provider="deepseek">` XML at the beginning, including query and source subnodes.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1416`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1416)
- `escapeXmlAttribute` escape `&`、`<`、`>`、`"`、`'` Five characters.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1447`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1447)

## key symbols

| symbol | Description |
|---|---|
| `DeepseekProvider` | DeepSeek provider of Chat Completions protocol, inherited `OpenAIProvider` |
| `DeepseekResponsesProvider` | DeepSeek provider of Responses protocol,`useResponsesApi=true` |
| `DeepseekRouting.protocolFor` | Determine the routing function of the protocol according to the endpoint suffix |
| `DeepseekApiProtocol` | `CHAT_COMPLETIONS` / `RESPONSES` Binary enumeration |
| `DeepseekResponsesPayloadAdapter` | Adapter for chat style request/response and responses protocol conversion |
| `buildMessagesWithReasoning` | Assembly tape `reasoning_content` Private method of message array |
| `createRequestBody` | Two rewrites: the chat path assembles the request body, and the responses path first converts to the protocol and then assembles it. |
| `ThinkingConfigurationApplier.apply` | Public tool for injecting thinking related parameters |

## call chain

1. **input**：`create(config, client, …)` press `DeepseekRouting.protocolFor(config.apiEndpoint)` elect `DeepseekProvider` or `DeepseekResponsesProvider`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L69)
2. **Process**：`createRequestBody` Assemble JSON - write `model`/`stream`, inject thinking parameters, write enabled model parameters, conditional writing `tools`；`buildMessagesWithReasoning` turn history into tape `reasoning_content` Message array, tool call saves, results press `tool_call_id` Match; responses path goes through `DeepseekResponsesPayloadAdapter.toResponsesRequest` Convert to `input` array.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L105)
3. **output**：`createJsonRequestBody` Generate a request body and send it to HTTP; the output entry of the responses is given by `parseNonStreamingResponse` press `type` Parse back text, infer text, and tool calls; commentary content is played back in the form of metadata tags to ensure multiple rounds of continuity.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:212`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L212)

## Source

- Class definition and construction:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L25)
- Protocol routing:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:563`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L563)
- Request body assembly:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L105)
- Message construction:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L219)
- Protocol adapter:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:580`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L580)
- Responses Supplier:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt:1263`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProvider.kt#L1263)
