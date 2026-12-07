# Extension warehouse (Avatar/expression/workflow/Skill/plug-in blacklist/UI level)

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page covers 7 "miscellaneous" warehouses in the data layer: they are not responsible for chat messages themselves, but for persistence and bridging of upper-layer capabilities - avatar configuration, custom emoticon files, workflow definition and execution records, import and visibility of Skill packages, cloud delivery and interception of plug-in blacklists, and barrier-free UI level bridge via independent Apps.

Memory and chat history are not on this page:`MemoryRepository`、`MemoryAutoSaveCandidateRepository` See the "Memory Storehouse" page,`ChatHistoryManager` See the "Chat History Repository" page.

What they have in common: All seven classes use "file + lightweight metadata" for persistence (SharedPreferences / DataStore / JSON file / AtomicFile), without using a database; all provide singleton entry; all put heavy operations on the IO thread.

## A quick look at AI

- Core symbols:`AvatarRepository`(Avatar configuration manager),`AvatarConfig`(Single Avatar configuration),`AvatarPersistenceDelegate`(type scan contract),`decodePersistedAvatarConfigs`(Configure fault-tolerant decoding),`WorkflowRepository`(workflow access and triggering),`CustomEmojiRepository`(expression file + metadata),`SkillRepository`(Skill import facade),`PluginDenylistRepository`(Plug-in blacklist),`UIHierarchyManager`(Accessibility Bridge object singleton)
- Main entrance: UI layer through various `getInstance` / `UIHierarchyManager` call directly;`PackageManager` Called when scanning plug-in packages `findDeniedImport` Do blacklist interception;`AccessibilityUITools` by `UIHierarchyManager` Take the UI hierarchy and perform tap/swipe/screenshot
- Data flow direction in one sentence: import and configuration changes on the user side → write files/preferences in each warehouse → read back for use at runtime (Avatar rendering, expression selection, Skill list, plug-in scanning, barrier-free operation); blacklist is the only reverse flow - cloud pointer pulling → local cache → interception during plug-in installation

## core mechanism

### Avatar: Configuration saves preferences, models save files, and each of the 6 types has a scanner

`AvatarRepository` He is the steward of the avatar. It doesn't care about rendering, it only cares about "what images are there, which ones are currently used, and how to import them."
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:497`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L497)

The configuration for a single image is `AvatarConfig`, there are only 5 fields:`id`、`name`、`type`、`isBuiltIn`、`data`, all type-related details (model path, action file list) are stuffed in `data` This Map.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L33)

`getBasePath` Take priority `data` in `folderPath`, if you can’t get it, take it again `basePath`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L41)

Type identification relies on `AvatarPersistenceDelegate` This interface: each `AvatarType` With an implementation,`scanDirectory` Scan the directory and identify the model based on file characteristics to generate the configuration.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:198`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L198)

There are 6 delegate implementations built into the warehouse, covering all 6 types `AvatarType`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L528)

`DragonBonesPersistenceDelegate` The directory is required to have both skeleton JSON and `{名}_tex.json` with `{名}_tex.png` Only three-piece sets are recognized.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:214`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L214)

`WebPPersistenceDelegate` The required directory contains `.webp` The configuration file is generated.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:273`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L273)

`Mp4PersistenceDelegate` The required directory contains `.mp4` The configuration file is generated.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:310`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L310)

`MmdPersistenceDelegate` Get the first one in the directory `.pmx` or `.pmd` The file is a model,`.vmd` Files are collected into action lists sorted by file name.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:347`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L347)

`GltfPersistenceDelegate` Preference `.glb`, secondly `.gltf`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:406`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L406)
and skip `.operit_` Prefixed internal files.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:402`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L402)

`FbxPersistenceDelegate` use `FbxInspector.inspectModel` Check the model and skip this directory if the check fails or external resources are missing.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:431`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L431)

Configuration persistence in SharedPreferences file `avatar_preferences`, the key is `avatar_configs`、`avatar_settings`、`avatar_instance_settings`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:504`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L504)

The built-in Avatar model comes from `assets` of `pets` Directory.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:509`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L509)

The built-in model is synchronously copied to external storage when it is first started. `avatars` directory,`overwrite=false` Existing files are not overwritten.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:576`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L576)

The user Avatar directory is `getExternalFilesDir(null)` down `avatars` subdirectory.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:549`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L549)

at startup `loadAvatars` Do a three-way merge: scan the disk to determine "what exists", and merge back the user renames and other changes retained in prefs.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:586`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L586)

Configurations that have records in prefs and the disk directory has disappeared but the original path still exists will be retained and not discarded.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:615`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L615)

Final configuration list press `avatarSourceKey` Write back prefs after deduplication.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:619`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L619)

Configure JSON decoding to be fault-tolerant:`decodePersistedAvatarConfigs` The top level is required to be an array. If a single item is broken, mark it and discard it, so as not to blow up the entire list.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarConfigPersistence.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarConfigPersistence.kt#L21)

`switchAvatar` Switch the current Avatar and write the new id back to the settings.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:652`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L652)

`deleteAvatar` Refuse to delete the built-in Avatar and directly return false; when deleting the user image, the model directory is deleted and the configuration list is updated simultaneously.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:712`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L712)
If the current image is deleted, it will fall back to the first available configuration.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:717`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L717)

`importAvatarFromUri` Split the import into two paths, ZIP and single model file, based on file name suffix and MIME type.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:827`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L827)

ZIP import supports four file name encodings: UTF-8, GBK, GB18030, and CP437.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:512`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L512)
When decoding the message MALFORMED, it will automatically change to the next one and try again.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:1054`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L1054)

ZIP import uses canonicalPath verification to prevent directory traversal, and suspicious entries are skipped and not decompressed.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:1026`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L1026)

ZIP import scans all subdirectories after decompression, and the identified configurations are copied to the user directory after deduplicating them by type, basePath, and name.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:1103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L1103)

Single model file import support `.glb`、`.gltf`、`.mp4`、`.fbx` Four suffixes.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:934`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L934)

If FBX imported from a single file relies on external resources, the import will be refused and the created directory will be deleted, requiring ZIP packaging instead.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:969`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L969)

`updateCurrentAvatar` When the configuration for the target id cannot be found, fall back to the first one in the configuration list.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:669`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L669)

Avatar configuration id generation rules: built-in as `built_in_<类型>_<目录名>`, the user is `user_<类型>_<路径哈希十六进制>`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L161)

### Workflow: an id and a JSON, and the execution record is in a new directory

`WorkflowRepository` Store workflow in external storage `Downloads` under the directory `Operit/workflow` Subdirectories, one per workflow `<id>.json` single file.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:138`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L138)

`getWorkflowFile` Spell out the corresponding json file path according to the workflow id.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:164`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L164)

File writing uses `AtomicFile`, through `startWrite`、`finishWrite`、`failWrite` Guaranteed atomicity.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:228`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L228)

`workflowStoreMutex` Is a global mutex that serializes all workflow storage reads and writes.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L66)

Workflow execution records are stored in `_execution_logs/<workflowId>/<startedAt>_<runId>.json`, each workflow can retain up to 30 copies, and any excess copies will be deleted based on the modification time.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:242`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L242)

`runId` When writing file names, characters that are not alphanumeric underscore hyphens are replaced with underscores.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:253`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L253)

`getAllWorkflows` Skip corrupted workflow files and try `workflowStorageWarnings` Issue a warning event.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:277`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L277)

`listWorkflowFiles` Put the one without main file `.json.bak` Orphan backups are also included as candidates to ensure that the backups are readable.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:180`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L180)

`readWorkflowFile` Force the id field in the JSON content to be overwritten with the file name to prevent misalignment of the content and file name.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:203`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L203)

`createWorkflow` Requires workflow id to be non-empty.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:365`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L365)
Schedule is automatically created when enabled and contains schedule trigger.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:375`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L375)

`updateWorkflow` before saving `updatedAt` Refresh to current time.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:391`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L391)

`setWorkflowEnabled` Synchronize additions and deletions of WorkManager schedules after switching the enabled state.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:471`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L471)

`deleteWorkflow` First cancel the schedule, then delete the json main file,`.bak` Backup and execution log directory.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:508`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L508)

`triggerWorkflow` Directly refuse execution when the workflow does not exist, is disabled, or already has a running instance.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:603`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L603)

Workflow execution experience `WorkflowExecutor.executeWorkflow` Upon completion, statistics will be updated for success and failure respectively and execution records will be placed.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:635`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L635)

Used for cancellation and exception paths `NonCancellable` Contextual disk execution records ensure that diagnostic evidence is not lost.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:638`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L638)

`cancelWorkflow` use `CancellationException` Cancel a running workflow job.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:582`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L582)

`runningWorkflowJobs` Track the running jobs of each workflow,`runningWorkflowIds` StateFlow that exposes the running id collection to the outside world.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L78)

Tasker trigger handle `triggerConfig` of `command` Matches Tasker parameters in a case-insensitive manner.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:840`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L840)

Intent triggers matching `triggerConfig` of `action` with the received Intent action, ignoring case.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:873`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L873)

Cold start trigger scan `triggerType` for `app_open` node and inject `trigger_source` for `cold_start_app_open` trigger parameters.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:916`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L916)

For voice triggering `triggerConfig` of `pattern` Regular matching to identify text, support `require_final`、`ignore_case`、`cooldown_ms` configuration.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:968`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L968)

The voice-triggered workflow list cache TTL is 2000 milliseconds, with a default cooldown of 3000 milliseconds.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L65)

`notifyWorkflowsChanged` Clear the voice trigger cache and broadcast workflow update events.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L82)

`scheduleWorkflow` For internal use `runBlocking` Query the workflow synchronously before scheduling.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:761`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L761)

`updateExecutionStatistics` cumulative `totalExecutions`、`successfulExecutions`、`failedExecutions` Three count.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:718`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L718)

### Custom expressions: files are isolated by character card, and metadata is stored in DataStore

`CustomEmojiRepository` Tube "character card emoticon package". File drop `filesDir/custom_emoji/<target_scope>/{category}/{uuid}.{ext}`, metadata via `CustomEmojiPreferences` Enter DataStore and isolate by target.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L21)

Target’s scope directory name rules: role card `character_card_<id>`, role group `character_group_<id>`, the expressions of different character cards are naturally isolated.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:344`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L344)

Built-in emoticons from `assets/emoji` Copy to the target directory by category, rename the file name with UUID, and initialize idempotent.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:296`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L296)

`SUPPORTED_EXTENSIONS` The limited expression formats are jpg, jpeg, png, gif, and webp;`addCustomEmoji` Extensions that are not in the whitelist are rejected and the filename is generated using UUID.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L43)

`deleteCustomEmoji` Also deletes emoticon files and metadata.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L161)
Return failure if id does not exist.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L154)

`deleteCategory` Delete the category directory and all emoticon files and metadata under it.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:178`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L178)

`getEmojiFile` Locate emoticon files by target, emoticon category, and file name;`getEmojiUri` Rewrapped as Uri.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:203`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L203)

The query interface returns results in the form of Flow:`getEmojisForCategory`、`getAllCategories`、`getAllEmojis`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:211`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L211)

`cloneEmojiSet` Copy the entire set of expressions (including files and metadata) of the source target to the target target, and the character card/character group is also conveniently packaged.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:233`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L233)

`deleteTarget` Delete all emoticon metadata and file directories of the specified target.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:265`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L265)

`isValidCategoryName` Only category names consisting of lowercase letters, numbers, and underscores are allowed.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:292`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L292)

`purgeLegacyGlobalStorage` Clean up the non-current scope directories in the old global storage. This is only executed once in the process.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:351`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L351)

`resetToDefault` Clear the target emoticons and then copy the built-in emoticons from assets.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L74)

### Skill: the facade, the real thing is SkillManager, there are three ways to import it

`SkillRepository` It is the facade of the data layer, and the actual delegation of reading, writing, deleting and deleting skills `core.tools.skill.SkillManager`。
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L42)

`getAiVisibleSkillPackages` On the basis of transparent transmission, press `SkillVisibilityPreferences` Filter out skill packs visible to the AI.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L62)

GitHub import analysis `github.com` with `raw.githubusercontent.com` Two URLs, extract owner, repo, ref, subDir.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L81)

When GitHub imports the default ref, it calls the GitHub API to take the default branch, and the result is cached in `defaultBranchCache`。
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L91)

GitHub import experience `codeload.github.com` Download the warehouse zip; download button `owner/repo@ref` Pooling reuse, pool misses fall back to the cacheDir temporary file.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L103)

`tree` with `blob` Links can specify branches and subdirectories.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:340`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L340)
`blob` point to `SKILL.md` When taking its parent directory as the skill subdirectory.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:341`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L341)

Directly input and import to generate YAML front matter `SKILL.md`, including name and description fields.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:237`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L237)

Directly input and import to copy attachments to the skill directory `assets` Subdirectories and file names are disinfected and numeric suffixes are added to duplicate names; upon failure, the created skill directory is deleted.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:207`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L207)

`SKILL_ID_PATTERN` for `^[A-Za-z0-9._-]+$`，`isValidSkillId` Additional reject ids are single or double points.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L31)

`downloadFromUrl` Connection timeout is 15 seconds, read timeout is 30 seconds.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L30)
UA disguises itself as a desktop browser.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:388`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L388)
Non-200 responses return false.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:394`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L394)

`getGithubDefaultBranch` Parse the GitHub repository API returned `default_branch` field.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:428`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L428)

### Plug-in blacklist: SHA-256 list is issued from the cloud and intercepted by file hash during installation.

`PluginDenylistRepository` Manage plug-in security blacklist, the default pointer is `https://operit.app/plugin-denylist/latest.json`。
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:214`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L214)

`refreshFromRemote` The process is pulling pointer, verifying, pulling load, verifying,`AtomicFile` Write cache, if any step fails, false will be returned; by `OperitApp` Called on startup.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L59)

Pointer verification requires schemaVersion to be 1.`latestVersion` greater than 0,`latestFile` Not empty.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:135`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L135)

Payload verification requires schemaVersion to be 1, version to be greater than 0 and consistent with the pointer version.`hashAlgorithm` for `sha256`、`match` for `raw_file_bytes`、`action` for `reject_import`;Entry sha256 must be 64-bit lowercase hexadecimal and unique.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:146`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L146)

`findDeniedImport` Calculate the SHA-256 of the file to be imported, compare it with the cache entries one by one, and return the corresponding entry if there is a hit; if there is no local cache, return null and let it pass.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L76)

The blacklist cache path is under filesDir `plugin_denylist/denylist.json`, read and write scriptures `AtomicFile`, compatible when reading `.bak` Back up files.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L103)

`cacheSignature` It consists of cache file size and last modification time, and is `PackageManager` Incorporate plugin scanning for signatures.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L88)

`PackageManager.pluginDenylistRejection` Called when scanning plugin packages `findDeniedImport`, if the blacklist is hit, the import will be refused.
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:1248`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L1248)

Blacklist pull append to URL `ts` Timestamp parameter anti-caching, request header `Cache-Control: no-cache`;Connect, read, and write timeouts are 8 seconds each.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:163`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L163)

### UI level: Accessibility tree via AIDL bridge of independent app

`UIHierarchyManager` Is an object singleton. Because accessibility permissions need to be held by a separate process, Operit splits the capabilities into another App (package name `com.ai.assistance.operit.provider`), this warehouse is only responsible for binding and forwarding.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L40)

The action used for binding is `com.ai.assistance.operit.provider.IAccessibilityProvider`, must be consistent with the provider declaration; the provider APK file name is `accessibility.apk`。
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L49)

`extractProviderApkFromAssets` Extract the provider APK in assets to cacheDir,`launchProviderInstall` Used on Android N and above `FileProvider` Generate URI to initiate installation.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L87)

`bindToService` use `Mutex` Serialization.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:198`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L198)
by `resolveService` Make implicit intents explicit.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:209`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L209)
`suspendCancellableCoroutine` Wait for the connection callback and unbind after 3 seconds timeout.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:223`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L223)

When the provider app is not installed `bindToService` Directly returns the current binding status without trying to bind;`ensureBound` Automatically rebind before each call; the binding status changes `isBound` exposed to the outside world.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L183)

`getUIHierarchy` Get the UI level XML string through AIDL, and return an empty string if it fails.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:308`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L308)

`extractWindowInfo` Only the package attribute of the UI level XML root node is parsed, and the activity position is fixed to return null.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:328`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L328)

`performClick` Request the remote service to perform a click at the specified coordinates,`RemoteException` Returns false.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:363`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L363)

`performLongPress` Request the remote service to perform a long press at the specified coordinates,`RemoteException` Returns false.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:376`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L376)

`performSwipe` Request a remote service to perform a slide,`RemoteException` Returns false.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:392`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L392)

`performGlobalAction` Requests the remote service to perform a global operation with the specified id,`RemoteException` Returns false.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:408`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L408)

`findFocusedNodeId` Requests a remote service to find the focused node id,`RemoteException` Returns null.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:424`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L424)

`setTextOnNode` Requests the remote service to set text on the specified node,`RemoteException` Returns false.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:440`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L440)

`takeScreenshot` Request the remote service to take a screenshot according to the specified path and format,`RemoteException` Returns false.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:459`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L459)

`isAccessibilityServiceEnabled` Query via remote service whether the accessibility service is enabled in the system settings;`getCurrentActivityName` Get the current Activity name via the remote service.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:475`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L475)

upper level `AccessibilityUITools` is the main caller of this bridge.`isUpdateNeeded` entrust `AccessibilityProviderInstaller` Determine whether the provider needs to be updated.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:158`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L158)

## key symbols

- `AvatarRepository`:Avatar configuration manager, singleton,`getInstance` Double check locks.
- `AvatarConfig`: Persistent configuration of a single Avatar (id/name/type/isBuiltIn/data).
- `AvatarPersistenceDelegate`: Type scanning contract interface; 6 implementations identify model directories based on file characteristics.
- `AvatarConfigDecodeResult` / `decodePersistedAvatarConfigs`:prefs configures fault-tolerant decoding of JSON, and bad entries are marked and discarded.
- `AvatarSettings` / `AvatarInstanceSettings`: Global settings (current id, voice call switch) and single-image instance settings (zoom and displacement).
- `WorkflowRepository`: Workflow CRUD, scheduling synchronization, triggered execution, and execution records.
- `workflowStoreMutex`: Global lock for serialized workflow storage reading and writing.
- `runningWorkflowIds`: StateFlow of the running workflow id.
- `CustomEmojiRepository`: Expression files and metadata, isolated by role card/role group scope.
- `SkillRepository`: Skill facade;`importSkillFromGitHubRepoDetailed` / `importSkillFromDirectInput` / `importSkillFromZip` Three entry paths.
- `SkillManager`: Skill’s real read-write implementation (core layer). The warehouse on this page only does delegation and visibility filtering.
- `PluginDenylistRepository`: Blacklist cloud pull, local cache, interception by SHA-256;`findDeniedImport`、`refreshFromRemote`、`cacheSignature`。
- `UIHierarchyManager`: Barrier-free bridge object singleton;`bindToService`、`getUIHierarchy`、`performClick` Wait for the forwarding method.

## Input → Process → Output call chain

1. **Avatar import**: User selects ZIP/model file → `importAvatarFromUri` Diversion by suffix → ZIP decompression (canonicalPath anti-traversal) → Each `AvatarPersistenceDelegate.scanDirectory` Identify → Copy into user directory → `refreshAvatars` Rescan → `_configs` StateFlow is updated and the UI list is refreshed.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:827`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L827)

2. **Avatar switch**:UI adjustment `switchAvatar` → new id write `avatar_settings` → `updateCurrentAvatar` by `AvatarModelFactory.createModel` Building a runtime model → `_currentAvatar` Updated, the render layer follows.
[`app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt:652`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt#L652)

3. **Workflow trigger**: Tasker/Intent/Cold Start/Voice Event → Corresponding `triggerWorkflowsBy*Event` Match trigger node → `triggerWorkflow` Three verifications → registration `runningWorkflowJobs` → `WorkflowExecutor.executeWorkflow` Execute → `NonCancellable` Placement execution record → Update statistics → Log out of run registration.
[`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:552`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L552)

4. **Expression added**：User selected picture → `addCustomEmoji` Verify the extension whitelist → Copy the UUID file name into the scope directory → `CustomEmojiPreferences` Write metadata → Flow push, emoticon panel refreshed.
[`app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt#L96)

5. **Skill GitHub import**: User posts warehouse URL → `importSkillFromGitHubRepoDetailed` Parse target → take default branch → `codeload` Pull zip (pooling/fallback) → `SkillManager.importSkillFromZipDetailed` Install → Return to the installation directory.
[`app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt#L81)

6. **Plug-in blacklist interception**：`OperitApp` Start tuning `refreshFromRemote` → Pointer + load double verification → `AtomicFile` Cache → `PackageManager` Scan plugin packages `findDeniedImport` Compute SHA-256 comparison → Hit reject import.
[`app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt#L59)

7. **Accessible operation**：`AccessibilityUITools` tune `getUIHierarchy` → `ensureBound` Automatic binding → AIDL gets XML → Parses node → `performClick` / `performSwipe` Wait for forwarding to the provider App for execution.
[`app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt:308`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt#L308)

## Source

- `app/src/main/java/com/ai/assistance/operit/data/repository/AvatarRepository.kt`(Line 1206)
- `app/src/main/java/com/ai/assistance/operit/data/repository/AvatarConfigPersistence.kt`(line 74)
- `app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt`(line 997)
- `app/src/main/java/com/ai/assistance/operit/data/repository/CustomEmojiRepository.kt`(line 423)
- `app/src/main/java/com/ai/assistance/operit/data/skill/SkillRepository.kt`(line 438)
- `app/src/main/java/com/ai/assistance/operit/data/security/PluginDenylistRepository.kt`(line 216)
- `app/src/main/java/com/ai/assistance/operit/data/repository/UIHierarchyManager.kt`(line 502)
- Related:`app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/AvatarType.kt`、`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt`(Blacklist call point),`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt`(Blacklist refresh point),`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/accessbility/AccessibilityUITools.kt`(UI bridge caller)
- For memories and chat history, see the "Memory Warehouse" page (`MemoryRepository`、`MemoryAutoSaveCandidateRepository`) and the "Chat History Warehouse" page (`ChatHistoryManager`）。
