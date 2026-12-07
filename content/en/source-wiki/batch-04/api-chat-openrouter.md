# OpenRouter Supplier

## Overview

- This page covers `api/chat/llmprovider/OpenRouterProvider.kt`(Line 129): Vendor implementation of the OpenRouter aggregation gateway. OpenRouter's chat completions interface is basically compatible with OpenAI, so it directly inherits `OpenAIProvider`, only change two things: the default value of the request header and the way the reasoning parameters are issued.
- In a sentence: The request body is first spelled according to the OpenAI specification, and then "whether to think" is translated into OpenRouter-specific `reasoning` The object is stuffed in; the request header is carried by default `HTTP-Referer` with `X-Title`(Application identification requirement for OpenRouter).

## A quick look at AI

- **core symbols**：`OpenRouterProvider`(Supplier, open class can be inherited),`applyOpenRouterReasoning()`(reasoning superposition),`mergeOpenRouterHeaders()`(Request header merging),`ThinkingConfigurationApplier`(thinking rule applicator),`sanitizeImageDataForLogging()`(Log desensitization).
- **main entrance**：`createRequestBody()`(Request body assembly, override).
- **Data flow in one sentence**: parent class `createRequestBodyInternal` Spelling out the OpenAI style request body → `ThinkingConfigurationApplier` Thinking rule overlay configured by model `reasoning` → Keep a diary after desensitization → `createJsonRequestBody` Return.

## core mechanism

- **Inheritance and reuse**：`OpenRouterProvider` inheritance `OpenAIProvider`, when constructing `customHeaders` pass first `mergeOpenRouterHeaders()` Then pass it to the parent class;`providerType` Default `ApiProviderType.OPENROUTER`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L23)
- **reasoning independent channel**：OpenRouter is universal without App `enableThinking` Switch direct writing of request body.`createRequestBody()` Adjust the parent class first `createRequestBodyInternal` Generate basic JSON (note: do not pass this step `enableThinking`), and then `applyOpenRouterReasoning()` tune `ThinkingConfigurationApplier.apply`, according to the editable thinking rules in the model configuration,`thinkingOptionId` and `enableThinking` generate unity `reasoning` object.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L61)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L94)
- **Default request header**：`HTTP-Referer` Default `ai.assistance.operit`、`X-Title` Default `Assistance App`; Only if it is not found in the custom header (not case-sensitive), it will be added, and the custom value will take precedence.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L115)
- **Log desensitization**: Before logging `tools` Replace the array with `[N tools omitted for brevity]`, and then `sanitizeImageDataForLogging` Clear the image data, and finally `logLargeString` Output complete JSON.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L80)

## key symbols

| symbol | Description |
|---|---|
| `OpenRouterProvider` | OpenRouter provider, open class |
| `createRequestBody()` | Request body assembly entry (override) |
| `applyOpenRouterReasoning()` | Overlay `reasoning` Object's private methods |
| `ThinkingConfigurationApplier` | Generate reasoning parameters according to model thinking rules |
| `mergeOpenRouterHeaders()` | Default request header merging (customized first) |
| `sanitizeImageDataForLogging()` | Clean image data before logging |

## call chain

1. **input**：`createRequestBody(context, chatHistory, modelParameters, enableThinking, stream, availableTools, preserveThinkInHistory)` is called.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L54)
2. **Process**: parent class `createRequestBodyInternal` Generate OpenAI style basic request body → `applyOpenRouterReasoning` Superimpose according to thinking rules `reasoning` → Make a copy for log desensitization (tools omitted, image cleaning).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L73)
3. **output**：`createJsonRequestBody(jsonObject.toString())` Return the final request body and send it to the OpenRouter endpoint.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L91)

## Source

- `OpenRouterProvider.kt` The whole file has 129 lines, the key lines are quoted above.
- parent class `OpenAIProvider`（`createRequestBodyInternal` / `createJsonRequestBody`) and `ThinkingConfigurationApplier` In the same directory, this page will not be expanded.
