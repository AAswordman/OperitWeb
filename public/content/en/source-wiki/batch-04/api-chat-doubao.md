# bean bag supplier

## Overview

`DoubaoAIProvider` It is the chat interface adapter of Doubao (volcano engine model).
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L11)

Also inherited `OpenAIProvider` Reuse OpenAI compatible logic, the only special point is the thinking parameter: according to the official document recommendations, thinking is always passed explicitly `enabled`/`disabled`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L45)

## A quick look at AI

- Core symbols:`DoubaoAIProvider`、`ApiProviderType.DOUBAO`、`ThinkingConfigurationApplier`、`createRequestBody`、`configuredApiEndpoint`
- Main entrance:`createRequestBody(context, chatHistory, modelParameters, enableThinking, stream, availableTools, preserveThinkInHistory)`
- Data flow in one sentence: Chat records enter → the parent class spells out the standard OpenAI request body → injects the thinking configuration of the bean bag (explicitly enabled/disabled) → serializes it into a JSON RequestBody and sends it out.

## core mechanism

- **Supplier types can cover**：`providerType` is a construction parameter (`private val`), default `ApiProviderType.DOUBAO`. thinking when injected `providerTypeId` This parameter is taken `.name`, not a hard-coded string.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L20)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L63)
- **thinking explicit switch**: The comment states that it is always passed in explicitly as recommended by the official documentation. `enabled`/`disabled`, the specific writing logic is in `ThinkingConfigurationApplier.apply` inside.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L45)
- **Do not force streaming usage**: not in the construction parameter list `includeUsageInStream`(with xAI page hardcoded `true` different); this switch of the parent class OpenAIProvider defaults to `false`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L33)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L100)
- **Request body assembly**：`createRequestBody` Adjust the parent class first `createRequestBodyInternal` Get the standard OpenAI format JSON string and package it into `JSONObject` Back tone `ThinkingConfigurationApplier.apply` Inject the thinking configuration and finally `createJsonRequestBody` Convert to UTF-8 JSON RequestBody.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L57)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L60)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L71)
- **The ability switch is turned off by default**：Visual, audio, video, tool call four switch defaults `false`，`customHeaders` Default is empty Map.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L22)
- **endpoint save another copy**：`configuredApiEndpoint` Privately save the passed in constructor `apiEndpoint`, for thinking configuration injection.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L41)

## key symbols

| symbol | Description |
|---|---|
| `DoubaoAIProvider` | Beanbag supplier class, inherited `OpenAIProvider` |
| `ApiProviderType.DOUBAO` | Default supplier type (can be overridden by construction parameters) |
| `ThinkingConfigurationApplier` | thinking parameter injector |
| `createRequestBody` | The request body builds the main entrance (override) |
| `createRequestBodyInternal` | Parent class method, generates standard OpenAI format request body string |
| `configuredApiEndpoint` | Privately saved API endpoint |

## call chain

1. **input**:The caller passes in `chatHistory`（`PromptTurn` list),`modelParameters`、`enableThinking`、`stream` Wait for parameters, adjust `createRequestBody`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L47)
2. **Process**：`super.createRequestBodyInternal(...)` Generate standard request body string → `JSONObject` Package → `ThinkingConfigurationApplier.apply(..., providerTypeId = providerType.name, ...)` Explicitly write enabled/disabled of thinking according to beanbag rules.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L57)
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L60)
3. **output**：`createJsonRequestBody(jsonObject.toString())` Returns UTF-8 JSON `RequestBody`, handed over to the upper layer OkHttp to issue.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L71)

## Source

- Class definition and documentation:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L11)
- Supplier type parameters:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L20)
- Request body construction:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/DoubaoAIProvider.kt#L47)
