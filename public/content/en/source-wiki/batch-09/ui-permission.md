# ui-permission (permission and token configuration interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/permission/`(2 Kotlin files) + `app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/ToolPermissionSettingsScreen.kt` + `app/src/main/java/com/ai/assistance/operit/ui/features/toolbox/screens/apppermissions/AppPermissionsScreen.kt` + `app/src/main/java/com/ai/assistance/operit/ui/features/token/TokenConfigWebViewScreen.kt` + `app/src/main/java/com/ai/assistance/operit/ui/permissions/`(4 Kotlin files: PermissionRequestOverlay.kt, ToolPermissionCheckResult.kt, ToolPermissionDialog.kt, ToolPermissionSystem.kt, about 810 lines), a total of 9 seed files, about 4,200 lines @ `dbf71916`;Route mounting is quoted separately. `app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt` with `app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt`

> Covers five interfaces: the first-time permission guidance wizard (system permission application + AI capability permission level selection), the tool permission master switch in the settings (global master switch + allow/forbid by tool one by one), the third-party application permission management in the toolbox (check the permissions of any App and switch them on and off), and the WebView hosting and URL configuration of the Token/sign-in page.

## Overview

Operit splits "permissions" into three layers of management:**System permissions**(Storage, floating window, battery optimization, location) The PermissionGuideScreen that is started for the first time guides the user to open it in the system settings;**AI tool permissions**(Whether AI can call a certain tool) is controlled by the global main switch + tool-by-tool override of ToolPermissionSettingsScreen, the default is ASK (ask every time);**Third-party application permissions**(Cameras, positioning, etc. of other apps) are determined by the AppPermissionsScreen of the toolbox through the shell command `pm grant/revoke` Change it directly.

The Token configuration interface (TokenConfigWebViewScreen) is a WebView shell that can be configured with a URL: there are up to 4 labels at the bottom, and the URL is stored in the UrlConfigManager. Click the settings button on the top bar to pop up the UrlConfigDialog to change the configuration. The changes will take effect immediately.

## A quick look at AI

- **Core symbol list**：PermissionGuideScreen、PermissionGuideViewModel、PermissionGuideViewModel.Step、PermissionGuideViewModel.UiState、IntroductionPage、WelcomePage、BasicPermissionsPage、PermissionItem、PermissionLevelPage、PermissionLevelItem、ToolPermissionSettingsScreen、PermissionGroup、ToolChip、ToolSelectorDialog、CompactPermissionLevelSelector、handlePermissionChange、AppPermissionsScreen、AppInfo、PermissionInfo、togglePermission、resetAppPermissions、loadInstalledApps、getAppPermissions、extractSectionContent、extractPermissionsFromSection、TokenConfigWebViewScreen、UrlConfigManager、UrlConfigDialog、WebViewConfig、navigateTo、ToolPermissionSystem、PermissionLevel、PermissionRequestOverlay、PermissionRequestResult、ToolPermissionCheckResult、PermissionRequestContent、PermissionDetails。
- **main entrance**: MainActivity boot process → PermissionGuideScreen (onComplete callback); Screen.TokenConfig → TokenConfigWebViewScreen; Screen.ToolPermissions → ToolPermissionSettingsScreen.
- **Data flow in one sentence**: User operation interface → ViewModel/ToolPermissionSystem/UrlConfigManager update status or place → interface collectAsState reorganization; third-party App permissions removed `dumpsys/pm` Shell commands directly modify the system.

## core mechanism

### 1\. Permissions Guide: 6-page process

The guide has 6 pages in total: 3 pages of introduction (INTRO\_PAGES\_COUNT=3,[`app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt#L83)) + welcome page (index 3,`:84`) + Basic Permissions Page (Index 4,`:85`) + permission level page (index 5,`:86`), total number of pages TOTAL\_PAGES\_COUNT=6 (`:87`）。

PermissionGuideScreen is @Composable(`:91`), used by default `viewModel()` injectPermissionGuideViewModel(`:92`), call the onComplete callback after completion.

For pager `rememberPagerState(pageCount = { TOTAL_PAGES_COUNT })`（`:100`), HorizontalPager disables hand scrolling (userScrollEnabled=false,`:221`), you can only click the front and back buttons at the bottom to turn pages.

On startup `LaunchedEffect(Unit){ viewModel.checkPermissions(context) }` Initialize four basic permission states (`:106`）。

Steps for LaunchedEffect to synchronize ViewModel by page index when switching pages: Introduction/Welcome page → Step.WELCOME(`:141`), basic permissions page → Step.BASIC\_PERMISSIONS(`:143`), level page → Step.PERMISSION\_LEVEL(`:145`）。

completed `LaunchedEffect(uiState.isCompleted)` First delay(500) displays the completion status and then call onComplete()(`:152`）。

Next button logic: level page and selected level → savePermissionLevel() completed (`:447`); the basic permissions page but all four items are not granted → a warning dialog box pops up (`:453`); otherwise animateScrollToPage(+1) forward(`:457`）。

Previous button `enabled=pagerState.currentPage>0`, first screen disabled (`:403`）。

### 2\. Basic permissions: Application for four system permissions

Four basic permissions: storage, floating window, battery optimization exemption, location, are detected once by PermissionGuideViewModel.checkPermissions ([`app/src/main/java/com/ai/assistance/operit/ui/features/permission/viewmodel/PermissionGuideViewModel.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/viewmodel/PermissionGuideViewModel.kt#L44)）。

Storage: For Android R+ `Environment.isExternalStorageManager()` Determine all file access (`:49`); R The following checks whether WRITE\_EXTERNAL\_STORAGE is GRANTED (`:53`）。

Floating window: for Android M+ `Settings.canDrawOverlays(context)`（`:59`), below M is deemed to have been granted (`:61`）。

Battery Optimization Waiver: For M+ `PowerManager.isIgnoringBatteryOptimizations(packageName)`（`:67`), below M is deemed to have been granted (`:69`）。

Location: ACCESS\_FINE\_LOCATION or ACCESS\_COARSE\_LOCATION either GRANTED i.e. via (`:80`）。

Four results are written to UiState at once, and allBasicPermissionsGranted is calculated as four logical ANDs (`:89`）。

Interface application methods are divided into versions:

- Android 11+ storage click to jump directly `Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION` System page ([`app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt:259`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt#L259)), data with package name can directly access the application details (`:264`）。
- Fallback when the precise storage settings page cannot be opened. `Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION` General Page ([`app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt:274`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt#L274)）。
- Android 10 and below require runtime permissions for the launcher to apply for read-write storage ([`app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt:291`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt#L291)）。

Click to jump in the floating window `ACTION_MANAGE_OVERLAY_PERMISSION`（`:304`); Battery optimization click to go `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` Direct request (`:325`), fallback on failure `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`（`:340`); Click the location to go to the launcher to apply for fine/coarse positioning (`:367`）。

The location authorization callback will fine or coarse either grant i.e. `viewModel.updateLocationPermission(true)`（`:133`）。

The refresh button onRefresh of the basic permission page is directly called `viewModel.checkPermissions(context)` recheck(`:374`）。

### 3\. Permission level: AI ability level selection

The level page displays 4 levels of AndroidPermissionLevel: STANDARD, ACCESSIBILITY, DEBUGGER, ROOT (rendered by PermissionLevelPage,`:818`）。

The selection only updates UiState.selectedPermissionLevel(ViewModel.selectPermissionLevel,[`app/src/main/java/com/ai/assistance/operit/ui/features/permission/viewmodel/PermissionGuideViewModel.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/viewmodel/PermissionGuideViewModel.kt#L109)); the next button enablement condition is `selectedPermissionLevel != null`（[`app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt:468`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/screens/PermissionGuideScreen.kt#L468)）。

When confirming savePermissionLevel(): null, the warning log will be printed directly without saving ([`app/src/main/java/com/ai/assistance/operit/ui/features/permission/viewmodel/PermissionGuideViewModel.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/permission/viewmodel/PermissionGuideViewModel.kt#L115)); if it is not empty, it is in viewModelScope `androidPermissionPreferences.savePreferredPermissionLevel(level)` Placement (`:123`), then `AndroidShellExecutor.clearPreferredPermissionLevelCache()` clear cache (`:124`), and finally set isCompleted=true.

UiState is a data class with a total of 8 fields: currentStep, four permissions Boolean, allBasicPermissionsGranted, selectedPermissionLevel, isCompleted (`:156`), currentStep defaults to WELCOME (`:157`）。

### 4\. Tool permission master switch: global + tool-by-tool override

ToolPermissionSettingsScreen is the tool permission interface in settings ([`app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/ToolPermissionSettingsScreen.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/ToolPermissionSettingsScreen.kt#L37)）。

Tool list taken from `toolHandler.getAllToolNames()`, filterNot out `package_proxy`、`proxy`、`search` Three internal tools (`:44-45`）。

The initial value of the global main switch is from `toolPermissionSystem.masterSwitchFlow.collectAsState(initial = PermissionLevel.ASK)` take (`:49`), after selecting `saveMasterSwitch(level)` save(`:128`）。

For single tool coverage value `getToolPermissionOverride(toolName)` Check (`:54`); the interface only displays two groups, ALLOW and FORBID (`:159`), ASK is not grouped separately by default.

`handlePermissionChange`: Repeat the same level → `clearToolPermission(toolName)` Clear override back to ASK (`:71`); click new level → `saveToolPermission(toolName, newLevel)` save(`:77`）。

Group cards PermissionGroup are assigned titles/descriptions/colors by level (`:179`), the tool is displayed as ToolChip, click X to remove the overlay (`:256`）。

Plus button pops up ToolSelectorDialog: for search box `contains(searchQuery, ignoreCase=true)` filter(`:295`), each line displays the tool name and `getToolDescription(it)` description(`:345`）。

CompactPermissionLevelSelector is displayed using FlowRow `PermissionLevel.values()` All levels (`:371`), ALLOW/ASK/FORBID mapping corresponds to stringResource copy (`:397`）。

### 5\. Third-party application permission management: shell direct modification

AppPermissionsScreen is App permission management in the toolbox ([`app/src/main/java/com/ai/assistance/operit/ui/features/toolbox/screens/apppermissions/AppPermissionsScreen.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/toolbox/screens/apppermissions/AppPermissionsScreen.kt#L63)）。

Data model: AppInfo(name, packageName, icon, installTime, isSystemApp)(`:44`）；PermissionInfo(name, description, granted, dangerous, group, rawName)（`:52`), rawName is the original permission name string, used to spell shell commands.

The application list consists of `loadInstalledApps` Enum on Dispatchers.IO `getInstalledApplications` build(`:1097`）。

After selecting the application `loadAppPermissions` tune `getAppPermissions` Parse permissions (`:144`); Permission button `it.group` Group display (`:79`）。

`getAppPermissions` Run two shell commands:`dumpsys package $packageName` Get statement (`:1144`），`dumpsys package $packageName | grep -E "granted=true|:granted=true"` Take has been granted (`:1149`）。

Paragraph extraction relies on `extractSectionContent(output, sectionHeader)` Intercept requested/install/runtime/grantedPermissions section (`:1472`），`extractPermissionsFromSection` Extract the permission name from the row (`:1503`）。

Switch permissions to execute directly `pm grant/revoke $packageName ${permission.rawName}`（`:169`), the Switch of PermissionItem in the list is also executed immediately (`:729`）。

reset button execution `pm reset-permissions $packageName`（`:196`）。

Final list by `sortedWith` Sorting: ungrouped bottom, authorized first, then by group and name (`:1461`）。

### 6\. Token configuration: WebView shell that can be configured with URL

TokenConfigWebViewScreen(onNavigateBack) hosts the check-in/Token class page ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/TokenConfigWebViewScreen.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/TokenConfigWebViewScreen.kt#L62)）。

The URL is configured by `UrlConfigManager(context)` management (`:66`), interface `urlConfigFlow.collectAsState(initial=UrlConfig())` Subscription, once the configuration changes, it will be reorganized (`:69`）。

WebView consists of `WebViewConfig.createWebView(context)` Create reuse in remember (`:77`）；`DisposableEffect(webView)` Bind webViewClient and stopLoading+destroy in onDispose(`:154`）。

initial load `urlConfig.signInUrl`(When not empty,`:159`); bottom navigation only takes `urlConfig.tabs.take(4)`, up to 4 tags (`:81`）。

Click on the label to go `navigateTo(url, index)`:isLoading=true → loadUrl → update selected index (`:91`）。

webViewClient override `shouldOverrideUrlLoading`（`:100`）：`alipays:/alipay:/weixin:/weixins:` Go ACTION\_VIEW Intent to external application (`:114`, add FLAG\_ACTIVITY\_NEW\_TASK,`:115`); http/https is reserved for WebView.

`onPageFinished` Set isLoading=false and correct the selected tag by URL inclusion (`:136`）。

Top bar settings button `LocalTopBarActions` inject(`:169`), only in `LocalIsCurrentScreen` Inject when true to avoid multi-screen competition (`:171`、`:175`）。

Click on the settings popup `UrlConfigDialog(currentConfig=urlConfig)`（`:193`), when saving `urlConfigManager.saveUrlConfig(newConfig)`（`:197`）。

### 7\. Route mounting

TokenConfigWebViewScreen hangs on the Content of Screen.TokenConfig, onNavigateBack=onGoBack([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:778`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L778)）。

ToolPermissionSettingsScreen hangs on the Content of Screen.ToolPermissions, navigateBack=onGoBack([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:814`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L814)）。

PermissionGuideScreen is displayed in the MainActivity boot process ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:620`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L620)）。

### 8\. Tool execution confirmation: floating window pop-up window

Every time AI wants to call a tool, it must first go through the "permission access control" - this is `ToolPermissionSystem` What's in charge: Double check the lock singleton and use applicationContext to prevent leakage ([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L55)）。
Permission data exists in DataStore file `tool_permissions` Li([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L29)）。
The judgment logic is very simple: first check whether this tool has been set separately (key name `tool_permission_<工具名>`）（[`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L78)）。
If not, look at the global main switch (`master_switch`, the default ASK is asked every time) ([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L62)）。
Third gear:`ALLOW` Release directly,`ASK` A pop-up window asks you,`FORBID` Reject directly ([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L34)）。
`PermissionLevel.fromString` Also put the historical value `CAUTION` Return to one `ASK`, unknown strings also default `ASK`（[`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L43)）。

How to ask you when asking? It covers a floating window on the screen (`PermissionRequestOverlay`）（[`app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt:332`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt#L332)）。
That is the confirmation card you see on any interface: it says what operation the AI wants to do, which tool it uses, and also lists the parameters of the tool called this time (parameter name + parameter value) ([`app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt:247`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt#L247)）。
Three options: Deny, Allow, "Always Allow" - clicking "Always Allow" will permanently mark this tool as `ALLOW` Save to DataStore([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:273`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L273)）。
If the pop-up window remains unattended for 60 seconds, it will automatically be considered a timeout and rejected ([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L59)）。

Implementation: The pop-up window is `TYPE_APPLICATION_OVERLAY` Full-screen transparent window, for Android O and below `TYPE_PHONE`（[`app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt:400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt#L400)）。
The content is a ComposeView, using `ServiceLifecycleOwner` Send in sequence `ON_CREATE`/`ON_START`/`ON_RESUME` Pretend to give it a full life cycle ([`app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/PermissionRequestOverlay.kt#L435)）。
Because you are using the floating window channel, you need the "Show on top of other applications" permission; if you don't have it, it will jump directly to the system settings to let you enable it - but note that the original tool call failed directly, and you have to trigger it again after you enable the permission ([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt:243`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionSystem.kt#L243)）。
The four results of access control are `GRANTED`、`DENIED`、`OVERLAY_PERMISSION_REQUIRED`(Lack of floating window permission),`CONFIRMATION_TIMEOUT`(60 seconds timeout)([`app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionCheckResult.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/permissions/ToolPermissionCheckResult.kt#L16)）。

## key symbols

| symbol | a word |
|---|---|
| PermissionGuideScreen | 6-page guide: 3 introduction + welcome + basic permissions + permission levels, no swiping |
| PermissionGuideViewModel | Detect four system permissions, file selection, and disk placement permission levels |
| PermissionGuideViewModel.Step | WELCOME / BASIC\_PERMISSIONS / PERMISSION\_LEVEL three-step enumeration |
| PermissionGuideViewModel.UiState | 8 field UI status: four permissions + fully granted and + selected level + completed |
| BasicPermissionsPage | Four permissions list card + manual refresh button |
| PermissionLevelPage | STANDARD/ACCESSIBILITY/DEBUGGER/ROOT four options |
| ToolPermissionSettingsScreen | Tool permission master switch: global master switch + tool-by-tool ALLOW/FORBID override |
| handlePermissionChange | Repeatedly click the same level to clear the overwrite back to ASK, and click the new level to save the overwrite. |
| PermissionGroup / ToolChip / ToolSelectorDialog | Group cards/Tool labels/Tool selection popup with search |
| CompactPermissionLevelSelector | FlowRow shows all PermissionLevel levels |
| AppPermissionsScreen | Third-party App permission management: dumpsys check, pm grant/revoke change |
| AppInfo / PermissionInfo | Application information/permission information (rawName is used to spell shell commands) |
| togglePermission / resetAppPermissions | pm grant/revoke single switch / pm reset-permissions reset |
| loadInstalledApps / getAppPermissions | IO thread enumeration application/parsing dumpsys build permission list |
| extractSectionContent / extractPermissionsFromSection | dumpsys paragraph interception/permission name extraction |
| TokenConfigWebViewScreen | WebView shell with URL, up to 4 labels at the bottom |
| UrlConfigManager / UrlConfigDialog | URL configuration read and write/top bar setting button pops up the configuration dialog box |
| WebViewConfig.createWebView | Create and reuse WebView instances |
| navigateTo | Cut tag: isLoading → loadUrl → update selected index |
| ToolPermissionSystem | Tool execution permission access control singleton: DataStore archive, checkToolPermission, press "Tool-by-tool coverage→Global master switch" to determine |
| PermissionLevel | ALLOW (automatic release) / ASK (ask every time) / FORBID (never release) three levels, fromString normalized CAUTION and unknown value |
| PermissionRequestOverlay | Floating window confirmation card: TYPE\_APPLICATION\_OVERLAY full screen window + ComposeView, choose one of three options: deny/allow/always allow |
| PermissionRequestResult | Pop-up receipt three-value enumeration: ALLOW, DENY, ALWAYS\_ALLOW (actually only defined in ToolPermissionDialog.kt) |
| ToolPermissionCheckResult | Four-value enumeration of access control results: GRANTED, DENIED, OVERLAY\_PERMISSION\_REQUIRED, CONFIRMATION\_TIMEOUT |
| PermissionRequestContent | Confirm card UI: fade in zoom after 100ms delay, 85%×65% card + parameter list |
| PermissionDetails | Operation description/tool name/parameter detail display area in the card |

## call chain

1. **First boot boot**: Input = MainActivity Boot Process → Processing = PermissionGuideScreen (3 Introduction → Welcome → Basic Permissions → Level Page, LaunchedEffect Synchronization Step) → Output = savePermissionLevel Drop + clearPreferredPermissionLevelCache + isCompleted → onComplete().
2. **Basic permission application**: Input = Click on the permission item → Process = Divert by Android version (11+ jumps to the system settings page / 10- jumps to the runtime launcher; floating window/battery optimization jumps to the corresponding setting Intent; the location jumps to the launcher) → Output = checkPermissions Recheck and update UiState, no more warnings will appear in the next step after all permissions are granted.
3. **Tool permission configuration**: Input = Set page point tool → Processing = handlePermissionChange (sibling clearing overwrites ASK, new level saveToolPermission; global switch saveMasterSwitch) → Output = ToolPermissionSystem drop, the next tool call will be released/intercepted/queried according to the new level.
4. **Third-party App permission modification**: Input = Toolbox Select App → Processing = loadAppPermissions (dumpsys parsing) → Dial Switch → Output =`pm grant/revoke <包名> <权限>` Shell execution, successfully refreshes the list; resets `pm reset-permissions`。
5. **Token page browsing and configuration**: Input = Open the Token page → Process = DisposableEffect to load signInUrl; click the bottom bar label navigateTo to switch to the URL; click the top bar settings → Output = UrlConfigDialog and change tabs/signInUrl → saveUrlConfig to disk → urlConfigFlow The reorganization will take effect immediately.

## Source

- Atomic Facts 153 (`ui-permission.facts.json`), quoting all field experiments: the file exists, the line number is within bounds, and the assertion symbol falls within ±5 lines of the quoted line.
- Code walkthrough 11 items (`ui-permission.quality.json`): Warning 6 (pm command string splicing, debugging placeholder line can be toggled to execute pm, URL unverified scheme is loadUrl, non-whitelist protocol releases WebView, save failure only logs, concurrent confirmation requests are silently discarded resulting in 60-second timeout), Suggestion 5 (bottom bar is hard-coded white, setting return does not automatically recheck, label substring matching is easy to hit by mistake, the original request fails directly after setting without floating window permissions, and the return key cannot close the confirmation pop-up window).
- Note: given by the task `settings/screens/PermissionScreen.kt` with `settings/screens/TokenConfigScreen.kt` It does not exist in the source code warehouse (find does not have a file with the same name in the entire warehouse); this page actually covers files with the same function. `toolbox/screens/apppermissions/AppPermissionsScreen.kt`(Application permission management) and `features/token/TokenConfigWebViewScreen.kt`(Token configuration).
