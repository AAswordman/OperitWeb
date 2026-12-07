# Chat and Messaging (Overview)

## Overview

- The chat chapter manages the complete life of a user message: from being sent in the input box, to becoming a request sent to the model, to streaming presentation of AI replies, logging, and accounting.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L54)
- In terms of division of labor,`MessageProcessingDelegate` Is the director of each session (managing the process and status).[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L54)
- `AIMessageManager` It is a stateless messenger that only deals with AI services.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L75)
- `ChatHistoryDelegate` It is the archives, responsible for persistence and display windows.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L32)
- `TokenStatisticsDelegate` He is the bookkeeper and manages token statistics.[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L16)
- This page is an overview: the main link and division of labor are explained here. The details of message management, the complete mechanism of Hooks and plug-ins can be found on the detailed page.

## A quick look at AI

List of core symbols (one per line):

- `MessageProcessingDelegate` — General director of per-session message processing: send, cancel, regenerate, stream collection, automatic reading.
- `AIMessageManager` — Stateless singleton: construct user message content, send messages to AI services, and generate conversation summaries.
- `ChatHistoryDelegate` — Chat history archive: Room persistence, display window paging, opener/branch/summary insertion.
- `TokenStatisticsDelegate` — Token bookkeeper: Accumulate input/output tokens and window size by session.
- `CurrentChatWindowController` — Display window slider: maintains the start, end and page turning marks of visible messages in the memory.
- `MessageProcessingPluginRegistry` — Message processing plug-in slot: The first matching plug-in takes over the entire round of processing.
- `ChatRuntimeHookRegistry` — Runtime hook broadcast station: distributes events to hooks.
- `ChatTurnOptions` — This round of switches: whether to log in, whether to notify, whether to hide user messages, and whether to disable warnings.

Main entry function: UI layer sends messages only `sendUserMessage` This function.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:681`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L681)

Data flows in one sentence: user text → sendUserMessage verifies, assembles and stores user messages → AIMessageManager.sendMessage (plug-in takeover or EnhancedAIService streaming) → streams collects revisions and stores and backfills tokens → ChatHistoryDelegate persistence, TokenStatisticsDelegate accounting → CurrentChatWindowController updates the display window.

## core mechanism

### A life of a message (human version)

After typing in the input box to send, the sending entry will first be checked for empty messages: empty text, no attachments, non-automatic continuation, and non-group arrangement will be ignored directly.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:711`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L711)

The same conversation is still waiting for the previous round of replies (`isLoading` When it is true), new sending will be ignored directly and a warning log will be recorded.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:719`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L719)

Distribution per round `turnId`（`turnSequence` self-increment), write `activeTurnId` Identifies expired rounds when canceling.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:726`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L726)

`buildUserMessageContent` "Adding" the original text into complete content sent to the model.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L126)

pass first `processUserInput` Do input hook processing.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L144)

Then spell the proxy sender tag, reply quote tag, workspace change attachment, and multimedia attachment tag in sequence.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L156)

Picture attachment `ImagePoolManager.addImage` Enter the pool.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L219)

Then adjust by attachment type `MediaLinkBuilder` The image/file/audio/video method converts it into a link readable by the model.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:233`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L233)

press `shouldAddUserMessageToChat` Determine whether user messages will be dropped in this round.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:815`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L815)

Go to the library `addMessageToChat`。[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:872`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L872)

First message first `fallbackConversationTitle`(Attachment name or "New Session") placeholder title.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:111`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L111)

Then by `launchConversationTitleGeneration` Generate the real title asynchronously and only update when the title is still a placeholder.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L116)

Adjust first during sending phase `getMemoryFromMessages`, only get the messages after the previous summary.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:380`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L380)

The pictures/audio and video links of the old rounds are cropped according to the configuration, leaving only the most recent N rounds to prevent context explosion.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:588`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L588)

Then ask the plug-in registry if there is a plug-in claimed:`createExecutionIfMatched` Returns the executable body of the first matching plug-in.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:431`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L431)

When there is a takeover, the entire round is handed over to the plug-in for execution, and the model is not resized.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:447`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L447)

If there is no takeover, the AI service will be dispatched and the response will flow through `shareRevisable` Share to multiple consumers.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:511`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L511)

The model reply is a stream of characters.`TextStreamRevisionTracker` Instantiate in the stream collection coroutine to handle revision events in the stream.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1231`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1231)

encounter `SAVEPOINT`/`ROLLBACK` When rolling back to the save point, ensure that the final text is consistent with the stream revision.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1327`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1327)

Flow snapshots are dropped into the database every 1000ms (`claimStreamingSnapshot`) instead of writing each word.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1283`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1283)

Automatic reading WaifuMessageProcessor.streamTtsText converts the character stream into a reading text stream.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1237`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1237)

When reading aloud, use TtsSegmenter.nextSegmentEnd to break sentences at punctuation points and broadcast them segment by segment.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1265`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1265)

Finish the flow at the end:`resolveFinalContent` Prioritize the reconstruction of the final text using the replay cache of the shared stream (to prevent missing tail words).[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1895`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1895)

subsequently `contentStream` Leave it blank and store the final draft.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1908`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1908)

`notifyTurnComplete` Responsible for the end of the round: adding one to the count, recalculating the window, and calling back to the upper level.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1862`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1862)

Recalculate `nextWindowSize` post callback `onTurnComplete`, where the upper layer triggers summary judgment and persistence.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1877`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1877)

### Why is it designed this way?

`AIMessageManager` is stateless `object` Singleton.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L80)

The runtime status of each session is placed in `ChatRuntime` , isolated by session in `chatRuntimes` In mapping, multiple sessions can run concurrently without interfering with each other.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:221`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L221)

Plug-in takeover takes precedence over model adjustment: specific messages do not need to spend tokens to transfer large models, and the plug-in directly outputs the reply stream, which is fast and economical.[`app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt#L52)

Only the "display window" is left in the memory: if all the messages of a long session are stored in the memory, the memory will burst.`CurrentChatWindowController` Only the display window of the most recent one to two pages is maintained.[`app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt#L14)

When turning pages, pull to Room on demand according to timestamp, each batch `DISPLAY_WINDOW_QUERY_BATCH_SIZE`(Article 80).[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L44)

Cancel reservation of partial reply: The words spoken when the user clicks Stop are valid content.`detachStreamingAiMessage` Consolidate streaming messages into the library instead of discarding them.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:436`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L436)

The summary is the solution to the problem of insufficient windows:`shouldGenerateSummary` Triggered by token usage or number of messages.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1281`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1281)

`summarizeMemory` Compress the old message into a message whose sender is summary, and then only bring the summary and add the new message into the context.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:684`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L684)

`ChatTurnOptions` It is an internal call switch: used for automatic continuation, group arrangement and other scenarios. `persistTurn` etc. to accurately control whether it is dropped into the warehouse and whether it is notified.[`app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt#L3)

### Cancel and regenerate

`cancelMessage` Keep some responses.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:564`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L564)

`cancelMessageForDestructiveMutation` Used for breaking changes, partial replies are not retained.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:575`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L575)

Internal cancellation logic `cancellationMutex` Lock and verify `activeTurnId`, the old cancellation will not accidentally damage the new round that has started.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:502`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L502)

Actual cancellation `cancelOperation`: Three consecutive cancellations of plug-in execution, AI service dialogue, and ToolPkg JS execution.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:644`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L644)

`regenerateAiMessageVariant` press `targetMessageTimestamp` Regenerate into a single reply.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1604`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1604)

Call back first `onVariantPreviewStarted` Preview and adjust after completion `onVariantReady` Give the final draft.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1622`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1622)

Throw when session is busy `chat_regenerate_busy` abnormal.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1627`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1627)

### History, Prologue and Branches

`ChatHistoryDelegate` Manage the persistence and display of chat history.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L32)

its memory `_chatHistory` Only messages for the currently displayed window are displayed.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L65)

`getChatHistory` Read the full amount of lasting history,`getRuntimeChatHistory` Read runtime history.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:336`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L336)

`syncOpeningStatementIfNoUserMessage` Synchronize character card opening lines when there are no user messages, and group conversations are skipped.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:665`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L665)

Openers are marked as non-AI generated with an empty provider string.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:749`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L749)

`createBranch` Create a branch based on timestamp, and the branch inherits the token statistics of the parent session.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:905`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L905)

`deleteChatHistory` Move to the latest session of the same role card or group before deleting the current session.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1061`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1061)

After each message is persisted, `dispatchMessagePersisted` Notification plugin.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1191`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1191)

### runtime hook

`ChatRuntimeHookEvent` Currently there are only `STATE_CHANGED` an event.[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L15)

`ChatRuntimeHookContext` Carrying session id, slot, status, active session collection, number of tool calls in this round, etc.[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L19)

`registerHook` Press id to re-register.[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L45)

`dispatch` Hooks are called one by one, and single hook exceptions are only logged and do not interrupt distribution.[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L55)

`dispatchAsync` Take the independent coroutine domain (`dispatchScope`) asynchronous distribution.[`app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt#L72)

## key symbols

- `MessageProcessingDelegate`: The structure injects callbacks such as history reading and writing, title, error, round completion, token overrun, and reading aloud.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L54)
- `MessageProcessingDelegate.sendUserMessage`: Send the total entry.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:681`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L681)
- `ChatRuntime`: Per-session runtime state container.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:203`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L203)
- use `turnSequence` self-increasing and `activeTurnId` Do round version control.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:214`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L214)
- `AIMessageManager.buildUserMessageContent`: User message content construction.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L126)
- `AIMessageManager.sendMessage`: Returns the shared character stream, and the plug-in takes over or adjusts the AI service.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L346)
- `AIMessageManager.summarizeMemory`: Generate summary message.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:684`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L684)
- `AIMessageManager.shouldGenerateSummary`: Double thresholds for token usage and number of messages.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1281`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1281)
- `AIMessageManager.getMemoryFromMessages`: The message after the summary is transferred to PromptTurn.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:1331`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L1331)
- `ChatHistoryDelegate.addMessageToChat`：`historyUpdateMutex` Serial write.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1408`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1408)
- `ChatHistoryDelegate.switchChat`: When switching `allowAddMessage` Set to false to disable writing.[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:864`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L864)
- `TokenStatisticsDelegate.updateCumulativeStatistics`: The cumulative value accumulates the current count of the service.[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L183)
- `TokenStatisticsDelegate.setActiveChatId`: Switches the active session and refreshes the UI flow.[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L125)
- `CurrentChatWindowController.beginLoadingDisplayWindow`: Prevent re-entry.[`app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt#L90)
- `MessageProcessingPluginRegistry.createExecutionIfMatched`: The first matching plugin takes over.[`app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt#L52)
- `ChatTurnOptions.persistTurn`: Default is true, controls whether the current round is dropped.[`app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt#L3)

## call chain

The main link of a user message (input → processing → output):

**Input:**

1. UI tune `sendUserMessage`, empty messages are ignored directly.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:711`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L711)
2. The same session is still being processed (`isLoading`) new sends are ignored.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:719`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L719)
3. `turnId` Increment and write `activeTurnId`, used to identify expired rounds when canceling.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:726`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L726)
4. `buildUserMessageContent` Assemble user message content (input hooks, agent tags, reply tags, workspace tags, attachment tags).[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L126)
5. press `shouldAddUserMessageToChat` Determine whether user messages will be dropped in this round.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:815`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L815)
6. Go to the library `addMessageToChat`。[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:872`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L872)

**Processing:**

7. Get AI service:`getChatInstance` Instances are taken first by session, and global instances are rolled back if missing.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:917`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L917)
8. Adjust first during sending phase `getMemoryFromMessages` Take the history after the summary and then crop the old multimedia link.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:380`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L380)
9. Ask the plug-in registry:`createExecutionIfMatched` Return the executable body of the first matching plug-in, and remove the plug-in if it takes over.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:431`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L431)
10. If there is no takeover, the AI service will be dispatched and the response will flow through `shareRevisable` Share.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:511`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L511)
11. Stream collection is processed with revision tracker `SAVEPOINT`/`ROLLBACK` event.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1327`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1327)
12. Snapshots are dropped into the database every 1000ms (`claimStreamingSnapshot`）。[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1283`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1283)

**Output:**

13. `resolveFinalContent` Rebuild the final text using the replay cache.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1895`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1895)
14. `contentStream` Leave it blank and store the final draft.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1908`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1908)
15. `notifyTurnComplete` The callback round is completed, and the upper layer triggers summary judgment and persistence.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1862`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1862)
16. `cleanupRuntimeAfterSend` Reset runtime status.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1955`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1955)
17. `updateCumulativeStatistics` Add the service's current count to the session's token statistics.[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L183)

Cancel link:`cancelMessage` Keep some responses.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:564`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L564)

`cancelMessageForDestructiveMutation` Used for breaking changes, partial replies are not retained.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:575`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L575)

For internal cancellation `cancellationMutex` Lock and verify `activeTurnId`, the old cancellation will not accidentally damage the new round.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:502`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L502)

Actual cancellation `cancelOperation`: Three consecutive cancellations of plug-in execution, AI service dialogue, and ToolPkg JS execution.[`app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt:644`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt#L644)

finally `detachStreamingAiMessage` Consolidate the streaming messages and store them in the database.[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:436`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L436)

## Related items

- [Chat runtime (message management/Hook/plug-in)](/#/v1/guide/wiki/batch-04/core-chat-runtime): Detailed page of this chapter, the complete mechanism of AIMessageManager main loop, Hook distribution, and plug-in matching execution.
- [Conversation orchestration runtime](/#/v1/guide/wiki/batch-04/api-chat-runtime):Sending and orchestration on the EnhancedAIService side.
- [Token statistics and usage reporting](/#/v1/guide/wiki/batch-04/api-chat-tokens): Server-side token counting source.
- [Conversation memory and context summarization](/#/v1/guide/wiki/batch-04/api-chat-memory): Summarize the consumer side.
- [Chat history warehouse](/#/v1/guide/wiki/batch-05/data-repo-chat):ChatHistoryManager's Room persistence details.

## Source

- `app/src/main/java/com/ai/assistance/operit/core/chat/AIMessageManager.kt`
- `app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt`
- `app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt`
- `app/src/main/java/com/ai/assistance/operit/core/chat/plugins/MessageProcessingPluginRegistry.kt`
- `app/src/main/java/com/ai/assistance/operit/core/chat/hooks/ChatRuntimeHookRegistry.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt`
- `app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt`
- `app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt`
