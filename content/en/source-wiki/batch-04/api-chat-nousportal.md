# NousPortal Suppliers

## Overview

The NousPortal provider is responsible for sending Operit’s chat requests to NousResearch’s inference API (Nous Portal). It is not directly connected to the OpenAI protocol base class, but inherits `OpenRouterProvider`, reuse its request headers and reasoning mechanism.

Like the thin subclass of Ollama pages,`NousPortalProvider` It is also an empty shell: 12 construction parameters are transparently transmitted, and the real differentiated behaviors (default request headers, reasoning object assembly) all come from the parent class `OpenRouterProvider`。

## A quick look at AI

**Core symbol list**

- `NousPortalProvider` — NousPortal supplier class,`OpenRouterProvider` Empty shell subclass.
- `OpenRouterProvider` — Parent class: Overlay OpenRouter request headers and reasoning specifications on the basis of OpenAI compatibility.
- `ApiProviderType.NOUS_PORTAL` — Supplier enumeration value, routing key for the factory branch.
- `AIServiceFactory` — Press `ApiProviderType` Instantiate each supplier's factory.
- `ThinkingConfigurationApplier` — Generate unified thinking rules configured by the model `reasoning` Object tools.

**main entrance**：`AIServiceFactory` of `ApiProviderType.NOUS_PORTAL` branch.

**Data flow in one sentence**: The user selects the NousPortal model → the factory is constructed according to the enumeration value `NousPortalProvider` → The parent class first assembles the request body according to the OpenAI format, and then converts the thinking rules into `reasoning` object stuffed → sent to `https://inference-api.nousresearch.com/v1/chat/completions`。

## core mechanism

- Thin subclass design: 12 construction parameters are transparently passed to the parent class one by one, and there are no new members in the class body.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt#L19)
- `providerType` The default value of the construction parameters is `ApiProviderType.NOUS_PORTAL`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt#L12)
- The first six construction parameters are the connection trio plus type:`apiEndpoint`、`apiKeyProvider`、`modelName`、`client`、`customHeaders`(default empty Map),`providerType`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt#L9)
- The last 6 are ability switches:`supportsVision`、`supportsAudio`、`supportsVideo`、`enableToolCall`、`thinkingConfigurations`、`thinkingOptionId`, the default values are all false or the empty string.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt#L15)
- The factory is in `ApiProviderType.NOUS_PORTAL` Branch construction of this class.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:650`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L650)
- Default configuration: leave the model name blank (filled in by the user), and the endpoint is `https://inference-api.nousresearch.com/v1/chat/completions`。[`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:197`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L197)
- The enum annotation defines NOUS\_PORTAL as "Nous Portal/Inference API".[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L32)
- Inherited default request header: If the user does not customize it, the parent class will automatically fill it in. `HTTP-Referer`（`DEFAULT_HTTP_REFERER`, the value is ai.assistance.operit) and `X-Title`（`DEFAULT_X_TITLE`, the value is Assistance App); if the user writes a header with the same name, the user's will prevail.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:112`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L112)
- Inherited reasoning mechanism: used by parent classes `ThinkingConfigurationApplier` Generate unified reasoning objects.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L99)
- The parent class is not universal `enableThinking` Switches, reasoning and editable thinking rules from the model configuration.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L16)

## key symbols

- `NousPortalProvider` — Supplier class ontology, empty shell subclass.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt#L6)
- `OpenRouterProvider` — Parent class, overlaying OpenRouter request headers and reasoning specifications.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L23)
- `mergeOpenRouterHeaders` — The header merging function of the parent class companion object, user-defined headers take precedence.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L115)
- `ApiProviderType.NOUS_PORTAL` — Route enumeration value.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L32)

## call chain

1. **input**: When the user adds a model, select the NousPortal type, fill in the API Key and model name, and the endpoint is the default `https://inference-api.nousresearch.com/v1/chat/completions` → Configuration enters the factory.
   [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:197`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L197)
2. **Process**:Factory hit `ApiProviderType.NOUS_PORTAL` branch, structure `NousPortalProvider`(Parameter transparent transmission); the parent class first assembles the request body according to the OpenAI format, and then converts the thinking rules into `reasoning` Object stuffing, while merging default request headers.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:650`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L650)
3. **output**: The request is sent to the NousPortal inference API and a streaming response is returned; the request experience in the log desensitizes the tools array and image data before printing.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt#L80)

## Source

- seed：`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/NousPortalProvider.kt`(32 lines, 100% read)
- Parent class implementation:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenRouterProvider.kt`(Line 129, 100% read)
- Factory branch:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt`
- Default configuration:`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt`
- Enumeration definition:`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt`
