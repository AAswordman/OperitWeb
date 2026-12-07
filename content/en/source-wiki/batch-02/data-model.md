# Data model (overview)

## Overview

Operit's persistent data is divided into three sets of storage engines: chat records and Token statistics **Room**(SQLite encapsulation), memory walking **ObjectBox**(NoSQL object library, divided into libraries according to memory space profile), configure preferences **DataStore Preferences**(key-value pair). Each of the three engines has a unique entrance: Room is `AppDatabase`, ObjectBox is `ObjectBoxManager`, the preference is each `*Preferences`/`*Manager` Versioned DataStore.

## A quick look at AI

List of core symbols (one per line `符号 — 一句话职责`）：

- `AppDatabase` — Application main database (Room), managing chat/message/Token statistics.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L38)
- `ObjectBoxManager` — Manage the object singleton of the ObjectBox memory library by profileId.[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L9)
- `AppDatabase.getDatabase` — Room single instance entrance, the library name is fixed as `app_database`。[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:442`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L442)
- `ObjectBoxManager.get` — Press profileId to get (or create) the memory space `BoxStore`。[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L13)
- `AppDatabase.getDatabase` + `messageDao()` — Chat history reading and writing entrance, go to Room via DAO.[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:114`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L114)
- `ObjectBoxManager.get(context, profileId)` — The memory warehouse takes the call point of the store.[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L90)
- `versionedPreferencesDataStore` — DataStore constructor with versioned schema migration, unified base for preferences.[`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L32)

Main entry function:`AppDatabase.getDatabase(context)`（Room）、`ObjectBoxManager.get(context, profileId)`（ObjectBox）。

Data flow in one sentence: Chat records and Token ledger are stored in Room `app_database` Library, memory stores ObjectBox in an independent directory according to profile, configuration preferences are stored in DataStore Preferences, and the three sets of engine read and write paths do not cross each other.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:445`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L445)

## core mechanism

### Room: A relational ledger for chat and tokens

- `AppDatabase` inheritance `RoomDatabase`，`@Database` The annotation declares 5 entities (ChatEntity, MessageEntity, MessageVariantEntity, TokenUsageRecordEntity, TokenStatsModelEntity), current version 21.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L38)
- Exposes 5 DAO accessors:`chatDao()`、`messageDao()`、`messageVariantDao()`、`chatContentDao()`、`tokenUsageDao()`。[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L40)
- There are 20 migration chains in total `Migration`, in `addMigrations` Register all at once, and upgrade the old version database to v21 step by step.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:516`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L516)
- Migrate from `MIGRATION_1_2` Start.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:517`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L517)
- Migrate to `MIGRATION_20_21` End, covering 20 levels in a row.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:536`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L536)
- The migration history is the history of functions: v2 adds session grouping, v3 adds sorting, v7 adds role cards, v8 records supplier/model names, v12 adds token and time-consuming columns, v14 builds AI reply multi-variant tables, v17 adds favorites, and v19 adds pins.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:359`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L359)
- v21 new `token_usage_records` Use the ledger table, and import the historical token data in the old message table into the new ledger.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L270)
- `token_usage_records` in `importKey` Build a unique index and support external import and deduplication.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:314`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L314)
- `validateRecoveryCopy` Copy the source database to an isolation file with a random name and then perform a schema self-check. This is the verification entry for database damage recovery.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:455`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L455)
- Delete before verifying `room_master_table`, forcing Room to compare the real table structure table by table instead of trusting a hash.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:485`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L485)

### ObjectBox: A NoSQL library for memoization

- `ObjectBoxManager` Is an object singleton, used internally `ConcurrentHashMap<String, BoxStore>` press `profileId` Cache the opened store.[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L10)
- `profileId` for `default` The directory name is `objectbox`(backwards compatible), other profiles are `objectbox_<profileId>`, the directory is in `context.filesDir` down, physically isolated from the Room.[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L24)
- Memory related entities Memory, MemoryAutoSaveCandidate, DocumentChunk annotation ObjectBox `Entity` Note, it is an ObjectBox entity - the memory data does not enter the Room.[`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L5)
- `ObjectBoxManager.delete` Closing the store first and then recursively deleting the entire directory is the only way to physically delete the memory data of the specified profile.[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L43)

### How many categories does data fall into, where does it exist, and who reads and writes it?

| data class | Where does it exist | who is reading and writing | Thin pages |
|---|---|---|---|
| Chat history (conversation/message/AI reply multiple variations) | Room `app_database` | `ChatHistoryManager` After 5 DAOs | [Room database and DAO](/#/v1/guide/wiki/batch-04/data-room-db)、[Chat history warehouse](/#/v1/guide/wiki/batch-05/data-repo-chat) |
| Memory (Memory Entries/Autosave Candidates/Document Blocks) | ObjectBox, divided into directories by profile | `MemoryRepository` by `ObjectBoxManager.get` | [memory warehouse](/#/v1/guide/wiki/batch-05/data-repo-memory) |
| Configuration preferences (model/API Key/character card/theme/voice, etc.) | DataStore Preferences (versioned migration) | each `*Preferences`/`*Manager` | [Model and API configuration](/#/v1/guide/wiki/batch-05/data-prefs-model)、[Character cards and personality configuration](/#/v1/guide/wiki/batch-05/data-prefs-character)、[Application Basics/Theme/Voice/Memory Search Configuration](/#/v1/guide/wiki/batch-05/data-prefs-app) |
| Token usage and pricing | Room `token_usage_records` + `token_stats_models` | `tokenUsageDao` Aggregation query | [Token usage statistics and model pricing data](/#/v1/guide/wiki/batch-05/data-stats-pricing) |
| Entity class definition | Kotlin data classes (`data/model/`） | References to each warehouse | [Data model and entity class](/#/v1/guide/wiki/batch-04/data-models) |
| Backup/Export/Restore | Documentation (archive package) | Backup export logic | [Data backup, recovery, import and export](/#/v1/guide/wiki/batch-05/data-backup-export) |
| MCP/plug-in/OAuth/announcement and other extended data | Respective warehouses and preferences | Corresponding Repository | [MCP service and plug-in bridging](/#/v1/guide/wiki/batch-05/data-mcp)、[OAuth and external API clients](/#/v1/guide/wiki/batch-05/data-api-oauth)、[Application updates and announcements](/#/v1/guide/wiki/batch-05/data-update-announce)、[Extend warehouse](/#/v1/guide/wiki/batch-05/data-repo-misc) |

Human translation: You can think of the data layer as three drawers - Room is a ledger drawer with a table that records "what was said and how many tokens were spent"; ObjectBox is a memory drawer divided by head, with one memory space (profile); DataStore is a labeled configuration drawer that records "which model to use, what the API Key is, and what the interface looks like." To delete a memory space, only delete its cell (`delete` Delete the directory) and the chat ledger will not be touched; conversely, clearing the chat history will not touch the memory.

## key symbols

- `APP_DATABASE_VERSION` — Database version number constant, currently 21.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L24)
- `ChatEntity` / `MessageEntity` / `MessageVariantEntity` — Room has three entities: conversation, message, AI reply and multiple variants.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L29)
- `TokenUsageRecordEntity` / `TokenStatsModelEntity` — Room has two entities: usage ledger and model pricing.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L32)
- `exportSchema` — Set to false to not export Room schema files.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L36)
- `MIGRATION_13_14` — The only table deletion in the migration chain:`DROP TABLE problem_records`。[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L150)
- `MIGRATION_14_15` Add to messages table `selectedVariantIndex` column, and create a new message\_variants table to store multiple variants of AI replies.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:157`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L157)
- `MIGRATION_20_21` — Create a new usage ledger and pricing table, and summarize and import historical token data.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:240`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L240)
- `getDatabase` — Room single instance entrance, double-checked and locked.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:442`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L442)
- `closeDatabase` — Close INSTANCE and leave it blank.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:548`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L548)
- `closeAll` — Close all ObjectBox stores and clear cache.[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L54)

## call chain

Link A (chat message drop-in: input → processing → output):

1. Input: The user or AI generates a chat message, which is handled by ChatHistoryManager.[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:114`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L114)
2. Processing: by `messageDao` Get the message DAO and write it into the messages table.[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L116)
3. Output: Room is persisted to app\_database; executed when reading back `(chatId, timestamp)` The federated index pulls history by session.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L206)

Link B (memory writing: input → processing → output):

1. Input: Generate a memory or automatic save candidate, which is taken over by MemoryRepository.[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L90)
2. Processing:`ObjectBoxManager.get(context, profileId)` Take this memory space exclusively `BoxStore`（`default` use `objectbox` Directory, other uses `objectbox_<profileId>`）。[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L24)
3. Output: write `context.filesDir` ObjectBox directory under , physically isolated from Room.[`app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt#L25)

Link C (Token usage accounting: input → processing → output):

1. Input: Once the AI request is completed, the number of input/output/cached tokens is generated.
2. Processing: by `tokenUsageDao` Write to the usage ledger (importKey only prevents duplication).[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L46)
3. Output: press `(provider, model, configId, occurredAtMs)` Joint index aggregation query, comparison `token_stats_models` Pricing schedules calculate fees.[`app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt:298`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt#L298)

## Related items

This page is an overview of the data chapter, with 13 detailed pages (click to go directly to the review page):

- [Room database and DAO](/#/v1/guide/wiki/batch-04/data-room-db)
- [Data model and entity class](/#/v1/guide/wiki/batch-04/data-models)
- [memory warehouse](/#/v1/guide/wiki/batch-05/data-repo-memory)
- [Chat history warehouse](/#/v1/guide/wiki/batch-05/data-repo-chat)
- [Extend warehouse](/#/v1/guide/wiki/batch-05/data-repo-misc)
- [Model and API configuration](/#/v1/guide/wiki/batch-05/data-prefs-model)
- [Character cards and personality configuration](/#/v1/guide/wiki/batch-05/data-prefs-character)
- [Apply basic configuration](/#/v1/guide/wiki/batch-05/data-prefs-app)
- [Token usage statistics and model pricing](/#/v1/guide/wiki/batch-05/data-stats-pricing)
- [Data backup, import and export](/#/v1/guide/wiki/batch-05/data-backup-export)
- [MCP service and plug-in bridging](/#/v1/guide/wiki/batch-05/data-mcp)
- [OAuth and external API clients](/#/v1/guide/wiki/batch-05/data-api-oauth)
- [Application updates and announcements](/#/v1/guide/wiki/batch-05/data-update-announce)
- [Tool registration and execution framework](/#/v1/guide/wiki/batch-02/core-tools-registry): tool result type `ToolResultData` The definition is not in the data layer, it belongs to the tool chapter.

## Source

- `app/src/main/java/com/ai/assistance/operit/data/db/AppDatabase.kt`
- `app/src/main/java/com/ai/assistance/operit/data/db/ObjectBox.kt`
- The following files are only read-only and are not registered as strictly read:`data/model/Memory.kt`、`data/model/MemoryAutoSaveCandidate.kt`、`data/repository/MemoryRepository.kt`、`data/repository/ChatHistoryManager.kt`、`data/preferences/VersionedPreferencesDataStore.kt`
