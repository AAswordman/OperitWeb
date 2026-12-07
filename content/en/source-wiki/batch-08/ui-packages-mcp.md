# ui-packages-mcp (MCP configuration and deployment interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/packages/` Next 13 Kotlin files (2 Screens + 6 Details Dialog Components + 5 Deployment Dialogs/ViewModels, 5,097 lines total) @ `dbf71916`

## Overview

This is from the Operit settings page**Expansion package management interface**, taking care of two things:

1. **MCP service**（`MCPConfigScreen`, 2090 lines, maximum file) - Lists configured local MCP plug-ins and remote MCP services: switch enable/disable, view details, edit JSON configuration, import new plug-ins in four ways: paste from warehouse/compressed package/remote address/configuration, and put local plug-ins**deploy**into a releasable package (analyze deployment commands → customize commands → execute deployment and view logs → configure environment variables).
2. **Skills**（`SkillConfigScreen`, line 1140) - Manage skill packages: import from warehouse/compressed package/direct input, long press and drag to sort, press the switch to control whether skills are visible to AI, view SKILL.md and directory structure, delete skills.

Two pages shared `ui/features/packages` package, business logic sinks to `MCPViewModel`(Import/Remote Service/Description Generation),`MCPDeployViewModel`(deployment process),`MCPLocalServer`(local plug-in runtime state) vs. `MCPRepository`(persistence warehouse). In terms of design, "the screen only takes care of the aggregation state, the ViewModel takes care of the actions, and the dialog box takes care of the input."

## A quick look at AI

- **core symbols**：`MCPConfigScreen`(MCP screen entrance),`SkillConfigScreen`(Skill screen entrance),`MCPViewModel`(Import/remote service),`MCPDeployViewModel`(Deployment process 5 StateFlow),`MCPLocalServer`(Local service singleton),`MCPRepository`(warehouse),`PluginListItem`/`SkillListItem`(list row),`MCPServerDetailsDialog`(Details/Configure Dual Tab Dialog Box),`MCPDeployConfirmDialog`/`MCPCommandsEditDialog`/`MCPDeployProgressDialog`/`MCPEnvironmentVariablesDialog`(Deploy a set of four).
- **main entrance**：`MCPConfigScreen(onNavigateToMCPMarket, searchQuery)`；`SkillConfigScreen(skillRepository, snackbarHostState, onNavigateToSkillMarket, searchQuery, skillOrder, onSaveSkillOrder)`。
- **Data flow in one sentence**: screen `collectAsState` collect `MCPLocalServer.mcpConfig`/`serverStatus` StateFlow rendering list with each ViewModel; user operations (switch/import/deploy/delete) are `scope.launch` call `MCPLocalServer`/`MCPRepository`/ViewModel is placed or executed, and the results are reflowed through StateFlow to refresh the UI.

## core mechanism

### 1\. MCP screen: status aggregation and initialization

`MCPConfigScreen` Create a ViewModel with two Factories:`MCPViewModel.Factory(mcpRepository, context)` with `MCPDeployViewModel.Factory(context, mcpRepository)`. The status it aggregates comes from many sources:`mcpLocalServer.serverStatus`(Running status of each plug-in),`viewModel.installProgress/installResult/currentServer`(Installation progress),`mcpLocalServer.mcpConfig`(configuration snapshot),`deployViewModel` The four StateFlows (deployment status/output/current plug-in/environment variables).

Initialize and go `LaunchedEffect(Unit)`:Tune `refreshMcpScreen()`(Synchronize bridge status + refresh plug-in list + clear locked sorting), and record the activation status of each plug-in. Import new plug-in and use it later `awaitPluginVisible` to `withTimeoutOrNull(20_000)` Wait for the target pluginId to appear in the configuration before ending the loading - to avoid the race condition of "the list is not loaded yet".

### 2\. Sorting, searching and tool name pulling

Plug-in list sorting `computedSortedPluginIds`: Enable and pull to the top of the tool list, followed by enabled, then other, and finally press the display name; after the tool is loaded, use `lockedPluginOrder` **Freeze order**, to prevent status changes from causing the list to jump. Search `mcpPluginMatchesSearch` Retrieve id, name, description, author, version, repoUrl, type, endpoint and tool name.

There are three ways to pull tool names: remote plug-in `mcpRepository.getRemoteToolNames`;The local plug-in first checks whether the runtime directory is ready (`isPluginRuntimeReady` If it is false, skip it directly); the bridge tool is only called when there is a local plug-in. `MCPBridge.listMcpServices()`. Pull results are grouped by service,`distinct` Remove weight. The status card at the top of the list uses dots to represent the overall health (gray with no plug-ins enabled/green with all success/orange with partial success/red otherwise), and displays "Number of successful requests/Number of plug-ins enabled".

There is a hard upper limit for full screen loading masks:`delay(2_000)` Then force it to close to prevent a certain pull from hanging and blocking the interface.

### 3\. Import: MCP four tabs, skills three tabs

MCP import dialog (title `import_or_connect_mcp_service`)Four Tabs:

- **Warehouse import**：repo link input box + "get" button that jumps to the market;
- **Compressed package import**: read-only zip path box + folder button opens system selector (`ACTION_GET_CONTENT` + `application/zip`, use `DISPLAY_NAME` Get the file name,`setSelectedZipUri` save uri);
- **remote service**: Connection type drop-down (`httpStream`/`sse`), Bearer Token input box,`RemoteHeadersEditor` Custom request header (each line can be deleted and a blank line appended at the bottom,`EditableHeader` The default id is a random UUID);
- **Configuration paste**: Paste JSON call `mcpLocalServer.mergeConfigFromJson` Merge, successful Toast displays the number of merged servers; it can also `ACTION_VIEW` Open the configuration file directly.

When importing `proposedId = 插件名.replace(" ", "_").lowercase()`, if it conflicts with the visible plug-in id, the Toast prompt already exists; the new plug-in defaults `version="1.0.0"`, remote `type="remote"`, local `type="local"`. Walk remotely `viewModel.addRemoteServer`, import the warehouse `installServerWithObject`, compress the package and go `installServerFromZip`。

Skills are imported into three Tabs: Warehouse (`importSkillFromGitHubRepo`), compressed package (`zipPicker.launch("application/zip")` Select, first copy to `cacheDir` temporary files,`finally` delete; recognize only `.zip` suffix), direct input (skill ID/description/content three input boxes + multiple attachment selection,`SKILL_ID_PATTERN` Check and exclude `"."`/`".."`, go `importSkillFromDirectInput`). Importing `onDismissRequest` Be `isImporting` Gated, the dialog box cannot be clicked.

### 4\. Deploy the four-piece set: Confirm → Custom Command → Progress → Environment Variables

Deploy button settings for list items `pluginToDeploy`, pop up `MCPDeployConfirmDialog`(Cancel/custom command/direct deployment three buttons). Click custom command: if `generatedCommands` Empty first `getDeployCommands`, go further `MCPCommandsEditDialog`(The initial text is the command list press `\n` Connect, split by line, trim, filter empty lines when confirming). Adjust after confirming `deployPluginWithCommands(pluginId, customCommands)`。

`MCPDeployViewModel` Holds 5 StateFlows: deployment status, current plug-in, output message, build command, and environment variables.`getDeployCommands` Yes `virtual://` The path directly returns an empty command;`deployPlugin` Directly use an empty command to deploy the npx/uvx virtual path. If the command is empty, obtain it first and then deploy it.`deployPluginWithCommands` First clear the output, set the current plug-in, and then adjust `MCPDeployer.deployPlugin`, put the output prefix in the status callback `InProgress` message appended to `outputMessages`(The output prefix is compatible with both old and new string keys), and the rest of the status is updated `_deploymentStatus`。`resetDeploymentState` Deliberately**No**Reset the environment variables and comment them for reuse in multiple deployments.

`MCPDeployProgressDialog`: Disable the return key and click outside to close while in progress;`LaunchedEffect(outputMessages.size)` Automatically scroll to the last line; the maximum log area is 180dp and the number of lines is displayed; a retry button is displayed in case of failure. The title bar can be opened `MCPEnvironmentVariablesDialog`（`mutableStateListOf` Manage, delete press `Pair(key, value)` Exact removal, new requirement key is not empty, when confirming `associate` Go back to Map).

### 5\. Plug-in details dialog box: Details/Configuration double tab

`MCPServerDetailsDialog` There are 9 parameters in total.`supportsLocalConfigEditing = server.type != "remote"`--The remote service does not have a configured Tab. The dialog box is 95% wide and 70% high (clamped between 400dp and 70% of the screen), and only displays details/configures two Tabs when "installed and supports local editing";`localPluginConfig` Every change `LaunchedEffect` callback `onUpdateConfig` Synchronize to parent screen, save button to adjust `mcpLocalServer.savePluginConfig`。

bottom `MCPServerDetailsActions`: Yes `repoUrl` Show warehouse button (`ACTION_VIEW` Open, fail `AppLogger.e`); if it is installed, the red uninstall button will be displayed, otherwise the install button will be displayed. Configuration Tab displays the installation path panel + JSON edit box that fills the remaining height + validation prompt bar + right-aligned save button.

### 6\. Skill screen: sorting, visibility and details

The skill list supports long press and drag sorting (handle `longPressDraggableHandle`, the drag item has spring animation), and the adjustment is completed. `onSaveSkillOrder`; External incoming `skillOrder` If it is not empty and has no search terms, it will be sorted in external order. Click the skill to build detailed data in the IO thread and use `absolutePath` The check prevents list refresh from causing string bits. Skills with loading errors will display a red floating button. Click to sort by skill name to display the error text.

`SkillListItem` switch binding `SkillVisibilityPreferences.isSkillVisibleToAi`, controls whether the skill is visible to the AI. The details dialog box displays description, directory path, entry file, and number of files in subsections; directory preview `walk` Statistics, upper limit of 18 lines, excess count `hiddenEntryCount`;Supports expanding and viewing SKILL.md (`MarkdownTextComposable`, with switch). Delete button directly calls `skillRepository.deleteSkill`, refresh and Snackbar prompts after success.

## key symbols

| symbol | location | function |
|---|---|---|
| `MCPConfigScreen` | `screens/MCPConfigScreen.kt` | MCP management screen @Composable portal |
| `SkillConfigScreen` | `screens/SkillConfigScreen.kt` | Skill management screen @Composable entrance |
| `MCPViewModel` | `ui/features/packages/viewmodel`(external) | import/remoteservice/description-generation |
| `MCPDeployViewModel` | `screens/mcp/viewmodel/MCPDeployViewModel.kt` | Deployment process: 5 StateFlow + command acquisition/execution |
| `MCPLocalServer` | External singleton | Local plug-in running status, configuration reading and writing, and installation |
| `MCPRepository` | external | Plug-in metadata persistence, remote tool name |
| `PluginListItem` | `screens/MCPConfigScreen.kt` | MCP list row: status light/switch/logo/tool chips/deploy button |
| `SkillListItem` | `screens/SkillConfigScreen.kt` | Skill list row: drag handle/visibility switch |
| `MCPServerDetailsDialog` | `components/dialogs/MCPServerDetailsDialog.kt` | Details/Configuration Dual Tab Dialog |
| `MCPDeployConfirmDialog` | `screens/mcp/components/MCPDeployConfirmDialog.kt` | Deployment confirmation: Cancel/Customize/Direct deployment |
| `MCPCommandsEditDialog` | `screens/mcp/components/MCPCommandsEditDialog.kt` | Deployment command text editing |
| `MCPDeployProgressDialog` | `screens/mcp/components/MCPDeployProgressDialog.kt` | Deployment log progress + retry |
| `MCPEnvironmentVariablesDialog` | `screens/mcp/components/MCPEnvironmentVariablesDialog.kt` | Add, delete, and modify deployment environment variables |
| `computedSortedPluginIds` | `screens/MCPConfigScreen.kt` | Plug-in sorting (enabled + tools first) |
| `awaitPluginVisible` | `screens/MCPConfigScreen.kt` | 20 second timeout waiting for plugin to appear in configuration |
| `parseMCPServiceToolNames` | `screens/MCPConfigScreen.kt` | Tool names are parsed by service group |
| `toHeaderMap` | `screens/MCPConfigScreen.kt` | Convert custom request header list to Map |

## Input → Process → Output call chain

1. **Open MCP page**：`MCPConfigScreen` → `LaunchedEffect(Unit)` → `refreshMcpScreen()`（`syncBridgeStatus` + `refreshPluginList`) → collect `mcpConfig`/`serverStatus`/`installProgress` Wait for StateFlow → Render `PluginListItem` list.
2. **Import compressed package plug-in**: Import dialog compressed package Tab → Folder button → `ACTION_GET_CONTENT` selector → `DISPLAY_NAME` Get file name + `setSelectedZipUri` → Confirm → `installServerFromZip` → `awaitPluginVisible(importId)`(20 seconds timeout) → List refreshed.
3. **Deploy local plugin**: List item deployment button → `pluginToDeploy` → `MCPDeployConfirmDialog`(Direct deployment or custom command) → `deployPlugin`/`deployPluginWithCommands` → `MCPDeployer.deployPlugin`（`statusCallback` Shunt output and status) → `MCPDeployProgressDialog` Show Log → Successful Toast.
4. **Import skills**: Skill screen plus → Import dialog three Tab (Warehouse/`importSkillFromGitHubRepo`, compressed package/cacheDir temporary file,`importSkillFromDirectInput`）→ `refreshSkills()` → The list is refreshed.
5. **Drag and drop sorting skills**: Press and hold the handle to drag → `onMove` Update list → `onSaveSkillOrder(newOrder)` Callback to external persistence.

## Source

- Atomic facts:`review/batch-08/ui-packages-mcp.facts.json`(138 strips per strip `文件:行号` Quote, line number ±5 lines verifiable).
- Code walkthrough:`review/batch-08/ui-packages-mcp.quality.json`(10 items: High Risk 1, Warning 5, Suggestion 4, all with source code evidence).
- Seed range: 13 Kotlin files, 5,097 lines total,`MCPConfigScreen.kt`(line 2,090) vs. `SkillConfigScreen.kt`(1,140 lines) has been read line by line without skipping.
- Source code version: Operit@ `dbf71916`(used `git rev-parse` verification).
