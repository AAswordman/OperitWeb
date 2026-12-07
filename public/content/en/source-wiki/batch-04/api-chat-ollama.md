# Ollama Suppliers

## Overview

The Ollama provider is responsible for routing Operit chat requests to the Ollama service. Ollama is a large model runtime that runs locally or on a private server and exposes an OpenAI-compatible HTTP interface. Operit did not write a separate protocol for it:`OllamaProvider` direct inheritance `OpenAIProvider`, Chat, streaming, tool calling, and token counting all reuse the parent class implementation.

For users, choosing Ollama means three things: the model runs on their own machine (the default connection is `http://localhost:11434`), there is no need to fill in the API Key, and the chat content will not leave the intranet. The price is that you have to fill in the model name yourself - it must be used locally. `ollama pull` Pull good models.

## A quick look at AI

**Core symbol list**

- `OllamaProvider` — Ollama Supplier Class,`OpenAIProvider` An empty shell subclass with no new logic.
- `OpenAIProvider` — Parent class: A complete implementation of the OpenAI compatible protocol (request assembly, streaming parsing, tool calling, token counting).
- `ApiProviderType.OLLAMA` — Supplier enumeration value, routing key for the factory branch.
- `AIServiceFactory` — Press `ApiProviderType` Instantiate each supplier's factory.
- `providerModel` — Inherited properties, return `OLLAMA:<模型名>` Format of vendor identification.

**main entrance**：`AIServiceFactory` of `ApiProviderType.OLLAMA` branch.

**Data flow in one sentence**: The user selects the Ollama model → the factory is constructed according to the enumeration value `OllamaProvider` → parent class `OpenAIProvider` Assemble chat records into OpenAI format JSON and send to Ollama `/v1/chat/completions` → Streaming echo text.

## core mechanism

- Thin subclass design: 12 construction parameters are transparently passed to the parent class one by one, and there are no new members in the class body. The difference between Ollama and OpenAI is only in the configuration, not the code.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt#L23)
- Class annotations name design intent: Use OpenAI-compatible interfaces exposed by Ollama (e.g. `/v1/chat/completions`）。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt#L8)
- `providerType` The default value of the construction parameters is `ApiProviderType.OLLAMA`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt#L16)
- The first six construction parameters are the connection trio plus type:`apiEndpoint`、`apiKeyProvider`、`modelName`、`client`、`customHeaders`(default empty Map),`providerType`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt#L13)
- The last 6 are ability switches:`supportsVision`、`supportsAudio`、`supportsVideo`、`enableToolCall`、`thinkingConfigurations`、`thinkingOptionId`, the default values are all false or the empty string.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt#L19)
- The factory is in `ApiProviderType.OLLAMA` Branch to construct this class, and the comment states "Ollama uses OpenAI compatible format".[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:450`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L450)
- Default configuration: leave the model name blank (filled in by the user), and the endpoint is `http://localhost:11434/v1/chat/completions`，`requiresApiKey` is false.[`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:238`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L238)
- The enumeration annotation defines OLLAMA as "Ollama Local/Private Deployment Service (OpenAI Compatible)".[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L38)

## key symbols

- `OllamaProvider` — Supplier class ontology, empty shell subclass.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt#L10)
- `OpenAIProvider` — Parent class, carrying all protocol logic.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L88)
- `providerModel` — Inherit the attribute and return the "supplier name: model name" format identifier.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L141)
- `ApiProviderType.OLLAMA` — Route enumeration value.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L38)

## call chain

1. **input**: When the user adds a model, select the Ollama type, and the endpoint will be filled in automatically. `http://localhost:11434/v1/chat/completions`, fill in the model name that has been pulled locally → configure and enter the factory.
   [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:238`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L238)
2. **Process**:Factory hit `ApiProviderType.OLLAMA` branch, structure `OllamaProvider`(Parameter transparent transmission); the parent class assembles the request body according to the OpenAI format, and the endpoint is automatically completed (missing path completion) `/v1/chat/completions`, end `#` can be disabled).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:450`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L450)
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L22)
3. **output**: Ollama returns an SSE streaming response, and the parent class parses the echo text or tool call chunk by chunk; the vendor ID in logs and statistics is recorded as `OLLAMA:<模型名>`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L141)

## Source

- seed：`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OllamaProvider.kt`(36 lines, 100% read)
- Factory branch:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt`
- Default configuration:`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt`
- Enumeration definition:`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt`
- Parent class implementation:`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt`
