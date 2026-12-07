# Chat service core delegate group

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page is about: The real "engine room" of Operit's chat function——`services/core/` 9 files in the directory.

When you open the App and send a sentence, it is not a single class working behind the scenes, but a Delegate group with a clear division of labor.`ChatServiceCore` is the assembler: it is `initializeDelegates()` In it, the seven Delegates are new one by one and connected to each other. I only forward them, and all the specific logic is sunk into each Delegate.

Division of labor in one sentence:

1. `MessageCoordinationDelegate`——**commander in chief**: Go through it first when sending a message, and it decides whether to summarize the history first, whether to go through group arrangement, and whether to automatically continue writing after sending.
2. `MessageProcessingDelegate`——**construction team**: Really spell out the message, adjust the AI flow, receive the flow, drop it into the library, handle cancellation and regeneration.
3. `ChatHistoryDelegate`——**Archives**: Chat list, message addition, deletion and modification, display window paging, character card opening remarks.
4. `ApiConfigDelegate`——**Configuration desk**: All chat configurations such as API Key, model, context length, summary switch, etc.
5. `AttachmentDelegate`——**Mailroom**: Pictures, files, screenshot OCR, notifications, locations, @workspace files and other attachments.
6. `TokenStatisticsDelegate`——**bookkeeper**: Record token consumption according to each chat account.
7. `CurrentChatWindowController` + `ChatDisplayWindowPaging` + `ChatSelectionMode`——Three widgets: display window status, paging algorithm, and session selection mode.

## A quick look at AI

- Core symbols:`ChatServiceCore`(Assembly and forwarding),`MessageCoordinationDelegate`(Send master control/summary/group arrangement),`MessageProcessingDelegate`(Send pipeline/stream collection/cancel),`ChatHistoryDelegate`(History and display window),`ApiConfigDelegate`(Configuration hub),`AttachmentDelegate`(accessory pipeline),`TokenStatisticsDelegate`(token split),`CurrentChatWindowController`(Display window state machine),`ChatDisplayWindowPaging`(Paging algorithm),`ChatSelectionMode`（`FOLLOW_GLOBAL`/`LOCAL_ONLY`）
- Main entrance:`ChatServiceCore.sendUserMessage(...)` → `MessageCoordinationDelegate.sendUserMessage(...)` → private `sendMessageInternal(...)` → `MessageProcessingDelegate.sendUserMessage(...)` → `AIMessageManager.sendMessage(...)`
- In one sentence, the data flow direction: user input and attachments first go to the coordination layer for decision-making (role card analysis, model configuration, summary inspection, group arrangement), and then to the processing layer to construct messages and initiate AI streaming requests. After the streams are collected, the history layer stores them and refreshes the display window, and token statistics are synchronized for accounting.

## core mechanism

### 1\. General assembly: ChatServiceCore only does "wiring"

`ChatServiceCore` The constructor parameters are only `context`、`coroutineScope`、`selectionMode`, called directly during construction `initializeDelegates()`。

[`app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt#L35)

The assembly order of the seven Delegate is particular:`ApiConfigDelegate` Build first (its `onConfigChanged` The token collector will be started in the callback);`ChatHistoryDelegate` After creating it, subscribe to it `currentChatId`, drive `TokenStatisticsDelegate.setActiveChatId` and input draft switching;`MessageProcessingDelegate` of `onTurnComplete` Do token accumulation and storage in the callback;`onTokenLimitExceeded` callback connected to `MessageCoordinationDelegate.handleTokenLimitExceeded`, forming a closed loop of "overlimit → summary → continuation".

[`app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt#L75)

Before destructive historical changes (message deletion, truncation, etc.) occur,`ChatServiceCore` give `ChatHistoryDelegate` Two hooks are registered: cancel the summary and sending of the chat before the change, and refresh the stable context window after the change.

[`app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt:224`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt#L224)

exposed to the outside world `sendUserMessage`、`cancelMessage`、`createNewChat` All are forwarding methods, the real logic is in each Delegate.

[`app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt:252`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt#L252)

### 2\. ApiConfigDelegate: Configuration hub

The only responsibility is: "Which configuration should be used for this chat?"

It holds 5 managers:`ApiPreferences`(Function switch),`ModelConfigManager`(model configuration),`FunctionalConfigManager`(Function→Configuration Mapping),`CharacterCardManager`、`ActivePromptManager`(Current character card).

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L59)

**Valid configuration parsing chain**This is its core: a total of three levels of derivation.

- `effectiveChatConfigTarget`: See the currently active prompt - if the chat model binding mode of the character card is `FIXED_CONFIG`(locked configuration), use the configuration ID locked by the role card, otherwise use the global `activeConfigId`。
[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:171`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L171)
- `effectiveChatConfigId`: Take the one from the previous level `configId`。
[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:207`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L207)
- `effectiveChatConfig`: By ID from `ModelConfigManager` Pull out the complete `ModelConfigData`。
[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L219)

Further down, a dozen "valid values" StateFlow (`thinkingOptionId`、`effectiveBaseContextLength`、`effectiveSummaryTokenThreshold`、`effectiveEnableSummary` etc.) all from `effectiveChatConfig` Mapping, the UI layer subscribes to them to automatically follow the configuration switch.

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:232`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L232)

`contextLength` This exposed StateFlow is a three-way merge:`enableMaxContextMode` Taken when true `maxContextLength`, otherwise take `baseContextLength`。

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:112`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L112)

`ChatContextSettings` It is a "configuration snapshot" data class sent to the sending pipeline, carrying 9 fields at a time:`configId`、`baseContextLength`、`maxContextLength`、`enableMaxContextMode`、`effectiveContextLength`、`summaryTokenThreshold`、`enableSummary`、`enableSummaryByMessageCount`、`summaryMessageCountThreshold`。

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L33)

`suspend` function `resolveChatContextSettings(configIdOverride)` Supports parsing this snapshot by coverage ID. If no configuration is found, an exception will be thrown directly.

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:407`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L407)

`_isConfigured` The default is `true`(The comment states "Configured by default"),`_apiProviderType` Default `ApiProviderType.DEEPSEEK`。

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L70)

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L153)

`saveDeepSeekConfiguration` It is a dedicated channel for saving DeepSeek Key. It performs four-fold verification: Key format normalization + legality check, confirming twice before and after saving that the active configuration ID has not changed, confirming that the target configuration is indeed the DeepSeek type, and then writing the library and refreshing it. `EnhancedAIService`。

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:548`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L548)

`init` Created in a background thread `EnhancedAIService`, after it is built, switch back to the main thread to trigger `onConfigChanged` callback.

[`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:330`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L330)

### 3\. ChatHistoryDelegate + paging two-piece set: archive room and display window

`ChatHistoryDelegate` It manages two things: chat list (addition, deletion, grouping, sorting, workspace binding, character card binding) and the current chat**display window**。

**display window**It is designed for performance: chats with thousands of messages will not all be read into the memory, and only one "window" (up to 2 pages) will be kept in the memory. The paging algorithm is in `ChatDisplayWindowPaging.kt`：

- Each page consists of 5 "trigger messages" (`DISPLAY_PAGE_TRIGGER_COUNT = 5`) delineated, and a maximum of 2 pages (`MAX_DISPLAY_PAGE_COUNT = 2`）。
[`app/src/main/java/com/ai/assistance/operit/services/core/ChatDisplayWindowPaging.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatDisplayWindowPaging.kt#L6)
- Trigger message refers to `sender` for `"user"` or `"summary"` news; among them `summary` news conference**immediately**Close the current page (summary is naturally the paging boundary).
[`app/src/main/java/com/ai/assistance/operit/services/core/ChatDisplayWindowPaging.kt:135`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatDisplayWindowPaging.kt#L135)
- `takeNewestDisplayPages` / `takeOldestDisplayPages` Take the last N pages/first N pages respectively.
[`app/src/main/java/com/ai/assistance/operit/services/core/ChatDisplayWindowPaging.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatDisplayWindowPaging.kt#L47)

The window state machine is in `CurrentChatWindowController`: The record shows the start and end timestamps, whether there is an earlier/newer persistence history, and whether it is loading.`beginLoadingDisplayWindow()` Comes with anti-reentrancy - returns when loading `false`, the caller gives up directly.

[`app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt#L90)

`ChatHistoryDelegate` When fetching window data from the database, batch 80 items (`DISPLAY_WINDOW_QUERY_BATCH_SIZE = 80`) Pull in reverse order and stop when the target number of pages is reached.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L44)

`revealMessageForCurrentChat` Supports "locating a certain message": first use a lightweight locator to preview and calculate the timestamp range of all pages, and only load the window after finding the target page.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:372`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L372)

`loadOlderMessagesForCurrentChat` When turning pages forward, if 2 pages are currently occupied, only the oldest page will be retained and then the newly fetched page will be spliced, and the memory usage will be constant.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:416`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L416)

**session selection mode** `ChatSelectionMode` There are only two values:`FOLLOW_GLOBAL` Follow the big picture `currentChatIdFlow`(for main interface),`LOCAL_ONLY` Only take the initial ID once and do not follow it (used for floating windows, if it cannot be obtained within 300ms, the current value will be used).

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatSelectionMode.kt:2`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatSelectionMode.kt#L2)

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:540`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L540)

**disruptive change framework**: Delete messages, truncate, clear and other operations `runDestructiveHistoryMutation`——Trigger the "before change" hook first (cancel summary and sending), then `historyUpdateMutex` Execute within, and trigger the "post-change" hook (refresh the context window) after success.`runCurrentChatDestructiveHistoryMutation` One more piece of insurance: pre-execution snapshot `currentChatId`, if it is found in the mutex that the chat has been switched, log it and give up to avoid deleting it to other chats.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:302`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L302)

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:313`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L313)

**Opening sync** `syncOpeningStatementIfNoUserMessage`: When opening a chat or switching character cards, if there is no user message in the chat yet, press the character card's opening remarks to synchronize an AI message (`provider`/`modelName` Leave blank to mark "Non-AI generated"); group-bound chats are skipped; old openers are deleted if the opener is cleared.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:640`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L640)

`createNewChat` It will first save the token statistics of the current chat, inherit the current group, parse the character card and insert the opening remarks, and then wait up to 500ms for the database flow to send out a new chat.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:775`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L775)

`switchChat` When switching, first `allowAddMessage` Set to false to prohibit writing, save the current chat before switching; global synchronization mode waits up to 500ms, local mode only changes the memory and does not write back to the DataStore.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:864`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L864)

delete**current**It will not be deleted directly during chat:`moveCurrentChatAwayBeforeDeletion` First find another recently updated chat in the same group/same role card and switch to it. If you can't find it, create a new chat, and then delete it after switching.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1020`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1020)

`addMessageToChat` It is a unified entrance for all messages to be dropped into the database:`historyUpdateMutex` Locked; variant preview only updates memory; when switching, skips memory but continues to persist; not for the current session `updateMessage` Do upsert; current session upsert by timestamp.**every time**Persistence will be called `ToolPkgChatMessageHookBridge.dispatchMessagePersisted` Notification plugin.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1400)

`saveCurrentChat` The library is only written if the message is not empty or any count is non-zero. Empty chats do not generate write operations.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1227`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1227)

Chat sorting/grouping adjustment `updateChatOrderAndGroup` The UI takes effect immediately and lasts 350ms for anti-shake to avoid repeated emission of Room Flow during the dragging process, causing the list to jump.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1510`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1510)

Summary message insertion position `findProperSummaryPosition` Set in**After the last AI message**, which is the end of the previous complete dialogue turn.

[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1659`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1659)

### 4\. MessageCoordinationDelegate: Send the overall command

This is the most complex Delegate, which governs all decisions about "sending messages".

`sendUserMessage` It is a public entrance: If there is no current conversation, one will be automatically created first, and it will wait up to 1 second (10 times × 100ms). If it times out, an error will be reported and the current transmission will be discarded.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:327`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L327)

The real sending logic is in private `sendMessageInternal`, do these things in order:

1. **Group orchestration gating**: only `promptFunctionType` for `CHAT`, non-continuation, no overwriting parameters, and the current active prompt is a role group, only exit `orchestrateGroupConversation`;If there is a problem with the arrangement, it will fall back to normal sending.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:770`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L770)
2. **Role and model analysis**：`resolveRoleCardId` Press "Explicit Override \> Active Role Card (optional) \> Session Binding Card \> Global Active Card" to determine the role; role card `FIXED_CONFIG` Binding locks the model configuration ID and serial number;`FIXED_PROFILE` Binding locks the memory space.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:230`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L230)
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1415`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1415)
3. **Upper limit of computing power**：`maxTokens = effectiveContextLength × 1024`, convert to Int and clamp on `0..Int.MAX`。
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:676`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L676)
4. **Summary inspection before sending**:Tune `AIMessageManager.shouldGenerateSummary`, if hit `launchAsyncSummaryForSend` Generate summary asynchronously (without blocking sending), and at the same time set the token threshold for this round `+0.5` Relax to avoid triggering the summary just after it is generated.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:683`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L683)
5. **send-agent downgrade**：`proxySenderNameOverride` When it is not empty, it is regarded as the agent speaking, and automatic memory update is turned off.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:722`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L722)
6. **distribute**:Tune `MessageProcessingDelegate.sendUserMessage`, clear the attachments, reset the attachment panel, and clear reply references after the manual sending is successful.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:760`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L760)

**Group arrangement** `orchestrateGroupConversation`: use `ROLE_RESPONSE_PLANNER` Functional model planning "who speaks in which round and does not speak" (`PlannedRounds`), the first member of the first round writes the original text of the user, and the remaining members continue to write empty messages. After each member is sent, `awaitTurnComplete` Wait for the round counter to reach the target (default timeout of 180 seconds), and finally summarize as needed.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:800`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L800)

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1251`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1251)

JSON parsing of planning results `parsePlannedRounds` Compatible with new formats `{"rounds":[[...]]}` and old format `{"order"/"plan"/"members":[...]}`, members can be resolved by id or name, and duplicated in the same round.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1080`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1080)

**Summary of dual tracks**: Synchronous summary of manual/over-limit triggering `summarizeHistory`（`_isSummarizing` Anti-reentrancy), asynchronous summary triggered when sending `launchAsyncSummaryForSend`（`_isSendTriggeredSummarizing` independent status). When the synchronization summary is successful and requires automatic continuation: the previous round is still running `queuePendingAutoContinuation` Queue up and wait for the round to end, otherwise directly `sendMessageInternal(isAutoContinuation = true)` Continue writing.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1855`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1855)

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1300`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1300)

`handleTokenLimitExceeded` Cover after receiving over-limit signal `summaryJob` Initiate "Summary and autocontinue".

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1618`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1618)

`cancelSummaryInternal` When canceling, actually cancel first `SUMMARY` Streaming request and cleaning of models `ToolProgressBus`, then cancel the coroutine Job and call the UI state machine back to Idle.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1640`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1640)

`refreshStableContextWindow` use `AIMessageManager.calculateStableContextWindow` Recalculate the stable context window, persist it to the chat record, and refresh token statistics in the main thread.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:264`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L264)

`readSummaryConfig` Find the model configuration used for CHAT from the functional configuration mapping, read out the summary custom rules, paragraph coverage, and dialogue review switches. If the reading fails, return to the default configuration.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:2031`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L2031)

**memory**：`manuallyUpdateMemory` Manually adjust the runtime history `saveConversationToMemoryAsync` store in memory;`enqueueSelectedMessagesForMemoryAutoSave` Only accept `sender` for `user` Selected messages with non-empty contents are put into the automatic memory queue.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1450`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1450)

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:1470`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L1470)

The title of the new chat first takes the file name of the first attachment. If there is no attachment, use "New Conversation" as fallback. The title generated by AI is asynchronous and only the current title is**still**It is only overwritten when it is a fallback to avoid overwriting the title that has been changed manually by the user.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:155`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L155)

**Single regeneration** `regenerateSingleAiMessage`: After successful verification, get the runtime history before the target message timestamp, and adjust `MessageProcessingDelegate.regenerateAiMessageVariant`, completed in two steps: "Variant preview → Variant drop-in".

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:380`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L380)

### 5\. MessageProcessingDelegate: sending pipeline

The real "hair" happens here. Each chat has one `ChatRuntime` Running state:`sendJob`(Sending coroutine),`responseStream`(shared character stream),`activeStreamingTurn`(AI messages in streaming),`streamCollectionJob`/`stateCollectionJob`(Stream collection and status collection coroutine),`turnSequence`(round number),`activeTurnId`、`cancellationMutex`、`isLoading`。

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:200`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L200)

Run button `chatKey(chatId ?: "__DEFAULT_CHAT__")` exist `ConcurrentHashMap` Here, multiple chats are concurrent and independent.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:240`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L240)

`sendUserMessage` The first two gates: empty messages (no text, no attachments, non-automatic continuation, non-group rounds) are directly ignored; if the chat is loading and sent again, it is directly ignored and logged.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:695`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L695)

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:707`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L707)

before sending `turnSequence.incrementAndGet()` Assign this round `turnId`, all cancellation/reentry judgments recognize it.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:726`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L726)

Input box drafts are stored separately by chat ID (`userMessageDraftsByChatId`), automatically save/restore when switching chats.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:580`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L580)

`setChatInputProcessingState` There are three guards: runtime `isLoading` Not accepted when true `Idle`/`Completed` terminal state; being `setSuppressIdleCompletedStateForChat` It also intercepts when pressed; the state is not `ExecutingTool`/`Summarizing` clear when `ToolProgressBus`。

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:280`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L280)

Assembly line (all in `Dispatchers.IO` of sendJob):

1. If the chat is bound to the workspace, it will be temporarily suspended. `WorkspaceBackupManager` tool hook,`finally` to uninstall.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:855`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L855)
2. The first user message sets a fallback title and generates an AI title asynchronously.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:735`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L735)
3. Read direct processing switch from model configuration: image/audio/video direct transmission are independent;**Direct file transfer is only available if the supplier is `OPENAI_CODEX` This is only enabled when direct image transfer is enabled.**。
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:755`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L755)
4. Prioritize access to services `EnhancedAIService.getChatInstance(context, chatId)`(Instances of chat isolation), only use the global if you can't get it; if not, report an error and return.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:920`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L920)
5. `AIMessageManager.buildUserMessageContent` Spell out end-user messages (with attachments, reply quotes, hook injection).
6. Group rounds add content `"[From user]\n"` Prefix; orchestrating pre-built messages will strip one from the end of the history, preventing the model from receiving two copies.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1039`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1039)
7. For AI messaging `ChatMessageTimestampAllocator.next()` assign timestamp,`provider`/`modelName` Document actual suppliers and models.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1060`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1060)

The stream collection coroutine does four things at the same time:`TextStreamRevisionTracker` Process `SAVEPOINT`/`ROLLBACK` Revision events; rolling events 200ms throttling (`STREAM_SCROLL_THROTTLE_MS = 200L`); streaming snapshots are persisted every 1000ms (`STREAM_PERSIST_INTERVAL_MS = 1000L`); automatically read aloud `TtsSegmenter` Divide according to punctuation and read while playing.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L80)

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1130)

waifu mode is another way:`WaifuMessageProcessor.streamSegmentsWithTypingQueue` The stream is divided into multiple short messages according to the character delay, and the messages are stored one by one and read aloud one by one.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1300`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1300)

End of round read from service `getCurrentInputTokenCount` / `getCurrentOutputTokenCount` / `getCurrentCachedInputTokenCount`, calculate `waitDurationMs`(First package waiting) and `outputDurationMs`(Output time consuming) Write message indicator.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1400)

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1412`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1412)

`finalizeMessageAndNotify` Use the replayCache of the shared stream to reconstruct the final text (to prevent the completion signal from being lost earlier than the collection coroutine), and then clear the stream into the library;`notifyTurnComplete` put `turnCompleteCounterByChatId` Add one, recalculate window, adjust `onTurnComplete` callback.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1880`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1880)

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1840`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1840)

**Cancel** `cancelMessageInternal`：`cancellationMutex` To lock, press `turnId` check; check `keepPartialResponse=true` Read the current token snapshot,`detachStreamingAiMessage` Return the outflowed half to the library (including backfilling indicators to user messages); finally clear the running state and return to Idle.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:496`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L496)

**Single variant regeneration** `regenerateAiMessageVariant`: The timestamp of the reused target message, after streaming collection `onVariantPreviewStarted`(preview) with `onVariantReady`(Locking variant) Two callbacks are returned to the coordination layer.

[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1604`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1604)

### 6\. AttachmentDelegate: Attachment mailroom

The attachment is in the memory `_attachments: StateFlow<List<AttachmentInfo>>`, all modifications `attachmentListLock` synchronization;`addAttachments` press `filePath` Remove duplicates and automatically change files with duplicate names to `name_2.ext`、`name_3.ext`。

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L55)

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L105)

`createAttachmentReference` Generate XML references for inserting user messages:`<attachment id="..." filename="..." type="..." size="..." content="..."/>`。

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:133`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L133)

`handleAttachment` It is a unified entrance. Let’s look at the three magic strings first:`"screen_capture"` Screenshot OCR,`"notifications_capture"` read notification,`"location_capture"` take position;`"package_attach:"` Prefix bag accessories.

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:194`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L194)

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:202`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L202)

`content://` The URI goes to ContentResolver to get the file name and MIME; the local path reads the file directly. No matter what kind,**The original files will be copied**Arrive `OperitPaths.cleanOnExitDir()` Temporary directory (with `.nomedia` Anti-media scanning), the attachment refers to the copy path.

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:290`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L290)

Camera takes pictures and saves them as `camera_<时间戳>.jpg` Follow the same process later.

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:160`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L160)

**bag accessories** `attachPackage`: The package name will be continued only in any collection of standard package, skill package, and MCP service package; standard package will be continued first. `enablePackage`；`usePackage` The retrieved text `isPackageAttachmentError`(match `"Package not found: "` etc. error prefix) verification; the attachment path is recorded as `package_attach:<包名>`, display name `"包: <包名>"`, add and replace repeatedly.

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:340`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L340)

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:455`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L455)

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:560`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L560)

**workspace@reference** `attachWorkspaceMention`: Relative path normalization (backslash to slash, leading and trailing slashes removed);`workspaceEnv` If it is empty, read the local File directly, otherwise go `file_exists` / `read_file_full` / `list_files` The tool reads; the attachment path is recorded as `workspace_mention:<相对路径>`, the MIME of the directory is `application/vnd.workspace-directory+plain`。

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L400)

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:463`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L463)

**Screenshot content** `captureScreenContent`:Tune `capture_screenshot` Tool screenshot → `OCRUtils.recognizeText(..., Quality.HIGH)` Recognize text → generate `screen_content.txt` Text attachment (attached at the end `OCR_INLINE_INSTRUCTION`, instructing the model to answer directly based on the attachment content and no longer reading the file), and finally delete the temporary screenshot.

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L39)

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:600`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L600)

**Notification** `captureNotifications`：`get_notifications` Tool, 10 items are taken by default, including in-progress notifications, and generated `notifications.json`。

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:699`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L699)

**location** `captureLocation`：`get_device_location` Tool, high accuracy, 10 second timeout, generate `location.json`。

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:738`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L738)

**memory folder** `captureMemoryFolders`: Generate `memory_context.xml`, which uses English instructions to ask the model to search the memory.**Must**use `query_memory` tool and `folder_path` Must be a path in a list.

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:795`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L795)

`getMimeTypeFromPath` Built-in common extension mapping table, fallback to `MimeTypeMap`。

[`app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt:885`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt#L885)

### 7\. TokenStatisticsDelegate: Account keeper who divides accounts by chat

Four external StateFlows:`cumulativeInputTokensFlow`、`cumulativeOutputTokensFlow`(cumulative input/output),`currentWindowSizeFlow`(current window),`perRequestTokenCountFlow`(the token pair of the most recent request).

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L25)

All accumulated values are `chatKey(chatId ?: "__DEFAULT_CHAT__")` Split chat exists `ConcurrentHashMap` Li;`setActiveChatId` After switching the current chat, refresh the four Flows from the cache. What the UI sees will always be the account of the current chat.

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L52)

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:58`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L58)

`setupCollectors` Subscribe**overall situation**serving `perRequestTokenCounts` / `requestWindowEstimateFlow`(Remembered under the default chat name);`bindChatService` Bind each chat to its isolation service instance and subscribe to it. If you repeat binding, cancel the old collection coroutine first.

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L102)

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L130)

`updateCumulativeStatistics` Add the current service count to the chat's account;`resetTokenStatistics` Clear all accounting caches and adjust the settings of each service `resetTokenCounters`；`setTokenCounts` do to the written value `coerceAtLeast(0L)` Clamp.

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L183)

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L161)

[`app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt:215`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt#L215)

## key symbols

- `ChatServiceCore`: Assemble 7 Delegates and forward calls, but does not implement business logic itself.
- `MessageCoordinationDelegate`:Send master control;`sendUserMessage` / `sendMessageInternal` / `summarizeHistory` / `orchestrateGroupConversation` / `queuePendingAutoContinuation` / `refreshStableContextWindow` / `regenerateSingleAiMessage` / `handleTokenLimitExceeded`。
- `MessageProcessingDelegate`:Sending pipeline;`sendUserMessage` / `cancelMessageInternal` / `regenerateAiMessageVariant` / `finalizeMessageAndNotify` / `notifyTurnComplete` / `ChatRuntime` / `turnCompleteCounterByChatId` / `inputProcessingStateByChatId`。
- `ChatHistoryDelegate`: History and display window;`addMessageToChat` / `createNewChat` / `switchChat` / `deleteChatHistory` / `revealMessageForCurrentChat` / `addSummaryMessage` / `findProperSummaryPosition` / `runDestructiveHistoryMutation` / `saveCurrentChat`。
- `ApiConfigDelegate`:Configuration center;`effectiveChatConfigTarget` / `effectiveChatConfig` / `ChatContextSettings` / `resolveChatContextSettings` / `saveDeepSeekConfiguration` / `contextLength`。
- `AttachmentDelegate`: Accessory pipeline;`handleAttachment` / `addAttachments` / `createAttachmentReference` / `attachPackage` / `attachWorkspaceMention` / `captureScreenContent` / `captureNotifications` / `captureLocation` / `captureMemoryFolders`。
- `TokenStatisticsDelegate`：Token split account;`setupCollectors` / `bindChatService` / `updateCumulativeStatistics` / `resetTokenStatistics` / `setActiveChatId` / `getCumulativeTokenCounts`。
- `CurrentChatWindowController`: Display window state machine;`applyLoadResult` / `beginLoadingDisplayWindow` / `reset`。
- `ChatDisplayWindowPaging`:Paging algorithm;`splitDisplayPages` / `resolveDisplayPageRanges` / `takeNewestDisplayPages` / `takeOldestDisplayPages` / `DISPLAY_PAGE_TRIGGER_COUNT` / `MAX_DISPLAY_PAGE_COUNT`。
- `ChatSelectionMode`：`FOLLOW_GLOBAL`(Follow the overall situation) / `LOCAL_ONLY`(floating window local session).

## Input → Process → Output call chain

Take "the user sends a sentence on the main interface" as an example:

**input**

1. UI tune `ChatServiceCore.sendUserMessage(...)`, the parameters bring prompt type, role card overlay, attachments, etc.
[`app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt:252`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt#L252)
2. forward to `MessageCoordinationDelegate.sendUserMessage`; If there is no current conversation, create a new conversation first (wait up to 1 second).
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:327`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L327)

**Process**

3. `sendMessageInternal` Decision-making: Group arrangement gating → role card/model/memory space analysis → calculation `maxTokens` → Summary check before sending (if hit, asynchronous summary, current round threshold +0.5).
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:618`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L618)
4. tune `MessageProcessingDelegate.sendUserMessage`: Spelling user messages (including attachment XML references, reply references), hanging workspace hooks, and tapping chat isolation `EnhancedAIService`, adjust `AIMessageManager.sendMessage` Get the shared character stream.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:681`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L681)
5. Stream collection coroutine collects chunks: revision tracking processing rollback, 200ms throttling scrolling, per-second persistent snapshots, and automatic reading and segmentation broadcast.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1130)

**output**

6. End of stream:`finalizeMessageAndNotify` Use replayCache to rebuild the final text library,`notifyTurnComplete` The turn counter is incremented by one and the context window is recalculated.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt:1880`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt#L1880)
7. `ChatServiceCore` of `onTurnComplete` Callback: token cumulative accounting, press `turnOptions.persistTurn` Determine whether to persist chat token statistics.
[`app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt#L161)
8. coordination layer `refreshStableContextWindow` Refresh the stable window; if an asynchronous summary is triggered before sending, the summary message is inserted into the history according to the anchor point.
[`app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt:264`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt#L264)

## Source

- `app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt`(Line 806): Configuration hub, effective configuration of three-level derivation, DeepSeek Key dedicated save channel.
- `app/src/main/java/com/ai/assistance/operit/services/core/AttachmentDelegate.kt`(Line 921): Attachment mailroom, including attachments, workspace @reference, screenshot OCR, notification/location/time/memory folder collection.
- `app/src/main/java/com/ai/assistance/operit/services/core/ChatDisplayWindowPaging.kt`(Line 136): Display window paging algorithm.
- `app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt`(Line 1696): Chat history synchronized with display window, destructive change frame, opener.
- `app/src/main/java/com/ai/assistance/operit/services/core/ChatSelectionMode.kt`(6 lines):`FOLLOW_GLOBAL` / `LOCAL_ONLY`。
- `app/src/main/java/com/ai/assistance/operit/services/core/CurrentChatWindowController.kt`(Line 101): Show window state machine.
- `app/src/main/java/com/ai/assistance/operit/services/core/MessageCoordinationDelegate.kt`(Line 2053): Send general command, summarize double tracks, group arrangement, automatic continuation.
- `app/src/main/java/com/ai/assistance/operit/services/core/MessageProcessingDelegate.kt`(Line 1985): Send pipeline, stream collection and revision, cancellation and variant regeneration.
- `app/src/main/java/com/ai/assistance/operit/services/core/TokenStatisticsDelegate.kt`(Line 250): Token statistics by chat.
- `app/src/main/java/com/ai/assistance/operit/services/ChatServiceCore.kt`(Line 557, caller): Assembly and forwarding of 7 Delegate.
