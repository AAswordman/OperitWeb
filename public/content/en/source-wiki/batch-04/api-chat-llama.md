# Llama end-side supplier (maintenance has stopped)

## Overview

- **The supplier of this page has stopped maintaining it.** v3 outline decision: mnn / llama / mmd and other end-side inference engines have not been maintained for a long time and will no longer evolve; the implementation code is still retained in the warehouse and is readable and cannot be relied on.
- This page covers `api/chat/llmprovider/LlamaProvider.kt`(Line 410): llama.cpp Vendor implementation of local inference. It does not adjust any cloud API, but directly runs the GGUF model file on the mobile phone for inference.
- In a word: the user throws the model file into `Downloads/Operit/models/llama`，`LlamaProvider` Too lazy to create one `LlamaSession`(JNI package of llama.cpp), the chat record is spelled into prompt and then generated locally token by token, and the result is spit out as a streaming string.

## A quick look at AI

- **core symbols**：`LlamaProvider`(supplier),`LlamaSession`(llama.cpp session,`llm/llama` module),`ensureSessionLocked()`(lazy session creation),`shouldUseToolCall()`(tool-call switch),`buildPlainPromptMessages()`(role normalization),`StructuredToolCallBridge`(tool-call JSON↔XML bridge),`LocalUsageReporter` / `LocalGenerationEnd`(end with dosage).
- **main entrance**：`sendMessage(...)` Return `Stream<String>`；`testConnection()` Do a usability self-check;`getModelsList()` Scan the local model directory.
- **Data flow in one sentence**: Chat history → spell prompt (tool-call uses structured template, normal uses roles/contents) → `LlamaSession.generateStream` Locally generate token by token → directly emit or save buffer to tool-call XML → `LocalGenerationEnd` Report the usage at the end.

## core mechanism

- **Lazy creation of local session**：`session` Field initially null, first time inference `ensureSessionLocked()` in `sessionLock` Li Tiao `LlamaSession.create(pathModel, sessionConfig)` Build reuse;`release()` Responsible for releasing and vacating.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:397`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L397)
- **Double prompt path**：`shouldUseToolCall()` request `enableToolCall=true` And the tool list is not empty. When tool-call is turned on, the history and tools are first converted to JSON (`StructuredToolCallBridge.buildMessagesJson/buildToolsJson`), adjust again `applyStructuredChatTemplate`;otherwise `buildPlainPromptMessages` put `PromptTurn` Normalize into roles/contents (SYSTEM→system, USER/SUMMARY/TOOL\_RESULT→user, ASSISTANT/TOOL\_CALL→assistant, and strip the thinking content and Responses protocol tags), call `applyChatTemplate`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:358`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L358)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:365`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L365)
- **Sampling parameter pass-through**:temperature/top\_p/top\_k/repetition\_penalty/frequency\_penalty/presence\_penalty from `modelParameters` Get by id (each has a default value), after `setSamplingParams` Send it to the native layer,`penaltyLastN` Fixed 64. Non-tool-call paths will also `clearToolCallGrammar()` Clear the native tool-call syntax status.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:256`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L256)
- **Streaming generation and cancellation**：`generateStream(prompt, requestedMaxNewTokens)` Token-by-token callback;`isCancelled` Returns false for true interrupt. Ordinary path to each token directly `emit`, the tool-call path is saved into the buffer first, and when it ends `parseToolCallResponse` Parse and then convert XML with one-time emit.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:297`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L297)
- **Self-checking and model discovery**：`testConnection()` In the IO thread, check in turn whether the native library is available,`modelName` The file exists, and a test session is actually created and then released;`getModelsList()` Scan the local model directory to return selectable models.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:117`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L117)

## key symbols

| symbol | Description |
|---|---|
| `LlamaProvider` | llama.cpp provider,implementation `AIService`；`providerModel` shaped like `LLAMA_CPP:<modelName>` |
| `LlamaSession` | JNI session wrapper for llama.cpp (`llm/llama` module), reasoning, token counting, and template rendering all pass through it |
| `ensureSessionLocked()` | Locked lazy creation/reuse of sessions |
| `shouldUseToolCall()` | `enableToolCall && availableTools` Not empty |
| `buildPlainPromptMessages()` | `PromptTurn` → roles/contents, role normalization |
| `StructuredToolCallBridge` | tool-call's JSON construction and XML conversion bridge |
| `LocalUsageReporter` / `LocalGenerationEnd` | Usage reporting and generation closing of local inference |
| `getModelsDir()` / `getModelFile()` | Model catalog `Downloads/Operit/models/llama` |

## call chain

1. **input**：`sendMessage(chatHistory, modelParameters, enableThinking, …)` be called; first `isCancelled=false`, check that the native library is available and the model file exists, after `ensureSessionLocked()` Get the session.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:165`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L165)
2. **Process**: Press `shouldUseToolCall()` Choose one of the two prompts; send sampling parameters;`s.countTokens` Statistics input token;`generateStream` Token-by-token callback - direct emit via normal path, save buffer via tool-call path.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:297`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L297)
3. **output**：`LocalGenerationEnd.end` Closing (the tool-call result is parsed and converted to XML and then emit, if it fails, `onNonFatalError` throw together `IOException`), finally `onUsageFinalized?.invoke(1)`, return `Stream<String>`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt:322`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/LlamaProvider.kt#L322)

## Source

- `LlamaProvider.kt` The whole file has 410 lines, the key lines are quoted above.
- Factory wiring:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:482`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L482)（`ApiProviderType.LLAMA_CPP` The branch remains).
- llama.cpp JNI layer:`llm/llama/src/main/java/com/ai/assistance/llama/LlamaSession.kt`(This page will not be expanded).
