# ui-demo (permission guidance and demonstration interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/demo/`(10 Kotlin files, \~3,864 lines) @ `dbf71916`

> Covering the application's permission overview card, five permission level switches, four step-by-step setup wizard cards (Accessibility / Root / Shizuku / Terminal Environment), permission status refresh pipeline and sample command library.

## Overview

ui-demo is Operit's "permission console": an interface that collects and displays all permissions and capability status required for the application to run. The PermissionLevelCard at the top allows users to browse and switch between five permission levels: STANDARD, ACCESSIBILITY, ADMIN, DEBUGGER, and Root. The corresponding setup wizard card automatically appears below according to the current browsing level, guiding the user step by step to complete installation, startup, and authorization. The state is held uniformly by DemoStateManager and exposed to the interface through ShizukuDemoViewModel; the refresh pipeline detects more than ten states of Shizuku, storage, floating window, battery optimization, location, accessibility, Root, and NodeJS/Python environment at one time.

## A quick look at AI

- **Core symbol list**：ShizukuDemoScreen、ShizukuDemoViewModel、DemoStateManager、DemoScreenState、refreshPermissionsAndStatus、refreshNodejsPythonEnvironment、PermissionLevelCard、PermissionLevelSelector、PermissionSectionContainer、PermissionStatusItem、FeatureGrid、isFeatureSupported、CommandResultDialog、SampleCommandsCard、FeatureErrorCard、ShizukuWizardCard、RootWizardCard、AccessibilityWizardCard、OperitTerminalWizardCard、getSampleAdbCommands、getOperitTerminalSampleCommands、getRootSampleCommands。
- **main entrance**:ShizukuDemoScreen(Compose composable function) → LaunchedEffect call ShizukuDemoViewModel.initializeAsync → DemoStateManager.initializeAsync / refreshStatusAsync.
- **Data flow in one sentence**: Interface startup collection uiState → ViewModel read Root/Shizuku authorizer and system API → refreshPermissionsAndStatus item-by-item detection → DemoScreenState update → PermissionLevelCard and four wizard cards are rendered according to status.

## core mechanism

### 1\. State holding: DemoStateManager

DemoStateManager inherits ViewModel, and the construction parameters are (context, coroutineScope) ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L39)）。

\_uiState is MutableStateFlow(DemoScreenState()), which only exposes read-only uiState: StateFlow([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L41)）。

The three MutableStates of isPnpmInstalled, isPythonInstalled and isNodejsPythonEnvironmentReady track the NodeJS/Python environment separately ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L45)）。

Both shizukuListener and rootListener callbacks point to refreshStatus()([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L50)）。

The init block registers state monitoring with ShizukuAuthorizer and RootAuthorizer, and runs refreshAllStates() in the coroutine ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L55)）。

updateRootStatus writes the two statuses of device Root and application Root authorization; when the device is Rooted but the application is not authorized, showRootWizard is automatically set to true ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L82)）。

updateOutputText is an empty implementation, reserved only for compatibility with older calls ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L99)）。

showResultDialog / hideResultDialog controls the title, content and visibility of the result dialog box ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:104`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L104)）。

The four wizard switches toggleShizukuWizard / toggleOperitTerminalWizard / toggleRootWizard / toggleAccessibilityWizard toggle their respective show flags ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:121`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L121)）。

toggleAdbCommandExecutor and toggleSampleCommands control the display and hiding of the command executor and sample command area ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:151`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L151)）。

cleanup() removes the two status monitors of Shizuku and Root ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:178`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L178)）。

refreshAllStates currently only does refreshNodejsPythonEnvironment; refreshAllStatesPublic is its coroutine wrapper ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:187`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L187)）。

registerStateChangeListeners is an empty implementation, the actual listener registration is completed in the init block ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:200`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L200)）。

### 2\. Refresh pipeline: refreshStatusAsync and refreshPermissionsAndStatus

refreshStatusAsync first sets isRefreshing to true, then calls refreshPermissionsAndStatus and passes in 12 status update lambdas ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:217`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L217)）。

When Shizuku is installed and running, use ShizukuAuthorizer.hasShizukuPermission() to check the API\_V23 authorization; if there is no authorization, the Shizuku wizard card will be automatically expanded ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:245`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L245)）。

When Shizuku is not installed or running, hasShizukuPermission is set to false and the wizard is also expanded ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:251`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L251)）。

After the refresh is completed, delay(300) allows the UI time to redraw, and then set isRefreshing to false; the exception is logged and reset in finally ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:262`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L262)）。

refreshPermissionsAndStatus detects the three states of Shizuku installation, running, and authorization ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:344`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L344)）。

OperitTerminal's "Installed" status is replaced with a NodeJS/Python environment readiness check written to isOperitTerminalInstalled([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:359`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L359)）。

Storage permissions: Android 11+ uses Environment.isExternalStorageManager(), lower versions also check read and write permissions ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:397`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L397)）。

The location permissions are considered to be passed if either ACCESS\_FINE\_LOCATION or ACCESS\_COARSE\_LOCATION has been authorized ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:410`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L410)）。

Use Settings.canDrawOverlays(context) to determine the permissions of the floating window ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:418`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L418)）。

Battery optimization exemption is determined using PowerManager.isIgnoringBatteryOptimizations(packageName) ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:421`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L421)）。

Accessibility providers are detected using UIHierarchyManager.isProviderAppInstalled(context) and bindToService([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:427`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L427)）。

### 3\. NodeJS/Python environment detection

refreshNodejsPythonEnvironment first gets MCPSharedSession.getOrCreateSharedSession(context); if it cannot get session, set all three items to false ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:277`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L277)）。

pnpm detection is executed in the terminal `command -v pnpm`, the output containing "pnpm" is considered installed ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:287`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L287)）。

Python detection is executed first `command -v python`, check again if it does not exist `command -v python3`（[`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:290`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L290)）。

pip only detects when python exists: first `command -v pip`, again `command -v pip3`；isPythonInstalled = hasPython && hasPip（[`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:301`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L301)）。

isNodejsPythonEnvironmentReady = isPnpmInstalled && isPythonInstalled, neither one is considered ready ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:316`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L316)）。

### 4\. ViewModel proxy layer

ShizukuDemoViewModel inherits AndroidViewModel, and directly new out DemoStateManager(application, viewModelScope) internally ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L21)）。

toolHandler = AIToolHandler.getInstance(application), used when refreshing the tool ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L26)）。

uiState: StateFlow<DemoScreenState> Direct proxy from stateManager; the three properties of pnpm/python/ready are also proxy ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L29)）。

initialize() first RootAuthorizer.initialize(context), then call stateManager.initialize()([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L41)）。

initializeAsync initializes the RootAuthorizer on Dispatchers.IO, reads isRooted/hasRootAccess, then switches to the Main thread to update the status, and finally closes loading([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L54)）。

refreshStatus first checkRootStatus and then call stateManager.refreshStatus()（[`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L81)）。

checkRootStatus uses RootAuthorizer.isDeviceRooted() and checkRootStatus(context) to refresh the two Root statuses ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L88)）。

requestRootPermission: already has Root permission to directly execute the test command `id`; Otherwise, the Toast will be requested by RootAuthorizer.requestRootPermission and the authorization will be executed successfully. `id`（[`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:101`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L101)）。

executeRootCommand spells the result of RootAuthorizer.executeRootCommand into text and writes it into resultText. Toast ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:129`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L129)）。

refreshTools first toolHandler.reset() clears the tool execution status, then registerDefaultTools() re-registers all default tools and Toast ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:182`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L182)）。

onCleared calls stateManager.cleanup() to deregister the listener; Factory is constructed according to ViewModelProvider.Factory mode ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:197`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L197)）。

### 5\. Screen assembly: ShizukuDemoScreen

ShizukuDemoScreen is a top-level composable function. The viewModel parameter is constructed with ShizukuDemoViewModel.Factory by default. The navigateTo callback can be empty ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L44)）。

uiState is collected via viewModel.uiState.collectAsState(); currentDisplayedPermissionLevel is initially STANDARD ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L60)）。

locationPermissionLauncher requests two location permissions at once, and any one granted is refreshed on the IO thread ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L68)）。

DisposableEffect(Unit) registers an additional Shizuku status listener and removes it when onDispose ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L82)）。

LaunchedEffect(Unit) sets loading, and sets isInitialized to true after the IO thread finishes running initializeAsync ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L96)）。

The accessibility provider's installed/built-in/need-to-update triplet is cached using remember(uiState.isRefreshing.value) and will be invalidated with refresh ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:129`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L129)）。

When refreshing manually, first clear the version cache of AccessibilityProviderInstaller and ShizukuInstaller and then adjust viewModel.refreshStatus ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:173`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L173)）。

Storage permission click: Android 11+ jumps to ACTION\_MANAGE\_ALL\_FILES\_ACCESS\_PERMISSION, lower versions jump to the application details page, double-layer try/catch fails to pop up Toast ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:182`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L182)）。

Click on floating window, battery optimization, and accessibility to jump to the corresponding system settings page respectively ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:203`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L203)）。

Install the accessibility provider: In the IO thread, if it is not installed, call UIHierarchyManager.launchProviderInstall([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:234`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L234)）。

When Shizuku is not fully set up, clicking on the status item pops up the wizard; clicking on the terminal status item always opens the wizard; the Root status item only responds when the current browsing level is ROOT ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:255`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L255)）。

onPermissionLevelChange updates the current browsing level; onPermissionLevelSet triggers refreshTools([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:279`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L279)）。

needOperitTerminalSetupGuide = !isNodejsPythonEnvironmentReady, the terminal guide will be displayed if the environment is not ready ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L270)）。

needShizukuSetupGuide requires the current browsing level to be DEBUGGER and either (Shizuku is not fully set up) or (fully set up but an update is available) ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:285`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L285)）。

needRootSetupGuide requires the browsing level to be ROOT and the application is not Root authorized ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:296`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L296)）。

needAccessibilitySetupGuide requires browsing level ACCESSIBILITY and (provider not installed / service not enabled / updates available) ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:300`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L300)）。

When any of the four is completed, the "Setup Wizard" title area (Build icon + dividing line) will be displayed immediately, and then the wizard cards will be stacked as needed ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:307`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L307)）。

### 6\. Callback wiring of four wizard cards

The installation/update callbacks of AccessibilityWizardCard are all called in the IO thread UIHierarchyManager.launchProviderInstall; open the setting callback and jump to the system accessibility settings page ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:347`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L347)）。

RootWizardCard's request Root callback is called viewModel.requestRootPermission in the IO thread; see the tutorial callback to open magiskmanager.com ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:380`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L380)）。

ShizukuWizardCard's install callback from the store opens the shizuku.rikka.app Chinese download page ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:407`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L407)）。

Built-in installation callback: Use ShizukuInstaller.extractApkFromAssets(context) in the IO thread to extract the APK from assets, and use ACTION\_VIEW to pull up the installation after the FileProvider generates the URI ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:424`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L424)）。

Open the Shizuku callback call getLaunchIntentForPackage("moe.shizuku.privileged.api") to pull up ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:509`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L509)）。

See the tutorial callback to open the shizuku.rikka.app official configuration guide page ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L528)）。

The request authorization callback calls ShizukuAuthorizer.requestShizukuPermission, and the status is refreshed in the IO thread after the Toast result ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:537`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L537)）。

The update Shizuku callback follows the same "extract assets APK + install intent" process as the installation ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:573`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L573)）。

The open terminal callback of OperitTerminalWizardCard jumps via navigateTo?.invoke(Screen.TerminalSetup) ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:674`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L674)）。

### 7\. Permission level card

PermissionLevelCard uses androidPermissionPreferences.preferredPermissionLevelFlow.collectAsState(STANDARD) to read the current activation level ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:92`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L92)）。

displayedPermissionLevel is a "browsing level" independent of the activation level, and changes are notified to the parent component via LaunchedEffect ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L97)）。

The permission description area uses AnimatedContent for horizontal sliding + fade-in and fade-out transition ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:195`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L195)）。

Display the "Set as current level" button when the browsing level is inconsistent with the activation level: save preferences, clear AndroidShellExecutor's level cache, Toast prompts, trigger onPermissionLevelSet ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:209`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L209)）。

Displays the "Currently in use" line with CheckCircle when already at activation level ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:235`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L235)）。

Refresh button with 360° rotation animation, disabled when refresh is in progress ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:258`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L258)）。

The content area switches according to the browsing level STANDARD / ACCESSIBILITY / ADMIN / DEBUGGER / ROOT five Sections ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:296`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L296)）。

PermissionLevelSelector uses ScrollableTabRow to list AndroidPermissionLevel.values() all levels ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:443`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L443)）。

PermissionSectionContainer adds a primary color solid border to the currently active level Section, and does not add it to pure browsing ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:506`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L506)）。

StandardPermissionSection lists five items: storage, floating window, battery optimization, location, and OperitTerminal ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:574`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L574)）。

AccessibilityPermissionSection adds accessibility service items under the basic permissions. The four states are not installed/unauthorized/pending update/authorized. Pending update is displayed in orange ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:657`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L657)）。

The AdminPermissionSection has an amber "Version Not Supported" prompt card at the top ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:825`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L825)）。

DebuggerPermissionSection adds Shizuku service items under basic permissions. The five states are not installed/not running/unauthorized/to be updated/authorized ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:947`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L947)）。

RootPermissionSection appends the Root authorization item under the basic permissions and displays three pieces of prompt text according to the authorization status ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:1127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L1127)）。

PermissionLevelVisualDescription Rendering level title, level description and FeatureGrid function grid ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:1286`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L1286)）。

FeatureGrid's function support matrix: floating window / file operation / Termux / plug-in market MCP full-level support; Android/data requires ADMIN and above; data/data only ROOT; automatic clicking on the screen requires accessibility; system permission modification requires DEBUGGER and above; running JS only requires DEBUGGER and ROOT ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:1338`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L1338)）。

isFeatureSupported(level, inStandard, inAccessibility, inAdmin, inDebugger, inRoot) Check six Boolean parameters by level ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:1389`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L1389)）。

### 8\. Dialog boxes and sample commands

CommandResultDialog is AlertDialog: Add LinearProgressIndicator under the title during execution; 150–350dp high LazyColumn in the content area; use SelectionContainer to package equal-width text when allowCopy ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt#L21)）。

The copy button is gone. ClipboardManager.setPrimaryClip writes to the clipboard, and Toast pops up if it fails; during execution, the confirm/copy button is hidden and the return key and external click are disabled ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt#L88)）。

FeatureErrorCard uses the errorContainer background color to display the permission missing prompt ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt#L130)）。

SampleCommandsCard renders the "description + command" pair list, and clicks to return the command text to the caller ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt:149`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt#L149)）。

getSampleAdbCommands provides 8 adb examples: check Android version, package list, battery, system settings, open web page, Activity stack, service list, resolution ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:491`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L491)）。

getOperitTerminalSampleCommands provides 6 terminal examples: echo, ls, whoami, apt update, install python3, ip addr ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:504`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L504)）。

getRootSampleCommands provides 8 Root examples: remount /system, kernel version, /data list, SELinux, process, memory, features, power ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:515`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L515)）。

### 9\. Shizuku Guide Card

ShizukuWizardCard parameters cover installation/running/authorization three states, expansion flag, five action callbacks, updates and version information ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L21)）。

Title icon: Use the Update icon when it is fully set up and there are updates, otherwise use the Edit icon; the title text also chooses one of the two ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L54)）。

Progress bar 0 / 0.33 / 0.66 / 1 corresponds to not installed / not running / not authorized / completed three stages ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L119)）。

Status text four states: step1 installation / step2 startup / step3 authorization / completion ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:136`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L136)）。

Use AnimatedVisibility(visible = showWizard) to control the expansion of the details area ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:169`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L169)）。

Step 1: Installation instructions + "Install built-in" ElevatedButton, callback onInstallBundled([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L175)）。

Step 2: Instruction cards for the two startup methods, "View Tutorial" OutlinedButton and "Open Shizuku" FilledTonalButton at the bottom ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:292`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L292)）。

Step 3: Authorization description + errorContainer warning block + Authorization Button ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:314`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L314)）。

The completion status displays a success prompt; when there is an update, an update area is added to display the installed and built-in version numbers and provide an update button ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:403`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L403)）。

### 10\. Root Wizard Card

RootWizardCard parameters are isDeviceRooted, hasRootAccess, expansion flag and three callbacks ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt#L47)）。

Progress 0 / 0.5 / 1 corresponds to unrooted / rooted, unauthorized / authorized, status text step1 / step2 / completed ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt#L103)）。

A successful prompt is displayed in the authorized state, and the "Test Command" button reuses onRequestRoot to execute the sample command ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt:246`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt#L246)）。

Rooted Unauthorized state: The device has been rooted. Instructions + Get guide card + "Request permission" Button + "View tutorial" OutlinedButton ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt:271`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt#L271)）。

Unrooted state: Unrooted description + errorContainer risk reminder + "View tutorial" ElevatedButton ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt:354`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt#L354)）。

### 11\. Accessibility Guide Card

AccessibilityWizardCard parameters cover provider installation, service enablement, expansion flags, installation/setup/update callbacks and version information ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L36)）。

Progress 0 / 0.5 / 1 corresponds to provider not installed / service not enabled / two phases completed ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L99)）。

Step 1: Installation instructions, the installation button will pop up the risk warning dialog box first, do not install directly ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:208`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L208)）。

Step 2: Enable instructions + note card + "Open settings" button to jump to system accessibility settings ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:235`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L235)）。

The completion status displays a success prompt; when updating is required, the UpdateAvailableInfo component is displayed ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:289`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L289)）。

The risk warning dialog box requires the user to enter confirmation text: the Chinese sentence is taken from the a11y\_wizard\_risk\_acknowledgment string, and the English sentence is hard-coded in the code; any onInstallProvider() is executed ignoring case matching, and isError () if not matched.[`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:276`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L276)）。

UpdateAvailableInfo displays "New version detected", installed/built-in version number and "Update now" button ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:363`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L363)）。

### 12\. Terminal environment wizard card

The parameters of OperitTerminalWizardCard are pnpm/pip installation state, environment ready state, expansion flag and terminal open callback, as well as a batch of old version compatible parameters ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt#L33)）。

The status text has four states: environment ready / pnpm is present and pip is missing / pip is present and pnpm is missing / both need to be configured ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt:101`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt#L101)）。

Status color: tertiary for ready, primary for partial installation, none of them use onSurfaceVariant([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt#L109)）。

Display the installation status lines of pnpm and pip item by item when not ready ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt#L119)）。

Not ready state: configuration instructions + "Go to terminal configuration" Button; ready state: configured instructions + "open terminal" OutlinedButton ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt:172`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt#L172)）。

## key symbols

- `ShizukuDemoScreen` — Top-level composable functions, the only entrance to the permissions console ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L44)）
- `ShizukuDemoViewModel` — AndroidViewModel, state proxy and Root/tool operation entrance ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L21)）
- `DemoStateManager` — The actual state holder, the executor of the flush pipeline ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L39)）
- `DemoScreenState` — data class, container of all UI states ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:455`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L455)）
- `refreshStatusAsync` —Private refresh main process ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:217`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L217)）
- `refreshPermissionsAndStatus` — Top-level suspension function, detecting system permissions item by item ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:333`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L333)）
- `refreshNodejsPythonEnvironment` — Check the environment detection of pnpm/python/pip in the terminal ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:275`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L275)）
- `PermissionLevelCard` — Five permission level cards ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L59)）
- `PermissionLevelSelector` — Levels tab ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:443`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L443)）
- `PermissionSectionContainer` — Section container, active level plus border ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:506`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L506)）
- `PermissionStatusItem` — Single permission line (internal version of PermissionLevelCard.kt, dot + authorized/unauthorized) ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:534`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L534)）
- `PermissionStatusItem` — components independent version, with isHighlighted highlighting ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionStatusItem.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionStatusItem.kt#L17)）
- `FeatureGrid` — Function supports matrix nine-square grid ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:1338`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L1338)）
- `isFeatureSupported` — Check the decision function of six Boolean parameters by level ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:1389`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L1389)）
- `CommandResultDialog` — Command results dialog box ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt#L21)）
- `SampleCommandsCard` — Sample command card ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt:149`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt#L149)）
- `FeatureErrorCard` — Permission missing error card ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt#L130)）
- `ShizukuWizardCard` — Shizuku 3-step guide ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt#L21)）
- `RootWizardCard` — Root Two-Step Wizard ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt#L47)）
- `AccessibilityWizardCard` — Barrier-free two-step wizard, with a pop-up risk confirmation box before installation ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L36)）
- `OperitTerminalWizardCard` — NodeJS/Python Environment Wizard ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt#L33)）
- `getSampleAdbCommands` — adb sample command library ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:491`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L491)）
- `getOperitTerminalSampleCommands` — Terminal Example Command Library ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:504`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L504)）
- `getRootSampleCommands` — Root sample command library ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt:515`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt#L515)）

## call chain

1. Input: The user opens the demo interface → ShizukuDemoScreen combination, the viewModel is constructed with Factory by default ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L44)）。
2. Processing: Set LaunchedEffect to loading, call viewModel.initializeAsync → RootAuthorizer in the IO thread to initialize and read the Root status → stateManager.initializeAsync → refreshStatusAsync to detect each item ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L96)）。
3. Output: uiState update → PermissionLevelCard renders five levels and each permission item → the corresponding wizard card will automatically appear for the level that does not meet the standard ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:138`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L138)）。
4. Input: The user clicks another level on the level tab → displayedPermissionLevel changes → AnimatedContent switches Section ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:296`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L296)）。
5. Processing: Browse level ≠ "Set as current level" when activating level → Save preferences + Clear AndroidShellExecutor level cache → onPermissionLevelSet([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt:209`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt#L209)）。
6. Output: screen side refreshTools → toolHandler.reset() + registerDefaultTools() re-register the tool ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:182`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L182)）。
7. Input: The user clicks "Install built-in" in the Shizuku wizard → Screen side onInstallBundled Extract assets APK in the IO thread → FileProvider URI → ACTION\_VIEW installation intent ([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt:424`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt#L424)）。
8. Processing: The user installs at the accessibility wizard point → pop up the risk warning dialog box first → enter the confirmation text before executing launchProviderInstall([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt:276`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt#L276)）。
9. Output: Root Wizard "Request Permission" → viewModel.requestRootPermission → RootAuthorizer authorization → Successful execution `id` Test the command and write the result back to resultText([`app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt:101`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt#L101)）。

## Source

- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/state/DemoStateManager.kt` — State holding, refresh pipeline, environment detection, sample command library
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/viewmodel/ShizukuDemoViewModel.kt` — ViewModel proxy, Root operation, tool re-registration
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/screens/ShizukuDemoScreen.kt` — Screen assembly, wizard display and concealment rules, callback wiring
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/DialogComponents.kt` —Command results dialog, sample command card, error card
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionLevelCard.kt` — Five-level permission cards, level switching, function matrix
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/components/PermissionStatusItem.kt` — Independent permission status item (highlighted version)
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/ShizukuWizardCard.kt` —Shizuku 3-step guide
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/RootWizardCard.kt` — Root two-step guide
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/AccessibilityWizardCard.kt` — Accessible two-step wizard and risk confirmation box
- `app/src/main/java/com/ai/assistance/operit/ui/features/demo/wizards/OperitTerminalWizardCard.kt` — Terminal Environment Wizard
