# Data backup, recovery, import and export

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about how Operit protects user data: backup, recovery, health check, import and export. Divided into four subsystems:

1. **original snapshot**(raw snapshot): Make the entire application data directory into a zip, export and restore with one click. by `RawSnapshotBackupManager` Be responsible.
2. **Room database backup**: Automatically back up once every morning `app_database`, can also be triggered manually; perform atomic replacement during recovery. by `RoomDatabaseBackupManager`、`RoomDatabaseRestoreManager`、`RoomDatabaseBackupScheduler`、`RoomDatabaseBackupWorker`、`RoomDatabaseBackupPreferences` Five categories of collaboration.
3. **Health checks and repairs**: "Physical examination" of the DataStore configuration file and Room database. If damage is found, file it first and then take action. by `PreferencesHealthManager` and `RoomDatabaseHealthManager` Responsible, the interface runs independently `:repair` process.
4. **Chat history import and export**: Markdown / HTML / TXT / JSON / CSV Five formats for export and nine formats for import. The exporter is `data/exporter/` The three objects under, the import and export are arranged in `ChatHistoryManager`。

Note: Not in the source code `data/importer/` Directory (confirmed not to exist). The import logic is not in a separate directory, but in `ChatHistoryManager.importChatHistoriesFromUri` with `data/converter/` in each format converter below.

Backup files are unified in `Download/Operit/` down `backup/` subdirectory, consisting of `OperitBackupDirs` management.

## A quick look at AI

- Core symbols:`RawSnapshotBackupManager`(original snapshot),`RoomDatabaseBackupManager`(database backup),`RoomDatabaseRestoreManager`(database recovery),`RoomDatabaseBackupScheduler`(Backup scheduling),`RoomDatabaseBackupPreferences`(Backup configuration),`PreferencesHealthManager`(Configuring health checks),`RoomDatabaseHealthManager`(Database health check),`HtmlExporter` / `MarkdownExporter` / `TextExporter`(Chat Exporter),`ChatHistoryManager`(Import and export arrangement),`OperitBackupDirs`(backup directory)
- Main entrance: backup scheduling `RoomDatabaseBackupScheduler.ensureScheduled(context)`(Assembled on application startup); Snapshot export `RawSnapshotBackupManager.exportToBackupDir(context)`;Database recovery `RoomDatabaseRestoreManager.restoreFromBackupFile/restoreFromBackupUri`;Physical examination `PreferencesHealthManager.inspect` / `RoomDatabaseHealthManager.inspect`;Chat export `ChatHistoryManager.exportChatHistoriesToDownloads`, import `ChatHistoryManager.importChatHistoriesFromUri`
- Data flow direction in one sentence: application data directory / database / chat history → packaged as zip or text → download to `Download/Operit/backup`; During recovery, copy the files back to their original location and re-establish the database connection.

## core mechanism

### 1\. Original snapshot: the entire application in one place

`RawSnapshotBackupManager.exportToBackupDir` Put five locations into a zip: application private files directory, external files directory, shared\_prefs, datastore, databases.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L105)

The first entry in zip is `manifest.json`, record the format version (currently 1), package name, creation time, included payload list, and whether it contains terminal data.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L153)

Before exporting, first do the `PRAGMA wal_checkpoint(FULL)`, flush the dirty pages in WAL back to the main database to avoid preparing half new and half old data.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:132`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L132)

Terminal data is not backed up by default:`usr`、`tmp`、`bin` The three top-level directories are excluded; only explicit `SnapshotOptions(includeTerminalData = true)` Only included. Both UI call points currently use default values.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L65)

Several types of large files are never included in the snapshot: speech model directory (`sherpa-ncnn-` beginning), vector index, image/media pool, skill warehouse zip pool (from `OperitPaths.rawSnapshotExcludedFilesTopLevelDirNames`), and the terminal rootfs package (`ubuntu-*.tar.xz`), vector index file (`memory_hnsw_*.idx`、`doc_index_*.hnsw`) and ObjectBox `lock.mdb`。
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:518`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L518)

Export and write first `.tmp` After writing the file, rename it as a formal file to avoid crashing and leaving half of the zip.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L116)

restore(`restoreFromBackupUri`) Be more cautious: first copy the files selected by the user to the cache temporary directory, then close Room and ObjectBox, and then verify the manifest (the version must be 1, and the package name must end with `com.ai.assistance.operit` at the beginning), perform canonical path verification during decompression to prevent zip-slip, and finally replace the five directories one by one.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:263`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L263)

Replacement has "full recovery point" semantics: old files in the target directory that are not in the snapshot will be deleted; but if the snapshot itself does not contain terminal data, existing `usr`/`tmp`/`bin` will be retained.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:301`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L301)

Used when replacing the DataStore configuration file `AtomicFile` Write to prevent DataStore from reading a transient empty file and persisting it back.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:628`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L628)

### 2\. Room database: automatically backed up every morning

`RoomDatabaseBackupScheduler.ensureScheduled` Register a 24-hour cycle WorkManager task, the constraint is "the storage space is not low", and the first execution is aligned to the next 3 am. Press the backup switch when the application starts to decide whether to assemble or cancel.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupScheduler.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupScheduler.kt#L20)

The real work is `RoomDatabaseBackupWorker.doWork`, it reads `KEY_FORCE` Post-adjusting parameters `backupIfNeeded`。
[`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupWorker.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupWorker.kt#L18)

`backupIfNeeded` Decision table for : switch off and not mandatory → skip (`disabled`）；`force=true` → Manual backup, file name with precise timestamp; already backed up that day → Skip (`already_backed_up_today`); otherwise generate `room_db_backup_<日期>.zip` and record success.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt#L41)

The backup zip contains three things:`app_database` main library,`app_database-wal`、`app_database-shm`. During recovery, if the target already has wal/shm but the corresponding entry is missing in the backup, the recovery will directly throw an error interrupt, so the three are packaged together.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt#L94)

The default backup retention number is 10, which can be adjusted between 1 and 100;`enforceMaxBackupCount` Only the latest N files are retained according to the modification time, and the redundant ones are deleted. It is also compatible with the backup of the old version in the root directory.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt:155`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt#L155)

Configuration (switches, last backup date, error messages, retention count) exists in the DataStore file `database_backup_settings` In, by `RoomDatabaseBackupPreferences` Read and write.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupPreferences.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupPreferences.kt#L17)

resume walking `RoomDatabaseRestoreManager`: Read zip from file or uri, first extract the temporary file, and then use `ATOMIC_MOVE` Atomic replacement of existing library files and wal/shm; if the existing wal/shm of the target is missing from the backup, an error interrupt will be thrown directly without half-assed recovery.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseRestoreManager.kt:187`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseRestoreManager.kt#L187)

### 3\. Health check and repair: do a physical check first, and if it’s broken, file it first and then take action.

`PreferencesHealthManager` Manage DataStore configuration files (`*.preferences_pb`），`RoomDatabaseHealthManager` Manage Room database. Both are physical examinations and repairs that are "manually triggered by the user".`inspect()` Return three-state report:`HEALTHY`(health),`NEEDS_REPAIR`(can be repaired),`MANUAL_RECOVERY_REQUIRED`(can only be restored manually).
[`app/src/main/java/com/ai/assistance/operit/data/recovery/PreferencesHealthManager.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/PreferencesHealthManager.kt#L44)

The practice of configuration checking is "shadow verification": put each `.preferences_pb` Copy to a random temporary directory, use `PreferenceDataStoreFactory` Open it and read it. read out `CorruptionException` It is judged to be damaged; if you can read it out, scan the string value inside again to `{` or `[` The first ones are JSON parsed, and the broken ones are recorded as domain issues.
[`app/src/main/java/com/ai/assistance/operit/data/recovery/PreferencesHealthManager.kt:326`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/PreferencesHealthManager.kt#L326)

The database checks more items: whether the file exists, whether the wal/shm/journal sidecar file is legal, whether read-only opening triggers a damage callback,`PRAGMA quick_check` integrity,`user_version` Is it equal to 21 (`AppDatabase.DATABASE_VERSION`), whether the foreign key is in violation, whether the main process is stopped, and the Room verification schema is performed on the isolated copy.
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:526`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L526)

Only two types of problems support automatic repair: pure index corruption (`quick_check` All reported `row N missing from index` this type) → execute `REINDEX`;Version number is low → Open Room once to trigger automatic migration. All other damages will be subject to manual recovery.
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:291`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L291)

The repair is "preservation first": before proceeding, make the source files into zip archives with timestamps (the configured archive is in `backup/preferences`, the database is in `backup/room_db`), fix the thrown `RepairFailedException` I still have this file with me. After the revision, I will re-examine and get a new report.
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:607`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L607)

The repair requires that the main process has been stopped - the physical examination and repair interfaces run in separate `:repair` process (`DataRecoveryActivity` Declare in manifest `android:process=":repair"`) to avoid the main process still reading and writing when repairing.
[`app/src/main/AndroidManifest.xml:289`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/AndroidManifest.xml#L289)

### 4\. Chat records: export in five formats and import in nine formats

export(`ChatHistoryManager.exportChatHistoriesToDownloads`) supports five formats, files fall into `backup/chat`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1894`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1894)

- **MARKDOWN**: marked `chat_backup_<时间>.zip`, one per session `.md`; Illegal characters in the title will be replaced with underscores, 50 characters will be truncated, and duplicate names will be automatically numbered.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1946`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1946)
- **JSON**: Operit native archive,`{archiveType, formatVersion, exportedAt, chats:[...]}`, streaming writes on a session-by-session basis.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:204`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L204)
- **HTML / TXT**: Short text is generated at one time, and long text is written in a streaming manner and character-level progress is reported.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2050`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2050)
- **CSV**: Sutra `ChatHistoryCsv` Write line by line.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:246`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L246)

Three exporters (`data/exporter/`) are all stateless objects:

- `MarkdownExporter`: File header writing `<!-- chat-info: ... -->` Structured comments plus YAML front matter, written before each message `<!-- msg: user, model=..., timestamp=... -->`, so that you can import it back later.
[`app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt#L32)
- `HtmlExporter`: Comes with inline CSS, message escape HTML special characters, \`\`\` fence conversion `<pre><code>`, 64KB block writing, callback progress every 256KB.
[`app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt:334`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt#L334)
- `TextExporter`: 60 character wide ASCII delimited typesetting, also in 64KB chunks.
[`app/src/main/java/com/ai/assistance/operit/data/exporter/TextExporter.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/exporter/TextExporter.kt#L59)

import(`importChatHistoriesFromUri`) supports nine types of `ChatFormat`：Operit native streaming `JsonReader`(Compatible with new archive objects and legacy arrays), Markdown tries zip first and then single file, ChatGPT / ChatBox / Universal JSON each has a converter, and Claude format falls back to Universal JSON.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2164`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2164)

Import and deduplicate by session ID: existing records are updated, non-existing records are added, empty message records are skipped, and finally returned `ChatImportResult(new, updated, skipped)`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2247`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2247)

## key symbols

| symbol | Responsibilities |
|---|---|
| `RawSnapshotBackupManager` | Raw snapshot export/restore (entire application directory packaging) |
| `RoomDatabaseBackupManager` | Room database automatic/manual backup and excessive cleanup |
| `RoomDatabaseRestoreManager` | Room database backup list and atomic recovery |
| `RoomDatabaseBackupScheduler` | WorkManager periodic/one-time backup task orchestration |
| `RoomDatabaseBackupWorker` | Worker implementation of backup tasks |
| `RoomDatabaseBackupPreferences` | DataStore for backup switches and states |
| `OperitBackupDirs` | Backup directory (backup/raw\_snapshot, room\_db, preferences, chat, etc.) |
| `PreferencesHealthManager` | Health check and repair of DataStore configuration files |
| `RoomDatabaseHealthManager` | Health check and repair of Room database |
| `HtmlExporter` / `MarkdownExporter` / `TextExporter` | Chat history HTML / Markdown / plain text exporter |
| `ChatHistoryManager` | Arrangement of chat record import and export (including JSON/CSV encoding and decoding) |
| `ChatFormat` / `ExportFormat` | Import nine/export five format enumerations |
| `TokenUsageRepository.withDatabaseAccess` | Database access mutex during backup/restore |

## Input → Process → Output call chain

1. **input**：`OperitApplication` Read on startup `RoomDatabaseBackupPreferences.isDailyBackupEnabled`, decide to assemble or cancel the periodic backup.
   [`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:370`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L370)
2. **Process**：`RoomDatabaseBackupScheduler.ensureScheduled` Register for 24-hour cycle tasks (first alignment at 3 a.m.); to `RoomDatabaseBackupWorker.doWork` tune `RoomDatabaseBackupManager.backupIfNeeded(force=false)`, generated according to the decision table `room_db_backup_<日期>.zip`, again `enforceMaxBackupCount` Clear out excess old backups.
   [`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt#L41)
3. **output**: The backup zip (including db/wal/shm) falls in `backup/room_db`;When restoring manually `RoomDatabaseRestoreManager` use `ATOMIC_MOVE` Atomic replacement of existing libraries.
   [`app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseRestoreManager.kt:187`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseRestoreManager.kt#L187)

Snapshot recovery chain:**input**For the snapshot file selected by the user in the settings page → **Process**by `RawSnapshotBackupManager.restoreFromBackupUri`(copy cache → close database → check manifest → anti-zip-slip decompression → five-directory replacement) → **output**Is the restored application data directory.
[`app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt:263`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt#L263)

Health Repair Chain:**input**for `:repair` User health check request for process recovery page → **Process**by `inspect` A three-state report is generated. After confirmation, archive the source file first and then perform repair (delete the damaged configuration/ `REINDEX` /Room migration)→ **output**Archive zip for new medical report and repair.
[`app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt:93`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt#L93)

Chat export chain:**input**Sets the selected session ids with `ExportFormat` → **Process**by `ChatHistoryManager.exportChatHistoriesToDownloads` Distribute by format (zip md / streaming JSON / HTML-TXT / CSV) → **output**for `backup/chat` export file below.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:1894`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L1894)

Chat import chain:**input**The file uri selected for the user is the same as `ChatFormat` → **Process**by `importChatHistoriesFromUri`(Markdown first tries zip, Operit streaming JsonReader, and other converters) → **output**To re-enter the session by id with `ChatImportResult` Count.
[`app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt:2164`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt#L2164)

## Source

- `app/src/main/java/com/ai/assistance/operit/data/backup/OperitBackupDirs.kt`: Backup directory definition
- `app/src/main/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManager.kt`: Original snapshot export/restore
- `app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupManager.kt`: Database automatic/manual backup
- `app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupPreferences.kt`: Backup configuration DataStore
- `app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupScheduler.kt`: WorkManager scheduling
- `app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseBackupWorker.kt`: Backup Worker
- `app/src/main/java/com/ai/assistance/operit/data/backup/RoomDatabaseRestoreManager.kt`:Database recovery
- `app/src/main/java/com/ai/assistance/operit/data/recovery/PreferencesHealthManager.kt`:Configuration health check and repair
- `app/src/main/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManager.kt`: Database health check and repair
- `app/src/main/java/com/ai/assistance/operit/data/exporter/HtmlExporter.kt`: HTML exporter
- `app/src/main/java/com/ai/assistance/operit/data/exporter/MarkdownExporter.kt`:Markdown exporter
- `app/src/main/java/com/ai/assistance/operit/data/exporter/TextExporter.kt`:Plain text exporter
- `app/src/main/java/com/ai/assistance/operit/data/repository/ChatHistoryManager.kt`:Import and export arrangement
- `app/src/main/java/com/ai/assistance/operit/data/converter/ChatFormat.kt`:Import/export format enumeration

List of facts: data-backup-export.facts.json (182 items)
Code walkthrough: data-backup-export.quality.json (13 items: high risk 3 / warning 6 / suggestion 4)
