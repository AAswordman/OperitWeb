## Overview

The chat runtime is the backbone of the Operit chat system: every message a user sends goes through it, which assembles it, trims the history, chooses an execution path (plugin takeover or normal AI call), and finally hands off streaming replies. It is also responsible for three supporting things: generating dialogue summaries (compression when context exceeds limits), canceling ongoing operations, and providing hook extension points for each stage of prompt assembly.

It is intentionally stateless by design: it does not store any chat status, all data is passed in through method parameters, and UI updates and data persistence are the responsibility of the caller.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L73)

## A quick look at AI

Core symbols:

- `AIMessageManager` — object singleton, message management center; main entrance `sendMessage`, message assembly entrance `buildUserMessageContent`, summary entry `summarizeMemory`
- `PromptTurn` / `PromptTurnKind` — The round structure sent to the model (six types: SYSTEM/USER/ASSISTANT/TOOL\_CALL/TOOL\_RESULT/SUMMARY)
- `PromptHookRegistry` — 7 groups of prompt stage hooks (input/history/estimated history/system prompt words/tool prompt words/final draft/estimated final draft), synchronous serial distribution
- `SummaryHookRegistry` — Summary generation hook
- `ChatRuntimeHookRegistry` — Runtime event hooks (currently only `STATE_CHANGED`), supports asynchronous distribution
- `MessageProcessingPluginRegistry` — Message processing plug-in registry, the first matching plug-in takes over this round
- `buildActivePromptHookMetadata` — Parse the currently effective role prompts (role group \> role card \> global)

Main entrance:`AIMessageManager.sendMessage(enhancedAiService, chatId, messageContent, chatHistory, …)` Return `SharedStream<String>`。
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:373`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L373)

Data flow in one sentence: User original text → `buildUserMessageContent` Assembling tagged messages → `sendMessage` Change history to `PromptTurn` Remember and crop media links → Plug-ins prioritize match, takeover or go `EnhancedAIService` Normal call → Streaming text returned, shared by multiple subscribers.

## core mechanism

### message assembly

`buildUserMessageContent` Concatenate the user input into a complete string sent to the model in a fixed order: proxy sender label, processed text, attachment label, workspace label, reply label, and concatenate non-empty parts with spaces.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:315`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L315)

Adjust before assembling `InputProcessor.processUserInput` Do input preprocessing (support hook timeout callback `onHookTimeout`）。
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L144)

There are two paths for attachments: when direct image processing is enabled and mimeType is image, `ImagePoolManager.addImage` Use in pool `MediaLinkBuilder.image` Generate link.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:217`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L217)

When the image fails to be entered into the pool, a log is recorded and the image is returned to the normal attachment format.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:234`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L234)

How to open direct processing of PDF `MediaPoolManager.addMedia` into the pool,`MediaLinkBuilder.file` Generate link and fail to enter the pool `check` Throw an exception directly.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:251`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L251)

for audio `MediaLinkBuilder.audio` Generate link and fall back to normal format if failed.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:262`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L262)

Video for the same purpose `MediaLinkBuilder.video`。
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:281`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L281)

### historical clipping

The history needs to go through two cuts before sending:`limitImageLinksInChatHistory` Only keep the image links of the latest N user rounds,`limitMediaLinksInChatHistory` Only keep the audio and video links of the latest N user rounds, N comes from `apiPreferences` configuration. Cropped links are replaced with omitted reminder text to prevent old media from filling up the context.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:405`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L405)
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:588`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L588)

### Plugin takes over

`MessageProcessingPluginRegistry.createExecutionIfMatched` Plug-ins are asked one by one in registration order, and the first plug-in that returns a non-empty result takes over this round: its controller is registered in the active list and its text stream is returned. Ordinary AI calls will be made only if there is no matching plug-in.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:431`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L431)

### memory retrieval

`getMemoryFromMessages` Only get the messages after the last summary message.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1335`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1335)

Turn on role isolation (`splitByRole` and the target role name is not empty): the current role's AI message is converted to ASSISTANT, and the AI messages of other roles are converted to USER and added with the role prefix; in group arrangement mode, user messages are added with the user prefix.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1335`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1335)
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1425`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1425)

### Conversation summary

Summarize the triggering conditions by `shouldGenerateSummary` judge.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1281`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1281)

token usage reaches `tokenUsageThreshold` triggered when.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1298`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1298)

The number of user messages since the last summary reached `summaryMessageCountThreshold` Triggered when (need to turn on the switch according to the number of messages).
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1314`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1314)

`summarizeMemory` Only summarize the news after the last summary. `enhancedAiService.generateSummary` Generate, return sender as `summary` of `ChatMessage`. Strip before summarizing `<memory>` Tags, thinking content and media links; on `dialogueReviewEnabled` A dialogue review will be added at the end; the top 2 packages used by tools in the window will also be counted and put into a preheating block.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1046`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1046)
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1106)

### Cancel

`cancelOperation(chatId)` Do three things at once: cancel the controller executed by the plug-in, cancel `EnhancedAIService` ToolPkg JS implementation of a conversation, canceling the chat.`cancelAllOperations` Iterate through all active keys and cancel them one by one.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:644`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L644)
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:669`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L669)

### Hook system

The three sets of hooks have different divisions of labor.`PromptHookRegistry` 7 stages of prompt assembly, hook return `PromptHookMutation` Make overwriting modifications, metadata merge; distribute synchronous serial, single hook exception is captured and logged, and then continue to the next one.
[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptHookRegistry.kt:236`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptHookRegistry.kt#L236)

`SummaryHookRegistry` There is only one stage for summary generation, and the distribution logic is the same as the prompt hook.
[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/SummaryHookRegistry.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/SummaryHookRegistry.kt#L50)

The runtime event hook currently only has one event `STATE_CHANGED`。
[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L15)

`dispatch` Synchronously call hooks one by one, and continue to the next one after the exception is caught and logged.
[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L55)

`dispatchAsync` Throw the distribution into the independent coroutine scope and execute it asynchronously.
[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L72)

`buildActivePromptHookMetadata` Parse the active role prompt according to priority: chat-bound role group \> incoming roleCardId \> chat-bound role card name \> global active prompt, return `{type, id, name}` Structure metadata.
[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ActivePromptHookMetadata.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ActivePromptHookMetadata.kt#L25)

## key symbols

| symbol | Responsibilities | Quote |
|---|---|---|
| `AIMessageManager` | Message management center (single case) | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L80) |
| `sendMessage` | The main entrance for sending messages and returning to the shared stream | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L346) |
| `buildUserMessageContent` | Assemble the full text of user messages | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L126) |
| `summarizeMemory` | Generate conversation summary | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:684`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L684) |
| `getMemoryFromMessages` | History to PromptTurn memory | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1331`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1331) |
| `shouldGenerateSummary` | Summary trigger judgment | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1281`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1281) |
| `cancelOperation` | Cancel the ongoing operation of a single chat | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:644`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L644) |
| `calculateStableContextWindow` | Estimate request window size | [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:536`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L536) |
| `PromptTurn` | Model round structure | [`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptTurn.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptTurn.kt#L26) |
| `PromptTurnKind` | Round type enumeration (6 types) | [`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptTurn.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptTurn.kt#L3) |
| `PromptHookRegistry` | 7 groups of prompt stage hooks | [`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptHookRegistry.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptHookRegistry.kt#L80) |
| `SummaryHookRegistry` | Summary generation hook | [`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/SummaryHookRegistry.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/SummaryHookRegistry.kt#L36) |
| `ChatRuntimeHookRegistry` | Runtime event hooks | [`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L40) |
| `buildActivePromptHookMetadata` | Parse effective role prompts | [`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ActivePromptHookMetadata.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ActivePromptHookMetadata.kt#L15) |
| `MessageProcessingPluginRegistry` | Message processing plug-in registry | [`app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt#L38) |
| `MessageProcessingPlugin` | Plug-in interface (match and take over) | [`app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt#L30) |

## call chain

1. **input**: The caller calls first `buildUserMessageContent`(Original text + attachment + workspace path + reply message) Get tagged complete message.
   [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L126)
2. **Process**：`getMemoryFromMessages` Convert chat history into memories.
   [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1335`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1335)
3. **Process**：`limitImageLinksInChatHistory` / `limitMediaLinksInChatHistory` Crop pictures and audio and video links in history.
   [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:405`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L405)
4. **Process**：`MessageProcessingPluginRegistry.createExecutionIfMatched` Ask the plug-in in sequence whether to take over.
   [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:431`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L431)
5. **output**: If the plug-in matches, return the plug-in stream; otherwise use `EnhancedAIService.SendMessageOptions` The assembly request initiates a normal call.
   [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:485`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L485)
6. **output**: Response flows through `shareRevisable` Do multi-subscriber sharing and clean up the active map when finished.
   [`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:511`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L511)

Summary chain:`summarizeMemory` Get the message after the last summary → Clean (remove memory tags, thinking content, media links) → Generate summary → Spell dialogue review and package warm-up block → Return summary message.
[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:684`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L684)

## Source

- `app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt`(Line 1454): Message assembly, sending, summary, cancellation, memory retrieval
- `app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt`: Runtime event hook registration and distribution
- `app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptHookRegistry.kt`: 7 groups of prompt stage hooks
- `app/src/main/java/com/ai/assistance/operit/core/chat/hooks/SummaryHookRegistry.kt`: Summary generation hook
- `app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ActivePromptHookMetadata.kt`: Effective role prompt analysis
- `app/src/main/java/com/ai/assistance/operit/core/chat/hooks/PromptTurn.kt`: Round structure and type
- `app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt`: Message processing plug-in registry

Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）
