# Application updates and announcements

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about Operit's two mechanisms for "getting things from the cloud":**Apply updates**and**Remote announcement**。

- **Apply updates**: Check GitHub Release for new versions. The official version downloads the complete APK (segmented with 6 threads); beta users use incremental patches - only download the difference zip and rebuild the current APK into a new APK locally. It also supports 6 threads and 34 domestic mirror speed tests. patch button `baseSha256 → targetSha256` Formed into a chain, patches can be continuously patched across multiple minor versions.
- **Remote announcement**:Start from `https://operit.app/announcements/latest.json` Pull a copy of JSON and determine whether to pop up the window according to the six conditions of "switch, version range, channel, language, and schedule"; each version will only pop up once.

Both mechanisms only provide "prompts" and do not automatically download or install: the final installation action always calls up the system installer, and Android performs signature verification.

## A quick look at AI

- Core symbols:`UpdateManager`(Update Checklist),`UpdateStatus`(six-state seal type),`FullUpdateInstaller`(Full package 6 thread download),`PatchUpdateInstaller`(Incremental patch: Select image → Unlink → Download → Patch → Verify),`RemoteAnnouncementRepository`(Announcement pulling and filtering)
- Main entrance:`UpdateManager.checkForUpdates(context, currentVersion)`(static)/ `getInstance(context).checkForUpdatesSilently(version)`(Start automatic checking); patch `PatchUpdateInstaller.downloadAndPreparePatchUpdateWithProgress(...)`; Announcement `RemoteAnnouncementRepository.fetchDisplayableAnnouncement()`
- Data flow direction in one sentence: GitHub Release (official version)/ `AAswordman/OperitNightlyRelease`(patch)/ `operit.app/announcements`(Announcement) → Local filtering and verification → `LiveData`/`State` Push to UI → After user confirmation, the system installer or announcement dialog box will pop up.

## core mechanism

### 1\. Update check: UpdateManager is first divided into two channels: the official version and the patch version.

`UpdateManager` It is a privately constructed singleton. The double-check lock guarantees global uniqueness. It holds `applicationContext`。
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L37)
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L51)

For checking results `UpdateStatus` Sealed expression:`Initial` / `Checking` / `Available`(Full package)/ `PatchAvailable`(incremental patch)/ `UpToDate` / `Error`. Note that this is already**Removed download related status**, the download progress is borne by the respective event streams of the two Installers.
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L16)

`Available` carry `newVersion` / `updateUrl`(release page)/ `releaseNotes` / `downloadUrl`(APK direct link).
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L19)

`PatchAvailable` carry `patchUrl`(difference zip) vs. `metaUrl`(patch metadata JSON).
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L25)

Status via `updateStatus: LiveData<UpdateStatus>` Exposed, the UI layer observes it.
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L41)

Version number comparison `compareVersions` support `1.7.0+1` This "base version + patch number" format: remove it first `v` prefix, and then compare them by major / minor / patch / patchIndex.
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L87)

The two-way check logic is there `checkForUpdatesInternal`：

1. **patch road**: beta users only (`UserPreferencesManager.isBetaPlanEnabled()` is true); prefer to handle exceptions silently and non-beta when reading. The patch source is hard-coded `AAswordman/OperitNightlyRelease` The first 20 releases in the warehouse.
   [`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L141)
   [`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:223`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L223)
2. **Official version road**:repository owner/name from string resource `about_website` Use regular rules `https://github.com/([^/"<>]+)/([^/"<>]+)` Parse HTML link extraction; parse failure by default `AAswordman/Operit`. Then use `GithubReleaseUtil.fetchLatestReleaseInfo` Get the latest release.
   [`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:165`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L165)
   [`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:174`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L174)
   [`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:179`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L179)

The official version will only be judged if the remote version is greater than the current version. `Available`, otherwise `UpToDate`; When the patch and the official version are available at the same time, the one with the newer version number will be used (if they are equal, the official version will be used).
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:185`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L185)
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:196`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L196)

There are three filters for patch candidates: skip draft; only accept releases with the same base version (x.y.z) as the current version (prevent `1.7.0+1` Hit directly `1.7.1+3` patch); the release attachment must also have meta (`patch_*.json` Priority, otherwise any `.json`) and patch packages (`apkrawpatch_*.zip` Priority, otherwise any `.zip`). Get the highest version number within the same base.
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:248`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L248)
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L270)
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:267`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L267)
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:288`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L288)

`checkForUpdates`(Manual trigger) Push first `Checking` extrapolate the results;`checkForUpdatesSilently`(Start automatic checking) Only push the status when there are available updates, exceptions will be swallowed directly and only logged.
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:118`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L118)
[`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:104`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L104)

### 2\. Download the complete package: FullUpdateInstaller Just download the entire APK

`FullUpdateInstaller` Is an object singleton. its `Stage` There are only two steps:`DOWNLOADING_APK` → `READY_TO_INSTALL`, the progress event is only `StageChanged` with `DownloadProgress` Two kinds.
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L22)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L23)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L28)

Do two hard checks before downloading: the server must return a valid `Content-Length`, otherwise an exception will be thrown; the server must support HTTP Range (`Range: bytes=0-0` Return 206), otherwise throw an exception. After both passes, start the 6-thread segmented download.
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L108)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:171`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L171)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L46)

The working directory is `cacheDir/full_update`, delete and rebuild before each start; the product is fixedly called `update.apk`. Use before downloading `RandomAccessFile.setLength` Pre-allocated full file length, 6 threads each `seek` Write to your own shard interval, 128KB buffer.
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L43)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L67)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L89)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L219)

The fragments are divided equally according to "total amount ÷ number of threads", and the remaining bytes are supplied to the first few fragments; if any fragment request returns something other than 206, an exception will be thrown as a whole. Start a new coroutine to report the number of downloaded bytes and real-time speed every 300ms.
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:129`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L129)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:212`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L212)
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L108)

OkHttp timeout configuration: 30 seconds for connect, 120 seconds for read, 30 seconds for write.
[`app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt#L38)

Note: Download the complete package**No SHA-256/signature verification**, only guaranteeing "all bytes are downloaded"; trust before installation is completely left to the system installer (see call chain).

### 3\. Incremental patching: PatchUpdateInstaller six-stage pipeline

`PatchUpdateInstaller` It is also an object singleton. The patching process is divided into six stages:`SELECTING_MIRROR`(Select mirror) → `DOWNLOADING_META`(Metadata below) → `DOWNLOADING_PATCH`(Download patch package)→ `APPLYING_PATCH`(patch) → `VERIFYING_APK`(verification) → `READY_TO_INSTALL`。
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L38)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L43)

Link length limit `MAX_CHAIN_STEPS = 64`, the number of patch package download threads is 6.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L40)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L41)

Two public entrances:`downloadAndPreparePatchUpdateWithProgress` First test the speed and select the image before going through the internal process;`downloadAndPreparePatchUpdateWithProgressUsingMirror` Skip the speed test and directly use the image given by the caller.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L125)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L153)

Internal processes come first `cacheDir/patch_update` Create a clean working directory (if the old directory exists, delete it recursively and rebuild it), and put**Currently installed APK**（`applicationInfo.sourceDir`) copied into `current.apk` As a base for patching.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:548`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L548)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:182`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L182)

First download the target meta JSON, which `format` Field must be `apkraw-1`, otherwise an exception is thrown directly; then the SHA-256 of the base APK is calculated as the starting point of the patch chain.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L201)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:205`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L205)

**Patch chain analysis**（`resolvePatchChain`) is the core algorithm: pull up to 100 releases from the warehouse from GitHub (skipping draft), and put the meta of each release (from release **Text**JSON) and the attachment is parsed into `PatchStep(baseSha256 → targetSha256)`, press "Base Hash → Target Hash" to remove duplicate edges - the same edge is retained `toPatchIndex` Greater ones. Then start from the hash of the current APK and greedily follow the chain: at each step, choose among the candidate edges `toPatchIndex` Maximum, then press the side with the largest version number; use `seenEdges` Perform loop detection and throw an exception beyond 64 steps.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:348`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L348)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:415`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L415)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:428`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L428)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:452`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L452)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:465`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L465)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:470`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L470)

SHA-256 verification is performed three times at each step on the chain: the meta of this step `baseSha256` Must be equal to the current APK measured value;`patchSha256` Must be equal to the actual measured value of the downloaded patch zip; after applying the patch `targetSha256` Must equal new APK measured value. Any inconsistency throws an exception and interrupts the entire chain.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:256`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L256)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:282`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L282)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:312`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L312)

The meta file is downloaded with a single thread, and the patch zip is downloaded in sections with 6 threads (the same set of sharding logic as the full package).
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:243`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L243)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:278`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L278)

**patch**（`applyApkrawPatch`) is a purely local ZIP operation: press meta `apkRawEntries` Process item by item——`mode=copy` The local record is located in the central directory of the base APK and transported as it is.`mode=add` Take the record from the patch zip and write it; finally, write the tail file in the patch zip (default `tail.bin`) to the end. Used throughout the process `DigestOutputStream` Calculate SHA-256 as you write.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:903`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L903)

To locate the local record,`readCentralDirectory` Scan the EOCD signature backwards 65557 bytes from the end of the base APK (`0x50 0x4B 0x05 0x06`), parse the central directory one by one; the file name is according to flag `0x800` Determines whether to use UTF-8 or ISO-8859-1 for decoding. Directory entries are skipped.`copyLocalRecord` Move local header + file name + compressed data, encounter flag `0x08`(data descriptor), move 16 or 12 bytes respectively depending on whether there is an optional signature.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:954`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L954)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:962`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L962)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:1013`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L1013)

After all steps are completed, only keep `rebuilt.apk`, delete all other files in the working directory.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L528)

**Mirror speed test**：`selectFastestMirrorKeyWithProgress` All images (including direct connections to GitHub) of patch URLs and meta URLs are concurrently detected. For each image, the smaller value of the two detection speeds of patch/meta is used as the image speed. The fastest image is selected first, followed by speed. If all fail, the fastest image will be selected. `"GitHub"` Direct connection. A single detection timeout is 2500ms.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:562`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L562)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:585`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L585)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:627`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L627)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:640`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L640)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L81)

Mirror URL mapping rules are in `GithubReleaseUtil`: Built-in 34 image prefixes, only for images containing both `github.com` with `/releases/download/` The URL generates the mirror address;`mirrorKey == "GitHub"` Use the original URL directly.
[`app/src/main/java/com/ai/assistance/operit/util/GithubReleaseUtil.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/GithubReleaseUtil.kt#L39)
[`app/src/main/java/com/ai/assistance/operit/util/GithubReleaseUtil.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/GithubReleaseUtil.kt#L80)
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:556`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L556)

**Installation**：`installApk` Put APK through `FileProvider` Authorization is content URI (Android N+, plus `FLAG_GRANT_READ_URI_PERMISSION`), use `ACTION_VIEW` Launch the system installer - signature verification is completed by the system.
[`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L103)

### 4\. Remote announcement: two-level JSON + six-layer filtering

`RemoteAnnouncementRepository` Default from `https://operit.app/announcements/latest.json` Pull announcement. The protocol is two-level: first pull the "pointer" `AnnouncementPointer`（`schemaVersion` / `latestVersion` / `latestFile` / `updatedAt` / `notes`), and then press the pointer `latestFile` Pull the real announcement body `RemoteAnnouncementPayload`。
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:259`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L259)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L20)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L106)

Announcement body fields:`enabled`(default false),`type`(Default `"modal"`）、`priority`(Default `"normal"`）、`countdownSec`(default 0), plus `target`(Conditions for delivery),`schedule`(scheduling),`content`(Multi-language copywriting),`meta`。
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L29)

Delivery conditions `AnnouncementTarget`：`minAppVersionCode` / `maxAppVersionCode`(version interval),`channels`(Channel list, empty = all channels),`locale`(Default `"all"`）。
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L44)

Go through the six-fold gate before the exhibition (`toDisplay`）：`enabled` is true,`version > 0`, current `VERSION_CODE` Falling within the version range, channel hit, language hit, current time falling within `startAt`/`endAt` Within the scheduling period; the title and body of the copy cannot be empty.
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:136`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L136)

Channel alias rules:`release` Build correspondence `stable`，`nightly` Correspond `beta`，`debug` Correspond at the same time `stable`/`beta`/`dev`(Additional `"all"` with the build type itself).
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:170`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L170)

Language matching normalizes both target and device languages (lowercase,`_` turn `-`) later than `language` or complete tag (e.g. `zh-cn`）。
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:185`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L185)

Scheduling analysis first try ISO `Instant.parse`, try again after failure `OffsetDateTime`; If either start or end is empty, it is considered unlimited.
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:194`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L194)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:218`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L218)

Multilingual copywriting selection order: complete tag → language → `defaultLocale`(Default `zh-CN`) → first available language.
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:204`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L204)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:58`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L58)

`countdownSec` Clamped at 0\~30 seconds;`id` When empty, fallback to `"announcement-{version}"`。
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L153)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:148`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L148)

Network layer: OkHttp connection/read/write timeouts are 8 seconds each; both requests have `Cache-Control: no-cache` and splice `ts=毫秒时间戳` Broken cache.`latestFile` The absolute URL is used directly, and the relative path is used as a pointer URL. `URI.resolve`。
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L91)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L125)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:248`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L248)
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:226`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L226)

entrance `fetchDisplayableAnnouncement` the whole process `runCatching`, only records the log and returns null if it fails, and does not throw an exception.
[`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L96)

### 5\. Wiring on UI side

`MainActivity` Adjust after 3 seconds of startup `checkForUpdatesSilently` Automatically check for updates (the comment states "only prompts, not automatically downloaded");`updateStatus` The observers are only in `Available` / `PatchAvailable` Update notifications pop up from time to time.
[`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:764`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L764)
[`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:784`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L784)
[`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:750`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L750)

"About" page (`AboutScreen`) Manually check and pop up the update dialog box: Complete package if `downloadUrl` Empty or not `.apk` At the end, open it directly with a browser `updateUrl`; Otherwise, let the user choose "browser download" or "in-app download" (in-app download `FullUpdateInstaller`). Patch update goes `PatchUpdateInstaller`, adjust the `installApk` Launch the system installer.
[`app/src/main/java/com/ai/assistance/operit/ui/features/about/screens/AboutScreen.kt:718`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/about/screens/AboutScreen.kt#L718)
[`app/src/main/java/com/ai/assistance/operit/ui/features/about/screens/AboutScreen.kt:679`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/about/screens/AboutScreen.kt#L679)
[`app/src/main/java/com/ai/assistance/operit/ui/features/about/screens/AboutScreen.kt:620`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/about/screens/AboutScreen.kt#L620)

Announcement side:`OperitApp` Pull announcements when there is a network, only `version` Only play if it is greater than the confirmed version `RemoteAnnouncementDialog`; After the user confirms, the version will be recorded as confirmed, and the same version will no longer pop up. The title and text of the announcement should be in pure `Text` Rendering, not parsing HTML.
[`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:409`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L409)
[`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:361`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L361)
[`app/src/main/java/com/ai/assistance/operit/ui/features/announcement/RemoteAnnouncementDialog.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/announcement/RemoteAnnouncementDialog.kt#L49)
[`app/src/main/java/com/ai/assistance/operit/ui/features/announcement/RemoteAnnouncementDialog.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/announcement/RemoteAnnouncementDialog.kt#L57)

## key symbols

| symbol | role |
|---|---|
| `UpdateManager` | Update check singleton; scheduler for two-way checks (official version/patch) |
| `UpdateStatus` | Six-state sealing type:`Initial`/`Checking`/`Available`/`PatchAvailable`/`UpToDate`/`Error` |
| `compareVersions` | Version number comparison, support `1.7.0+1` patch number |
| `FullUpdateInstaller` | 6-thread segmented downloader for full APK |
| `PatchUpdateInstaller` | Incremental patching pipeline: Select image→Unzip→Download→Patch→Verify |
| `PatchStep` | An edge on the patch chain:`baseSha256 → targetSha256` |
| `installApk` | Call the system installer via FileProvider |
| `resolvePatchChain` | Greedy patch chain: duplicate edges, loop detection, upper limit of 64 steps |
| `applyApkrawPatch` | Local ZIP surgery: copy/add entry + spell tail |
| `GithubReleaseUtil` | 34 GitHub image prefixes, image speed test, release information pulling |
| `RemoteAnnouncementRepository` | Announcement of two-level pulling and six-fold filtering |
| `AnnouncementPointer` / `RemoteAnnouncementPayload` | Announcement protocol: pointer JSON and announcement body JSON |
| `RemoteAnnouncementDisplay` | Stripped display model |
| `RemoteAnnouncementPreferences` | Record the confirmed announcement version, and play the same version only once |

## Input → Process → Output call chain

**Link A: Start automatically checking for updates (silent)**

1. Input:`MainActivity` After 3 seconds of startup, the current `versionName` as `currentVersion`。
   [`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:764`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L764)
2. Processing:`UpdateManager.checkForUpdatesSilently` → `checkForUpdatesInternal`(IO thread): beta users check first `OperitNightlyRelease` Patch, and check the official version release at the same time; get the latest version of both. Exception swallowing only logs; only `Available`/`PatchAvailable` Just push it to `updateStatus`。
   [`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:104`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L104)
3. Output:`updateStatus` Observers receive available updates → `MainActivity` Pop up update notification (only prompt, no download).
   [`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:750`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L750)

**Link B: Patch update (triggered by beta users on the "About" page)**

1. Input:`UpdateStatus.PatchAvailable` of `patchUrl` / `metaUrl`。
   [`app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt#L25)
2. Processing:`PatchUpdateInstaller.downloadAndPreparePatchUpdateWithProgress`: Concurrent speed test 34 mirrors → Download target meta (verification `apkraw-1`) → Starting from the SHA-256 of the current APK `resolvePatchChain` Chain link → Download meta (single thread)/patch zip (6 threads) step by step → Triple SHA-256 verification → `applyApkrawPatch` Rebuild locally → keep only `rebuilt.apk`. If any step fails, an exception will be thrown.`AboutScreen` Show error after capture.
   [`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L125)
3. Output:`installApk` The system installer is called up via FileProvider, and Android performs signature verification before installation.
   [`app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt#L103)

**Link C: Remote Announcement**

1. Input:`OperitApp` Called when network is available `fetchDisplayableAnnouncement()`(default device language).
   [`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:409`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L409)
2. Processing: pull pointer JSON → press `latestFile` Pull the announcement body → Six-fold filtering (switch/version\>0/version range/channel/language/scheduling) → select localized copy → clamp the countdown to 0\~30 seconds. Returns null on failure.
   [`app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt#L96)
3. Output:`version` Only play if it is greater than the confirmed version `RemoteAnnouncementDialog`(Plain text rendering); after user confirmation `setAcknowledgedVersion`, the same version will no longer bother you.
   [`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:411`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L411)
   [`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:361`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L361)

## Source

- Torrent file (100% full text reading):
  - `app/src/main/java/com/ai/assistance/operit/data/updates/UpdateManager.kt`
  - `app/src/main/java/com/ai/assistance/operit/data/updates/FullUpdateInstaller.kt`
  - `app/src/main/java/com/ai/assistance/operit/data/updates/PatchUpdateInstaller.kt`
  - `app/src/main/java/com/ai/assistance/operit/data/announcement/RemoteAnnouncementRepository.kt`
- Relevant caller/callee (read):
  - `app/src/main/java/com/ai/assistance/operit/util/GithubReleaseUtil.kt`(Mirror table, speed test, release pull)
  - `app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt`（`getRepositoryReleases`）
  - `app/src/main/java/com/ai/assistance/operit/ui/features/about/screens/AboutScreen.kt`(update dialog, download arrangement)
  - `app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt`(Start automatic check)
  - `app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt`(Announcement pull and pop-up window)
  - `app/src/main/java/com/ai/assistance/operit/ui/features/announcement/RemoteAnnouncementDialog.kt`(Announcement plain text rendering)
  - `app/src/main/java/com/ai/assistance/operit/data/preferences/RemoteAnnouncementPreferences.kt`(Confirmed version)
