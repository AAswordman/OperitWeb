# Chat main interface and status management

## Overview

The main chat interface is the core interaction interface of the Operit Android application: here users send messages, read AI replies, manage conversations, switch role cards, open floating windows, and bind workspaces. Technically, it consists of two layers: the interface layer is responsible for "what it looks like and where to click", and the state layer is responsible for "where the data comes from and who the action is sent to." Kotlin StateFlow is used for one-way flow between the two: the state layer exposes a read-only state flow, and the interface is collected and rendered; user operations call the public functions of the state layer.

The key design is session isolation: the App allows multiple sessions to have background streaming output at the same time. Both the loading state and the input processing state are filtered according to the "current session id" to ensure that the interface only responds to the status changes of the current session, and other sessions running in the background will not interfere with the current page.

## A quick look at AI

- Core symbol list:`AIChatScreen`、`ChatInputBottomBar`、`ChatViewModel`、`ChatHistorySelector`、`PendingMessageQueueStore`、`UiStateDelegate`、`FloatingWindowDelegate`、`MentionTokenUtils`、`MessageImageGenerator`、`AttachmentUtils`、`ChatInputHookRegistry`、`ChatViewHookPluginRegistry`、`ChatHistoryDisplayMode`。
- Main entrance:
  - `AIChatScreen`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L120)）
  - `ChatViewModel`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L103)）
- Data flow direction in one sentence: After the user input is verified by the plug-in hook of the bottom column input component, it enters the sending function of the state layer, and the message is transferred to the coordination delegate for execution. The streaming result is returned to the interface for rendering through the state flow.

## core mechanism

### Interface assembly

`AIChatScreen`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L120)) is the entrance to the chat page composable.

it marked `@RequiresApi`、`@Composable` with `@Preview`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L115)）。

ViewModel takes the externally passed in or internally created `ChatViewModel`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:143`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L143)）。

`chatViewId`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:286`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L286)) use `rememberSaveable` Stores a random UUID.

Interface opening time `ChatViewHookPluginRegistry` distribute `VIEW_OPENED`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:315`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L315)）。

closed at `DisposableEffect` Distribution `VIEW_CLOSED`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:321`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L321)）。

Content shared by external applications has been `SharedIncomingContentHandler` transfer `handleSharedFiles` with `handleSharedText`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:380`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L380)）。

Chat style is determined by topic snapshot:`CHAT_STYLE_BUBBLE` Correspond `ChatStyle` of `BUBBLE`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:197`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L197)）。

top bar action `LocalTopBarActions` inject([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:774`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L774)）。

Interface collection `scrollToBottomEvent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:328`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L328)) drives automatic scrolling.

Called when the collection location meets conditions `animateScrollTo` roll to `maxValue`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:675`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L675)）。

### Bottom bar input

`ChatInputBottomBar`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1481`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1481)) is the bottom bar private composable.

it uses `isMessageProcessing` Determine whether the message is being processed ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1547`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1547)）。

`isQueueBlocked` Then merged into two summary states ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1556`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1556)）。

Adjust before sending `dispatchSubmitRequested`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1717`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1717)) to do plug-in hook verification.

`BLOCK` When the queue item is restored to the queue to be sent and prompted ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1729`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1729)）。

`CONSUME` only prompts but does not send ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1734`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1734)）。

`sendQueuedItemNow`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1713`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1713)) supports sending queue items after canceling the current conversation.

`enqueueDraftToPendingQueue`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1784`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1784)) to queue the draft and clear the input box.

Long paste to attachment is only read when the insertion exceeds the threshold. `primaryClip`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1618`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1618)) to avoid triggering the system’s read clipboard prompt every time a key is pressed.

Pops up when the model name hits a specific id `showModelSuggestionDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:342`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L342)）。

### status center

`ChatViewModel`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L103)) is the hub of chat status.

it holds `ChatRuntimeHolder` instance([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:166`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L166)）。

Each delegate is taken from `getCore`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:454`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L454)）。

Derived state exposed to the outside world is used `by lazy` Delayed evaluation ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:199`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L199)）。

`ChatHistoryDisplayMode`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L97)) Yes `BY_CHARACTER_CARD`、`BY_FOLDER`、`CURRENT_CHARACTER_ONLY` three values.

The default display mode is `CURRENT_CHARACTER_ONLY`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:345`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L345)）。

`currentChatIsLoading`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:267`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L267)) use `combine` Do session-level isolation.

`currentChatInputProcessingState`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:279`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L279)) are also isolated by session.

`sendUserMessage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1460`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1460)) first close the mention panel and then delegate the sending.

`shareMessages`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1004`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1004)) is responsible for rendering the selected message into an image for sharing.

`rollbackToMessage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1309`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1309)) to roll back to the specified message.

`dismissErrorDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1659`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1659)) and set the current session input status to `InputProcessingState` of `Idle`。

`onCleared`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2441`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2441)) Cancel the monitoring job and clear the floating window and voice service.

### mention mention

`updateUserMessage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1363`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1363)) handle mention token removal when the text changes.

`normalizeMentionDeletion`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1364`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1364)) is responsible for this normalization.

`findActiveMentionTrigger`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1959`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1959)) scans triggers forward from the cursor.

`selectMentionPackage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1431`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1431)) replace token with text and mount the attachment.

### External sharing

`handleSharedText`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2052`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2052)) handles externally passed text.

`handleSharedFiles`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2079`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2079)) handles external incoming files.

`resolveTargetChatIdForSharedContent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2004`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2004)) determine the target session.

Shared files are processed one by one and spaced `delay`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2110)）。

### Workspace and Voice

`toggleWebView`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2187`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2187)) switches the workspace preview.

`prepareWorkspaceServer`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2255`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2255)) use `LocalWebServer` Start local service.

`bindChatToWorkspace`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2486`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2486)) manages the binding of sessions to workspaces.

`unbindChatFromWorkspace`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2511`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2511)) to unbind.

`executeCommandInWorkspace`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2566`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2566)) First switch to the workspace directory and then execute the command.

`speakMessage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2999`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2999)) broadcast messages in segments.

`toggleAutoRead`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:3146`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L3146)) to control the automatic reading switch.

`handleAttachment`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1728`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1728)) handles file attachments.

`captureScreenContent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1799`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1799)) to capture screen content.

### Conversation list

`ChatHistorySelector`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt:426`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt#L426)) is the session list panel.

Content search with anti-shake, `searchChatIdsByContent` Do a full-text search ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt:589`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt#L589)）。

Drag sort callback recalculation `displayOrder`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt:818`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt#L818)）。

Delete and go `promptDeleteChat` Confirm ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt:483`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt#L483)）。

The settings dialog box is in `showSettingsDialog` Displayed when true ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt:1617`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ChatHistorySelector.kt#L1617)）。

### Support components

`UiStateDelegate`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/UiStateDelegate.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/UiStateDelegate.kt#L17)) Manage errors, pop-ups and toasts.

Toast is used `ArrayDeque` Queue order preservation ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/UiStateDelegate.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/UiStateDelegate.kt#L26)）。

The default master permission level is `ASK`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/UiStateDelegate.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/UiStateDelegate.kt#L31)）。

`PendingMessageQueueStore`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt#L16)) is an internal class that stores the send queue by session.

Message id is used `AtomicLong` generate([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt#L18)）。

`consumeAutoDequeueSignal`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt:71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt#L71)) Only when all four conditions are met will the team be allowed to leave the team automatically.

`removeChat`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/PendingMessageQueueStore.kt#L89)) clears the queue when deleting a session.

`toggleFloatingMode`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/FloatingWindowDelegate.kt:162`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/FloatingWindowDelegate.kt#L162)) is the entrance to switch the floating window mode.

Floating window service experience `startForegroundService` start([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/FloatingWindowDelegate.kt:180`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/FloatingWindowDelegate.kt#L180)）。

`INITIAL_MODE`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/FloatingWindowDelegate.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/FloatingWindowDelegate.kt#L219)) transparently transmits the initial mode via intent extra.

`findMentionTokens`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MentionTokenUtils.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MentionTokenUtils.kt#L47)) to find the mention token scope.

`findCommittedMentionTokens`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MentionTokenUtils.kt:86`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MentionTokenUtils.kt#L86)) only takes submitted tokens.

`generateMessageImage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt#L81)) to render the selected message as a long image for sharing.

Empty message list throws `IllegalArgumentException`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt:110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt#L110)）。

Fixed waiting before taking screenshot `delay`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt:350`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt#L350)）。

Picture writes `shared_images` Directory ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt:403`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/util/MessageImageGenerator.kt#L403)）。

`formatFileSize`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/attachments/AttachmentUtils.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/attachments/AttachmentUtils.kt#L8)) format by B/KB/MB/GB.

`getDisplayName`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/attachments/AttachmentUtils.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/attachments/AttachmentUtils.kt#L18)) Default 20 character truncation retains extension.

`ConfigurationScreen`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/ConfigurationScreen.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/ConfigurationScreen.kt#L28)) is the API Key first configuration page.

Enter the `normalize` normalized ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/ConfigurationScreen.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/ConfigurationScreen.kt#L38)）。

The main button presses the input state to save and pop up. `TokenInfoDialog` Switch between ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/ConfigurationScreen.kt:155`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/ConfigurationScreen.kt#L155)）。

`ApiKeyFormatValidator`（[`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt#L4)) of `normalize` Remove leading and trailing whitespace.

## Key symbols (original English name)

Interface layer:`AIChatScreen`、`ChatInputBottomBar`、`ChatScreenContent`、`ClassicChatSettingsBar`、`AgentChatInputSection`、`ClassicChatInputSection`、`ChatHistorySelector`、`MentionSuggestionOverlay`、`ConfigurationScreen`、`TokenInfoDialog`。

Status layer:`ChatViewModel`、`UiStateDelegate`、`PendingMessageQueueStore`、`PendingMessageQueueState`、`FloatingWindowDelegate`、`ChatHistoryDisplayMode`、`InputProcessingState`、`ActiveMentionTrigger`。

Tools:`MentionTokenUtils`、`MentionTokenRange`、`MessageImageGenerator`、`AttachmentUtils`、`ApiKeyFormatValidator`、`ChatInputHookRegistry`、`ChatViewHookPluginRegistry`、`SharedIncomingContentHandler`、`LocalWebServer`。

## Input → Process → Output call chain

### Link 1: User sends a message

1. Input: The user is `ChatInputBottomBar`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1481`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1481)) Enter text and click Send.
2. Treatment: go first `dispatchSubmitRequested`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1717`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1717)) to do plug-in hook verification.
3. Processing:`BLOCK` When the queue item is restored to the queue to be sent and prompted ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1729`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1729)）。
4. Processing: If there is no objection, adjust the `sendUserMessage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:1460`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L1460)), put it away first `hideMentionSuggestionPanel` Re-entrust sending.
5. Output: The streaming results flow back to the interface through the state,`animateScrollTo` roll to `maxValue`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:675`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L675)）。

### Link 2: The user switches away and comes back during AI reply

1. Input: The user switches to another session, and the original session continues to stream output in the background.
2. Processing:`currentChatIsLoading`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:267`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L267)) use `combine` Only reflects the loading state of the current session.
3. Output: When switching back to the original session, the interface gets the latest message list from the status stream and renders it, without any state confusion.

### Link 3: External application sharing content comes in

1. Input: External applications share files or text to Operit.
2. Processing:`SharedIncomingContentHandler`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:380`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L380)) catches and transfers the status layer.
3. Processing:`resolveTargetChatIdForSharedContent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2004`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2004)) determine the target session.
4. Processing: Shared files are processed one by one with intervals `delay`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt:2110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt#L2110)）。
5. Output: The content appears in the input area of the target session and waits for the user to confirm sending.

## Source

- Source code repository: Operit (AAswordman/Operit), commit dbf71916fae9750cfdc9f9a774f5a0fee56633fb
- 10 seed files: ui/features/chat/screens/AIChatScreen.kt (line 2087), screens/ConfigurationScreen.kt (line 234), viewmodel/ChatViewModel.kt (line 3199), viewmodel/UiStateDelegate.kt (line 95), viewmodel/PendingMessageQueueStore.kt (line 105) 100% Read the full text and register it at tracking/read-status.json
- Fact list: ui-chat-screen.facts.json (81 items); code walkthrough: ui-chat-screen.quality.json (9 items)
