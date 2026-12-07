# appendix-room-field-spec (Room table field specification and data rescue)

> Seed:`data/model/` Next 5 Entities,`ui/recovery/`（Activity + ViewModel）、`data/recovery/RoomDatabaseHealthManager.kt`、`res/xml/shortcuts.xml`、AndroidManifest @ `dbf71916`

> In a word: If the database is broken, don’t rush to delete the entire table - this page gives you two things: ① The entrance and capabilities of the data rescue interface (press and hold the icon on the desktop to enter); ② The field-by-field specifications of the 5 Room tables, just follow them `UPDATE` Do atomic repairs.

## Overview

Human language: Operit’s chat, messages, and token ledgers are stored in Room (SQLite). If the library is broken (the upgrade is interrupted, a certain column is written, or the enumeration value is dirty), the crudest way to fix it is to delete the table, but the cost is data loss. The correct posture is: long press the desktop icon to enter**data rescue**Interface, first perform health check and positioning, and then use SQL console to make field-level atomic modifications. This page is the "read before repairing" field manual - what columns, types, and constraints does each table have? Write `UPDATE` Just copy it directly.

Relationship to other pages:`data-room-db`(Room database and DAO) Talk about the library level (version chain, DAO, migration);**This page talks about table level**(Field by field) + Rescue interface operation.

## A quick look at AI

- **5 tables**：`chats`、`messages`、`message_variants`、`token_usage_records`、`token_stats_models`(See field table below).
- **rescue entrance**: Long press the application icon on the desktop → shortcut "Data Rescue" → `DataRecoveryActivity`(Independent `:repair` process, action `com.ai.assistance.operit.action.OPEN_DATA_RECOVERY`）。
- **SQL console rules**：`SELECT`/`WITH`/`PRAGMA` Use query display at the beginning; other statements directly `execSQL`（`UPDATE`/`DELETE` available), returns the number of affected rows.
- **Health check/repair**：`RoomDatabaseHealthManager.inspect()`(quick\_check, user\_version, foreign key violation count);`repair()`(Rebuild the index, run the Room migration chain, and back up if damaged).
- **type mapping**：Kotlin `String`→`TEXT`、`Long`/`Int`→`INTEGER`、`Boolean`→`INTEGER`(0/1)、`Double`→`REAL`；`String?` Column can be empty.

## core mechanism

### Data rescue interface: entrance and capabilities

The entrance is Android App Shortcut (long press the icon on the desktop to pop up):`shortcutId="data_recovery"`, label "data rescue", intent action is `com.ai.assistance.operit.action.OPEN_DATA_RECOVERY`, target `DataRecoveryActivity`。
[`app/src/main/res/xml/shortcuts.xml:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/res/xml/shortcuts.xml#L26)
[`app/src/main/res/values/strings.xml:1504`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/res/values/strings.xml#L1504)
[`app/src/main/AndroidManifest.xml:292`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/AndroidManifest.xml#L292)

`DataRecoveryActivity` In Manifest `exported=true`, running on independent `:repair` Process - even when the library of the main process is locked, it can be repaired.
[`app/src/main/AndroidManifest.xml:286`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/AndroidManifest.xml#L286)
[`app/src/main/AndroidManifest.xml:289`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/AndroidManifest.xml#L289)

`DataRecoveryViewModel` Four sets of capabilities are provided:
- `runSql()`:SQL console.`sanitizeSql` Just do trim + remove the trailing semicolon;`isQueryStatement` Judgment `SELECT`/`WITH`/`PRAGMA` Display the query results at the beginning, and keep the same for everything else. `writableDatabase().execSQL(sql)` Execute and return `queryChanges()` Affects the number of rows.**`UPDATE`/`DELETE`/`INSERT` All are released directly**, which is the entry point for atomic modification.
  [`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt#L53)
  [`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt:356`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt#L356)
  [`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt:361`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt#L361)
- `exportRawSnapshot()` / `restoreRawSnapshot(uri)`: Original snapshot export and recovery.**Export a copy before changing the fields.**。
  [`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt#L107)
  [`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt#L137)
- `inspectStorage()` / `repairStorage()`: Storage inspection and repair, bottom layer `RoomDatabaseHealthManager`。
  [`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt:165`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt#L165)
  [`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt#L201)

### Health check and automatic repair

`RoomDatabaseHealthManager.inspect()` Return inspection report:`PRAGMA quick_check`、`readUserVersion`(Expect 21),`countForeignKeyViolations`（`foreign_key_check` violation count).
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:86`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L86)
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:524`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L524)
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:534`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L534)
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:541`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L541)

`repair()` Repair order: first `preserveDatabaseFiles` Back up the damaged library file, and then `rebuildIndexes`（`REINDEX`), then `runRoomMigrations` Run the entire Room migration chain.`onCorruption` Pull back to save money.
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:93`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L93)
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:564`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L564)
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:581`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L581)
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:590`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L590)
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:681`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L681)

### Table field specifications

#### chats（`ChatEntity`）

[`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt#L10)

| Column | SQLite type | Constraints/Defaults | Description |
|---|---|---|---|
| `id` | TEXT | PK, default random UUID | [`app/.../ChatEntity.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/.../ChatEntity.kt#L12) |
| `title` | TEXT | NOT NULL | |
| `createdAt` | INTEGER | Default current milliseconds | |
| `updatedAt` | INTEGER | Default current milliseconds | |
| `inputTokens` | INTEGER | Default 0 | |
| `outputTokens` | INTEGER | Default 0 | |
| `currentWindowSize` | INTEGER | Default 0 | |
| `group` | TEXT | available | ⚠ SQLite keyword, please use handwritten SQL `"group"` |
| `displayOrder` | INTEGER | Default `-createdAt` | List sort key |
| `workspace` | TEXT | available | |
| `workspaceEnv` | TEXT | available | |
| `parentChatId` | TEXT | available | The parent chat id of the branch conversation |
| `characterCardName` | TEXT | available | |
| `characterGroupId` | TEXT | available | |
| `locked` | INTEGER | 0/1, default 0 | after lock `deleteChatsInGroup` skip |
| `pinned` | INTEGER | 0/1, default 0 | Top priority |

#### messages（`MessageEntity`）

[`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L9)

| Column | SQLite type | Constraints/Defaults | Description |
|---|---|---|---|
| `messageId` | INTEGER | PK, self-increment | [`app/.../MessageEntity.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/.../MessageEntity.kt#L22) |
| `chatId` | TEXT | FK→`chats(id)`，**ON DELETE CASCADE** | Delete chat and automatically clear messages |
| `sender` | TEXT | NOT NULL | `user` / `ai` Wait |
| `content` | TEXT | NOT NULL | |
| `timestamp` | INTEGER | Default current milliseconds | |
| `orderIndex` | INTEGER | NOT NULL | message sequence |
| `roleName` | TEXT | Default `""` | |
| `selectedVariantIndex` | INTEGER | Default 0 | Currently selected reply version |
| `provider` | TEXT | Default `""` | |
| `modelName` | TEXT | Default `""` | |
| `inputTokens` | INTEGER | Default 0 | |
| `outputTokens` | INTEGER | Default 0 | |
| `cachedInputTokens` | INTEGER | Default 0 | |
| `sentAt` | INTEGER | Default 0 | |
| `outputDurationMs` | INTEGER | Default 0 | |
| `waitDurationMs` | INTEGER | Default 0 | |
| `completedAt` | INTEGER | Default 0 | |
| `displayMode` | TEXT | Default `"NORMAL"` | Illegal values will be `valueOf` Return to NORMAL, but it is recommended to repair the dirty data. |
| `isFavorite` | INTEGER | 0/1, default 0 | |

Index:`(chatId)`、`(chatId, timestamp)`。
[`app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt#L19)

#### message_variants（`MessageVariantEntity`）

[`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L8)

| Column | SQLite type | Constraints/Defaults | Description |
|---|---|---|---|
| `variantId` | INTEGER | PK, self-increment | [`app/.../MessageVariantEntity.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/.../MessageVariantEntity.kt#L24) |
| `chatId` | TEXT | FK→`chats(id)`，**ON DELETE CASCADE** | Note: The foreign key is for chat, not for messages. |
| `messageTimestamp` | INTEGER | NOT NULL | related to `messages.timestamp`(Logical association, not foreign key) |
| `variantIndex` | INTEGER | NOT NULL | Version number |
| `content` | TEXT | NOT NULL | |
| `roleName` | TEXT | Default `""` | |
| `provider` | TEXT | Default `""` | |
| `modelName` | TEXT | Default `""` | |
| `inputTokens` | INTEGER | Default 0 | |
| `outputTokens` | INTEGER | Default 0 | |
| `cachedInputTokens` | INTEGER | Default 0 | |
| `sentAt` | INTEGER | Default 0 | |
| `outputDurationMs` | INTEGER | Default 0 | |
| `waitDurationMs` | INTEGER | Default 0 | |
| `completedAt` | INTEGER | Default 0 | |

Index:`(chatId, messageTimestamp)`；**only** `(chatId, messageTimestamp, variantIndex)`——Only one line is allowed for the same message and the same version number.
[`app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt#L20)

#### token_usage_records（`TokenUsageRecordEntity`）

[`app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt#L8)

| Column | SQLite type | Constraints/Defaults | Description |
|---|---|---|---|
| `id` | INTEGER | PK, self-increment | [`app/.../TokenUsageRecordEntity.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/.../TokenUsageRecordEntity.kt#L17) |
| `importKey` | TEXT | Can be empty,**unique index** | Import deduplication keys |
| `occurredAtMs` | INTEGER | available | Occurrence time |
| `configId` | TEXT | NOT NULL | Empty string = global identity regardless of configuration |
| `provider` | TEXT | NOT NULL | |
| `model` | TEXT | NOT NULL | |
| `requestCount` | INTEGER | NOT NULL | |
| `uncachedInputTokens` | INTEGER | available | |
| `cachedInputTokens` | INTEGER | available | |
| `cacheWriteTokens` | INTEGER | available | |
| `totalInputTokens` | INTEGER | available | |
| `outputTokens` | INTEGER | available | |

Index:`(occurredAtMs)`、`(provider, model, configId, occurredAtMs)`, only `(importKey)`。
[`app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt#L11)

#### token_stats_models（`TokenStatsModelEntity`）

[`app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt#L5)

**Composite primary key** `(configId, provider, model)`, all three columns are TEXT NOT NULL.**The WHERE condition must bring all three columns**, otherwise it may be changed to the billing configuration of another model.
[`app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt#L8)

| Column | SQLite type | Constraints/Defaults | Description |
|---|---|---|---|
| `configId` | TEXT | Joint PK | NULL=provider/model-level global pricing |
| `provider` | TEXT | Joint PK | |
| `model` | TEXT | Joint PK | |
| `billingMode` | TEXT | available | |
| `currency` | TEXT | available | |
| `inputPricePerMillion` | REAL | available | Price per million input tokens |
| `cachedInputPricePerMillion` | REAL | available | |
| `cacheWritePricePerMillion` | REAL | available | |
| `outputPricePerMillion` | REAL | available | |
| `pricePerRequest` | REAL | available | Pay-per-view price |

### Atomic modification instructions

Standard process:**Export snapshot first**（`exportRawSnapshot`）→ `SELECT` Locate bad behavior → `UPDATE` Fixed-point repair → Run "Storage Check" to verify (or `PRAGMA quick_check;` / `PRAGMA foreign_key_check;`）。

Commonly used repair SQL (executed in the rescue interface SQL console):

```sql
-- 聊天被锁死打不开：解锁
UPDATE chats SET locked=0 WHERE id='<chat-id>';

-- 消息显示模式脏值：重置
UPDATE messages SET displayMode='NORMAL' WHERE messageId=<id>;

-- 某条消息 token 统计错乱：清零重算
UPDATE messages SET inputTokens=0, outputTokens=0 WHERE messageId=<id>;

-- 计费配错了：定点改（WHERE 必须带齐三列）
UPDATE token_stats_models SET outputPricePerMillion=<price>
WHERE configId='<cid>' AND provider='<p>' AND model='<m>';

-- 改完验证
PRAGMA quick_check;
PRAGMA foreign_key_check;
```

⚠ Three red lines:
1. **Foreign key CASCADE**：`messages` / `message_variants` of `chatId` foreign key `ON DELETE CASCADE`——Delete `chats` One line will also clear the chat's messages and variations. Use it if you just want to modify fields `UPDATE`, don’t use `DELETE`。
2. **`group` is a SQLite keyword**: Used when handwritten SQL involves this column `"group"`(double quotes), otherwise a syntax error will be reported.
3. **`message_variants` unique index**：`(chatId, messageTimestamp, variantIndex)` Only, when INSERT new version is executed `variantIndex` Don't conflict with existing ones, otherwise an error will be reported directly.

## key symbols

| symbol | Description |
|---|---|
| `DataRecoveryActivity` | Data Rescue Activity,`:repair` process, action `OPEN_DATA_RECOVERY` |
| `DataRecoveryViewModel` | SQL console, snapshot export/restore, storage check/repair |
| `RoomDatabaseHealthManager` | `inspect()` health check,`repair()` automatic repair,`onCorruption` Keep everything in mind |
| `ChatEntity` / `MessageEntity` / `MessageVariantEntity` | `chats` / `messages` / `message_variants` table definition |
| `TokenUsageRecordEntity` / `TokenStatsModelEntity` | Token flow/billing configuration table definition |
| `AppDatabase` | Room’s only entrance, library name `app_database`, version 21 (see `data-room-db`） |

## Source

- Table definition:`app/src/main/java/com/ai/assistance/operit/data/model/ChatEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MessageEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/MessageVariantEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt`
- `app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt`
- Rescue Activity:`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryActivity.kt`
- Rescue ViewModel:`app/src/main/java/com/ai/assistance/operit/ui/recovery/DataRecoveryViewModel.kt`
- Health check:`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt`
- Shortcut:`app/src/main/res/xml/shortcuts.xml`
- Manifest statement:`app/src/main/AndroidManifest.xml`
- String:`app/src/main/res/values/strings.xml`
