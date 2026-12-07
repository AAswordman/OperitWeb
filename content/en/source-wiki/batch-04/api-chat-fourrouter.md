# FourRouter Supplier

## Overview

The FourRouter provider is responsible for sending Operit chat requests to the 4Router aggregation API (`https://4router.net`). 4Router is an OpenAI-compatible model aggregation gateway that can call multiple models listed on it with one access. Like the Ollama page,`FourRouterProvider` Yes `OpenAIProvider` Empty shell subclass: all protocol logic reuses the parent class, and this class is only responsible for "name" - allowing the factory to press `ApiProviderType.FOUR_ROUTER` route to it.

For users, selecting 4Router means using a Key and an endpoint to go through the aggregation gateway, and the model name is filled with the model identifier on the gateway side (such as the default `gpt-5.4-mini`）。

## A quick look at AI

**Core symbol list**

- `FourRouterProvider` — 4Router provider class,`OpenAIProvider` Empty shell subclass.
- `OpenAIProvider` — Parent class: A complete implementation of the OpenAI compatible protocol.
- `ApiProviderType.FOUR_ROUTER` — Supplier enumeration value, routing key for the factory branch.
- `AIServiceFactory` — Press `ApiProviderType` Instantiate each supplier's factory.
- `providerModel` — Inherited properties, return `FOUR_ROUTER:<模型名>` Format of vendor identification.

**main entrance**：`AIServiceFactory` of `ApiProviderType.FOUR_ROUTER` branch.

**Data flow in one sentence**: The user selects the 4Router model → the factory is constructed according to the enumeration value `FourRouterProvider` → parent class `OpenAIProvider` Assemble OpenAI format JSON and send to `https://4router.net/v1/chat/completions` → Streaming taking.

## core mechanism

- Thin subclass design: 12 construction parameters are transparently passed to the parent class one by one, and there are no new members in the class body.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt#L19)
- `providerType` The default value of the construction parameters is `ApiProviderType.FOUR_ROUTER`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt#L12)
- The first six construction parameters are the connection trio plus type:`apiEndpoint`、`apiKeyProvider`、`modelName`、`client`、`customHeaders`(default empty Map),`providerType`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt#L9)
- The last 6 are ability switches:`supportsVision`、`supportsAudio`、`supportsVideo`、`enableToolCall`、`thinkingConfigurations`、`thinkingOptionId`, the default values are all false or the empty string.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt#L15)
- The factory is in `ApiProviderType.FOUR_ROUTER` Branch construction of this class.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:635`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L635)
- Default configuration: model name `gpt-5.4-mini`, the endpoint is `https://4router.net/v1/chat/completions`。[`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:192`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L192)
- The enum annotation defines FOUR\_ROUTER as "4Router".[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L31)
- Different from Ollama, 4Router is a cloud aggregation gateway that requires API Key and uses public network HTTPS; billing and model availability are determined by the gateway side.

## key symbols

- `FourRouterProvider` — Supplier class ontology, empty shell subclass.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt#L6)
- `OpenAIProvider` — Parent class, carrying all protocol logic.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L88)
- `providerModel` — Inherit the attribute and return the "supplier name: model name" format identifier.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L141)
- `ApiProviderType.FOUR_ROUTER` — Route enumeration value.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L31)

## call chain

1. **input**: When the user adds a model, select the 4Router type, fill in the gateway API Key, and the model name is default `gpt-5.4-mini`, endpoint default `https://4router.net/v1/chat/completions` → Configuration enters the factory.
   [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:192`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L192)
2. **Process**:Factory hit `ApiProviderType.FOUR_ROUTER` branch, structure `FourRouterProvider`(Parameter transparent transmission); the parent class assembles the request body according to the OpenAI format and sends it out via HTTPS.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:635`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L635)
3. **output**: The gateway returns a streaming response, and the parent class parses the response block by block; the supplier identification in logs and statistics is recorded as `FOUR_ROUTER:<模型名>`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L141)

## Source

- seed：`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/FourRouterProvider.kt`(32 lines, 100% read)
- Factory branch:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt`
- Default configuration:`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt`
- Enumeration definition:`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt`
- Parent class implementation:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt`
