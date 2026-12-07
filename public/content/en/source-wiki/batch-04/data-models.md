## Overview

`data/model/` with `data/mnn/` It is the "dictionary" of the Operit data layer: 53 Kotlin files define the structure of cross-layer transmission of chat messages, memories, role cards, workflows, model configurations, etc.`data/mnn/` 1 file manages the download and status of the local MNN model. The UI layer, Room database, ObjectBox database, and network layer all speak to these classes.

The core design is divided into three lines:

- Chat line: The UI takes the message class, drops it into the Room entity, and exports the archive class.
- Memory line:`Memory` It is an ObjectBox entity, which is woven into a knowledge graph with labels, attributes, and links. The vector is stored into bytes through a converter.
- Configuration line: A model configuration goes to 38 suppliers; the local MNN model is downloaded, resumed and statused by the downloader.

Related pages: \[\[data-model\|Data model (overview)\]\].

## A quick look at AI

**Core symbol list**

- `ChatMessage` ——The UI layer carrier of chat messages [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt#L10)
- `ChatEntity` ——Room chat entity, corresponding to the chats table [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L11)
- `MessageEntity` ——Room message entity, corresponding to messages table [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L21)
- `MessageVariantEntity` ——Message variant entity [`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L23)
- `Memory` —— ObjectBox core memory unit [`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L18)
- `Embedding` ——Vector wrapper class for FloatArray [`app/src/main/java/com/ai/assistance/operit/data/model/Embedding.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Embedding.kt#L9)
- `EmbeddingConverter` —— ObjectBox converter for vectors and byte arrays [`app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingConverter.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingConverter.kt#L9)
- `ModelConfigData` ——Complete set of model configurations [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L95)
- `ApiProviderType` —— 38 API provider enumerations [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L7)
- `Workflow` ——Automated workflow [`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L11)
- `WorkflowNode` ——Workflow sealed node base class [`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L42)
- `CharacterCard` ——Character Card Room entity [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L42)
- `MnnModelDownloadManager` ——MNN model download and status management singleton [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L96)

**main entrance**: news goes `ChatMessage`, memory goes `Memory`, configure and go `ModelConfigData`, the local model uses the downloader `getInstance`。

**Data flow in one sentence**: UI uses message class and session class, and transfers them to Room entity after being dropped; used for memory `Memory` Enter the ObjectBox, and the vector is stored in bytes through the converter; the model configuration is directly connected to each supplier's API, and the local MNN model is managed by the downloader.

## core mechanism

### Message: UI classes detached from database entities

- `ChatMessage` Yes `@Serializable` 's chat messages [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt#L10)
- streaming content `contentStream` Not involved in serialization, this class implements `Parcelable` to pass across processes [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt#L31)
- timestamp by `next` distribute, use `AtomicLong` Add CAS loop to ensure monotonic increase within the process [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt#L14)
- The externally passed timestamp is `observe` Combined water level line [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt#L24)
- Message entity foreign key points to `ChatEntity`, delete cascade [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L14)
- session entity `displayOrder` Default is `-createdAt`, natural reverse order [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L19)
- `toChatMessage` Restore entities to UI layer messages [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L43)
- `fromChatMessage` Construct entities from UI layer messages [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L68)
- `toChatHistory` Convert millisecond timestamp to LocalDateTime in system time zone [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L30)
- `fromChatHistory` Construct ChatEntity entity from ChatHistory [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L62)
- If displayOrder is non-zero, keep the original value, otherwise take the negative current time. `-now` [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L83)

### Message variants: multiple versions with the same timestamp

- unique index `chatId`、`messageTimestamp`、`variantIndex` Ensure that variants are not duplicated [`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L18)
- `applyTo` Backfill variant content as message [`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L38)

### Memory: ObjectBox graph

- `credibility` with `importance` The default is `0.5f` [`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L27)
- `folderPath` Create index, can be empty, empty means uncategorized [`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L42)
- `tags`、`properties`、`links` use `ToMany` hanging on memory [`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L57)
- `@Backlink` Reverse detection `backlinks` with `documentChunks` [`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L64)
- `MemoryLink` of `type` Default `related`，`weight` Default `1.0f` [`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:93`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L93)
- `source` with `target` Memories pointing to both ends of the association [`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L100)

### Vector: byte access

- `convertToDatabaseValue` Write by float 4 bytes each `ByteArray` [`app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingConverter.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingConverter.kt#L19)
- `embedding` by `EmbeddingConverter` Convert to byte library [`app/src/main/java/com/ai/assistance/operit/data/model/DocumentChunk.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/DocumentChunk.kt#L20)
- `Embedding` use `contentEquals` Properly compare floating point array contents [`app/src/main/java/com/ai/assistance/operit/data/model/Embedding.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Embedding.kt#L14)

### Model configuration: One configuration travels across suppliers

- `fromProviderTypeId` Case-insensitive matching of enumeration names, empty string returns null [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L47)
- `apiProviderType` Default `DEEPSEEK` [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L99)
- `keyRotationMode` Optional `ROUND_ROBIN` or `RANDOM` [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L105)
- Default `maxTokens` for 4096,`temperature` is 1.0f [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:118`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L118)
- `DEFINITIONS` Contains 7 standard parameter definitions [`app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt#L50)
- `getModelByIndex` Get values from a comma-separated model name string by index, falling back to the first one when out of bounds [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:217`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L217)

### Workflow: sealed node tree

- `TriggerNode` is the trigger node [`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L55)
- `triggerType` The default value is `manual` [`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L61)
- `ParameterValue` only `StaticValue` with `NodeReference` Two kinds [`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L161)
- `ExtractNode` is the extraction node [`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:134`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L134)
- `mode` Default `ExtractMode.REGEX` [`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L141)
- `WorkflowExecutionRecord` of `runId` Default random UUID [`app/src/main/java/com/ai/assistance/operit/data/model/WorkflowExecutionLog.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/WorkflowExecutionLog.kt#L31)

### Character Card: Room entity compatible with tavern format

- `TavernCharacterCard` It is a tavern character card format [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:86`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L86)
- `schema` fixed to `operit_character_card_v1` [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:117`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L117)
- `normalized` Remove empty list entries and remove duplicates [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L14)

### MNN model download: state machine plus breakpoint resume

- `DownloadState` There are six states [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L79)
- `MODEL_DIR` for the Download/Operit/models/mnn public directory [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L113)
- The model market address points to model\_market.json of meta.alicdn.com [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L108)
- Fall back to local cache when request fails or is abnormal [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:246`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L246)
- Ignore repeated calls when already downloading or connecting [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:345`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L345)
- Send HEAD request first to get Content-Length [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:414`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L414)
- If the file already exists and the size matches, the download will be skipped. [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:432`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L432)
- use `Range` Request header to implement breakpoint resume transmission [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:463`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L463)
- Progress updated every 500ms [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:517`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L517)
- Single file download completed `renameTo` Validate and clean up persistent state [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:541`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L541)
- `pauseDownload` Set pause flag [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:563`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L563)
- `cancelDownload` Cancel task and return to Idle [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:567`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L567)
- `deleteModel` Recursively delete model folders and clean persistence state [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:573`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L573)
- `getDownloadedModels` Return model folders in reverse order of modification time [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:598`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L598)

### Archive and export

- The archive type is `operit_chat_archive`，`CURRENT_FORMAT_VERSION` for 2 [`app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt#L14)
- `fromChatHistory` Construct archive chat from session [`app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt#L64)
- `MemoryExportData` of `version` Default is 1.0 [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt#L68)
- `ImportStrategy` is an import strategy enumeration [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt#L80)
- `SKIP`: Skip existing memory [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt#L84)
- `UPDATE`: Update existing memory [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt#L89)
- `CREATE_NEW`: Create new record even if UUID is the same [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt#L94)
- `DateSerializer` Serialize Date to Long timestamp [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt#L16)

## key symbols

- `ActivePrompt` It is a sealed interface, and each of the two subclasses carries an id. [`app/src/main/java/com/ai/assistance/operit/data/model/ActivePrompt.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ActivePrompt.kt#L3)
- `ChatMessageDisplayMode` is an enumeration, with only two values: NORMAL and HIDDEN\_PLACEHOLDER [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageDisplayMode.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageDisplayMode.kt#L6)
- `ChatTurnOptions` Controlling single-turn conversation behavior [`app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt#L3)
- `InputProcessingState` Is the UI state sealed class [`app/src/main/java/com/ai/assistance/operit/data/model/InputProcessingState.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/InputProcessingState.kt#L9)
- `AITool` are AI available tools [`app/src/main/java/com/ai/assistance/operit/data/model/AITool.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/AITool.kt#L12)
- `ToolInvocation` Logging tool calls in AI replies [`app/src/main/java/com/ai/assistance/operit/data/model/AITool.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/AITool.kt#L20)
- `ToolResult` Record tool execution results [`app/src/main/java/com/ai/assistance/operit/data/model/AITool.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/AITool.kt#L29)
- `FunctionType` Enumerate 11 function types [`app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt#L4)
- `PromptTag` Is a Room entity with the table name prompt\_tags [`app/src/main/java/com/ai/assistance/operit/data/model/PromptTag.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/PromptTag.kt#L10)
- `ToolParameterSchema` Define tool parameters mode [`app/src/main/java/com/ai/assistance/operit/data/model/ToolPrompt.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ToolPrompt.kt#L6)
- `SystemToolPromptCategory` Spell a group of related tools into a system prompt word [`app/src/main/java/com/ai/assistance/operit/data/model/ToolPrompt.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ToolPrompt.kt#L74)
- `MemorySpace` is long-term memory metadata [`app/src/main/java/com/ai/assistance/operit/data/model/MemorySpace.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemorySpace.kt#L12)
- `MemorySearchConfig` The default keywordWeight is 10.0f [`app/src/main/java/com/ai/assistance/operit/data/model/MemorySearchConfig.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemorySearchConfig.kt#L9)
- `MemoryAutoSaveCandidate` Is a candidate for memory auto-save [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryAutoSaveCandidate.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryAutoSaveCandidate.kt#L9)
- `STATUS_PENDING` Status constants are defined in companion objects [`app/src/main/java/com/ai/assistance/operit/data/model/MemoryAutoSaveCandidate.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MemoryAutoSaveCandidate.kt#L21)
- `CharacterGroupCard` It’s a group role card [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterGroupCard.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterGroupCard.kt#L14)
- `CustomEmoji` Only fileName is saved but no path is saved. [`app/src/main/java/com/ai/assistance/operit/data/model/CustomEmoji.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CustomEmoji.kt#L18)
- `DragonBonesModel` Is the skeletal animation model metadata [`app/src/main/java/com/ai/assistance/operit/data/model/DragonBones.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/DragonBones.kt#L24)
- `ModelParameter` is a generic model parameter [`app/src/main/java/com/ai/assistance/operit/data/model/ModelParameter.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelParameter.kt#L6)
- `ApiKeyInfo` is the API Key details [`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt#L33)
- `isValid` Requires key to be non-empty and all printable ASCII [`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt#L6)
- `BillingMode` There are two billing methods: TOKEN and COUNT. [`app/src/main/java/com/ai/assistance/operit/data/model/BillingMode.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/BillingMode.kt#L7)
- `providerModel` Splice provider and model with colons [`app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt#L30)
- `TokenStatsModelEntity` Record million token pricing [`app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt#L9)
- `SerializableColorScheme` is a serializable color scheme [`app/src/main/java/com/ai/assistance/operit/data/model/SerializableColorScheme.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/SerializableColorScheme.kt#L9)
- `toSerializable` Convert the Compose color value to Long and save it [`app/src/main/java/com/ai/assistance/operit/data/model/SerializableColorScheme.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/SerializableColorScheme.kt#L41)
- `OperitNodeInfo` Is a serializable accessibility node replacement class [`app/src/main/java/com/ai/assistance/operit/data/model/OperitNodeInfo.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/OperitNodeInfo.kt#L10)
- `getBounds` Parse square bracket coordinates into Rect, return null on failure [`app/src/main/java/com/ai/assistance/operit/data/model/OperitNodeInfo.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/OperitNodeInfo.kt#L47)
- `AttachmentInfo` Describe chat message attachments [`app/src/main/java/com/ai/assistance/operit/data/model/AttachmentInfo.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/AttachmentInfo.kt#L7)
- `AiReference` is a quote in an AI reply [`app/src/main/java/com/ai/assistance/operit/data/model/AiReference.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/AiReference.kt#L10)
- `WorkflowExecutionLogEntry` Record a single workflow log [`app/src/main/java/com/ai/assistance/operit/data/model/WorkflowExecutionLog.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/WorkflowExecutionLog.kt#L22)
- `resolvedDisplayMode` Fallback to NORMAL if parsing fails [`app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageLocatorPreview.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageLocatorPreview.kt#L11)
- `isReady` It is required to be enabled and endpoint, apiKey and model are not empty. [`app/src/main/java/com/ai/assistance/operit/data/model/CloudEmbeddingConfig.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CloudEmbeddingConfig.kt#L15)
- `EmbeddingDimensionUsage` Statistical memory and vector dimension distribution of blocks [`app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingDimensionUsage.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingDimensionUsage.kt#L8)
- `LegacyUserProfile` Only retain data for subsequent migrations [`app/src/main/java/com/ai/assistance/operit/data/model/LegacyUserProfile.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/LegacyUserProfile.kt#L7)
- `WorkspaceRenameResult` Triplet that records workspace renames [`app/src/main/java/com/ai/assistance/operit/data/model/WorkspaceRenameResult.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/WorkspaceRenameResult.kt#L3)
- `MnnModel` is a model market entry [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L29)
- `PersistentDownloadState` Persistent download status [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L65)

## call chain

1. Message drop: input message object → `fromChatMessage` Convert to entity → write to Room messages table [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L68)
2. Message reading: Enter Room line → `toChatMessage` Restore → Output UI layer message [`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L43)
3. Session drop-down: Enter the session object → `fromChatHistory` Convert entity → output session entity [`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L62)
4. Vector access: input vector attributes → `convertToDatabaseValue` Convert to bytes → output into ObjectBox [`app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingConverter.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingConverter.kt#L21)
5. Model download: Input market JSON → Download entrance branch → Resume breakpoint → Rename takes effect [`app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt:345`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt#L345)
6. Chat Archives: Enter Conversations and Messages → `fromChatHistory` construct archive → output archive JSON [`app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt#L64)

## Source

- `app/src/main/java/com/ai/assistance/operit/data/mnn/MnnModelDownloadManager.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/AITool.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ActivePrompt.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/AiReference.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/AttachmentInfo.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/BillingMode.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/CharacterCardChatStats.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/CharacterGroupCard.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/CharacterGroupChatStats.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatHistory.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatMessage.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageDisplayMode.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageLocatorPreview.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocator.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ChatTurnOptions.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/CloudEmbeddingConfig.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/CustomEmoji.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/DocumentChunk.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/DragonBones.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/Embedding.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingConverter.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/EmbeddingDimensionUsage.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/FunctionType.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/InputProcessingState.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/LegacyUserProfile.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MemoryAutoSaveCandidate.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MemorySearchConfig.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MemorySearchDebugInfo.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MemorySpace.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ModelParameter.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/OpenAIModels.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/OperitChatArchive.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/OperitNodeInfo.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/PromptFunctionType.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/PromptTag.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ProviderIdentityUtils.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/SerializableColorScheme.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/SerializableTypography.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/ToolPrompt.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/WorkflowExecutionLog.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/WorkspaceRenameResult.kt`
