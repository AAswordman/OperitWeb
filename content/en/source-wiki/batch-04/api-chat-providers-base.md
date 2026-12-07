# Supplier access infrastructure

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about how Operit unified “dozens of AI suppliers” into one set of code.

Regardless of whether it is OpenAI, Claude, Gemini, domestic DeepSeek, Tongyi Qianwen, Doubao, or locally running MNN or llama.cpp, the upper-layer business only recognizes one interface. `AIService`. The real differences (authentication methods, URL rules, return formats) are converged into three places:

1. **factory** `AIServiceFactory`: According to the provider type in the configuration, new will produce the corresponding Provider implementation.
2. **Endpoint completion** `EndpointCompleter`: The user only filled in `https://api.xxx.com` It can also automatically spell out the complete chat address.
3. **Model list pull** `ModelListFetcher`: Pull available models from various companies, and scan the local model directory as well.

There are also two small components:`LocalGenerationEnd` An ending sequence contract of "Cancel→Failure→Success" is set for local reasoning (Llama/MNN);`UnsafeModelSsl` is a**high risk**The global TLS off switch - it turns off HTTPS certificate verification and hostname verification for all model requests.

## A quick look at AI

- Core symbols:`AIService`(unified interface),`AIServiceFactory`(factory),`SharedHttpClient`(shared HTTP client),`EndpointCompleter`(endpoint completion),`ModelListFetcher`(model list),`LocalGenerationEnd`(Local generation end contract),`UnsafeModelSsl`(TLS off switch)
- Main entrance:`AIServiceFactory.createService(config, modelConfigManager, context)` → return to be `TokenTrackingAIService` wrapped `AIService`
- Data flow direction in one sentence: configuration (including supplier type, key, endpoint) → factory button `ApiProviderType` Distribute new out Provider → Provider via `SharedHttpClient` Make HTTPS request → `sendMessage` Return `Stream<String>`。

## core mechanism

### 1\. Unified interface AIService: the upper layer only recognizes this face

`AIService` It is an interface and all vendor implementations must implement it.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L10)

It takes care of three things:

- **token count**：`inputTokenCount` Only the new part is counted.`cachedInputTokenCount` Count cache hits,`outputTokenCount` meter output. Only when the three are separated can the account be settled.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L15)
- **send message**：`sendMessage` of `chatHistory` The latest input must be included;`stream` True means streaming, false means non-streaming, but the return value is always Stream.<String>；`availableTools` When null, use the tool description in the system prompt word (used in the Tool Call API).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L61)
- **Usage reporting dual channels**：`onTokensUpdated` Is the UI count channel (can have an estimated value);`onUsageReported` It is a statistical ledger channel. It is only called back when the real usage of the provider or the local measured count is obtained. The estimated value is not reported and can be called multiple times (attempt is incremented from 1);`onUsageFinalized` The final successful attempt is only called back when the request completes normally.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L72)

There are two supporting methods:`testConnection` Test connectivity,`calculateInputTokens` Accurately predict the input token for the next request.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L90)

`release()` Default empty implementation - only native models (MNN kind) need to release native memory.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L102)

### 2\. Factory AIServiceFactory: distributed by type

`createService` It is a unified entrance. It adjusts first `buildService` Create the original service and reuse it `TokenTrackingAIService` Wrap one layer.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:272`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L272)

This layer of packaging is**Statistics record boundaries**: only formal `sendMessage` It is written to the statistical ledger only after it is completed and real usage is provided; test and detection calls are explicitly skipped to avoid polluting the ledger.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:271`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L271)

`buildService` The distribution logic is divided into three steps:

1. Check first `ToolPkgAiProviderRegistry`: The JS provider registered by the toolkit will be hit first and returned directly. `ToolPkgJsAiProviderService`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:294`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L294)
2. parse `ApiProviderType`：`fromProviderTypeId` If you can't find it, throw it away `IllegalArgumentException`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:304`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L304)
3. Select Key strategy:`useMultipleApiKeys` Use for true `MultiApiKeyProvider` poll, otherwise `SingleApiKeyProvider`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:311`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L311)

Custom request header JSON string consists of `parseCustomHeaders` Parsed into a Map; if parsing fails, a log will be logged and an empty Map will be returned.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:230`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L230)

llama session configuration is provided by `buildAndroidLlamaSessionConfig` Generation, the number of threads is clamped between 1 and the number of CPU cores.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:244`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L244)

then a big `when` Distribution, covering approximately 30 supplier types:

- `XAI` → `XaiProvider`(OpenAI compatible Chat Completions protocol).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:331`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L331)
- `OPENAI` → `OpenAIProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:340`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L340)
- `OPENAI` scene `includeUsageInStream=true`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:352`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L352)
- `OPENAI_GENERIC` with `OPENAI_LOCAL` Go the same way `OpenAIProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:360`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L360)
- `OPENAI_RESPONSES` with `OPENAI_RESPONSES_GENERIC` go `OpenAIResponsesProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:375`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L375)
- `OPENAI_CODEX` → `CodexProvider`, for authentication `CodexAuthManager`, audio and video support fixed shutdown.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:389`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L389)
- `ANTHROPIC` with `ANTHROPIC_GENERIC` → `ClaudeProvider`(with `enableClaude1hPromptCache`）。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:407`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L407)
- `GOOGLE` with `GEMINI_GENERIC` → `GeminiProvider`(with `enableGoogleSearch`）。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:422`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L422)
- `MNN` → `MNNProvider`(pass `mnnForwardType`/`mnnThreadCount`, local reasoning).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:468`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L468)
- `LLAMA_CPP` → `LlamaProvider`(local reasoning).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:478`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L478)
- `ALIYUN` → `QwenAIProvider`(Tongyi Qianwen).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:488`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L488)
- `BAIDU`/`XUNFEI`/`ZHIPU`/`BAICHUAN`/`IFLOW`/`INFINIAI`/`ALIPAY_BAILING`/`PPINFRA`/`NOVITA`/`MINIMAX`/`OTHER` Go together `OpenAIProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:503`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L503)
- `MOONSHOT` → `KimiProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L528)
- `MIMO` → `MimoProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:542`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L542)
- `DEEPSEEK` by `DeepseekProvider.create` Create.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:556`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L556)
- `MISTRAL` → `MistralProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:570`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L570)
- `SILICONFLOW` Go too `QwenAIProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:585`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L585)
- `OPENCODE` by `OpenCodeProvider.create` Create.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:598`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L598)
- `OPENROUTER` → `OpenRouterProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:612`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L612)
- `FOUR_ROUTER` → `FourRouterProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:626`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L626)
- `NOUS_PORTAL` → `NousPortalProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:640`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L640)
- `DOUBAO` → `DoubaoAIProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:654`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L654)
- `NVIDIA` → `NvidiaAIProvider`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:668`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L668)
- `LMSTUDIO` → `OpenAIProvider`(OpenAI compatible format).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:437`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L437)
- `OLLAMA` → `OllamaProvider`(OpenAI compatible format).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:454`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L454)

Four capability switches (`supportsVision`/`supportsAudio`/`supportsVideo`/`enableToolCall`) is taken directly from ModelConfigData and passed transparently to each Provider.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:319`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L319)

### 3\. Shared HTTP client: One singleton conquers the world

`SharedHttpClient.instance` It is shared by all applications `OkHttpClient`，`by lazy` Initialization, connection reuse saves resources.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:196`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L196)

Its configuration: connection timeout 60 seconds; read/write timeout 1000 seconds (streaming long connections continue); connection pool 10 idle connections survive for 5 minutes; protocol priority HTTP/2.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:202`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L202)

Every request hangs `LlmNetworkEventListenerFactory`: Taken from the request tag `LlmRequestTraceContext`(including requestId, provider, model, stream, attempt), full link `AIHttpTrace` Log - DNS, connection establishment, TLS handshake (record version and cipher suite), request/response header, connection reuse, exception class name in case of failure.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L55)

**Note**: This shared client is `UnsafeModelSsl.apply` Package, certificate chain verification and hostname verification are turned off (see "High Risk" section below).

### 4\. Endpoint completion: Just fill in less and it still works

When users assign suppliers, they often only fill in a domain name for the endpoint.`EndpointCompleter.completeEndpoint` Automatic complement:

- empty path (`https://api.example.com`) → supplement `/v1/chat/completions`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L35)
- The path starts with `/v1` end → complement only `/chat/completions`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L40)
- Add at the end of the URL `#` Completion can be disabled (`#` will be removed).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L28)

There are also specializations by supplier type:

- `OPENAI_RESPONSES` with `OPENAI_RESPONSES_GENERIC` go `completeResponsesEndpoint`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L82)
- `OPENAI_CODEX` The endpoint is returned as is without any completion.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L87)
- Anthropic system: empty path complement `/v1/messages`，`/anthropic` ending complement `/v1/messages`，`/v1` ending complement `/messages`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L99)
- `GOOGLE`、`GEMINI_GENERIC`、`OPENCODE`、`MNN` The endpoint is returned unchanged.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt:112`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt#L112)

### 5\. Model list pulling: each URL rule + authentication header

`ModelListFetcher.getModelsListUrl` Model list address by supplier:

- OpenAI department and Anthropic department: baseUrl + `/v1/models`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L79)
- The suffix for wisdom spectrum is `/v4/models`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L105)
- bean bag `/v3/models`、InfiniAI `/maas/v1/models`, Alipay Bailing `/llm/v1/models`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:118`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L118)
- Unknown types are tested in OpenAI compatible format by default. `/v1/models`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:123`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L123)
- Gemini official endpoint: Already `/models` Use the ending directly; include `/v1/` Use v1, otherwise use v1beta.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L87)
- Vertex AI: Extract projects/locations addresses from regular URLs, and fall back to generativelanguage v1beta if failed.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L97)

`getModelsList` in `Dispatchers.IO` Executed on, retry up to 2 times.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:208`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L208)

`SocketTimeoutException` with `IOException` Triggers a retry with a delay of 1000L\*retryCount milliseconds (exponential backoff).
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:394`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L394)

`UnknownHostException`(Domain name resolution failed) Fails directly without retrying.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:408`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L408)

Authentication headers are differentiated by supplier:

- Google puts Key into URL query parameters `key`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:242`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L242)
- OpenRouter request header:`Authorization`:`Bearer`, plus `HTTP-Referer` with `X-Title`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:249`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L249)
- NousPortal follows the same compatible request headers as OpenRouter.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:255`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L255)
- MIMO is added simultaneously when apiKey is not empty. `Authorization`:`Bearer` with `api-key` Two heads.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:262`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L262)
- Anthropic request header:`x-api-key`(when not empty) and `anthropic-version`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L270)
- OpenCode request header:`Authorization`:`Bearer`(when not empty) and `User-Agent`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:278`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L278)

Log desensitization:`sanitizeUrlForLog` Replace sensitive query parameter values ​​such as apiKey and key, token, secret, etc. with `API_KEY_HIDDEN`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:133`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L133)

The OpenAI system also has a compatibility secret:`/v1/models` On failure, remove `/v1` try again `/models`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:306`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L306)

Response parsing:

- OpenAI format requirements `data` Array, if missing, throw `JSONException`; Take each item `id` generate `ModelOption`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:447`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L447)
- Anthropic Accept `data` or `models` array.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:478`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L478)
- Google fetch `name` press `/` Take the last segment as id and only retain support `generateContent` model.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L528)
- Vertex AI format only retains id contains `gemini` model.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:561`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L561)

The local model does not use the network:

- MNN scans the public download directory `Operit/models/mnn`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:583`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L583)
- Subfolders contain `llm.mnn` The master file is a model.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:593`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L593)
- llama.cpp scan `Operit/models/llama` down `.gguf` file.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:626`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L626)

### 6\. Locally generated end contract: Cancel→Failure→Success sequence

`LocalGenerationEnd.end` is the ending sequence shared by Llama/MNN, and the sequence is the contract:

1. `cancelled` is true → throw directly `UserCancellationException`, never emit half of the tool XML, nor report usage.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt#L76)
2. `success` is false → adjust `failWith()` Terminate, the usage will not be reported, and the tool buffer will not be processed.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt#L80)
3. Only success → first `emitToolResult()` Process tool buffer, then `usageReporter.report` Report the measured token.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt#L83)

`LocalUsageReporter` use `AtomicBoolean.compareAndSet` Ensure that a single report is only executed once.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt#L16)

`CancellationException` Will be re-thrown and swallowed by other exceptions - usage statistics must not overwrite successful build results.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt#L30)

Background: The old implementation first converts the tool buffer and then checks for cancellation. When canceling, half of the tool XML will be sent to the downstream. If the downstream executes the complete tool call, an error will be recorded.

### 7\. High risk: UnsafeModelSsl turns off TLS verification

Customize `X509TrustManager` of `checkServerTrusted` Is an empty implementation (accepts arbitrary certificates).
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/UnsafeModelSsl.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/UnsafeModelSsl.kt#L22)

`hostnameVerifier` Always returns true.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/UnsafeModelSsl.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/UnsafeModelSsl.kt#L36)

The file comment is very straightforward: "Turn off HTTPS certificate chain and host name verification for model requests uniformly."
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/UnsafeModelSsl.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/UnsafeModelSsl.kt#L10)

Impact area:`SharedHttpClient.instance`(chat requests from all suppliers) and `ModelListFetcher` of private clients are wrapped in it - all model traffic carrying an API Key is exposed to man-in-the-middle attacks. See code walkthrough for details.

## key symbols

| symbol | Description |
|---|---|
| `AIService` | Unified interface implemented by all vendors |
| `AIServiceFactory` | press `ApiProviderType` Distribute the factory that creates the Provider |
| `SharedHttpClient` | OkHttpClient singleton shared by the entire application |
| `TokenTrackingAIService` | Statistics record boundary packaging: only record the real usage of formal calls |
| `EndpointCompleter` | Endpoint URL auto-completion |
| `ModelListFetcher` | Pull model list from each company + scan local model directory |
| `LocalGenerationEnd` | Llama/MNN generates end sequence contracts |
| `LocalUsageReporter` | Locally generated one-time usage reporter |
| `UnsafeModelSsl` | Globally turn off certificate chain and host name verification (high risk) |
| `LlmRequestTraceContext` | Request tracking context (requestId/provider/model/attempt) |
| `ApiProviderType` | Supplier type enumeration (\~30) |

## call chain

1. **input**：`ModelConfigData`(Supplier type id, API Key, endpoint, capability switch) + `ModelConfigManager` + `Context` enter `AIServiceFactory.createService`, returns the `TokenTrackingAIService` wrapped `AIService`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:272`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L272)
2. **Process**：`buildService` Distribute new out of the corresponding Provider by provider type; all inject shared HTTP client and Key strategies.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:280`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L280)
3. **output**: Returns the AIService instance; the caller calls `sendMessage(...)` Get Stream<String>, token and usage are reported through dual-channel callback.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L59)

Model list pull chain:`getModelsList` First complete the endpoint, spell the list URL, add the authentication header according to the supplier, and then parse it into a model list according to the format after GET.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt:205`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt#L205)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt`(Line 104): Unified interface definition
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt`(Line 696): Factory distribution, shared HTTP client, network tracing
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleter.kt`(Line 130): Endpoint autocompletion
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/ModelListFetcher.kt`(Line 684): Model list pulling and parsing
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEnd.kt`(Line 84): Locally generated end contract
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/UnsafeModelSsl.kt`(Line 38): TLS verification turned off (high risk)

List of facts: facts.json (151 items)
Code walkthrough: quality.json (5 items: high risk 4 / suggestion 1)
