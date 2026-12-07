# Xiaomi Mimo Supplier

## Overview

`MimoProvider` is a chat interface adapter for Xiaomi MiMo models.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L8)

it does not directly inherit `OpenAIProvider`, but inherit `KimiProvider`, in order to reuse Kimi's `reasoning_content` Compatible behavior - thinking content can be sent back and forth between requests and responses without having to repeatedly write adaptation logic.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L25)

The only customization of the whole class is the authentication header: except for the parent class `Authorization: Bearer` In addition, add another `api-key` head.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L39)

## A quick look at AI

- Core symbols:`MimoProvider`、`KimiProvider`、`ApiProviderType.MIMO`、`applyAuthenticationHeaders`
- Main entrance:`applyAuthenticationHeaders(builder, currentApiKey)`(Authentication header customization); request body assembly will be used. `KimiProvider`/`OpenAIProvider`
- Data flow direction in one sentence: before sending the request → first add the Bearer header according to the parent class logic → and then append it `api-key` Head → Send out.

## core mechanism

- **Inherit Kimi instead of OpenAI**：`MimoProvider` The parent class is `KimiProvider`. Kimi page processed `reasoning_content` Field (round trip of thinking content), MiMo directly reuses this set of behaviors.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L25)
- **Double authentication header**: rewrite `applyAuthenticationHeaders`, adjust first `super`(The parent chain adds it when key is not empty. `Authorization: Bearer <key>`), then again `currentApiKey` non-empty time `addHeader("api-key", currentApiKey)`. The final request comes with both heads.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L43)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:235`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L235)
- **Supplier types can cover**：`providerType` is a construction parameter, default `ApiProviderType.MIMO`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L18)
- **The ability switch is turned off by default**：Visual, audio, video, tool call four switch defaults `false`，`customHeaders` Default is empty Map, thinking configuration defaults to empty string.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L20)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L23)

## key symbols

| symbol | Description |
|---|---|
| `MimoProvider` | Xiaomi MiMo supplier class, inherited `KimiProvider` |
| `KimiProvider` | Parent class, provides `reasoning_content` Compatible behavior |
| `ApiProviderType.MIMO` | Default supplier type (can be overridden by construction parameters) |
| `applyAuthenticationHeaders` | Authentication header customization entry (override) |
| `api-key` | Additional custom authentication request header |

## call chain

1. **input**: Before the upper layer initiates an HTTP request, call `applyAuthenticationHeaders(builder, currentApiKey)`, passing in the request constructor and the current API key.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L39)
2. **Process**：`super.applyAuthenticationHeaders(builder, currentApiKey)` Add according to parent class logic `Authorization: Bearer` head; then judge `currentApiKey.isNotEmpty()`, if it is true `builder.addHeader("api-key", currentApiKey)`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L43)
3. **output**: The request constructor carries double authentication headers, and the upper layer continues to issue requests.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L45)

## Source

- Class definition and documentation:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L8)
- Inheritance relationship:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L25)
- Authentication header customization:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MimoProvider.kt#L39)
- Parent class Bearer logic:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:235`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L235)
