# Expansion package management interface

## Overview

The expansion package management interface is the place where "expansion packages" are centrally managed in Operit. The so-called expansion pack is a plug-in that adds capabilities to AI: a JS script, a `.toolpkg` Plug-in containers, a skill, and an MCP server all count.

This interface does four things:

1. **look**: The four tabs list plug-ins, script packages, skills, and MCP servers respectively.
2. **switch**: One Switch per line, open = enabled (import), closed = disabled, effective immediately.
3. **install**: The "+" button in the lower right corner imports external packages from files (`.toolpkg` / `.js` / `.ts` / `.hjson`）。
4. **tune**: Click for details to view the tool list, directly test run the script, view the operation monitoring, and configure environment variables.

There is a key distinction in design:**The real state of the backend**and**UI display status**It's two sets. When clicking the switch, update the UI optimistically first, and then adjust the backend; if the backend fails, the UI will be rolled back and a prompt will pop up. In this way, the switch feels close to the hand and will not be out of touch with the real state.

## A quick look at AI

**core symbols**(Each symbol is followed by source code location):

- `PackageManagerScreen`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L127)）
- `PackageTab`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt#L3)）
- `PluginTabContent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt#L55)）
- `PackageTabContent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt#L48)）
- `packageMatchesSearch`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L8)）
- `pluginMatchesSearch`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L36)）
- `addPackageToolSearchText`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L83)）
- `PackageDetailsDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L43)）
- `ToolPkgRuntimeMonitorDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:831`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L831)）
- `ScriptExecutionDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt#L40)）
- `MCPPackageDetailsDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt#L78)）
- `PackageEnvironmentVariablesDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt#L107)）
- `PackageLoadErrorsDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt#L48)）
- `QuickPluginCreatorDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/QuickPluginCreatorDialog.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/QuickPluginCreatorDialog.kt#L29)）
- `MCPInstallProgressDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt#L40)）
- `MarketManageScaffold`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt#L54)）
- `MarketManageReviewFlow`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt:242`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt#L242)）
- `PackagesList`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt#L13)）
- `PackageItem`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageItem.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageItem.kt#L17)）
- `MCPViewModel`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L19)）
- `MCPCategories`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/model/MCPCategories.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/model/MCPCategories.kt#L9)）
- `visibleImportedPackages`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L153)）
- `requiredEnvByPackage`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:215`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L215)）

**main entrance**：`PackageManagerScreen`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L127)), all five navigation callbacks have default empty implementations.

**Data flow in one sentence**: When entering the screen, six sets of data are pulled from the IO thread at one time and stored in the remember state → the four tabs are rendered separately → the user operates the PackageManager back-end interface → the status is refreshed successfully, and the failure is rolled back and prompted.

## core mechanism

### 1\. Four tabs and top bar search

The tab enumeration is `PackageTab`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt#L3)）。

Four in total:`PLUGINS`、`PACKAGES`、`SKILLS`、`MCP`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt#L4), the automation configuration tab is hidden by the comment).

`TabRow` The selected subscript is taken directly `selectedTab.ordinal`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:623`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L623)）。

The search is a three-stage process of "input→anti-shake→filter".`LaunchedEffect` monitor `pluginSearchInput`, write after 320ms anti-shake `pluginSearchQuery`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:244`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L244)）。

For plug-in filtering `derivedStateOf` Wrap one layer ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:174`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L174)）。

The matching function is `pluginMatchesSearch`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L36)）。

Use packet filtering first `addPackageToolSearchText` Spell the tool name into the text to be searched ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L83)）。

Run again `packageMatchesSearch`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L8)）。

The search matching is very deep: package search will search for tool name, tool description, parameter name, parameter type and even tools in each status; plug-in search will search for version number, dependencies, sub-packages, workflow templates, workspace templates, and toolbox UI modules.

### 2\. List organization: plug-ins vs script packages

The list components of the two tabs are separate because the data models are different.

**Plugin tab**The entrance is `PluginTabContent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt#L55)), the data is the plug-in container details table.

Long press and drag to sort `rememberReorderableLazyListState` implement ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt#L82)）。

Write at the same time after arranging `packageManager.updateToolPkgPluginOrder` and `apiPreferences.savePluginOrder` Dual persistence ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:841`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L841)）。

Use for each `produceState` Asynchronous loading `logo`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt#L127)）。

**Script package tab**The entrance is `PackageTabContent`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt#L48)), the data is the script package table.

press `category` grouping,`categoryOrder` Set the display order as Automatic → Experimental → Draw → Other ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt#L75)）。

Non-search state top fixed `QuickPluginCreatorEntry` Quickly create an entry ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt#L108)）。

Both lists use Switch as the enable switch, and the checked state comes from "whether it is in the enabled list".

### 3\. Optimistic update of switch

Take the plug-in switch as an example:

1. **input**: The user flips the Switch.
2. **Process**: first `visibleImportedPackages` Change it locally and the UI will respond immediately ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:790`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L790)); the new coroutine calls the enable/disable interface in the IO thread, and after success, writes back two sets of status with the enabled list.
3. **output**: Success = consistent status; Failure =`visibleImportedPackages` Roll back to the backend value and pop up the snackbar prompt.

Removed when closing the plug-in `details.subpackages`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:797`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L797)) to ensure that no subpackages remain.

### 4\. Importing external packages

lower right corner `FloatingActionButton` Just click `packageFilePicker.launch("*/*")`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:593`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L593)). The process is "Select→Verify→Copy→Guide→Flash":

1. **input**: User selects files.
2. **Process**: Check from contentResolver `_display_name` List the file name ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:298`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L298)), it will prompt to abort if it cannot be obtained.

Verify suffix by page label,`lowerFileName.endsWith` Judgment ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:320`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L320)）。

Copy to cache temporary file; transfer `packageManager.addPackageFileFromExternalStorage(tempFile.absolutePath)`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:356`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L356)); delete temporary files in finally.
3. **output**:success(message prefix `Successfully imported`，[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:396`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L396)) → Refresh all six sets of data.

With market source → bomb `AlertDialog` Prompt source ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:1102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L1102)）。

Fail → Enter `ErrorDialog` show ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:1096`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L1096)）。

### 5\. Dialog system

The package details entry is `PackageDetailsDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L43)）。

When opened, it does three things on the IO thread.

`resolvePackageForDisplay` Parse display information ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L63)）。

`getToolPkgContainerDetails` Pull container details ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L89)）。

`getActivePackageStateId` Get the active state ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L130)）。

The toolpkg container displays the version number, number of resources, number of wasm modules, number of UI modules, and dependency version range; subpackage switch adjustment `packageManager.setToolPkgSubpackageEnabled`, optimistic update + failure self-healing ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:471`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L471)); there are three operations at the bottom: running monitoring, deletion (only non-built-in packages), and closing.

Operation monitoring is `ToolPkgRuntimeMonitorDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:831`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L831)）。

Poll every second `getToolPkgRuntimeMonitorSnapshot`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:847`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L847)), showing the number of calls, time consumption, memory, and logs.

support `clearToolPkgRuntimeMonitorLogs` clear log([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:1069`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L1069)）。

The script test run is `ScriptExecutionDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt#L40)), the script box is initially a tool script and can be modified directly.

Calculate first `missingParams`: In required parameters `paramValues[it].isNullOrEmpty()` of ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt:239`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt#L239)）。

again `JsToolManager.getInstance` Get the interpreter `executeScript`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt:265`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt#L265)）。

execute button `enabled = !executing`, execute the transfer circle ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt:311`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt#L311)）。

MCP plugin details are `MCPPackageDetailsDialog(server, installedPath, onDismiss)`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt#L78)）。

by `loadMcpPackageTools` Pull tool:`MCPManager.getInstance(context).getOrCreateSession(serverId)`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt:691`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt#L691)), a single parsing failure will be skipped.

To test run the MCP tool, do the required verification first. Use `isNullOrBlank`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt:575`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt#L575)), execute after verification.

The environment variable configuration is `PackageEnvironmentVariablesDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt#L107)), display the required variables by package grouping, required fields are marked with a red "!".

use `stickyHeader` group([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt:148`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt#L148)）。

After confirmation `EnvPreferences.getInstance(context)` Read and write ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:143`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L143)), null values are deleted.

The loading error list is `PackageLoadErrorsDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt#L48)）。

Adjustable from external source `deleteExternalPackageSource` Delete source files with one click ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:1052`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L1052)）。

Quick creation is `QuickPluginCreatorDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/QuickPluginCreatorDialog.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/QuickPluginCreatorDialog.kt#L29)), two steps: first set up the running environment, and then fill in the requirements.

After confirmation `runQuickPluginCreatorSetupAndPublishResult`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L96)）。

to `PluginCreationIntent.Fresh` Initiate AI-assisted creation ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:1156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L1156)）。

MCP installation progress is `MCPInstallProgressDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt#L40)）。

unfinished `onDismissRequest` Swallow it and close it directly ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt#L52)）。

Successful rendering `InstallResult.Success`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt#L73)）。

`AutomationPackageDetailsDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/AutomationPackageDetailsDialog.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/AutomationPackageDetailsDialog.kt#L24)) only prompts "Automation function has been removed", which is a placeholder box.

`AutomationFunctionExecutionDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/AutomationFunctionExecutionDialog.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/AutomationFunctionExecutionDialog.kt#L28)) is also a placeholder box.

### 6\. MCP installation state machine

`MCPViewModel`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L19)) exposes three state streams.

`installProgress: StateFlow<InstallProgress?>`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L26)）。

`installResult` with `currentServer` Similarly ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L30)）。

`installServer` set `InstallProgress.Preparing` After adjusting the warehouse installation and calling back the update progress ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L48)）。

Install from ZIP `installServerFromZip(server, zipFilePath)`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:86`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L86)）。

before calling `setSelectedZipUri` Save the zip Uri ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L119)）。

`uninstallServer` Also set Preparing([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:124`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L124)), the remote type removes the remote branch.

`resetInstallState` Clear with one click ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L175)）。

`getInstalledPath` With memory cache ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:182`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L182)）。

Classification constants are in `MCPCategories`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/model/MCPCategories.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/model/MCPCategories.kt#L9)）：`ALL` / `SEARCH` / `API` / `GENERATION` / `FILE` / `DATABASE` / `WEB` / `DOCUMENT` / `OTHER`。

### 7\. Common components

`MarketManageScaffold`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt#L54)) is a general scaffolding for market management pages: gradient top bar, search bar, tab row, filter row.

`MarketManageReviewFlow`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt:242`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt#L242)) is a three-stage review progress bar (pending review→under review→completed).

`PackagesList`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt#L13)) is a generic package for LazyColumn (leaving 88dp at the bottom).

`AvailablePackagesList`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt#L44)) is marked Deprecated.

`ImportedPackagesList`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt#L69)) is also marked Deprecated.

`PackageItem`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageItem.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageItem.kt#L17)) is a universal package entry card.

## key symbols

| symbol | location | Description |
|---|---|---|
| `PackageManagerScreen` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L127) | Main entrance, four tabs + import + dialog box scheduling |
| `PackageTab` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageTab.kt#L3) | Page tag enumeration: PLUGINS/PACKAGES/SKILLS/MCP |
| `PluginTabContent` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PluginTabContent.kt#L55) | Plug-in list, drag and drop sorting + asynchronous logo |
| `PackageTabContent` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageTabContent.kt#L48) | List of script packages, grouped by category |
| `packageMatchesSearch` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L8) | Package full text search matching |
| `pluginMatchesSearch` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageSearch.kt#L36) | Plug-in full text search matching |
| `PackageDetailsDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L43) | Package Details Dialog |
| `ToolPkgRuntimeMonitorDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:831`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L831) | Run monitoring (polling snapshots every second) |
| `ScriptExecutionDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/ScriptExecutionDialog.kt#L40) | Script trial run (script can be modified) |
| `MCPPackageDetailsDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/MCPPackageDetailsDialog.kt#L78) | MCP plug-in details + tool trial run |
| `PackageEnvironmentVariablesDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt#L107) | Environment variable configuration |
| `PackageLoadErrorsDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerDialogs.kt#L48) | Load error list + delete source |
| `QuickPluginCreatorDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/QuickPluginCreatorDialog.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/QuickPluginCreatorDialog.kt#L29) | Quick plug-in creates two-step dialog box |
| `MCPInstallProgressDialog` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MCPInstallProgressDialog.kt#L40) | MCP installation/uninstallation progress |
| `MarketManageScaffold` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt#L54) | General scaffolding for market management pages |
| `MarketManageReviewFlow` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt:242`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/MarketManageComponents.kt#L242) | Three-part review progress bar |
| `PackagesList` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/lists/PackageLists.kt#L13) | Universal package LazyColumn (the other two are obsolete) |
| `PackageItem` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageItem.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/components/PackageItem.kt#L17) | Universal package entry card |
| `MCPViewModel` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/viewmodel/MCPViewModel.kt#L19) | MCP install/uninstall state machine |
| `MCPCategories` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/model/MCPCategories.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/model/MCPCategories.kt#L9) | MCP nine classification constants |
| `visibleImportedPackages` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L153) | Import state for UI display (optimistic update) |
| `requiredEnvByPackage` | [`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:215`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L215) | Package required environment variable aggregation enabled |

## call chain

**Enter page**: Main entrance → `LaunchedEffect(Unit)` Pull data in IO thread ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:446`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L446)) → six groups of remember status → distributed to four content components according to page labels.

**flip switch**: Flip Switch → Optimistic Change `visibleImportedPackages`（[`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:790`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L790)) → IO thread adjustment enable/disable interface → writeback status, failure rollback + prompt.

**Import file**: Click the button in the lower right corner → File Selector ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:593`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L593)) → read file name → verify suffix → copy to cache.
call import interface ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt:356`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/screens/PackageManagerScreen.kt#L356)) → Full refresh → Success/source prompt/error pop-up window.

**See details**: Item click → Package Details Dialog ([`app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/packages/dialogs/PackageDetailsDialog.kt#L43))→ Parallel pull display information/container details/activation state→Rendering tools/subpackages/templates→Test run script dialog box or MCP tool execution.

## Source

- Seed:`ui/features/packages` Download screens (5), dialogs (6), components (5, excluding components/dialogs), viewmodel, model, lists, a total of 19 kt files, about 6395 lines, source code commit `dbf71916`, 100% read.
- Atomic facts:`ui-packages-manager.facts.json`(130 items, quote and verify each item for authenticity).
- Code walkthrough:`ui-packages-manager.quality.json`(11 items: 1 high risk / 4 warnings / 6 suggestions), the high risk is the path traversal of file names imported by external packages.
