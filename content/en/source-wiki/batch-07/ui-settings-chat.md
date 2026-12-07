# Chat/backup/history settings interface (ui-settings-chat)

## Overview

This set of interfaces manages three things:**Data in and out**(export, import, delete),**Troubleshooting**(Room database backup, native snapshot backup) and**Conversation context governance**(Summary threshold, history retention round, batch management of chat records). There are 13 Kotlin source files in total: 4 screen-level pages + 9 component/enum files, distributed among `ui/features/settings/screens/` with `ui/features/settings/components/`。

Let me first correct an easily misunderstood point:`ChatHistorySettingsScreen` Although it is called "Settings", inside**No on/off settings**——It is a management operation screen (batch deletion, batch binding, memory reconstruction). The real "settings" are scattered across three other screens: the backup automation switch is on `ChatBackupSettingsScreen`, the context summary parameter is in `ContextSummarySettingsScreen`, function → model mapping in `FunctionalConfigScreen`。

## A quick look at AI

- **core symbols**：`ChatBackupSettingsScreen`(Backup home screen),`ChatHistorySettingsScreen`(History management screen),`ContextSummarySettingsScreen`(Summary settings screen),`FunctionalConfigScreen`(Function configuration screen),`ChatHistoryManager`(Chat CRUD),`CharacterCardManager`(Character card import and export),`MemoryRepository`(memory import and export),`ModelConfigManager`(Model configuration import and export),`RoomDatabaseBackupManager` / `RoomDatabaseRestoreManager`(RoomDB backup/restore),`RawSnapshotBackupManager`(native snapshot),`FunctionalConfigManager`(Function mapping),`MarkdownSyntaxHighlighting`(The input box Markdown is highlighted in real time).
- **main entrance**：`ChatBackupSettingsScreen()`(LazyColumn assembles 9 blocks and backs up the main screen).
- **Data flow in one sentence**: UI event → screen-level function in `Dispatchers.IO` The coroutine calls the corresponding Manager → the result is written back `remember` Status + Toast/dialog feedback; function configuration mapping takes DataStore key `function_config_mapping`;The summary parameters follow the model configuration JSON `model_configs` DataStore。

## core mechanism

### 1\. Backup settings main screen (ChatBackupSettingsScreen)

page is a `LazyColumn`, 9 blocks from top to bottom:

1. **Data overview**（`OverviewCard`): current memory space name + number of chats/number of character cards/number of memories/number of memory links four `StatChip`。
2. **Backup statistics**（`BackupFilesStatisticsCard`): Count the number of 5 types of backup files. The scanning logic is compatible with both old and new directories (new directory + old `operitRootDir()`), remove duplicates by file name after merging. Displays a 24dp circular progress bar while scanning.
3. **Chat history management**（`DataManagementCard`): Export/Import/Delete all three buttons. Note a counter-intuitive detail: the export button uses **CloudDownload** Icon, for import **CloudUpload (upload)**——It is contrary to the conventional semantics. When looking at the button text, don’t just look at the icon.
4. **Role card management**（`CharacterCardManagementCard`): export/import.
5. **memory management**（`MemoryManagementCard`): Display memory number and association number + export/import button.
6. **Model configuration management**（`ModelConfigManagementCard`): Total + Export/Import button.
7. **FAQ**（`FaqCard`): Three questions - why backup/where to save backup/what to do if repeated import.
8. **Room database backup**: Daily automatic backup switch (on by default), number of backup copies (lower limit 1, upper limit 100, immediately after adjustment `pruneExcessBackups` Cleanup), Backup Now button, List of last 3 backups (with Restore button).
9. **native snapshot**：`RawSnapshotBackupManager.exportToBackupDir(context, onProgress)`, the progress is divided into 8 stages.

Four operating status enumerations are defined side by side in the header of the file:`RoomDatabaseBackupOperation`、`RoomDatabaseRestoreOperation`(Both are IDLE/.../SUCCESS/FAILED four states),`RawSnapshotOperation`(Five states). Note the naming inconsistency: the success status of the native snapshot is called `BACKUP_SUCCESS`, while `BackupOperationTypes.kt` The three enumerations in `EXPORTED`/`IMPORTED`。

### 2\. Export/Import/Delete Details

**Chat history**: Export default JSON, optional MARKDOWN/HTML/TXT/CSV; import default OPERIT, optional CHATGPT/CHATBOX/MARKDOWN/GENERIC\_JSON (and CLAUDE). You can select multiple sessions before exporting (`ChatHistoryExportSelectionDialog`, do not select the session confirmation key to disable). Export is a character-by-character progress callback for long text.`deleteAllChatHistories` in `Dispatchers.IO` Delete items one by one. Locked sessions return false and are included. `skippedLockedCount`——Batch deletion**non-atomic**: The locked session is skipped, and the final result is to delete part of it and keep part of it.

**character card**: Export tune `CharacterCardManager.exportAllCharacterCardsToBackupFile()`, the backup file path is included in the successful Toast; import and read the entire file text and then adjust `importAllCharacterCardsFromBackupContent`, returns total/new/updated/skipped quaternary results.

**memory**: To export, select the memory space first (default is the current active space),`memoryRepository.exportMemoriesToJson()` Generate JSON, filename `memory_backup_yyyy-MM-dd_HH-mm-ss.json`. When exporting**Filter out document nodes**（`!it.isDocumentNode`). When importing, perform empty string verification first, and then adjust according to the strategy (SKIP/UPDATE/CREATE\_NEW, default SKIP). `importMemoriesFromJson`。`CREATE_NEW` Creating new records and importing the same file repeatedly will produce duplicate data.

**Model configuration**: Export file name `model_config_backup_yyyy-MM-dd_HH-mm-ss.json`，`exportFile.writeText(jsonContent)` **Plain text writing, no encryption**. Pops up after successful export `ModelConfigExportWarningDialog` Security warning - this dialog box**There is only one know button**, there is no "Cancel Export" option (the export has already been completed), and no password/encryption option. Import tune `modelConfigManager.importConfigs`, returns the new/updated/skipped triplet.

### 3\. Room database backup and native snapshot

**RoomDB backup**：`RoomDatabaseBackupManager.backupIfNeeded(context, force=true)` Executed on the IO thread. Automatic backup file name `room_db_backup_<timestamp>.zip`, manual backup `room_db_manual_backup_<yyyy-MM-dd_HH-mm-ss>.zip`. list item `RoomDbBackupListItem` Parse the file name to display the type and time. When the manual backup time parsing fails, the original string will be displayed without crashing. There is a confirmation dialog box before recovery, and the App is required to be restarted after the recovery is successful (the database must be restarted to restore the database).

**native snapshot**(Full machine level backup): Included in 8 backup stages `ZIPPING_SHARED_PREFS` with `ZIPPING_DATASTORE`——That is, the original files of SharedPreferences and DataStore are zipped as they are. Correspondence during recovery `REPLACING_SHARED_PREFS` / `REPLACING_DATASTORE`, directly after the recovery is completed `exitProcess(0)` Kill the process and restart (original code comment: open process may retain stale DataStore state). When obtaining persistent URI permissions fails during the recovery process `catch (_: Exception) {}` Empty processing will not affect the continued recovery and will not prompt.

### 4\. Chat History Management Screen (ChatHistorySettingsScreen)

This screen does not write any persistent keys, it is a pure operation screen with five blocks:

1. **Overview card**: Total number of chat records + current memory space name.
2. **character card stat card**: Aggregate the number of chats/messages by character card name; entries that are not bound or have lost character cards**Marked in red, clickable for processing**。
3. **Character group stat card**: Aggregated by group, the missing group is listed first and marked in red.
4. **Bulk selector**: Search filter + multi-select list, can bind character cards/groups/groups in batches, delete in batches, and reconstruct chat memories. The selection will be cleared automatically after the batch operation is successful. Character cards and group batch binding are mutually exclusive: character card bindings will not be changed at the same time when specifying a group target.
5. **Unbound workspace**: Detect internal `filesDir/workspace` \+ external `Downloads/Operit/workspace` Two directories, no protection other than confirmation, direct `deleteRecursively()` Physically delete the entire directory.

**memory reconstruction**: The window size can be 16/24/32/48 messages; the time range can be all (ENTIRE) or a custom date range (RANGE). Five progress states: PREPARING/RUNNING/COMPLETED/CANCELLED/FAILED, can be canceled; batch operations are locked during runtime (`canSubmit` request `!isMemoryRebuildRunning`）。

### 5\. Context and summary settings (ContextSummarySettingsScreen)

**Fully automatic saving**：`snapshotFlow{}.drop(1).debounce(700).distinctUntilChanged().collectLatest{}`——Input changes are written back after 700ms of anti-shake, and there is no explicit save button.

**Summary triggers biconditional**：
- Context usage ratio exceeds threshold (default 0.70). Note: The UI copywriting range is 0.1–0.95, but the code actually accepts any value in the (0,1) open interval—0.05 and 0.99 can also be stored.
- The number of new messages reaches the threshold (default 16, needs to be turned on `enableSummaryByMessageCount`). Write 1-20 pieces of UI copy, and only verify the code \>0,**No limit of 20**。

**Default value**(With the model configuration JSON storage `model_configs` DataStore）：`enableSummary=true`、`summaryTokenThreshold=0.70f`、`enableSummaryByMessageCount=true`、`summaryMessageCountThreshold=16`。

**Three levels of prompt words can be configured**：
- Global custom rules `summaryCustomRules`(free text);
- Four Section Titles/Instructions Covered `summarySectionOverrides`——The IDs of the four sections are core\_task (core task), interaction (interaction), progress (progress), and key\_info (key information). Only the fields that are different from the default value are saved. If there is no difference at all, they will not be saved;
- Conversation review switch `enableSummaryDialogueReview` \+ Custom title.

**Note**: There is no independent summary model selector on this page, which summarizes the model configuration bound to the current CHAT function (`functionMappings[FunctionType.CHAT]`). Close `enableSummary` Fields such as thresholds are not cleared when the main switch is turned on and off, and they will be restored when turned on again.

**History preservation round**: Pictures are retained by default for 2 user turns (key `max_image_history_user_turns`), audio and video default 1 round (key `max_media_history_user_turns`), input box verification only `toIntOrNull` And ≥0——**0 is a legal value**, indicating no reservation. If the threshold/round number verification fails, an error message will be reported and no write back will be made.

**Full screen text editor**（`FullscreenSettingsTextEditor`): Close, confirm, and return gestures will all adjust `finishEditing()` Write back——**No real cancellation path**, you cannot give up if you make a mistake.

### 6\. FunctionalConfigScreen

This screen**No switch configuration items**, is a mapping page of 11 function types to model configuration: CHAT / SUMMARY / TITLE\_GENERATION / MEMORY / UI\_CONTROLLER / TRANSLATION / GREP / ROLE\_RESPONSE\_PLANNER / IMAGE\_RECOGNITION / AUDIO\_RECOGNITION / VIDEO\_RECOGNITION.

- persistence key `function_config_mapping`(DataStore), default all → `FunctionConfigMapping("default", 0)`。
- One card for each function type: drop down to select model configuration + connection test (the three categories of image/audio/video can also test media processing capabilities).
- **CHAT function special rules**: Select the `autoglm` Toast warning pops up and selection is prevented when using a model (autoglm has dedicated scene restrictions); other function types allow it.
- For the three types of image/audio/video recognition, if the configuration does not enable "direct media processing" (relying on the multi-modality of the model itself), a red insufficient capability warning will be displayed.
- The connection test is `stream=false、enableRetry=false` A small sample of real calls to, not ping; temp files for media testing are in `finally` inside `runCatching` Clean; the test results will be cleared automatically after 5 seconds.
- **reset all**button click `resetAllFunctionConfigs()` \+ Refresh all services,**No confirmation dialog**, irrevocable.

### 7\. Widget files

- **`BackupCards.kt`**：`OverviewCard`(four statistics),`BackupFilesStatisticsCard`(Five categories of file count + refresh),`DataManagementCard`(Export/Import/Delete All).
- **`BackupManagementCards.kt`**：`DataManagementCard`、`CharacterCardManagementCard`、`MemoryManagementCard`、`ModelConfigManagementCard`、`FaqCard`、`OperationResultCard`. Note that all four management cards are**Pure UI callback**（`onExport/onImport/onDelete`), no backup file list, no restore dialog box.
- **`BackupDialogs.kt`**: 12 @Composables (including 5 line item components). The delete confirmation key is red; the export formats (5 types) and import formats (5 types) are**Different enumerations**；`ChatHistoryExportSelectionDialog` The confirmation key is disabled when no session is selected; there is no password input box, no encryption option, and no progress dialog box for the entire file.
- **`RoomDbBackupComponents.kt`**: Only render backup list items (`RoomDbBackupListItem`), the recovery confirmation and execution logic is not in this file.`input.parse(raw)!!` It is a non-null assertion writing method (the outer try/catch will not crash).
- **`BackupMemoryImportStrategyStrings.kt`**: Memory import three strategy copywriting - SKIP skip (recommended) / UPDATE update / CREATE\_NEW create new records (repeated imports produce duplicate data), conflict determination is based on whether the UUID is repeated.
- **`BackupOperationTypes.kt`**：`ChatHistoryOperation` 8-state (IDLE/EXPORTING/EXPORTED/IMPORTING/IMPORTED/DELETING/DELETED/FAILED) - is the only one with deleted state; the remaining three 6-state (without DELETING/DELETED).
- **`ChatStyleOption.kt`**: General style tab card (title+selected+onClick), no specific style enumeration is defined, and the style list is passed in by the caller.
- **`MarkdownSyntaxHighlighting.kt`**: Pure handwritten character scanner (`scanMarkdownSyntax`/`scanInlineSyntax`, no regularity), 8 tokens (HEADING/EMPHASIS/CODE/LINK/QUOTE/MARKER/COMMENT/HTML).`MAX_INLINE_TOKEN_LENGTH=512` Limit the backward search length of tokens in a line to prevent malformed delimiters from triggering repeated searches in the entire line.`rememberMarkdownSyntaxOutputTransformation` Return Compose `OutputTransformation`——Yes**Input box source text undergoes in-situ style transformation**, not a renderer. Fence code block open fence requirements \`\`\` / \~\~\~ length ≥3, closed fence with the same mark and length ≥ open fence, only blank space thereafter.
- **`ExpandableStatusText.kt`**: The default is to collapse 1 line + ellipses; the expand button (···) is only available in**Measured overflow**（`onTextLayout` of `hasVisualOverflow`, non-character number estimation); automatically reset to collapse when the text changes.

## key symbols

| symbol | role |
|---|---|
| `ChatBackupSettingsScreen()` | Backup settings home screen, LazyColumn assembles 9 blocks |
| `ChatHistorySettingsScreen()` | Chat history management operation screen (no persistence key) |
| `ContextSummarySettingsScreen()` | Context and summary settings page, fully automatically saved |
| `FunctionalConfigScreen()` | 11 Function type→Model configuration mapping page |
| `ChatHistoryManager` | Chat history CRUD, import and export execution |
| `CharacterCardManager` | Character card import and export |
| `MemoryRepository` | Memory import and export (`exportMemoriesToJson`/`importMemoriesFromJson`） |
| `ModelConfigManager` | Model configuration import and export |
| `RoomDatabaseBackupManager` | RoomDB Backup (`backupIfNeeded`） |
| `RoomDatabaseRestoreManager` | RoomDB recovery (`restoreFromBackupFile`/`restoreFromBackupUri`） |
| `RawSnapshotBackupManager` | Native snapshot backup/restore (`exportToBackupDir`） |
| `FunctionalConfigManager` | Function mapping read and write (key `function_config_mapping`） |
| `ChatHistoryOperation` / `MemoryOperation` / `CharacterCardOperation` / `ModelConfigOperation` | Four types of operation status enumeration |
| `MarkdownSyntaxKind` | 8 Markdown token enumerations |
| `ModelConfigDefaults` | Summarize thresholds and other default values (`DEFAULT_SUMMARY_TOKEN_THRESHOLD=0.70f` etc.) |

## Input → Process → Output call chain

1. **input**: The user clicks the export/import/delete button → the dialog box collects parameters (format selection, session multi-selection, memory space, import strategy).
2. **Process**:Screen level function in `Dispatchers.IO` The coroutine calls the corresponding Manager:
   - Chat export:`ChatHistoryManager.exportChatHistoriesToDownloads(selectedChatIds, format, onProgress)`(long text character by character progress);
   - Chat import:`chatHistoryManager.importChatHistoriesFromUri(uri, format)`；
   - Memory export:`memoryRepository.exportMemoriesToJson()` → write `memory_backup_<时间>.json`；
   - Model configuration export:`exportFile.writeText(jsonContent)` Clear text is placed on the disk → bomb safety warning;
   - RoomDB backup:`RoomDatabaseBackupManager.backupIfNeeded(context, force=true)`；
   - Native snapshot:`RawSnapshotBackupManager.exportToBackupDir(context, onProgress)`(8 stages);
   - Function mapping:`FunctionalConfigManager` Read and write DataStore keys `function_config_mapping`, after changes `EnhancedAIService.refreshAllServices(context)`。
3. **output**:Result write back `remember` Status → `OperationResultCard` /Toast/Dialog feedback; recovery operations that require restarting will pop up a restart confirmation dialog box;`refreshStats()` Rescan backup directory statistics.

## Source

Machine-readable facts: ui-settings-chat.facts.json (115, quoted and verified one by one)
Code walkthrough: ui-settings-chat.quality.json (17 items: High risk 2 / Warning 8 / Recommendation 7)

13 torrent files (Operit @ dbf71916, 2026-10-01 intensive reading):

- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/ChatBackupSettingsScreen.kt`(line 1649)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/ChatHistorySettingsScreen.kt`(line 2576)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/ContextSummarySettingsScreen.kt`(line 1489)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/FunctionalConfigScreen.kt`(line 1061)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/BackupCards.kt`(line 319)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/BackupManagementCards.kt`(line 588)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/BackupDialogs.kt`(line 784)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/RoomDbBackupComponents.kt`(line 97)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/BackupMemoryImportStrategyStrings.kt`(line 28)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/BackupOperationTypes.kt`(line 39)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/ChatStyleOption.kt`(line 39)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/MarkdownSyntaxHighlighting.kt`(line 600)
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/components/ExpandableStatusText.kt`(line 72)

Also cited `data/model/ModelConfigData.kt`(summary default value),`data/preferences/ApiPreferences.kt`(History retains round keys and default values),`data/repository/MemoryRepository.kt`(memory export filter/import strategy),`data/repository/ChatHistoryManager.kt`(CLAUDE rollback),`api/chat/library/ChatMemoryRebuildManager.kt`(memory reconstruction state),`core/config/FunctionalPrompts.kt`(Summary section),`data/model/FunctionType.kt`(Function type enumeration),`data/preferences/FunctionalConfigManager.kt`(Function mapping persistence),`data/preferences/CharacterCardManager.kt`(Import result type),`data/backup/RoomDatabaseBackupManager.kt`(Backup Naming/Walkthrough Evidence) Vs. `data/backup/RoomDatabaseRestoreManager.kt`(walk-through evidence).
