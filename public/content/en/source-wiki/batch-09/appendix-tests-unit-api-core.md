# appendix-tests-unit-api-core (unit tests·api/core)

> Seed:`app/src/test/java/com/ai/assistance/operit/api/`(43 Kotlin files, 234 @Test) + `core/`(29 Kotlin files, 471 @Test), 72 files, 705 @Test @ `dbf71916`

> Unit tests covering chat links and tool engines: llmprovider's endpoint completion, configuration readiness, tool call history matching, thinking mapping, cancellation and usage reporting, media processing; enhance's tool result sorting and markup; library's memory window planning and analysis protocol; core's PromptTurn operation, conversation review, summary prompt words, calculator expression engine, condition condition evaluation, JS runtime bridge, MCP registration, toolpkg Package management.

## Overview

This batch of tests are all run on the JVM (`app/src/test`), does not rely on Android devices.

The framework is JUnit4:`@Test` Annotation matching `assertEquals` assert([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L9)）。

For coroutine code `runBlocking` wrapped into test([`app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt#L18)）。

Use mockito-kotlin where Android Context is required `mock()` forgery ([`app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt#L109)）。

Used for piling global static objects `Mockito.mockStatic(AppLogger::class.java).use {}`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt:175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt#L175)）。

For exception assertion `@Test(expected = IllegalArgumentException::class)`（[`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserTest.kt:313`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserTest.kt#L313)）。

Tests are organized into files according to the module being tested:`api/chat/llmprovider/` 37 files cover each supplier’s adaptation logic;`api/chat/enhance/` 3 file test tool results are presented;`api/chat/library/` 3 files test memory;`core/tools/` Download 7 calculators, 7 condition, 2 javascript, 1 mcp, 4 packTool;`core/chat/` 7 file test dialogue review and PromptTurn operations;`core/config/` 1 document summary prompt word.

The overall style is biased towards "behavior locking": a large number of use cases write the current behavior as assertions (endpoint completion rules, thinking mapping tables, usage reporting semantics), and if the implementation is changed, the test must be changed first.

## A quick look at AI

- **Core symbol list**：EndpointCompleter、ChatConfigReadiness、OpenAiToolCallHistory、ClaudeOrderedToolHistory、StructuredToolCallBridge、ThinkingQualityMappingRegistry、GeminiThinkingConfig、ProviderUsageCancellation、ColdStreamCancellation、LocalGenerationEnd、MediaCapabilityProbe、MediaLinkParser、OrderedToolResults、ToolExecutionManager、ConversationMarkupManager、ChatMemoryWindowPlanner、ChatMemoryRebuildTimeScope、MemoryLibrary、Calculator、ExpressionContext、ExpressionParser、ExpressionNode、JsCalculator、ConditionEvaluator、JsRuntimeToolCall、JsToolPkgRegistration、McpServerRegistration、ToolPkgManager、ToolPkgApiDeclaration、ToolPkgMarketOriginCodec、PromptTurn、AIMessageManager、FunctionalPrompts。
- **main entrance**：`@Test` The method is the entrance, there is no unified setup; each file is self-sufficient.
- **Data flow in one sentence**: Construct input (URL / Provider configuration / conversation history / expression text) → directly call the public method of the object under test, or call the private method through reflection → `assertEquals` / `assertTrue` assert output,`@After` Clean up global state.

## core mechanism

### 1\. Endpoint completion (EndpointCompleter: 7 files, 44 use cases)

`rootUrl_appendsChatCompletions`:Root URL complement `/v1/chat/completions`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L9)）。

`v1Path_appendsChatCompletionsSuffix`: Already `/v1` Only make up `chat/completions` suffix ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L23)）。

`customNonV1Path_isUnchanged`: Non-v1 custom paths remain unchanged ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L37)）。

`trailingHash_disablesCompletion`: end `#` Disable completion (hash bypass) ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L47)）。

`openAiResponsesRoot_appendsResponsesPath`: OpenAI Responses root URL complement `/v1/responses`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L51)）。

`anthropicRoot_appendsMessagesPath`:Anthropic Root URL Supplement `/v1/messages`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:77`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L77)）。

`googleProvider_leavesEndpointUntouched`: The endpoints for Google/Gemini/MNN remain as is ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L108)）。

`queryOnlyRootUrl_stillCompletesFromEmptyPath`: Only the root URL of query, query remains before the completion path ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:158`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L158)）。

The trim behavior is independent of 3 use cases: the outer white space is first removed and then completed ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTrimTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTrimTest.kt#L9)）。

Anthropic path: with `anthropic/` ending complement `messages`, already `messages` unchanged ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterAnthropicPathTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterAnthropicPathTest.kt#L9)）。

Provider specialization: OpenAI generally uses Responses completion, Anthropic generally uses messages completion, and Google returns the hash naked URL with hash ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterProviderSpecificTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterProviderSpecificTest.kt#L9)）。

`completeEndpoint_keepsFullChatPathUntouched`:Already complete `/v1/chat/completions` The path is returned as is; not http(s) `file:///tmp/test` and illegal input with spaces `" invalid "` Same thing ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterDefaultPathTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterDefaultPathTest.kt#L8)). This document contains 4 use cases in total.

Hash bypass refines 3 use cases: Default, Anthropic, and Responses completions, at the end `#` It is only removed and no longer triggers any completion ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterHashControlTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterHashControlTest.kt#L9)）。

`baseUrlWithCustomPort_completesNormally`: With custom port `http://localhost:8080` Normal completion, nested paths `/proxy/v1` It can also be supplemented; there is already a custom path `/custom/chat` remain unchanged ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterOpenAiStyleTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterOpenAiStyleTest.kt#L8)). This document contains 3 use cases in total.

### 2\. Configuration readiness check (ChatConfigReadiness)

`deepSeekWithChineseKey_isRejected`: Chinese API key rejected ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt#L18)）。

`codexWithoutOAuthLogin_isRejected`: Codex without OAuth Login Denied ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt:34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt#L34)）。

`localProviderDoesNotRequireEndpointOrKey`: Local provider (MNN) does not require endpoint and key ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt#L76)）。

`registeredPluginOwnsItsConfigurationRequirements`: The registration plug-in comes with its own configuration requirements ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt#L91)）。

### 3\. tool calls historical matching

OpenAI: The tool results returned out of order are called in pairs according to the tool name ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiToolCallHistoryTest.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiToolCallHistoryTest.kt#L88)）。

OpenAI: Results that are not worthy of the call are ignored and do not preempt other people's call id ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiToolCallHistoryTest.kt:184`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiToolCallHistoryTest.kt#L184)）。

Claude: After the ordered stream is split into save rounds, the tool history remains consistent ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt#L37)）。

Implement private methods using reflection `buildSerializedHistory`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt#L90)）。

StructuredToolCallBridge: The out-of-order results across providers are also paired by tool name ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/StructuredToolCallBridgeHistoryTest.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/StructuredToolCallBridgeHistoryTest.kt#L52)）。

### 4\. thinking configuration mapping

`mapsModelOptionToGeminiLevel`: Model options map to Gemini thinking level ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt#L19)）。

`requestsThoughtSummariesForAnEnabledOption`: Enabled option to request thought summary ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt#L25)）。

Gemini function call component goes `thoughtSignature` line field ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt#L52)）。

`openAiUsesFiveNamedEffortValues`: OpenAI uses 5 named effort values ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMappingTest.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMappingTest.kt#L37)）。

`deepSeekChatRemainsInTheDeepSeekFamilyMapping`: deepseek-chat is retained in the DeepSeek family mapping ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMappingTest.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMappingTest.kt#L55)）。

`opencodeZhipuProviderSegmentUsesGlmEffortConfig`: OpenCode smart spectrum segment is configured using GLM effort ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeThinkingConfigurationTest.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeThinkingConfigurationTest.kt#L17)）。

`enabledOptionsMapToXaiEfforts`: Enabled options map to xAI effort([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProviderReasoningTest.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProviderReasoningTest.kt#L30)）。

`defaultConfigUsesTheOfficialXaiEndpointAndModel`: By default, xAI official endpoint and model are used ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProviderReasoningTest.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/XaiProviderReasoningTest.kt#L11)）。

OpenAI reasoning effort switch: chat model never receives `reasoning_effort`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiChatReasoningEffortTest.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiChatReasoningEffortTest.kt#L97)）。

DataStore migration test `mutablePreferencesOf` Construct Memory Preference Validation ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiChatReasoningEffortTest.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiChatReasoningEffortTest.kt#L72)）。

### 5\. Cancellation and usage reporting

`token tracking cancellation before collection prevents delegate execution`: token tracking is canceled before collection, preventing delegate execution ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ColdStreamCancellationTest.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ColdStreamCancellationTest.kt#L20)）。

`rate limited cancellation before collection prevents delegate execution`:rate limited also prevents delegate execution ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ColdStreamCancellationTest.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ColdStreamCancellationTest.kt#L48)）。

`OpenAI streaming usage callback cancellation propagates unchanged`: The cancellation of the OpenAI streaming usage callback is propagated upward unchanged ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt#L45)）。

`cancel throws without emitting tool result or reporting usage`：`LocalGenerationEnd.end` Throws an exception when canceling and does not forge tool results ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEndTest.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEndTest.kt#L23)）。

`normal stream termination is not treated as manual cancellation`: Normal stream termination is not treated as manual cancellation ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProviderCancellationTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeProviderCancellationTest.kt#L9)）。

### 6\. Media handling

`imageMatch_requiresOnlyFullCode`: Image matching requires complete code, 7k2q and 7K2Q with spaces are passed, code in the sentence and incomplete code are rejected ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt#L9)）。

`videoMatch_requiresFullCode`: Video matching also requires complete code ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt#L18)）。

`audioMatch_acceptsDigitsAndEnglishWords`: Audio matching accepts numbers and English words ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt#L27)）。

MediaLinkParser is split into 8 files: image/media/file/noop/replacement/tag-order sub-test ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserTest.kt#L10)）。

image-ops (4 use cases): Preserve the order of text before and after replacing image links ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserImageOpsTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserImageOpsTest.kt#L10)); multiple picture IDs are extracted in order of appearance ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserImageOpsTest.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserImageOpsTest.kt#L23)）。

`hasImageLinks_ignoresAudioLinks`：`audio` Tags are not misjudged as image links ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserImageOpsTest.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserImageOpsTest.kt#L19)）。

media-ops (4 use cases):`replaceMediaLinks_skipsErrorIds`——id is `error` The media tag replacement results in an empty string ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserMediaOpsTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserMediaOpsTest.kt#L10)）。

`hasMediaLinks_detectsVideoLink`：`video` are counted as media links ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserMediaOpsTest.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserMediaOpsTest.kt#L19)）。

`hasMediaLinks_ignoresImageLink`：`image` Not counted as media link ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserMediaOpsTest.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserMediaOpsTest.kt#L23)）。

file (1 use case):`extractsPdfFilenameAndRemovesFileLink`——Analysis `file` tag's filename and do HTML entity decoding (`report&amp;one.pdf` → `report&one.pdf`), after deleting the label, only double spaces remain in the text before and after ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserFileTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserFileTest.kt#L8)）。

noop (3 use cases): When plain text has no links, extracting image ids, extracting tags, and replacing are all returned as they are ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserNoopTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserNoopTest.kt#L9)）。

Replacement (2 use cases): After the replacement callback, the non-link text before and after is retained as it is; multiple image tags with different IDs are replaced once each, and the order is retained ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserReplacementTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserReplacementTest.kt#L8)）。

`extractImageLinkIds_supportsAttributesInEitherOrder`: Label attributes in any order ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserTagOrderTest.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserTagOrderTest.kt#L7)）。

`DeepSeek keeps history images readable through user image inputs`: DeepSeek historical images are kept readable via user image input ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProviderMediaRoleTest.kt:56`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProviderMediaRoleTest.kt#L56)). The picture pool is isolated with a temporary directory,`@Before` build,`@After` Delete ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProviderMediaRoleTest.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekProviderMediaRoleTest.kt#L38)）。

`plaintext reasoning is preserved and replayed before function calls`: Plaintext reasoning is retained and replayed before function call ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekResponsesPayloadAdapterTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/DeepseekResponsesPayloadAdapterTest.kt#L12)）。

`mapsPdfContentToResponsesInputFile`: PDF content is mapped to input\_file of Responses ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesFileInputTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesFileInputTest.kt#L10)）。

`dropsEmptyVideoUrlInsteadOfEmittingBlankPart`: Empty video URLs are discarded and no blank part is generated ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesVideoInputTest.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesVideoInputTest.kt#L82)）。

`merge keeps one source per url while preserving extra metadata`: Web search sources are deduplicated and merged by URL, and additional metadata is retained ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesWebSearchSourceTest.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesWebSearchSourceTest.kt#L74)）。

`values beyond int range stay exact instead of truncating`: Usage values beyond the int range remain precise and are not truncated ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesPayloadAdapterTest.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIResponsesPayloadAdapterTest.kt#L46)）。

`chat completions content field removes responses protocol markup`: chat protocol removes responses mark ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProviderContentFieldTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProviderContentFieldTest.kt#L12)）。

`parsesOpenCodeCatalogAndExpandsAllowedModes`: Parse the OpenCode model directory and expand the allowed modes ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/CodexModelListParserTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/CodexModelListParserTest.kt#L8)）。

`explicitOpenCodeModelsAreAllowed`: Explicit OpenCode models are allowed ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/CodexModelPolicyTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/CodexModelPolicyTest.kt#L12)）。

### 7\. enhance: tool result sorting and markup

`same-name calls publish in invocation order despite reversed completion`: Calls with the same name are completed in reverse order and are also released in the order of calls ([`app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt#L18)）。

`cancellation does not fabricate a completed result from partial output`: Cancel the fake completed result without partial output ([`app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt:92`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt#L92)）。

`ensureOwnLine_startsToolResultOnItsOwnLineAfterStreamedToolCall`:tool results occupy one line ([`app/src/test/java/com/ai/assistance/operit/api/chat/enhance/ToolExecutionManagerMarkupTest.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/enhance/ToolExecutionManagerMarkupTest.kt#L27)）。

`keeps every tool result while bounding each result independently`: Each tool result is independently limited in length and all are retained ([`app/src/test/java/com/ai/assistance/operit/api/chat/enhance/ConversationMarkupManagerResultLimitTest.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/enhance/ConversationMarkupManagerResultLimitTest.kt#L14)）。

### 8\. library: memory window and analysis protocol

`plan keeps each normal user turn with its assistant response`:Window planning maintains user/assistant pairing ([`app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlannerTest.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlannerTest.kt#L13)）。

`plan keeps a multi-thousand-message chat bounded despite per-turn summaries`: Conversations with 2000+ messages are still bounded ([`app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlannerTest.kt:163`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlannerTest.kt#L163)）。

Time zone written down:`ZoneId.of("Asia/Shanghai")` with `America/New_York`, does not depend on machine time zone ([`app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScopeTest.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScopeTest.kt#L13)）。

`parseAnalysisResult_rejectsLegacyPositionalArrayProtocol`: Reject the old positional array protocol ([`app/src/test/java/com/ai/assistance/operit/api/chat/library/MemoryAnalysisProtocolTest.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/library/MemoryAnalysisProtocolTest.kt#L74)）。

### 9\. calculator expression engine (7 files, 362 use cases)

Expression parsing 96 use cases: full coverage of numbers, operator precedence, parentheses, functions, ternary, and assignment ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserTest.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserTest.kt#L24)）。

`division by zero returns infinity`: Divide by zero and return Infinity([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserEdgeCaseTest.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserEdgeCaseTest.kt#L17)）。

`coerceToNumber returns nan for invalid string`: Illegal string conversion to number results in NaN ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt#L87)）。

`binary division by zero returns infinity`: The node evaluates divided by zero to get Infinity ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeTest.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeTest.kt#L61)）。

The variable table is global state,`@After` tune `clearVariables` clean([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt#L10)）。

`evaluate undefined variable throws`: JsCalculator undefined variable throws exception ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/JsCalculatorTest.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/JsCalculatorTest.kt#L55)）。

`clearVariables resets state`: PI recovers after clearing variables ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/CalculatorTest.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/CalculatorTest.kt#L50)）。

ExpressionNodeEdgeCaseTest (27 use cases):`binary operation with NaN left`——NaN remains NaN when participating in binary operations ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt#L23)）。

`array access with negative index returns NaN`: Array negative index access returns NaN ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt#L72)）。

`function call node with unknown function throws`: Calling an unknown function throws `IllegalArgumentException`（[`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt:102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt#L102)）。

`variable node with PI constant`: VariableNode("PI") evaluates to Math.PI([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt#L89)）。

Template string "prefix42.0" evaluates to NaN when not parsable as a double ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt:77`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionNodeEdgeCaseTest.kt#L77)）。

### 10\. condition condition evaluation (7 files)

`emptyExpression_defaultsToTrue`: Empty expression defaults to true ([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorTest.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorTest.kt#L11)）。

`precedence_andBeforeOr`:and has higher priority than or([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorTest.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorTest.kt#L51)）。

`loneOperator_returnsFalse`: If parsing fails, return false instead of throwing an exception ([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorParseFailureTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorParseFailureTest.kt#L10)）。

`nullIsFalsyInBooleanContext`:null is falsy([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorBooleanLogicTest.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorBooleanLogicTest.kt#L21)）。

collection (4 use cases):`in` The operator supports Kotlin arrays and literal collections; empty collections are falsy; when collections have missing values `in` return false([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorCollectionTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorCollectionTest.kt#L9)）。

comparison (4 use cases): numerical values `<=` / `>` with string `==` / `!=` positive and negative assertions ([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorComparisonTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorComparisonTest.kt#L9)）。

identifier (3 use cases): non-empty string identifier is truthy, empty string is falsy, non-zero value is truthy([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorIdentifierTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorIdentifierTest.kt#L9)）。

literal-truthiness (3 use cases): literal 0 is falsy([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorLiteralTruthinessTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorLiteralTruthinessTest.kt#L9)）。

`nullLiteral_isFalsy`:null literal is falsy([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorLiteralTruthinessTest.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorLiteralTruthinessTest.kt#L17)）。

`nonZeroNumber_isTruthy`:Literal 1 is truthy([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorLiteralTruthinessTest.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorLiteralTruthinessTest.kt#L13)）。

### 11\. JS runtime/MCP/toolpkg

`toolCall dispatches through the generic native bridge`:toolCall distributed via universal native bridge ([`app/src/test/java/com/ai/assistance/operit/core/tools/javascript/JsRuntimeToolCallTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/javascript/JsRuntimeToolCallTest.kt#L9)）。

The JS bundle source code generated by implementing assertions contains `callToolAsync`（[`app/src/test/java/com/ai/assistance/operit/core/tools/javascript/JsRuntimeToolCallTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/javascript/JsRuntimeToolCallTest.kt#L16)）。

`captures valid marketplace origin during registration`: registration period capture marketplace origin ([`app/src/test/java/com/ai/assistance/operit/core/tools/javascript/JsToolPkgRegistrationTest.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/javascript/JsToolPkgRegistrationTest.kt#L11)）。

`connecting a remote runtime does not expose the server to the AI`: The connection to the remote runtime is not exposed to AI ([`app/src/test/java/com/ai/assistance/operit/core/tools/mcp/McpServerRegistrationTest.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/mcp/McpServerRegistrationTest.kt#L37)）。

`registering the server exposes the remote endpoint to the AI`: Expose the remote endpoint to AI after registration ([`app/src/test/java/com/ai/assistance/operit/core/tools/mcp/McpServerRegistrationTest.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/mcp/McpServerRegistrationTest.kt#L47)）。

`repeated registration keeps a single server entry`: Only one server record will be retained for repeated registration ([`app/src/test/java/com/ai/assistance/operit/core/tools/mcp/McpServerRegistrationTest.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/mcp/McpServerRegistrationTest.kt#L60)）。

`execution context cannot be shared by different containers`: Execution context cannot be shared by different containers ([`app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt#L16)). For engine factory `ArrayDeque.removeFirst()` Distribute mock engine ([`app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt#L109)）。

`root hjson wins over every other manifest`:root hjson takes precedence over other manifests ([`app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManifestSelectionTest.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManifestSelectionTest.kt#L32)）。

`blank declared API version is legacy version`: Empty declaration versions are treated as legacy ([`app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgApiDeclarationTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgApiDeclarationTest.kt#L10)）。

`encodes an ascii xor marker without readable author data`:marketplace origin encoded as an xor marker with no readable author data ([`app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMarketOriginCodecTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMarketOriginCodecTest.kt#L10)）。

`buildChatMessageEventPayload contains all required message fields including variant index`: The event payload sent by the message hook to toolpkg contains chatId, sender, content, tokens, displayMode (serialized as `"NORMAL"`), selectedVariantIndex and other fields and assert one by one; the second use case verifies persistence and dispatches it to toolpkg to listen for the materialized variant message content instead of the placeholder original message ([`app/src/test/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgChatMessageHookBridgeTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgChatMessageHookBridgeTest.kt#L12)）。

### 12\. core/chat and core/config

`formatDialogueReviewHeader_usesDefaultHeaderWhenTitleIsBlank`: Empty title uses default review header ([`app/src/test/java/com/ai/assistance/operit/core/chat/AIMessageManagerDialogueReviewTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/AIMessageManagerDialogueReviewTest.kt#L8)）。

PromptTurn has 9 files in total (original 6 + 3 added this time):

`fromRole_preservesToolName`（[`app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnConversionTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnConversionTest.kt#L8)）

`fromRole_mapsAiToAssistant`（[`app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnKindTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnKindTest.kt#L8)）

`mergeAdjacentTurns_mergesAssistantTurns`（[`app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnMergeTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnMergeTest.kt#L18)）

`appendUserTurnIfMissing_doesNothingForBlankMessage`: Empty messages do not add rounds ([`app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnAppendTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnAppendTest.kt#L8)）

`mergeAdjacentTurns_mergesUserTurns`: The contents of adjacent user rounds are spliced into one round with newlines ([`app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnListOpsTest.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnListOpsTest.kt#L20)）

`mergeAdjacentTurns_mergesMetadataMaps`: When merging adjacent rounds, two rounds of metadata dictionaries are merged by key ([`app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnMetadataMergeTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnMetadataMergeTest.kt#L16)）

`buildSummarySystemPrompt_withoutOverridesKeepsLegacyPrompt`: No override to keep legacy summary prompt word ([`app/src/test/java/com/ai/assistance/operit/core/config/FunctionalPromptsSummaryTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/config/FunctionalPromptsSummaryTest.kt#L12)）。

### 13\. services/core message processing

`completeInterruptedMessage_appliesTurnSnapshotAndCompletesPartialContent`: Interrupted streaming message ending test ([`app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt#L10)）。

End with the inputTokens / outputTokens / sentAt and other snapshot fields of TurnCancellationSnapshot ([`app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt#L21)）。

finalContent becomes the final content ([`app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt#L33)）。

After finishing `contentStream` set null([`app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/services/core/MessageProcessingDelegateTest.kt#L39)）。

## key symbols

Main code symbol under test (test file as evidence):

- `EndpointCompleter.completeEndpoint`:Endpoint completion ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L9)）
- `ChatConfigReadiness`: Configuration readiness determination ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ChatConfigReadinessTest.kt#L18)）
- `OpenAiToolCallHistory`: OpenAI tool calls historical pairing ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiToolCallHistoryTest.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAiToolCallHistoryTest.kt#L24)）
- `ClaudeOrderedToolHistory`:Claude ordered tool history ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt#L20)）
- `StructuredToolCallBridge`: Call the pairing bridge across providers ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/StructuredToolCallBridgeHistoryTest.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/StructuredToolCallBridgeHistoryTest.kt#L40)）
- `ThinkingQualityMappingRegistry`:thinking quality mapping ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMappingTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ThinkingQualityMappingTest.kt#L12)）
- `GeminiThinkingConfig`: Gemini thinking configuration ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/GeminiThinkingConfigTest.kt#L19)）
- `ProviderUsageCancellation`: Usage report cancel propagation ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt#L29)）
- `LocalGenerationEnd.end`: Locally generated end semantics ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEndTest.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/LocalGenerationEndTest.kt#L23)）
- `MediaCapabilityProbe.matchesVideo`: Media capability detection ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbeTest.kt#L19)）
- `MediaLinkParser`: Media link parsing ([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParserTest.kt#L10)）
- `OrderedToolResults`:tool results are published in an orderly manner ([`app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/enhance/OrderedToolResultsTest.kt#L18)）
- `ChatMemoryWindowPlanner.plan`: Memory window planning ([`app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlannerTest.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlannerTest.kt#L13)）
- `MemoryLibrary.parseAnalysisResult`: Memory analysis protocol analysis ([`app/src/test/java/com/ai/assistance/operit/api/chat/library/MemoryAnalysisProtocolTest.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/library/MemoryAnalysisProtocolTest.kt#L27)）
- `Calculator`: Expression evaluation entry ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/CalculatorTest.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/CalculatorTest.kt#L50)）
- `ExpressionContext`: Expression variables and function context ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt#L87)）
- `ExpressionParser`:expression parser ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserTest.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionParserTest.kt#L24)）
- `JsCalculator`:JS Calculator Bridge ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/JsCalculatorTest.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/JsCalculatorTest.kt#L55)）
- `ConditionEvaluator.evaluate`: Conditional evaluation ([`app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorTest.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/condition/ConditionEvaluatorTest.kt#L11)）
- `ToolPkgManager`:toolpkg Execution engine management ([`app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManagerTest.kt#L16)）
- `PromptTurn`: Prompt word turn ([`app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnConversionTest.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/chat/hooks/PromptTurnConversionTest.kt#L8)）

## call chain

1. JUnit4 discovery `@Test` Method, constructs input (URL string, Provider configuration, conversation history, expression text).

2. Directly call the public method of the object under test, or call the private method through reflection `buildSerializedHistory`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ClaudeOrderedToolHistoryTest.kt#L90)）。

3. Requires Android environment to be faked with mockito-kotlin `Context`, use `Mockito.mockStatic` piling `AppLogger`（[`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt:175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/ProviderUsageCancellationTest.kt#L175)）。

4. `assertEquals` assert, or `@Test(expected = ...)` declare exception([`app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/EndpointCompleterTest.kt#L9)）。

5. `@After` Clean up the global state: variable table, picture pool, logger ([`app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/core/tools/calculator/ExpressionContextTest.kt#L10)）。

No dependencies between tests: each `@Test` Self-sufficient, no execution order assumptions; full directory scan without `Thread.sleep`, no random numbers, hard-coded time zone, high certainty ([`app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScopeTest.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScopeTest.kt#L13)）。

## Source

- `app/src/test/java/com/ai/assistance/operit/api/chat/llmprovider/`: 37 files - endpoint completion (7 files, 44 use cases), configuration readiness, thinking mapping, cancellation and usage, media links and capabilities, tool call history pairing, model list and strategy, DataStore migration
- `app/src/test/java/com/ai/assistance/operit/api/chat/enhance/`: 3 files - OrderedToolResults, ToolExecutionManager markup, ConversationMarkupManager result length limit
- `app/src/test/java/com/ai/assistance/operit/api/chat/library/`: 3 files - ChatMemoryWindowPlanner, ChatMemoryRebuildTimeScope, MemoryAnalysisProtocol
- `app/src/test/java/com/ai/assistance/operit/core/chat/`: 7 files - AIMessageManager conversation review + PromptTurn operations (append / convert / kind / list-ops / merge / metadata-merge)
- `app/src/test/java/com/ai/assistance/operit/core/config/`: 1 file - FunctionalPrompts summary prompt words
- `app/src/test/java/com/ai/assistance/operit/core/tools/calculator/`: 7 files, 362 use cases - Calculator, ExpressionContext, ExpressionNode, ExpressionParser, JsCalculator
- `app/src/test/java/com/ai/assistance/operit/core/tools/condition/`:7 files - ConditionEvaluator boolean/comparison/set/literal truth/parse failed
- `app/src/test/java/com/ai/assistance/operit/core/tools/javascript/`: 2 files - JsRuntimeToolCall, JsToolPkgRegistration
- `app/src/test/java/com/ai/assistance/operit/core/tools/mcp/`: 1 file - McpServerRegistration
- `app/src/test/java/com/ai/assistance/operit/core/tools/packTool/`: 4 files - ToolPkgManager, ToolPkgApiDeclaration, ToolPkgManifestSelection, ToolPkgMarketOriginCodec
