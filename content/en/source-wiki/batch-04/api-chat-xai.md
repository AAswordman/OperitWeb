# xAI Supplier

## Overview

`XaiProvider` Is a chat interface adapter for the xAI Grok model.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L12)

It does not implement the network protocol itself, but inherits `OpenAIProvider`(OpenAI compatible Chat Completions implementation), only two customizations are made: the supplier type is fixed to `XAI`, streaming responses are forced to carry usage statistics.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L31)
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L36)

Why is it designed like this: xAI’s interface is compatible with OpenAI, and you can just reuse the parent class; the injection logic of thinking parameters is different for each company, and should be unified. `ThinkingConfigurationApplier` processing.

## A quick look at AI

- Core symbols:`XaiProvider`、`ApiProviderType.XAI`、`ThinkingConfigurationApplier`、`createRequestBody`、`configuredApiEndpoint`
- Main entrance:`createRequestBody(context, chatHistory, modelParameters, enableThinking, stream, availableTools, preserveThinkInHistory)`
- Data flow in one sentence: Chat records enter → the parent class spells out the standard OpenAI request body → injects xAI’s thinking configuration → serializes it into JSON RequestBody and sends it out.

## core mechanism

- **Supplier identity fixed**: When constructing `providerType = ApiProviderType.XAI` It is hard-coded and passed to the parent class and cannot be overwritten externally. thinking configured `providerTypeId` take `ApiProviderType.XAI.name`, consistent with identity.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L31)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L65)
- **Streaming usage is forced to turn on**：`includeUsageInStream = true` Hardcoded. The parent class is in `stream` When true, writes to the request body `stream_options.include_usage=true`, the server will return the token usage at the end of the stream.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L36)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:620`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L620)
- **thinking configuration injection**：`createRequestBody` Adjust the parent class first `createRequestBodyInternal` To get the standard request body string, use `JSONObject` Wrap one layer and adjust again `ThinkingConfigurationApplier.apply` Write thinking related fields according to xAI rules, and finally `createJsonRequestBody` JSON RequestBody converted to UTF-8.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L52)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L62)
- **The ability switch is turned off by default**：Visual, audio, video, tool call four switch defaults `false`，`customHeaders` Empty Map by default, opened at construction time if needed.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L20)
- **endpoint save another copy**:Construct the incoming `apiEndpoint` Save to private field `configuredApiEndpoint`, used for thinking configuration injection.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L40)
- **Responses endpoint description (remarks)**: xAI officially supports the Responses endpoint, but Operit currently only has Chat Completions——`XaiProvider` The original text of the class annotation is "xAI's OpenAI-compatible Chat Completions provider", the factory annotation is also "xAI uses the OpenAI-compatible Chat Completions protocol", and there is no Responses related implementation in the class. If you want to connect to the official Responses endpoint, you need to extend it yourself, which is not supported by the current version.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L12)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:319`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L319)

## key symbols

| symbol | Description |
|---|---|
| `XaiProvider` | xAI supplier class, inherited `OpenAIProvider` |
| `ApiProviderType.XAI` | Hard-coded supplier type identification |
| `ThinkingConfigurationApplier` | thinking parameter injector ([`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMapping.kt:265`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMapping.kt#L265) internal object) |
| `createRequestBody` | The request body builds the main entrance (override) |
| `createRequestBodyInternal` | Parent class method, generates standard OpenAI format request body string |
| `configuredApiEndpoint` | Privately saved API endpoint |
| `includeUsageInStream` | Streaming usage switch, this class is hardcoded to true |

## call chain

1. **input**:The caller passes in `chatHistory`（`PromptTurn` list),`modelParameters`、`enableThinking`、`stream` Wait for parameters, adjust `createRequestBody`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L42)
2. **Process**：`super.createRequestBodyInternal(...)` Generate standard OpenAI request body string → `JSONObject` Package → `ThinkingConfigurationApplier.apply(..., providerTypeId = ApiProviderType.XAI.name, ...)` Inject thinking configuration.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L52)
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L62)
3. **output**：`createJsonRequestBody(requestJson.toString())` Returns UTF-8 JSON `RequestBody`, handed over to the upper layer OkHttp to issue.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L73)

## Source

- Class definition and documentation:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L12)
- Vendor type and usage switch:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L31)、[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L36)
- Request body construction:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProvider.kt#L42)
- usage writing logic (parent class):[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:620`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L620)
