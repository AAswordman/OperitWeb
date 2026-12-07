# Cloud Chat API access (overview)

> v3 remastered version. This page is an overview of the cloud access chapter: it only talks about "what the configuration looks like, which suppliers are there, and how the configuration is used when requests are sent to the cloud." The protocol details, thinking mapping, current limiting retries, etc. of each supplier can be found in the detailed pages of this chapter.

## Overview

- The configuration hub is `ModelConfigData`：`@Serializable` A complete model configuration data class, including API settings and model parameters.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L95)
- The identity part of a configuration:`apiKey`、`apiEndpoint`、`modelName` The default is an empty string.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L100)
- `apiProviderType` Declare which supplier this configuration should go to, default `DEEPSEEK`；`apiProviderTypeId` Default is `apiProviderType.name`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L103)
- Human saying: You can put one `ModelConfigData` Understood as "a complete file of a large model account" - even which cloud (`apiProviderType`), what key to use (`apiKey`), which address to go to (`apiEndpoint`), what model to adjust (`modelName`), as well as sampling parameters, context strategies, and vendor-specific switches, are all recorded in this configuration. Multiple configurations can be stored in the App, corresponding to multiple supplier accounts.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L100)
- `FunctionType` The enumeration represents different function types and is used to specify the AI configuration used by different functions.[`app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt#L4)
- Human words:`FunctionType` Answer "Which configuration should be used for this AI capability?" - Functions such as regular dialogue, dialogue summary, memory processing, and translation can each be bound to different model configurations instead of sharing one for the entire App.[`app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt#L4)

## A quick look at AI

- `ModelConfigData` — A complete profile of a model configuration (vendor identity + sampling parameters + context/summary + vendor-specific switches).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L95)
- `ApiProviderType` — 38-value provider type enumeration (cloud/aggregation transit/on-prem side).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L6)
- `FunctionType` — 11 function types, which determine which AI configuration is used for each function.[`app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt#L4)
- `ModelConfigSummary` — Simplified configuration for list display.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L206)
- `AIService` — Unified supplier access abstract interface.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L12)
- `createService` — General entrance to assembly: Read `ModelConfigData`（`config`) → Select Provider → Return to unified `AIService`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:269`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L269)
- Data flow in one sentence: the user saves one `ModelConfigData` → `createService`（`config`) assembly → return unified `AIService` Make a call.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:269`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L269)

## core mechanism

### Provider type (ApiProviderType)

- `ApiProviderType` Yes `@Serializable` Enumeration with 38 values in total.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L6)
- OpenAI Department:`OPENAI`、`OPENAI_RESPONSES`、`OPENAI_CODEX`, and another `OPENAI_RESPONSES_GENERIC` / `OPENAI_GENERIC` Two custom endpoint variants.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L10)
- Anthropic / Google：`ANTHROPIC`、`ANTHROPIC_GENERIC`、`GOOGLE`、`GEMINI_GENERIC`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L15)
- Domestic model:`BAIDU`、`ALIYUN`、`XUNFEI`、`ZHIPU`、`BAICHUAN`、`MOONSHOT`、`MIMO`、`DEEPSEEK`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L21)
- `DOUBAO`(bean bag),`NVIDIA`（API Catalog / NIM）。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L35)
- Aggregation and transfer:`SILICONFLOW`、`IFLOW`、`OPENROUTER`、`OPENCODE`、`FOUR_ROUTER`、`NOUS_PORTAL`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L29)
- More aggregations:`INFINIAI`(Wuwen Xinqiong),`ALIPAY_BAILING`(Alipay Bailing large model).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L33)
- Cloud vendors and the bottom line:`PPINFRA`(Pai Ouyun),`NOVITA`、`MINIMAX`, and `OTHER`(other providers, custom endpoints).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L43)
- Local and client side:`LMSTUDIO`、`OLLAMA`(OpenAI compatible),`OPENAI_LOCAL`、`MNN`、`LLAMA_CPP`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L39)
- `fromProviderTypeId` Trim the input first and return null for an empty string. Otherwise, match the enumeration value by name ignoring case.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L48)

### FunctionType

- `CHAT` regular conversation,`SUMMARY` Conversation summary,`TITLE_GENERATION` AI summary title,`MEMORY` memory processing,`UI_CONTROLLER` UI automation control.[`app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt#L6)
- `TRANSLATION` translation function,`GREP` Contextual retrieval/code search planning,`ROLE_RESPONSE_PLANNER` Role answer sequence planning,`IMAGE_RECOGNITION` image recognition,`AUDIO_RECOGNITION` audio recognition,`VIDEO_RECOGNITION` Video recognition.[`app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt#L12)

### Configuration dimension: connection and key

- Multi-Key mode:`useMultipleApiKeys` Default false;`apiKeyPool` Yes `List<ApiKeyInfo>` Key pool of type;`currentKeyIndex` Default 0;`keyRotationMode` Default `"ROUND_ROBIN"`, the value is `ROUND_ROBIN` / `RANDOM`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L108)
- Human saying: A configuration can bring a pool of keys (`apiKeyPool`), the rotation strategy is given by `keyRotationMode` This string field determines: poll(`ROUND_ROBIN`) or random (`RANDOM`）。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L108)
- `hasCustomParameters` Default false, whether the tag contains custom parameters.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L113)

### Configuration dimension: sampling parameters

- Each of the 7 sampling parameters is equipped with an enabled switch:`maxTokensEnabled`、`temperatureEnabled`、`topPEnabled`、`topKEnabled`、`presencePenaltyEnabled`、`frequencyPenaltyEnabled`、`repetitionPenaltyEnabled`, the default values are all false.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L119)
- Parameter value default value:`maxTokens` 4096、`temperature` 1.0f、`topP` 1.0f、`topK` 0、`presencePenalty` 0.0f、`frequencyPenalty` 0.0f、`repetitionPenalty` 1.0f。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:128`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L128)
- In human words: switches and values ​​are stored separately - the advanced parameters on the interface take effect only when the user opens them one by one, and the values ​​themselves are saved as default values. "Untouched" and "Explicitly set as default" can be distinguished.
- `customParameters` Is a custom parameter JSON string, default `"[]"`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:134`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L134)
- `customHeaders` Is a custom request header JSON string, default `"{}"`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:143`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L143)

### Configuration dimension: thinking

- `thinkingConfigurations` Is the thinking rule for the current model configuration, the default `"[]"`;The built-in adaptation rules are given by `data.collects` Centrally maintained, written upon configuration creation or vendor switch.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L137)
- `thinkingOptionId` Is the currently selected thinking gear, and the default is an empty string.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:140`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L140)
- Human words: The "thinking/reasoning" parameters of each model have different names, and the App uses one set. `thinkingConfigurations` JSON stores the adaptation rules (which supplier writes the thinking intensity into which request field),`thinkingOptionId` Remember which gear the user selected. See detailed pages for cross-vendor mapping details.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L137)

### Configuration Dimensions: Context and Summary

- `contextLength` Default 64.0f (`DEFAULT_CONTEXT_LENGTH`），`maxContextLength` Default 200.0f,`enableMaxContextMode` Default false,`summaryTokenThreshold` Default 0.70f.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:147`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L147)
- `enableSummary` with `enableSummaryByMessageCount` Default true,`summaryMessageCountThreshold` Default 16 messages.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:151`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L151)
- Human language: What to do when the context is used up is determined by this set of fields - the default context length is 64, and when the token ratio reaches 0.70 or 16 messages are accumulated, automatic summary will be triggered, and the old conversation will be compressed and the conversation will continue.
- `summaryCustomRules` Default is empty string,`summarySectionOverrides` The default is an empty list,`enableSummaryDialogueReview` Default true.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:157`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L157)
- To summarize the segmented structure:`SummarySectionConfig` Contains `id`、`enabled`(default true),`title`、`instruction`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L73)
- `SummarySectionOverride` is a serializable overlay configuration,`enabled`、`title`、`instruction` All are available.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L81)
- `ConversationSummaryConfig` Contains `globalRules`、`sectionOverrides`、`dialogueReviewEnabled`(default true),`dialogueReviewTitle`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L88)

### Configuration dimension: client-side engine parameters

- MNN：`mnnForwardType` Default 0 (forward calculation type, CPU/GPU, etc.),`mnnThreadCount` Default 4; MNN model path based on `modelName` Automatically built and not stored separately.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:163`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L163)
- llama.cpp：`llamaThreadCount` 4、`llamaContextSize` 2048（n_ctx）、`llamaBatchSize` with `llamaUBatchSize` 512、`llamaGpuLayers` 0。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:169`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L169)
- `llamaUseMmap` Default false (off by default on Android to reduce mmap compatibility issues),`llamaFlashAttention` Defaults to false (off by default on Android, closer to PocketPal safe values).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:172`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L172)
- `llamaKvUnified` The default is true (the unified KV cache is enabled by default for single concurrent chat),`llamaOffloadKqv` Default false (only meaningful when GPU layer is enabled).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:174`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L174)

### Configuration Dimensions: Multimodal vs. Vendor-Specific Switches

- Multimodality:`enableDirectImageProcessing`、`enableDirectAudioProcessing`、`enableDirectVideoProcessing` Defaults to all false.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:180`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L180)
- `enableGoogleSearch`(Google Search Grounding, Gemini only),`enableDeepSeekWebSearch`(DeepSeek Responses server-side search),`enableCodexWebSearch`(Server-side network search under Codex authentication login), the default is all false.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:188`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L188)
- `enableClaude1hPromptCache` Default false: Whether to enable 1 hour prompt cache TTL, only supported by Claude.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:194`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L194)
- `enableToolCall` Default true: Enables the Tool Call interface to call tools (using model native tool calls instead of XML format).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:197`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L197)
- Human words: The same configuration needs to serve 38 types of suppliers, and the unique capabilities of each can only be made into independent switches that take effect according to the supplier - Gemini's search base, Claude's 1-hour cache, and DeepSeek/Codex's server-side search do not interfere with each other.

### Configuration dimension: current limiting

- `requestLimitPerMinute` The default is 0, which means the maximum number of requests per minute is unlimited;`maxConcurrentRequests` The default is 0, which means there is no limit to the maximum number of concurrent requests.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:200`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L200)

### List display and multiple models

- `ModelConfigSummary` It is a simplified version of the model configuration data class, used for list display, including `id`、`name`、`modelName`、`apiEndpoint`、`apiProviderType`。[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:210`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L210)
- `modelIndex` Default 0: when `modelName` When containing multiple models (separated by commas), select which model (starting from 0).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:215`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L215)
- `getModelByIndex`：`modelName` If it is empty, an empty string is returned; comma-separated trims are retrieved by index, and fall back to the first model when out of bounds.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L219)
- `getModelList`: Split the comma-separated model name string into a list, trim and filter out empty items; an empty string returns an empty list.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:226`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L226)
- `getValidModelIndex`: If the index is legal, it will be returned as is, and if it is out of bounds, it will return 0 (the first model).[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:238`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L238)
- Human language: a configured `modelName` You can write multiple models (separated by commas),`modelIndex` Decide which one to use, and switch models without creating a new configuration.[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:215`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L215)

## key symbols

| symbol | One sentence responsibility | Quote |
|---|---|---|
| `ModelConfigData` | A complete file of model configurations | [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L95) |
| `ApiProviderType` | 38-value supplier type enumeration | [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L6) |
| `ModelConfigDefaults` | Default value constants for context/summary/tool calls | [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L60) |
| `FunctionType` | 11 function types, specifying the AI configuration for each function | [`app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt#L4) |
| `ModelConfigSummary` | Simplified configuration for list display | [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L206) |
| `AIService` | Unified supplier access abstract interface | [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L12) |
| `createService` | Supplier assembly main entrance | [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:269`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L269) |

## Call chain: how configuration becomes a request to the cloud

Input → Process → Output three sections:

**input**: The user saves a model configuration (supplier identity + key + sampling parameters + context/summarization strategy) in the settings.

**Process**(Assembly):

1. The assembly entry is `createService`, receive `ModelConfigData`（`config`) and return `AIService`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:269`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L269)
2. The assembly entrance packages the built service into `TokenTrackingAIService`（`delegate` for original service,`configId` take `config.id`）。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:275`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L275)
3. By note: Formal `sendMessage` The statistical ledger is written only after the call is completed and real usage is provided. Test and probe calls explicitly skip recording.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L261)
4. `buildService` Check first `ToolPkgAiProviderRegistry`, return directly if hit `ToolPkgJsAiProviderService`;otherwise read `config.apiProviderTypeId` Do trim conversion.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:286`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L286)
5. Convert away `ApiProviderType.fromProviderTypeId`(trim + ignore case matching), throw if not found `IllegalArgumentException`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:297`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L297)
6. Multiple Key selection:`config.useMultipleApiKeys` Use for true `MultiApiKeyProvider`(Key pool polling), otherwise use `SingleApiKeyProvider`(Single Key).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:303`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L303)
7. Read from configuration `enableDirectImageProcessing`、`enableDirectAudioProcessing`、`enableDirectVideoProcessing`、`enableToolCall` Passed in as the capability switch of each Provider.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:312`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L312)
8. `when`（`providerType`) maps types to specific Provider implementations,`ApiProviderType.XAI` Follow the OpenAI compatible Chat Completions protocol.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:320`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L320)
9. Some suppliers converge to the same branch:`BAIDU`、`XUNFEI`、`ZHIPU`、`BAICHUAN`、`IFLOW`、`INFINIAI`、`ALIPAY_BAILING`、`PPINFRA`、`NOVITA` Share a when branch.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:513`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L513)

**output**: The caller gets the unified service interface and calls `sendMessage`（`chatHistory` Must have included this latest input, plus `modelParameters`、`enableThinking` parameters) are sent to the cloud; each Provider internally translates the configuration into its own protocol.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L62)

- This interface also exposes `inputTokenCount`、`cachedInputTokenCount`、`outputTokenCount` Three token counts and `providerModel` Supplier identification.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L18)
- `getModelsList` Used to pull the model list of suppliers.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt#L37)

## Map of this chapter (fine page index)

Cross-vendor mechanism page:

- [Supplier access infrastructure](/#/v1/guide/wiki/batch-04/api-chat-providers-base): AIService interface contract, factory assembly, endpoint completion, model list pulling
- [thinking configuration mechanism](/#/v1/guide/wiki/batch-04/api-chat-thinking): Thinking about gear rule matching and cross-vendor request body writing
- [Unified parameter model and custom parameters](/#/v1/guide/wiki/batch-04/api-chat-params): Configuration readiness check and connection test
- [Error/limit/retry](/#/v1/guide/wiki/batch-04/api-chat-errors): Status code encapsulation, sliding window current limiting, retry and concurrency control
- [Tool calling and streaming protocols](/#/v1/guide/wiki/batch-04/api-chat-tools-stream): Structured tool call bridging, SSE/chunked streaming
- [Token statistics and usage reporting](/#/v1/guide/wiki/batch-04/api-chat-tokens): Usage extraction and statistical ledger
- [Multimodal media linking and capability detection](/#/v1/guide/wiki/batch-04/api-chat-media): Media link structure analysis, supplier multi-modal capability detection
- [Key pool polling (ApiKeyProvider)](/#/v1/guide/wiki/batch-04/api-chat-keypool)：Multiple Key pool data structure, polling strategy, availability detection

Supplier page (mainstream):

- [OpenAI Supplier](/#/v1/guide/wiki/batch-04/api-chat-openai)、[OpenAI Responses Supplier](/#/v1/guide/wiki/batch-04/api-chat-openai-responses)、[Codex Supplier](/#/v1/guide/wiki/batch-04/api-chat-codex)
- [Gemini Suppliers](/#/v1/guide/wiki/batch-04/api-chat-gemini)、[Claude Suppliers](/#/v1/guide/wiki/batch-04/api-chat-claude)、[DeepSeek Supplier](/#/v1/guide/wiki/batch-04/api-chat-deepseek)
- [xAI Supplier](/#/v1/guide/wiki/batch-04/api-chat-xai)、[Mistral Suppliers](/#/v1/guide/wiki/batch-04/api-chat-mistral)、[NVIDIA AI Supplier](/#/v1/guide/wiki/batch-04/api-chat-nvidia)

Supplier page (domestic):

- [Kimi Suppliers](/#/v1/guide/wiki/batch-04/api-chat-kimi)、[Tongyi Qianwen Supplier](/#/v1/guide/wiki/batch-04/api-chat-qwen)、[bean bag supplier](/#/v1/guide/wiki/batch-04/api-chat-doubao)、[Xiaomi Mimo Supplier](/#/v1/guide/wiki/batch-04/api-chat-mimo)

Supplier Page (Aggregation/Transit and Local):

- [OpenRouter Supplier](/#/v1/guide/wiki/batch-04/api-chat-openrouter)、[FourRouter Supplier](/#/v1/guide/wiki/batch-04/api-chat-fourrouter)、[NousPortal Suppliers](/#/v1/guide/wiki/batch-04/api-chat-nousportal)、[OpenCode Supplier](/#/v1/guide/wiki/batch-04/api-chat-opencode)
- [Ollama Suppliers](/#/v1/guide/wiki/batch-04/api-chat-ollama)、[MNN end-side supplier (maintenance has stopped)](/#/v1/guide/wiki/batch-04/api-chat-mnn)、[Llama end-side supplier (maintenance has stopped)](/#/v1/guide/wiki/batch-04/api-chat-llama)

Dialogue arrangement and memory:

- [Conversation orchestration runtime](/#/v1/guide/wiki/batch-04/api-chat-runtime)、[Conversation Enhancement Pipeline](/#/v1/guide/wiki/batch-04/api-chat-enhance)、[Conversation memory and context summarization](/#/v1/guide/wiki/batch-04/api-chat-memory)

## Related items

- [Supplier access infrastructure](/#/v1/guide/wiki/batch-04/api-chat-providers-base): Fine-grained expansion of the assembly logic in the "call chain" of this page.
- [thinking configuration mechanism](/#/v1/guide/wiki/batch-04/api-chat-thinking): thinkingConfigurations / thinkingOptionId How to write the request body of each supplier.
- [Key pool polling (ApiKeyProvider)](/#/v1/guide/wiki/batch-04/api-chat-keypool):Runtime implementation of useMultipleApiKeys/apiKeyPool/keyRotationMode.
- [Error/limit/retry](/#/v1/guide/wiki/batch-04/api-chat-errors):Runtime implementation of requestLimitPerMinute/maxConcurrentRequests.
- [Tool registration and execution framework](/#/v1/guide/wiki/batch-02/core-tools-registry):enableToolCall After opening, the execution side of the model's native tool call.

## Source

- `app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIService.kt`(Read-only structure: unified abstract interface, not registered as a seed)
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt`(Read only structure: assembly logic, not registered as seed)
