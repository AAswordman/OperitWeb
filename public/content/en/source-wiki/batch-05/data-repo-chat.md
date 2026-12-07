# Chat history warehouse

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page is about: The manager of Operit chat records in the "data layer"——`ChatHistoryManager`。

It is the only read-write facade between the Room database and the upper-layer business: session metadata (title, grouping, locking, pinning, role card binding, workspace), messages, multiple versions of AI answers, import and export, all go through it. All App via `ChatHistoryManager.getInstance(context)` Get the global singleton; the main caller on the business side is `ChatHistoryDelegate`（`services/core`）。

The bottom layer is three Room tables:`chats`(conversation),`messages`(message),`message_variants`(Regenerated version of AI answer). Read away `ChatContentDao` Fragmented query (a single message is fragmented by 65\_536 characters to prevent CursorWindow from overflowing); four DAOs are written; concurrency control uses two levels of "global lock + session lock" `Mutex`. There is also a "current session ID" channel: use DataStore(`current_chat_id`) persistence, exposed to the outside world `currentChatIdFlow` Responsive streaming.

## A quick look at AI

- Core symbols:`ChatHistoryManager`(Single case facade),`ChatEntity`(session table entity),`ChatHistory`(UI side session model),`MessageEntity`(Message table entity),`ChatMessage`(UI side message model),`MessageVariantEntity`(Variant table entity),`OperitArchivedChat`(Export archive model),`chatHistoriesFlow`(session list stream),`currentChatIdFlow`(current session flow),`ChatImportResult`(import statistics)
- Main entrance:`ChatHistoryManager.getInstance(context)` → Each business suspension function; the business side facade is `ChatHistoryDelegate`
- Data flow in one sentence: Room three tables (chats/messages/message\_variants) → ChatDao/MessageDao/MessageVariantDao/ChatContentDao → `ChatHistoryManager` Flow and suspend functions → `ChatHistoryDelegate` /UI/Import-Export.

## core mechanism

### 1\. Singleton and database warm-up

`ChatHistoryManager` Constructor private,`getInstance` use `@Volatile` + `synchronized` Double checked lock returns singleton.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:92`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L92)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L103)

`init` Create an independent IO coroutine and call it `chatDao.getAllChats().first()` Make a real query and trigger Room initialization in advance.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:430`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L430)

### 2\. Three tables and data model

- `ChatEntity` mapping table `chats`, primary key `id` Default random UUID;`displayOrder` Default `-createdAt`, that is, new sessions are ranked first.
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L10)
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L12)
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L20)
- `MessageEntity` mapping table `messages`, the foreign key points to `chats.id` and `onDelete = CASCADE`, in `(chatId)` and `(chatId, timestamp)` Build index;`orderIndex` Maintain message order;`displayMode` Default `NORMAL`；`isFavorite` Default false.
  [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L10)
  [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L19)
  [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L27)
- `MessageVariantEntity` mapping table `message_variants`, foreign keys are also cascaded to `chats`, in `(chatId, messageTimestamp, variantIndex)` Build a unique index;`applyTo` Overlay variant content onto the base message.
  [`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L9)
  [`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L20)
  [`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L40)
- `ChatHistory` is the UI side model:`id` Default random UUID, including `title`、`messages`、`group`、`displayOrder`、`workspace`/`workspaceEnv`、`parentChatId`、`characterCardName`、`characterGroupId`、`locked`、`pinned`。
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatHistory.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatHistory.kt#L10)
- `ChatMessage` of `sender` value `"user"` / `"ai"`(Also `"summary"` used to summarize the message);`timestamp` Go by default `ChatMessageTimestampAllocator.next()` allocate;`selectedVariantIndex` A value of 0 indicates the original answer, and a value greater than 0 indicates the selected reproduced version; `observe` Synchronize external timestamps into the dispatcher.
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt#L11)
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt#L13)
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt#L15)
  [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt#L35)

`ChatMessageTimestampAllocator` Use CAS loop to ensure that the timestamps of new messages in the same process increase monotonically and do not repeat;`observe` Used to push the dispenser water level higher when importing external timestamps.
[`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt#L14)
[`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt#L24)

### 3\. Two-level concurrency lock

Write operations are divided into two levels of locking:`globalMutex` global lock,`chatMutexes` is broken down by session ID `Mutex` pool.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:446`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L446)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:449`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L449)

Add, delete, and modify a single session (adding messages, deleting messages, changing titles, variant management, etc.) `chatMutex(chatId)`;Batch operations across sessions (`updateChatOrderAndGroup` sort grouping,`createBranch` Build a branch) and go `globalMutex`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:887`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L887)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:902`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L902)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1747`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1747)

`createNewChat` Inserting a new session does not pass any level of locking (see code walkthrough).

### 4\. Session list and current session

`chatHistoriesFlow` put `chatDao.getAllChats()` mapped to `ChatHistory` List again `stateIn(Lazily)` Share. Note `toChatHistory()` The message list is always empty - the comment states "Do not load complete messages to improve sidebar performance".
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:502`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L502)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:471`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L471)

Session list SQL by `pinned DESC, displayOrder ASC` Sort: Put to the top, then in order of display.
[`app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt#L17)

The current session ID exists in DataStore(`current_chat_id`），`currentChatIdFlow` Exposed to the outside world; if the read fails `IOException` Then fall back to the empty preference (no error is thrown).
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L76)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:572`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L572)

`setCurrentChatId` / `clearCurrentChatId` Write DataStore.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1425`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1425)

### 5\. Message hydration (hydrate)

`hydrateMessages` Press the variant `messageTimestamp` Grouping back messages:`selectedVariantIndex == 0` Use base messages; use if greater than 0 `MessageVariantEntity.applyTo` Overlay the content, model, token, etc. of the selected variant onto the base, and calculate `variantCount = 变体数 + 1`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:139`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L139)

bring `chatId` The overload first pulls variants according to the timestamp range of visible messages to avoid a full table scan.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L161)

### 6\. Write path: delete first, then insert, append, update

- `saveChatHistory`(For full saving/importing): First delete all messages and variants of the conversation in the conversation lock, and then insert them in batches.**No package transaction**, crashing in the middle will lose the entire session message (see code walkthrough).
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:609`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L609)
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:669`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L669)
- `addMessage`(Single append):`orderIndex = 该会话最大 orderIndex + 1`, then refresh the session `updatedAt`。
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:887`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L887)
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:705`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L705)
- `updateMessage`(Commonly used in streaming updates): When the selected variant is greater than 0, only the variant row is updated and returned early; when updating the base, the session metadata timestamp is refreshed only if it is "non-streaming" or "the original content is empty and the new content is not empty"; if the message with the same timestamp is not found, it is inserted instead.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1131)
- `deleteMessage`: First delete the variant of the message, then delete the message line, and then refresh the session metadata.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:994`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L994)
- `deleteMessagesFrom`: Delete messages and variants (for truncation) on or after the specified timestamp.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1317`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1317)
- `clearChatMessages`: Clear all messages and variants in the session, and reset the token count to zero.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1351`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1351)

### 7\. Variation (multiple versions of answers) management

- `addMessageVariant`: Only allowed to add variants to AI messages; new variant number = number of existing variants + 1; return `AddedMessageVariant`(Newly selected serial number + message after hydration).
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1249`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1249)
- `selectMessageVariant`: Switch the selected variant; when the serial number is greater than 0, first verify the existence of the variant.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1290`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1290)
- `deleteMessageVariant`: When deleting the variant with serial number 0, promote the first variant to the base and renumber it as a whole; when deleting other variants, delete and renumber it, and roll back the selected sequence number according to the rules (if there is a variant behind it, it will point to the deleted position, otherwise it will go back one space, and the minimum is 0).
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1020`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1020)
- `setMessageFavorite`: Return directly when the collection status is the same, without writing to the library.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1229`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1229)

There is verification when importing archives `validateArchivedMessageVariants`: Messages containing variants must be sent by AI; variant serial numbers must be positive and non-repeating; the selected serial number must exist.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:579`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L579)

### 8\. Anchor insertion and summary message

`resolveAnchoredMessageLocked` Supports insertion between two messages before and after: double anchor points take the midpoint of the timestamp `(before + after) / 2`; Only the front anchor point is `+1ms`, only the rear anchor point is `-1ms`. If the anchor point does not exist, the order is illegal, or the midpoint interval is less than 1ms, all will be rejected and a warn log will be printed; if there is no anchor point in a non-empty session, insertion will also be refused.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:729`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L729)

`addSummaryMessageBetweenSliceNeighbors` Check before inserting: adjacent message already exists `sender == "summary"` If necessary, cancel it to avoid repeated summaries.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:830`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L830)

To summarize the read side of the message:`getLatestSummaryTimestamp` check `sender = 'summary'` the maximum timestamp;`loadRuntimeChatMessages` / `loadMessagesAfterLatestSummaryInRange` Only loads messages after the latest summary, controlling the context window.
[`app/src/main/java/com/ai/assistance/operit/data/dao/MessageDao.kt:106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/MessageDao.kt#L106)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2426`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2426)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2379`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2379)

### 9\. Branch

`createBranch` Copy parent session metadata (`parentChatId` Points to the parent ID,`locked=false`，`pinned=false`), using SQL `INSERT INTO ... SELECT` Copy messages and variants in batches to the specified timestamp (inclusive), and then set the new branch as the current session.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1747`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1747)
[`app/src/main/java/com/ai/assistance/operit/data/dao/MessageDao.kt:147`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/MessageDao.kt#L147)

`getBranches` / `getBranchesFlow` press `parentChatId` Check the branch list.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1812`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1812)

### 10\. Lock, pin and delete protection

- `deleteChatHistory`: Returns false when the session is locked and does not delete it; if the current session is deleted after deletion, the current session ID in the DataStore will be cleared.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1463`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1463)
- `canDeleteChatHistory`: Returns false if the session does not exist or is locked (false will also be returned if the check fails).
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1450`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1450)
- `updateChatLocked` / `updateChatPinned` Change locked/pinned status.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:681`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L681)
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:694`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L694)
- `deleteGroup(groupName, deleteChats=true, ...)`:SQL only deletes unlocked sessions (`locked = 0`), the locked session is retained and only removed from the group.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:956`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L956)
  [`app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt#L120)
- `deleteChatsByCharacterCardBinding`: Delete unlocked sessions of a certain role card (or unbound) in batches; if the current session is within the deletion range, clear the current session ID as well.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2727`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2727)

### 11\. Grouping, role cards, group binding

- `getChatHistoriesByCharacterCard`: The default character card returns the "character card + unbound" session; the non-default card only returns the card session.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:540`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L540)
  [`app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt:167`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt#L167)
- `updateGroupName` / `deleteGroup` Supports limited role cards (SQL batch), or acts on all groups with the same name.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:929`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L929)
- `clearCharacterCardBinding` Leave the session where the deleted character card is bound blank;`reassignChatsToCharacterCard` Transfer sessions from a certain card (or unbound) to a new card in batches and return the number of affected rows.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2326`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2326)
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2341`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2341)
- Batch interface (empty list returns 0 directly):`assignCharacterCardToChats`、`assignCharacterGroupToChats`、`clearCharacterGroupBindingForChats`、`assignGroupToChats`、`renameCharacterCardInChats`、`renameRoleNameInMessages`。
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2772`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2772)
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2870`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2870)
- `characterCardStatsFlow` / `characterGroupStatsFlow`: Count the number of conversations and messages by role card/group.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:529`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L529)

Note the SQL details:`updateChatCharacterCardName` will `characterGroupId` Set NULL,`updateChatCharacterGroupId` will `characterCardName` Set to NULL - a single session can only belong to one of the character cards or groups at the same time.
[`app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt:77`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt#L77)

### 12\. Rename workspace

`renameManagedWorkspace` Only renaming of "managed" workspaces is allowed: the name is not empty and does not contain `/` `\`, no `.`/`..`;The session must be bound to the workspace and `workspaceEnv` is empty; the directory must be in `filesDir/workspace` Down. Use after verification `File.renameTo` Change the directory name, and then update the session title and workspace path.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1554`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1554)

### 13\. Create a new session

`createNewChat` The title is "New Conversation + Hours:Minutes:Seconds"; the grouping is determined by "Explicitly Specified \> Inherited from a Session \> Not Grouped"; the default is set to the current session.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1492`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1492)

### 14\. Search and positioning preview

`searchChatIdsByContent`: first `\` `%` `_` Escape and go `LIKE ... ESCAPE '\'`(Case-insensitive), returns a collection of session IDs containing keywords.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1719`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1719)
[`app/src/main/java/com/ai/assistance/operit/data/dao/MessageDao.kt:228`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/MessageDao.kt#L228)

`loadChatMessageLocatorPreviews`: Get a lightweight preview of the first 48 characters of each message (`LOCATOR_PREVIEW_CHAR_COUNT = 48`), supports keyword search and positioning;`displayMode = HIDDEN_PLACEHOLDER` The content of the user message is left blank in the preview.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L95)
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2470`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2470)

### 15\. Long message segmented reading

`ChatContentDao` All text queries for `SUBSTR(content, 1, 65_536)` Only take the first 65\_536 characters, press again for very long messages `messageId` Segmented reading and spelling back ensure that a single line does not burst the CursorWindow.
[`app/src/main/java/com/ai/assistance/operit/data/dao/ChatContentDao.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/ChatContentDao.kt#L11)
[`app/src/main/java/com/ai/assistance/operit/data/dao/ChatContentDao.kt:423`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/ChatContentDao.kt#L423)

### 16\. Export

`exportChatHistoriesToDownloads(selectedChatIds, format, onProgress)`：

- The export directory is fixed to `OperitBackupDirs.chatDir()`(i.e. `backup/chat`); file name `chat_backup_yyyy-MM-dd_HH-mm-ss`;Deletes residual files and returns null on failure.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1894`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1894)
  [`app/src/main/java/com/ai/assistance/operit/data/backup/OperitBackupDirs.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/OperitBackupDirs.kt#L12)
- MARKDOWN: zipped, one per session `.md`; in the title `\/:*?"<>|` Replace with `_`, truncated if it exceeds 50 characters, duplicate names will be added `(1)` suffix.
  [`app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt#L19)
- JSON: Streaming Writing Operit Archives (`archiveType = "operit_chat_archive"`，`formatVersion = 2`, including `exportedAt`）。
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:204`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L204)
  [`app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt#L15)
  [`app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt#L16)
- HTML/TXT: Streaming long text export only when the total text character count reaches 4\_000\_000 (64KB write buffer, callback progress every 256KB, per session `yield()` Give up); if the value is lower than the threshold, all memory will be spliced.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L96)
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2048`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2048)
- CSV：`ChatHistoryCsv` Streaming writing,`format_version = "1"`, three types of records `chat` / `message` / `variant`, 48 columns; fields include `,` `"` Only add quotation marks when wrapping new lines. Double quotation marks within quotation marks are escaped as `""`。
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:246`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L246)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatHistoryCsv.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatHistoryCsv.kt#L15)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatHistoryCsv.kt:176`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatHistoryCsv.kt#L176)

Exporter details:

- `MarkdownExporter.exportSingle` write `<!-- chat-info: ... -->` Comment + YAML front matter, message button `## 👤 User` / `## 🤖 Assistant` Sectioning.
  [`app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt#L32)
- `TextExporter` Use 60-character wide separators, write the content in 64KB slices and call back the progress.
  [`app/src/main/java/com/ai/assistance/operit/data/exporter/TextExporter.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/TextExporter.kt#L16)
- `HtmlExporter` HTML escape titles, groups, and model names (`&` `<` `>` `"` `'`); the text is processed line by line,` ``` ` code fence transfer `<pre><code>`, and add the rest of the lines after escaping `<br>`。
  [`app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt:334`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt#L334)
  [`app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt:346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt#L346)

### 17\. Import

`importChatHistoriesFromUri(uri, format)`：

- MARKDOWN format first tries to parse by zip (each `.md` Entries go `MarkdownConverter`); if failed, press normal file reading again.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2164`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2164)
- OPERIT format streaming import `importOperitChatHistoriesStream`：`JsonReader` Decode element by element,`BEGIN_OBJECT` Viewed as an Operit archive (read `chats` array),`BEGIN_ARRAY` It is regarded as an old version of the session array; the empty message session skip count, the existing ID is marked as updated, and the new ID is marked as new.
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:355`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L355)
- Read the entire file in other formats as text and go `convertToOperitFormat`;Empty message session skip;Return `ChatImportResult(new, updated, skipped)`，`total = new + updated`。
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2278`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2278)
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2882`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2882)

`convertToOperitFormat` Distributed in format:

- OPERIT: kotlinx decoding first `List<ChatHistory>`, fallback on failure Gson (date format `yyyy-MM-dd'T'HH:mm:ss`）。
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2265`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2265)
- CHATGPT → `ChatGPTConverter`；CHATBOX → `ChatBoxConverter(context)`；MARKDOWN → `MarkdownConverter(context)`；GENERIC_JSON → `GenericJsonConverter()`; CLAUDE is not supported yet.**Fallback to universal JSON converter**;Unknown format throw `ConversionException`。
  [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2278`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2278)

Key points for each converter:

- `ChatGPTConverter`: from `current_node` along `parent` Backtrace `mapping` Restore the message chain; skip non-user-defined system messages and non-text content;`assistant` → `ai`;Model default `gpt-3.5-turbo`, supplier fills in `OpenAI`, fill in groups `Imported from ChatGPT`。
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatGPTConverter.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatGPTConverter.kt#L76)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatGPTConverter.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatGPTConverter.kt#L109)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatGPTConverter.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatGPTConverter.kt#L150)
- `ChatBoxConverter`: Supports object format (single session) and KV export format (`chat-sessions-list` + `session:<id>` key); directly throwing the top-level array is not supported; role normalization (system → user); used when there is no timestamp `base + index*100` Incremental; model default `chatbox`, supplier default `ChatBox`。
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatBoxConverter.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatBoxConverter.kt#L50)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatBoxConverter.kt:233`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatBoxConverter.kt#L233)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatBoxConverter.kt:166`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatBoxConverter.kt#L166)
- `MarkdownConverter`: The entire file is treated as one conversation; parsed `<!-- chat-info: -->` and `<!-- msg: user, model=..., timestamp=... -->` Annotation restores structure; role only accepts explicit names.
  [`app/src/main/java/com/ai/assistance/operit/data/converter/MarkdownConverter.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/MarkdownConverter.kt#L43)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/MarkdownConverter.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/MarkdownConverter.kt#L107)
- `GenericJsonConverter`: Supports dialogue array, message array, single dialogue object, and single message object;`system` → `user`; timestamp default `base + index*100`;Model default `unknown`, supplier default `imported`。
  [`app/src/main/java/com/ai/assistance/operit/data/converter/GenericJsonConverter.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/GenericJsonConverter.kt#L57)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/GenericJsonConverter.kt:175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/GenericJsonConverter.kt#L175)

Format detection before import:`ChatFormatDetector`(object singleton):

- `detectFormat(content)`: Blank content is directly UNKNOWN; the detection order is fixed—Markdown first, then CSV, then JSON (starting with `{`/`[` at the beginning), and finally defaults to plain text.
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt#L16)
- Markdown has two levels: strong and weak: after removing the blanks from any line, `<!-- chat-info:` / `<!-- msg:` There is a strong hit at the beginning; a weak match requires both `#` Title row and entire row match exactly `## User/Assistant/AI/System/Model/用户/助手/系统/模型`(optional Chinese and English colons, case-insensitive) dialogue mark.
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt#L126)
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt:142`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt#L142)
- CSV double condition: the first line is lowercase and contains one of timestamp/role/content/sender, and more than half of the lines contain commas.
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt:165`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt#L165)
- JSON key feature distribution:`mapping`+`current_node`→CHATGPT；`id`+`title`+`messages`+`createdAt`→OPERIT；`uuid`/`chat_messages`→CLAUDE；`role`+`content`→GENERIC\_JSON; empty array →GENERIC\_JSON; parsing error →UNKNOWN (parser `ignoreUnknownKeys = true`）。
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt#L82)
- `detectFormatByExtension(fileName)`: json→null (requires content detection), md/markdown→MARKDOWN, csv→CSV, txt→PLAIN\_TEXT, html/htm→UNKNOWN (import is not supported yet).
  [`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt:172`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt#L172)

`ChatFormat` Enum 9 values (OPERIT / CHATGPT / CHATBOX / CLAUDE / MARKDOWN / GENERIC\_JSON / CSV / PLAIN\_TEXT / UNKNOWN),`ExportFormat` 5 values (JSON/MARKDOWN/HTML/TXT/CSV).
[`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormat.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormat.kt#L8)
[`app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormat.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormat.kt#L38)

### 18\. Business side caller

`ChatHistoryDelegate` hold `ChatHistoryManager.getInstance(context)`, is the business layer facade: paging in reverse order of 80 items in a batch (`DISPLAY_WINDOW_QUERY_BATCH_SIZE = 80`) Assemble the current session display window, subscribe `chatHistoriesFlow` / `currentChatIdFlow` To do UI synchronization, switch to the alternative session before deleting the current session and then call `deleteChatHistory`。
[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L50)
[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L44)
[`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1061`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1061)

## key symbols

| symbol | Description |
|---|---|
| `ChatHistoryManager` | Single instance facade, the only read and write entrance to the chat record data layer |
| `chatHistoriesFlow` | Session list responsive flow (message list is always empty, used for sidebar) |
| `currentChatIdFlow` | Current session ID reactive stream (DataStore persistence) |
| `ChatEntity` | `chats` Table entities, session metadata |
| `ChatHistory` | UI side session model |
| `MessageEntity` | `messages` table entity |
| `ChatMessage` | UI side message model |
| `MessageVariantEntity` | `message_variants` Table entity, AI answers multiple versions |
| `OperitArchivedChat` / `OperitChatArchive` | Export archive model (`archiveType = "operit_chat_archive"`, version 2) |
| `ChatImportResult` | Import statistics (new/updated/skipped) |
| `AddedMessageVariant` | Add variant results (new selection number + post-hydration message) |
| `ChatExportProgress` / `ChatExportResult` | Long text export progress / export results (file path + number of sessions) |
| `ChatHistoryCsv` | CSV exporter (format\_version 1, three types of records) |
| `ChatFormat` / `ExportFormat` | Import format enum (9 values) / Export format enum (5 values) |
| `ChatFormatDetector` | Import format detection (object singleton: content detection + extension guessing) |
| `ChatFormatConverter` | converter interface (`convert` + `getSupportedFormat`） |
| `ChatMessageTimestampAllocator` | In-process monotonic timestamp allocator |
| `globalMutex` / `chatMutexes` | Global lock / per session lock pool |
| `ChatHistoryDelegate` | Business side facade (services/core) |

## Input → Process → Output call chain

### Link A: The user sends a message and persists it

1. Input:`ChatHistoryDelegate.addMessageToChat(message)`(streaming time `updateMessage`, new news goes `addMessage`）。
   [`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L50)
2. Processing:`ChatHistoryManager.addMessage` in `chatMutex(chatId)` Internal adjustment `persistMessageLocked`，`orderIndex` After taking the maximum value of the session + 1 `insertMessage`, refresh the session again `updatedAt`。
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:887`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L887)
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:705`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L705)
3. Output: Return persistent `ChatMessage`；`chatDao.getAllChats()` The Flow automatically pushes new lists and the UI sidebar refreshes.

### Link B: Import an Operit archive backup

1. Input:`importChatHistoriesFromUri(uri, ChatFormat.OPERIT)`。
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2164`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2164)
2. Processing:`importOperitChatHistoriesStream` use `JsonReader` Streaming session-by-session decoding (archive object read `chats` Array, the old version reads the top-level array);`consumeImportedChat` New/updated is determined by ID, and empty message sessions are skipped;`saveArchivedChat` → `saveChatHistoryInternal` Delete first and then insert in the session lock.
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:355`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L355)
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:303`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L303)
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:311`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L311)
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:609`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L609)
3. Output:`ChatImportResult(new, updated, skipped)`。
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2882`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2882)

### Link C: Export the selected session as a Markdown package

1. Input:`exportChatHistoriesToDownloads(selectedChatIds, ExportFormat.MARKDOWN, onProgress)`。
   [`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1894`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1894)
2. Processing:`loadDisplayHistories` Complete message → `MarkdownExporter.exportSingle` Generate Markdown per session (including `chat-info` comments and YAML front matter) → write `backup/chat/chat_backup_<时间>.zip`, file names are replaced with illegal characters, truncated to 50 characters, and duplicate names are removed.
   [`app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt#L32)
3. Output:`ChatExportResult(filePath, chatCount)`; Delete residual files and return null when exception occurs.

## Source

- `app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt`(Line 2889, seed of this page, read all)
- `app/src/main/java/com/ai/assistance/operit/data/dao/ChatDao.kt`(287 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/dao/MessageDao.kt`(245 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/dao/MessageVariantDao.kt`(82 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/dao/ChatContentDao.kt`(471 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatHistory.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt`(35 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormat.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatConverter.kt`(read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormatDetector.kt`(181 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/ChatGPTConverter.kt`(209 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/ChatBoxConverter.kt`(Line 327, read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/MarkdownConverter.kt`(290 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/GenericJsonConverter.kt`(209 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/converter/ChatHistoryCsv.kt`(198 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt`(496 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt`(132 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/exporter/TextExporter.kt`(201 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/data/backup/OperitBackupDirs.kt`(50 lines, read all)
- `app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt`(1696 lines, read all)
