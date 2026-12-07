## Overview

OpenCode Provider is Operit's adaptation layer into the OpenCode Zen/Go gateway model. It does not implement any model protocol itself: after getting the configuration, it first determines the protocol (OpenAI chat, OpenAI Responses, Anthropic, Gemini) according to the model name prefix, and then delegates the request to Operit's existing corresponding supplier to actually send it.

Why it is designed this way: OpenCode gateway aggregates dozens of models, but there are only four protocols. Rather than writing a set of implementations for each model, it is better to do a "protocol routing" and reuse the four protocol links that Operit has verified. The new model only needs to add a row to the prefix table.

## A quick look at AI

- `OpenCodeProvider` — Facade: do protocol routing + thinking parameter assembly, put everything `AIService` The interface is delegated to an internal protocol provider.
- `OpenCodeRouting` —Pure routing logic:`protocolFor` Determination protocol, including endpoint splicing and Go gateway identification.
- `OpenCodeChatProvider` — OpenAI compatible chat routing (default default).
- `OpenCodeResponsesProvider` — OpenAI Responses routing.
- `OpenCodeClaudeProvider` — Anthropic compatible routing.
- `OpenCodeGeminiProvider` — Google compatible routing, self-built request URL and authentication header.
- Main entrance:`create(config, …)`（`companion object` factory method).
- The data flow direction is in one sentence: model configuration → prefix determination protocol → spell out the protocol endpoint and request header → entrust it to the corresponding protocol provider for sending.

## core mechanism

### 1\. Protocol routing: The model name prefix determines which protocol to follow.

`create` First remove the model name in the configuration `opencode/` or `opencode-go/` prefix.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L99)

then `OpenCodeRouting.protocolFor` Make a judgment: Convert the model name to lowercase and take the last one `/` The following substrings are matched by prefix.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:140`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L140)

- `gemini-` Beginning → `GEMINI_GENERIC`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:146`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L146)
- `claude-`、`qwen3.` Beginning → `ANTHROPIC_GENERIC`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:147`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L147)
- on the Go endpoint `minimax-`, or on a non-Go endpoint `minimax-` and `-free` end → `ANTHROPIC_GENERIC`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L150)
- `gpt-`、`grok-`、`muse-spark-` Beginning → `OPENAI_RESPONSES_GENERIC`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:152`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L152)
- For non-Go endpoints `minimax-`(not free)→ `OPENAI_GENERIC`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L156)
- `deepseek-`、`kimi-`、`glm-` Wait about 17 compatible prefixes → `OPENAI_GENERIC`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:157`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L157)
- If there is no match, throw it directly `IllegalArgumentException`, prompting an unsupported model protocol.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:173`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L173)

### 2\. Endpoint splicing: the same gateway cuts out different paths according to the protocol

`endpointFor` After the gateway base, spell the path according to the protocol: Responses `/responses`, Anthropic Go `/messages`, Gemini goes `/models/$modelName`, the rest go `/chat/completions`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:178`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L178)

`normalizedBase` Responsible for organizing the endpoints filled in by users into a unified form: remove the trailing slash, no `/v1` Just add it at the end.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:193`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L193)

### 3\. Request header: identifies the client, Go gateway has one more session header

All routing requests come with `User-Agent: Operit/<版本号>`, letting the gateway recognize that this is an Operit client.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L105)

In the case of a Go endpoint (address ending with `/zen/go` or `/zen/go/v1` end), plus `x-opencode-session: operit-<配置id>`, used to stabilize prompt-cache routing.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L106)

### 4\. Thinking parameter assembly: only really opened in Responses protocol

`sendMessage` Adjust first `ThinkingConfigurationApplier.modelParameters`, calculate the mapping relationship and the parameters to be added according to the OpenCode thinking configuration.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L60)

Whether thinking is actually enabled `enableThinking || thinkingMapping.reasoningRequired`: If enabled by the user, or if the model requires inference, it will be counted as enabled.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L69)

But when passed to lower-level suppliers,`enableThinking` Only if the agreement is `OPENAI_RESPONSES_GENERIC` It is true only when it is calculated; other protocols will not be passed down even if they are calculated and require thinking.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L74)

### 5\. Chat routing: forced return of reasoning\_content

OpenCode's OpenAI Chat routing has a rigid requirement: historical assistant messages `<think>` The content must be broken down as it is `reasoning_content` The field is returned, otherwise a 400 error will be reported directly in the next round after the tool is called.

So `OpenCodeChatProvider.createRequestBody` force `preserveThinkInHistory = true`, let the parent class retain the think content in the history first.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:257`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L257)

then `customizeFinalRequestObject` Do post-processing after messages are assembled: just select `role=assistant` news, put `<think>` Take it out and write it in `reasoning_content`, the cleaned text is written back `content`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L261)

Note two points:`reasoning_content` Even if it is empty, it will still be written (the upstream believes that "writing empty" and "not writing" are two different things); the multi-modal JSONArray content will be skipped directly without touching it.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:285`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L285)

### 6\. Responses routing: peel off the reasoning meta round without turning on thinking

`OpenCodeResponsesProvider` Set `useResponsesApi = true`, adopt the Responses protocol.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:319`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L319)

When thinking is not enabled, use it first `ChatUtils.stripOpenAiResponsesReasoningMetaTurns` Peel off the reasoning meta-rounds in history and send them out; if you open them, send them out as they are.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:321`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L321)

### 7\. Claude routing: only three named parameters are allowed

`OpenCodeClaudeProvider` inheritance `ClaudeProvider`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:347`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L347)

`thinkingConfigurations` Fixed `"[]"`, without using the thinking configuration system of the parent class.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:362`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L362)

`addParameters` Only release enabled ones whose name is `thinking` / `budget_tokens` / `output_config` Parameters, other parameters will not be written into the request.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:364`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L364)

### 8\. Gemini routing: self-built URL and authentication header

`OpenCodeGeminiProvider` inheritance `GeminiProvider`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:398`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L398)

`thinkingConfigurations` Also fixed `"[]"`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:413`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L413)

It spells the request URL itself:`apiBase + /models/<模型名>:<方法>`, for streaming `streamGenerateContent` add `?alt=sse`, non-streaming use `generateContent`。
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:421`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L421)

API key go `x-goog-api-key` Request headers, plus custom headers assembled during the routing stage.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:429`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L429)

### 9\. Facade delegation: identity transparent transmission and model list

`OpenCodeProvider` Using Kotlin delegates (`AIService by delegate`) Transfer all interfaces to the internal protocol provider and only do routing and parameter assembly.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L23)

`providerModel` Directly and transparently transmit the value of the delegate so that the shared response processing logic can identify Responses / Gemini streams.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L33)

`getModelsList` go `ModelListFetcher`, press `OPENCODE` Type pull uses the original endpoint before routing.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L35)

Related pages: \[\[api-chat\|Cloud Chat API access (overview)\]\].

## key symbols

| symbol | Responsibilities |
|---|---|
| `OpenCodeProvider` | Facade: routing + thinking assembly, delegated to protocol providers |
| `OpenCodeProvider.create` | Factory entrance: remove prefix → determine protocol → spell endpoint/request header → select supplier |
| `OpenCodeRouting` | Routing logic container (object) |
| `OpenCodeRouting.protocolFor` | Model name prefix → protocol type determination |
| `OpenCodeRouting.endpointFor` | gateway base + protocol → full request endpoint |
| `OpenCodeRouting.isGo` | Identifying the OpenCode Go gateway |
| `OpenCodeChatProvider` | OpenAI is compatible with chat routing and handles reasoning\_content return |
| `OpenCodeResponsesProvider` | OpenAI Responses routing |
| `OpenCodeClaudeProvider` | Anthropic compatible routing, parameter whitelist |
| `OpenCodeGeminiProvider` | Google compatible routing, self-built URL and authentication |

## call chain

1. **input**：`create(config, …)` Receive model configuration. model name `opencode/` / `opencode-go/` prefix;`protocolFor` Determine the protocol by prefix;`endpointFor` Spell out the protocol endpoint; spell out the User-Agent request header (add x-opencode-session session header for Go gateway).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L99)
2. **Process**: Instantiate one of the four providers according to the protocol and include it in the OpenCodeProvider facade.`sendMessage` Time passes `ThinkingConfigurationApplier` After calculating the thinking mapping and appending parameters, the thinking switch is only really passed down under the Responses protocol.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L60)
3. **output**: The facade delegates the call to the protocol provider. Each route does its own finishing: the Chat route backfills reasoning\_content, the Responses route strips off the reasoning element round, the Claude route filters parameters, and the Gemini route creates a self-built URL and authentication header.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt#L23)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenCodeProvider.kt`(Line 434, 100% read):`OpenCodeProvider`(Lines 23–137),`OpenCodeRouting`(lines 139–204),`OpenCodeChatProvider`(lines 206–294),`OpenCodeResponsesProvider`(lines 296–344),`OpenCodeClaudeProvider`(Lines 346–395),`OpenCodeGeminiProvider`(Lines 397–434).
