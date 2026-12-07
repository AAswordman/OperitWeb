## Overview

The extension publishing interface is a complete set of UI and process for pushing local plug-ins/script artifacts to the Operit market. It is divided into two release tracks:

1. **Artifact Orbit**（`ArtifactPublishScreen`): Publish locally installed script/package artifacts. The file is first uploaded to the public repository automatically created under the user's GitHub account. **OperitForge** Release asset, and then register the entry with the market backend.
2. **Repo track**（`RepoMarketPublishScreen`): Publish a GitHub warehouse address (skill/mcp type), and the market backend will include it according to the warehouse reference without uploading files.

The two tracks share a set of "Draft-Confirm-Progress-Result" interactive skeleton: after the form is filled in, the confirmation box is opened for verification, and the progress box that cannot be canceled is released. `PublishProgressStage` 8 stages of escalation. All publishing actions require logging into GitHub first (`GitHubAuthPreferences.isLoggedIn()`), only the error message card will be displayed if you are not logged in.

Human summary: You make a plug-in on your mobile phone, click "Publish to Market", and the App will automatically build a public warehouse called OperitForge in your GitHub, open Release, upload files, and finally register it in the market - then others can search and install it.

## A quick look at AI

- **core symbols**：`ArtifactPublishScreen`(main interface),`ArtifactMarketViewModel`(release arrangement),`GitHubForgePublishService.publishArtifact`(Upload + Register),`RepoMarketPublishScreen` / `RepoMarketPublishViewModel`(Repository reference release),`PublishArtifactType`（SCRIPT/PACKAGE）、`PublishArtifactSource`（DirectUpload/GitHubReleaseAsset）、`PublishProgressStage`(8 stages),`ArtifactPublishClusterContext`(continuation context),`installArtifactProjectVersion`(local installation).
- **main entrance**：`ArtifactPublishScreen(onNavigateBack, editingEntry, publishContext)`(screens/ArtifactPublishScreen.kt:139); warehouse track entrance `RepoMarketPublishScreen(type, onNavigateBack, editingEntry, publishVersionOnly, canEditEntry)`（screens/RepoMarketPublishScreen.kt:59）。
- **Data flow in one sentence**:local-assembly → build-release-descriptor(`buildPublishArtifactDescriptor`) → Make sure the OperitForge repository is with Release → Upload assets and calculate sha256 → Register entries with the market backend (`MarketV2PublishRequest`) → return `MarketV2Entry`（stateCode=pending）。

## core mechanism

### Two release tracks

`ArtifactPublishScreen` Handle three modes: new release, continued release (`publishContext != null`), edit metadata of published items (`editingEntry != null`, at this time `activePublishContext` forced to null) (screens/ArtifactPublishScreen.kt:164).`RepoMarketPublishScreen` only accept `MarketStatsType.SKILL` or `MCP`, entrance `require` Intercept other types (screens/RepoMarketPublishScreen.kt:66).

### Release descriptors and naming conventions

`buildPublishArtifactDescriptor`(market/ArtifactMarketModels.kt:342) is the "assembly workshop" released: the version number goes `v` Prefix, empty means default `1.0.0`; package ID by `normalizeMarketArtifactId` Normalization (lowercase, non-alphanumeric conversion `-`); the resource file name is fixed as `{归一化包ID}-v{版本}.{扩展名}`；`contentType` Inferred by extension (toolpkg→zip, js→javascript, ts→text/plain, etc.); only the PACKAGE type carries the ToolPkg API version (empty fallback `1.0.0`). Independent release (without context) will first verify that the package ID can generate a stable market ID. Renewal requires that the normalized package ID be consistent with the context.`canEditEntry=false` Contributor renewal will lock the display name, project display name and category, and only the description field can be changed.

### OperitForge repository and Release

`GitHubForgePublishService.ensureForgeRepository`(market/GitHubForgePublishService.kt:285) Find `{用户登录名}/OperitForge`: If it exists but is empty (size==0), write README for initialization; report 404 and allow creation when opening a position.**public**Warehouse (`isPrivate=false, autoInit=true`); first time `allowCreateForgeRepo=false`, return if you can’t get it to the warehouse `NeedsForgeInitialization`, the interface pops up two confirmation boxes, and the user confirms twice before actually opening a position and continuing (screens/ArtifactPublishScreen.kt:1406).`ensureRelease` by tag `{script|package}-{归一化ID}-v{版本}` Search for Release, create it if it does not exist (non-draft, non-pre-release), update the name and text if it exists (market/GitHubForgePublishService.kt:373). Before uploading, delete the old assets with the same name (ignoring case), and then upload new bytes.

### Two sources of assets

`PublishArtifactSource`(market/ArtifactMarketModels.kt:143) Choose one of the two:`DirectUpload(minifyArtifact)` Local direct transfer - file transfer `ToolPkgArtifactMinifier.processArtifactFile` Upload after processing (including obfuscation/compression options), the registered sha256 is**Bytes after processing**hash;`GitHubReleaseAsset(owner/repository/releaseTag/assetName)` Reference the assets that the user already has Release - calculate the hash after downloading,`require` The file will be released only if it has the same hash as the local source file (market/GitHubForgePublishService.kt:208). Use the segment button to switch the interface. In GitHub mode, you need to load the Release directory first and then select tags and assets (screens/ArtifactPublishScreen.kt:452).

### Market registration

`registerMarketEntry`(market/GitHubForgePublishService.kt:431) Assembly `MarketV2PublishRequest`：`asset.kind="github_release_asset"`, carrying ghOwner/ghRepo/ghReleaseTag/assetName/sha256;`minAppVer` Required (null throw exception),`maxAppVer` Empty default `1.99.99`. No existing entries `publish`, if there is any adjustment `publishNewVersion` and mapped to `stateCode="pending"` entry. Note: Failure to register does not throw an exception, but returns `PublishAttemptResult.RegistrationFailed` The error is displayed by the upper layer (market/GitHubForgePublishService.kt:251).

### Identity conflicts and version increments

Before new release `ensureFreshPublishIdentityAvailable`(screens/artifact/viewmodel/ArtifactMarketViewModel.kt:561) Do triple checks: display name, runtime package ID, normalized ID, and throw out the Chinese reason at once in case of conflict. Continue to issue `validateContinuationVersion`: Pull project details, requiring the new version to be strictly larger than the highest existing version (screens/artifact/viewmodel/ArtifactMarketViewModel.kt:457). Version number comparison `comparePublishVersions` Compare the numeric field first and then the suffix. The empty suffix (official version) is greater than the pre-release suffix.

### Draft persistence

Both tracks save the form in draft: Artifact track key is `artifact_publish_draft_{scope}`(without context `fresh`, with context `entry_{脱敏ID}`), with `savedAtEpochMs` Timestamp, do not read half-draft without mark (screens/artifact/viewmodel/ArtifactMarketViewModel.kt:728); Repo track key is `{type.wireValue}_publish_draft`(screens/market/viewmodel/RepoMarketPublishViewModel.kt:53). Artifact interface 14 fields for `rememberSaveable`, process reconstruction will not be lost; clear the draft after successful release.

### Local installation and integrity

`installArtifactProjectVersion`(market/ArtifactLocalInstallSupport.kt:134) First calculate the local snapshot to make five-state determination:`EXACT_INSTALLED` Return directly;`BUILT_IN_CONFLICT` Refuse to overwrite built-in packages;`NAME_CONFLICT` / `SAME_PROJECT_VARIANT_INSTALLED` Delete the old package first and then import it (the import return must be `Successfully imported` beginning). Download to `cacheDir/market_downloads`, follow the redirect, after downloading**Must check sha256**, inconsistent deletion of files throws an exception; temporary files `finally` Delete.

### Logo and market preview

The PACKAGE type embeds the logo in the IO thread when reading the package (`produceState`, screens/ArtifactPublishScreen.kt:406), the logo card can be opened `MarketPublishPreviewDialog`: Full-screen pop-up window, double tabs for list/details, empty fields with placeholder copy (empty title → untitled, empty version → 1.0.0), all indicators displayed `--`, the download button at the bottom is disabled and only provides style preview (screens/MarketPublishPreview.kt:54).

### Quick plug-in creator

`runQuickPluginCreatorSetup`(screens/QuickPluginCreatorSetupSupport.kt:25) Do three things: Download from jsdelivr `install_or_update.js` Arrive `Download/Operit/skills/SandboxPackage_DEV/scripts/`; enable `operit_editor` package; to `debug_run_sandbox_script` The tool executes the downloaded script (parameter `source_path`）。`PluginCreationIntent`(market/PluginCreationIntent.kt:6) is a sealed interface for the three intentions of Fresh/Continue/Merge. Each of them inputs the requirement text into the AI's creation prompt word.

### Repository URL parsing (Repo track)

`parseRepoPublishTarget`(screens/market/viewmodel/RepoMarketPublishViewModel.kt:314) Accept `github.com`(including subdomain names) and `raw.githubusercontent.com`;Path contains `tree`/`blob` Get the branch name, otherwise call the GitHub API to get the default branch. Requesting `source.kind="github_repo"`，`refType` Fixed `branch`。

## key symbols

| symbol | location | Description |
|---|---|---|
| `ArtifactPublishScreen` | screens/ArtifactPublishScreen.kt:139 | Artifact release main interface, three modes: new/renewed/edit |
| `ArtifactMarketViewModel` | screens/artifact/viewmodel/ArtifactMarketViewModel.kt:66 | Release planning: draft, conflict check, progress, Forge initialization secondary confirmation |
| `GitHubForgePublishService.publishArtifact` | market/GitHubForgePublishService.kt:93 | Core release: Verification→Building a position→Release→Upload→Registration, the whole process `Dispatchers.IO` |
| `PublishAttemptResult` | market/GitHubForgePublishService.kt:37 | `NeedsForgeInitialization` / `Success` / `RegistrationFailed` |
| `PublishArtifactType` | market/ArtifactMarketModels.kt:44 | SCRIPT（OperitScriptMarket）/ PACKAGE（OperitPackageMarket） |
| `PublishArtifactSource` | market/ArtifactMarketModels.kt:143 | `DirectUpload` Direct transmission / `GitHubReleaseAsset` Reference existing assets |
| `PublishProgressStage` | market/ArtifactMarketModels.kt:112 | 8 release stages, interface progress copy source |
| `ArtifactPublishClusterContext` | market/ArtifactMarketModels.kt:162 | Renewal context: entryId, lock display name, canEditEntry |
| `buildPublishArtifactDescriptor` | market/ArtifactMarketModels.kt:342 | Assemble release descriptor: naming, version, contentType, API version |
| `buildPublishReleaseDescriptor` | market/ArtifactMarketModels.kt:443 | Generate Release tag/name/text |
| `installArtifactProjectVersion` | market/ArtifactLocalInstallSupport.kt:134 | Download the market version, verify sha256, and install it locally |
| `resolveLocalArtifactInstallState` | market/ArtifactLocalInstallSupport.kt:89 | Five-state installation judgment |
| `RepoMarketPublishScreen` | screens/RepoMarketPublishScreen.kt:59 | Warehouse reference publishing interface (skill/mcp) |
| `RepoMarketPublishViewModel` | screens/market/viewmodel/RepoMarketPublishViewModel.kt:38 | Warehouse release: draft, URL parsing, version increment verification |
| `MarketPublishPreviewDialog` | screens/MarketPublishPreview.kt:54 | Full-screen preview of market effects before release |
| `runQuickPluginCreatorSetup` | screens/QuickPluginCreatorSetupSupport.kt:25 | Download and execute the sandbox package development environment installation script |
| `PluginCreationIntent` | market/PluginCreationIntent.kt:6 | Fresh/Continue/Merge three plug-in creation intentions |
| `normalizeMarketArtifactId` | market/ArtifactMarketModels.kt:302 | Package ID normalization, market item ID source |
| `OPERIT_FORGE_REPO_NAME` | market/ArtifactMarketModels.kt:11 | `"OperitForge"`, the release warehouse name under the user account |

## call chain

### Link 1: New Artifact release (local direct transmission)

1. **input**: The user is in `ArtifactPublishScreen` Select the local component, fill in the display name/description/category/version, select "Local Upload", and click Publish (the button requires you to be logged in to GitHub and have all the fields, screens/ArtifactPublishScreen.kt:1170).
2. **Process**: Check the confirmation box → `ArtifactMarketViewModel.requestPublish`（screens/artifact/viewmodel/ArtifactMarketViewModel.kt:209）→ `executePublish` Do login checks and triple identity conflict checks → `GitHubForgePublishService.publishArtifact`(market/GitHubForgePublishService.kt:93): Verify file→`ensureForgeRepository`(If you don’t have a position, open an open position after two-step confirmation) →`ensureRelease` Keep tag→`ToolPkgArtifactMinifier` Process files→`uploadAssetReplacingExisting` Upload → Calculate the processed bytes sha256. progress experience `PublishProgressStage` Call back to the interface progress box.
3. **output**：`registerMarketEntry` Register with the market backend (`asset.kind="github_release_asset"`), successfully `MarketV2Entry(stateCode=pending)`, the interface pops up a success box, clears the draft, and returns to the previous page; returns if registration fails. `RegistrationFailed` Show errors.

### Link 2: Artifact continues to release a new version

1. **input**: Continue from published items,`ArtifactPublishClusterContext` Lock the display name and package ID (contributors cannot change their names).
2. **Process**：`validateContinuationVersion` Pulling project details requires the version number to be strictly incremented (screens/artifact/viewmodel/ArtifactMarketViewModel.kt:457); the rest of the process is the same as link 1, but `registerMarketEntry` go `publishNewVersion(entryId, ...)` Attached is the difference patch (`buildNewVersionEntryPatch`）。
3. **output**: New version entry (pending), display name conflict check is skipped (continuation is not checked).

### Link 3: Reference the existing GitHub Release asset release

1. **input**: Switch to "GitHub Release" for the asset source, fill in the warehouse address, load the Release directory, and select tags and assets.
2. **Process**：`publishArtifact` go `PublishArtifactSource.GitHubReleaseAsset` Branch:`getReleaseByTag` Get Release, find the asset by name, download all bytes and calculate sha256,`require` Consistent with the local source file hash (market/GitHubForgePublishService.kt:208).
3. **output**: The subsequent registration process is the same as link 1,`releaseWasCreated=null`(Reuse other people's Release).

### Link 4: Repo track release (skill/mcp warehouse reference)

1. **input**：`RepoMarketPublishScreen` Fill in the title/description/warehouse URL/version/category (MCP can fill in installConfig).
2. **Process**: Confirmation box → `RepoMarketPublishViewModel.publish` → `submit(entryId=null)` → `resolveRepoPublishTarget` Parse the warehouse and branches (if there is no branch, take the default branch) → assemble `MarketV2PublishRequest(source.kind="github_repo")` → `marketStatsApiService.publish`. New version goes `publishNewVersion`, first `validateNewVersion` Checksum is incremented.
3. **output**：`Result<Unit>`, the success box that successfully clears the draft cannot be clicked outside to close.

### Link 5: Install Artifact from Market to Local

1. **input**：`installArtifactProjectVersion(context, packageManager, projectVersions, version)`。
2. **Process**：`resolveLocalArtifactInstallState` Five-state judgment (market/ArtifactLocalInstallSupport.kt:89); if you need to install it, download it to `cacheDir/market_downloads`(Follow redirection, timeout 30s/60s), force verification of sha256 after downloading; in case of conflict, first `deletePackage` Again `addPackageFileFromExternalStorage`, the import return must be `Successfully imported` Beginning.
3. **output**: Local package consistent with target sha256; temporary file `finally` Delete.

## Source

- `ui-packages-publish.facts.json`(221 items, quoted and verified one by one)
- `ui-packages-publish.quality.json`(14 Code Walkthroughs: 1 High Risk / 8 Warning / 5 Recommendation)
- Seed:`screens/ArtifactPublishScreen.kt`、`screens/RepoMarketPublishScreen.kt`、`screens/MarketPublishPreview.kt`、`screens/QuickPluginCreatorSetupSupport.kt`、`screens/artifact/viewmodel/ArtifactMarketViewModel.kt`、`screens/market/viewmodel/RepoMarketPublishViewModel.kt`、`market/ArtifactMarketModels.kt`、`market/GitHubForgePublishService.kt`、`market/ArtifactLocalInstallSupport.kt`、`market/PluginCreationIntent.kt`(10 files about 5450 lines, source code pinned `dbf71916`）
