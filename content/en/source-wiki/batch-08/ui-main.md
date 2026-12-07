# ui-main (main interface and navigation skeleton)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/main/`(17 Kotlin files) + `ui/common/`(10 Kotlin files), 27 files in total, about 7,568 lines @ `dbf71916`

> Covers the startup orchestration of the application's only Activity, self-developed routing stack (native routing + toolpkg plug-in routing merge), return guard, routing-level ViewModelStore, drawer/tablet dual layout and gestures, sidebar, and common UI components such as top bar/icon/waveform/remember preferences.

## Overview

Operit's main interface is a self-developed routing stack, and Jetpack Navigation's NavController is not used for page navigation (`rememberNavController()` It is just created and passed to the Content parameter of each Screen). The navigation state is held by AppRouterState (an observable RouteEntry list). MainActivity is responsible for system-level events (Intent, return key, plug-in loading, update check, display settings). OperitApp is the Compose root combination, responsible for rendering the routing stack into the screen and handling both drawer/tablet layouts.

Routes come from two sources: the native route is reflected by ScreenRouteRegistry and the nested class registration of Screen (routeId is in the form of native.ai\_chat); the toolpkg plug-in route is merged in remember by AppRouteCatalog, and then fed to the sidebar and toolbox after unified sorting.

## A quick look at AI

- **Core symbol list**：MainActivity、OperitApp、AppRouterState、AppRouterGateway、AppRouteDiscoveryGateway、AppRouteCatalog、ScreenRouteRegistry、Screen、RouteSpec、RouteEntry、NavigationEntrySpec、NavigationSurface、RouteBackGuardRegistry、ScreenRouteViewModelStoreOwnerManager、AppContent、DrawerContent、CollapsedDrawerContent、PhoneLayout、TabletLayout、NavItem、rememberLocal、WaveVisualizer、BrowserCallbackDialog、MaterialIconNameResolver、ProviderLogoLoader、RemoteLogoLoader、SharedFileHandler、PendingChatDraftHandler、GestureStateHolder。
- **main entrance**：MainActivity.onCreate → setAppContent() → OperitApp → AppContent。
- **Data flow in one sentence**: System Intent/Shortcut/Desktop Widget/Script → MainActivity.handleIntent or AppRouterGateway → AppRouterState routing stack → AppRouteCatalog.resolveScreen / ScreenRouteRegistry.screenFromEntry parses out Screen → AppContent for transition rendering.

## core mechanism

### 1\. MainActivity startup orchestration

MainActivity is a subclass of ComponentActivity, the only Activity in the entire application ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L67)）。

MainActivity's onCreate first black background to prevent flash (`window.setBackgroundDrawableResource`), adjust again `handleIntent` with `restoreRuntimeTaskViewVisibilityIfNeeded`（[`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L183)）。

Then execute in sequence `(application as OperitApplication).initializeMainApplication()`、`initializeComponents()`、`anrMonitor.start()`、`configureDisplaySettings()`（[`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:191`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L191)）。

then bind `pluginLoadingState`（[`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:198`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L198)）。

SetAppContent is set only after setupUpdateManager to avoid blocking the first frame; performInitialChecks is only executed when savedInstanceState == null is first created ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L201)）。

Intent offload in handleIntent: ACTION\_OPEN\_SETTINGS\_SHORTCUT jumps directly to NavItem.Settings and returns true ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:246`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L246)）。

The desktop widget passes the route id and JSON parameters via ToolPkgDesktopWidgetHost.EXTRA\_OPEN\_ROUTE\_ID and EXTRA\_OPEN\_ROUTE\_ARGS\_JSON ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:254`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L254)）。

parseRouteArgsJson is parsed with JSONObject. When the value is JSONObject.NULL, it will be converted to null. If it fails, it will return an empty Map ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:262`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L262)）。

The http(s) link of ACTION\_VIEW enters pendingSharedText, and the file URI enters pendingSharedFileUris([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:268`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L268)）。

ACTION\_SEND: Single file URI enters pendingSharedFileUris, plain text enters pendingSharedText([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:280`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L280)）。

ACTION\_SEND\_MULTIPLE: Multiple file URI list into pendingSharedFileUris([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:299`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L299)）。

processPendingSharedFiles bridges the files to be shared to the chat interface via SharedFileHandler.setSharedFiles ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:112`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L112)）。

After processPendingSharedText is consumed, set pendingSharedText to null to prevent repeated delivery ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:122`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L122)）。

The plug-in loading timeout of 30 seconds is set by pluginLoadingState.startTimeoutCheck(30000L, lifecycleScope) ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:387`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L387)）。

After displaying the loading interface, delay(500) allows the first frame to be completed before initializing the MCP service ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:392`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L392)）。

The plug-in loading interface PluginLoadingScreenWithState is covered with Modifier.zIndex(10f) as the top layer ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:677`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L677)）。

The return key double-click interval backPressedInterval is 2000 milliseconds, and the press\_back\_again\_to\_exit prompt pops up for the first time ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:438`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L438)）。

configureDisplaySettings requests window.setSustainedPerformanceMode(true) in API 31+, and fails to capture and log ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:561`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L561)）。

API 30+ Set window.attributes.preferredDisplayModeId according to the highest refresh rate ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:575`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L575)）。

API 23+ set window.attributes.preferredRefreshRate([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:582`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L582)）。

Force setting FLAG\_HARDWARE\_ACCELERATED to require window hardware acceleration ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:589`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L589)）。

OrientationChangeDialog pops up when switching between horizontal and vertical screens. The user confirms before recreate() ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:687`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L687)）。

setupUpdateManager only prompts Toast when UpdateStatus.Available and UpdateStatus.PatchAvailable are available ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:776`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L776)）。

After the interface is displayed for 3 seconds checkForUpdatesSilently(appVersion) silently checks for updates ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:784`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L784)）。

VirtualDisplayOverlay.hideAll() in onDestroy hides all virtual display overlays ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:463`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L463)）。

restoreRuntimeTaskViewVisibilityIfNeeded restores task view visibility when AIForegroundService is not running ([`app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt:147`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/MainActivity.kt#L147)）。

### 2\. Self-developed routing stack

Routing primitives are in AppNavigationModels.kt: RouteRuntime is only NATIVE with TOOLPKG\_COMPOSE\_DSL ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L12)）。

NavigationSurface has five types: MAIN\_SIDEBAR\_AI, MAIN\_SIDEBAR\_TOOLS, MAIN\_SIDEBAR\_PLUGINS, MAIN\_SIDEBAR\_SYSTEM, and TOOLBOX ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L17)）。

NavigationEntryKind distinguishes between HOST and PLUGIN; RouteEntrySource has DEFAULT, DRAWER, SCRIPT ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L25)）。

RouteSpec's keepAlive defaults to false, and reuseOnTop defaults to true ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L43)）。

RouteEntry's instanceId defaults to UUID.randomUUID().toString()([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L55)）。

AppRouterState.navigate returns directly when reuseOnTop has the same routeId and args ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L99)）。

AppRouterState.resetTo clears the stack and leaves only the target; pop returns null when there is one left in the stack ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L119)）。

The handler of AppRouterGateway is decorated with @Volatile, and when it is not installed, it calls silent no operation ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:135`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L135)）。

The default source of AppRouterGateway.navigate is RouteEntrySource.SCRIPT for script calling ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L154)）。

AppRouteDiscoveryGateway.listRoutes returns an empty list when not installed ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt:171`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppNavigationModels.kt#L171)）。

OperitApp defines three CompositionLocals: LocalTopBarActions, LocalTopBarTitleContent, LocalAppNavigationModel ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L66)）。

NavigationTransitionSource only has two types: DEFAULT and DRAWER ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L73)）。

OperitApp uses AppRouteCatalog.build(context) to merge routes and rebuild them when navigationRevision changes ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:111`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L111)）。

requestRouteTransition is serialized using isRouteTransitionInProgress and queued at most once when busy. queuedRouteTransition ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L144)）。

The transition prefix routeBackGuardRegistry.canLeaveRoute(routeInstanceId) is intercepted and silently discarded ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L161)）。

navigateTo returns directly with the same route and parameters; the drawer source resetTo and the rest of navigate ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:244`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L244)）。

performGoBack stack can pop pop, otherwise resetTo returns to Screen.AiChat([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:273`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L273)）。

navigateToNavigationEntry executes the plug-in item with action on Dispatchers.IO and carries the event load ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:289`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L289)）。

BackHandler is only enabled when the current screen is not Screen.AiChat ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:338`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L338)）。

Tablet judgment screenWidthDp \>= 600; sidebar 280dp, collapsed 64dp ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L346)）。

Poll NetworkUtils for network status in Dispatchers.IO every 10 seconds ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:396`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L396)）。

The width of the mobile phone drawer is 75% of the screen width ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L435)）。

When the plugin changes during runtime, navigationRevision is incremented by one to trigger a rebuild ([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:441`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L441)）。

The install/clear of the two gateways is placed in DisposableEffect, and clear([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:449`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L449)）。

When remoteAnnouncement is not empty, play RemoteAnnouncementDialog([`app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt:581`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/OperitApp.kt#L581)）。

### 3\. Route registration: native reflection + plug-in merging

The native route id is generated by nativeRouteIdForTypeName: native. Prefixed with camelToSnakeCase([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt#L63)）。

ScreenRouteRegistry Reflection scans all nested Screen classes and sorts them by class simple name ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt#L78)）。

hostEntryDefinitions centrally declares native routes: main.\* 9, toolbox.\* 18, hidden.\* 4 without display ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt:110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt#L110)）。

toEntry stuffs the Screen instance into args of INTERNAL\_NATIVE\_SCREEN\_KEY([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt:422`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt#L422)）。

screenFromEntry gives priority to directly fetching Screen from args. If it cannot be fetched, buildScreen([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt:432`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt#L432)）。

buildScreen is rebuilt using the main constructor callBy, and convertArg supports enumeration and basic type conversion ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt:440`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt#L440)）。

requireNotNull throws an exception when defaultScreenForNavItem is not found ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt:408`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/ScreenRouteRegistry.kt#L408)）。

AppRouteCatalog.build fixes the toolpkg route runtime to TOOLPKG\_COMPOSE\_DSL ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt#L16)）。

toolpkg navigation items only accept TOOLBOX and MAIN\_SIDEBAR\_PLUGINS surfaces ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt#L35)）。

toolpkg entryId is in the form of toolpkg colon package name colon entryId ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt#L41)）。

The icon is parsed by MaterialIconNameResolver.resolveOrDefault, and fails to fall back to Icons.Default.Extension([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt#L46)）。

Finally, sort by surface.ordinal, order, title three levels ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt#L69)）。

resolveScreen constructs Screen.ToolPkgComposeDsl([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/AppRouteCatalog.kt#L74)）。

The Screen base class has about 60 subclasses, and Content() has an empty implementation by default ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L131)）。

Screen.screenKey uses stableScreenKey() for keepAlive screens, otherwise uses routing instance id ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L126)）。

AssistantConfig's participatesInCrossfadeTransition is false, and the comment says that the real-time rendering view transition leaves an afterimage ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:714`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L714)）。

usesRouteViewModelStore of TokenUsageStatistics is true ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:1123`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L1123)）。

The stableScreenKey of ToolPkgComposeDsl and ToolPkgPluginConfig is toolpkg\_keepalive colon package name colon module ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:1182`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L1182)）。

The initialTab parameter of Market is passed by route args ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:223`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L223)）。

The new plug-in callback of Packages first calls PendingChatDraftHandler.setPendingDraft and then jumps to the AI chat page ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L206)）。

GestureStateHolder.isChatScreenGestureConsumed is the global gesture flag ([`app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt:1557`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/screens/OperitScreens.kt#L1557)）。

### 4\. Return guard and routing level ViewModel

RouteBackGuardRegistry.register returns logout lambda, token pairing, synchronized(lock)([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/RouteBackGuard.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/RouteBackGuard.kt#L18)）。

canLeaveRoute returns true directly when there is no guard ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/RouteBackGuard.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/RouteBackGuard.kt#L35)）。

RegisterRouteBackGuard uses DisposableEffect to automatically log out, and rememberUpdatedState keeps the latest handler ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/RouteBackGuard.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/RouteBackGuard.kt#L45)）。

ScreenRouteViewModelStoreOwner Each instance holds a new ViewModelStore, which is agreed to be used by the main thread ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt#L18)）。

ScreenRouteViewModelStoreOwnerManager is an Activity-level ViewModel that persists across configuration changes ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt#L33)）。

remove will trigger viewModelStore.clear() onCleared() of all ViewModels in this route[`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt#L42)）。

retainOnly clears the routing ViewModel that is not in the survival collection ([`app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/navigation/ScreenRouteViewModelStoreOwner.kt#L50)）。

### 5\. AppContent: transition state machine

AppContent uses screenCache (mutableStateMapOf) to cache the screen composable, rememberSaveableStateHolder to save the state ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:220`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L220)）。

Page transition 280ms, 400ms when navigation animation is disabled, drawer relay 320ms ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:169`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L169)）。

The transition state machine is driven by lastObservedCurrentKey, transitionFromKey, pendingRemovalKey, isTransitioning ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:475`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L475)）。

LaunchedEffect(currentScreenKey) Wait for the animation to end and then retainOnly(aliveRouteKeys()) to clear the route ViewModel from the stack ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:557`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L557)）。

renderKeys only contains keepAlive cache keys, transition previous page keys, and current page keys ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:561`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L561)）。

Pack SaveableStateProvider per screen and inject LocalIsCurrentScreen with LocalRouteInstanceId([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:573`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L573)）。

The screen whose usesRouteViewModelStore is true gets the route exclusive owner through LocalViewModelStoreOwner ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:459`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L459)）。

Top bar title priority: Custom chat title \> Screen.getTitle() \> NavItem.titleResId([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:312`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L312)）。

Return key: to return to the display ArrowBack; switch sidebar on tablet; open drawer on mobile phone ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:340`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L340)）。

ImeWakeListeningEffect suspends the voice wakeup of AIForegroundService when the keyboard pops up ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:117`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L117)）。

Add imePadding() to the screen where currentScreenUsesImePadding is true to avoid the keyboard ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:378`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L378)）。

FPS counter FpsCounter floats to the upper right when showFpsCounter is turned on ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt:732`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/AppContent.kt#L732)）。

### 6\. Drawer and tablet layout

DrawerContent expanded state and CollapsedDrawerContent tablet collapsed state ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:123`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L123)）。

The brand name displays Operit or Lingshu ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:146`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L146)）。

The bottom has three fixed entrances: Settings, Help, and About ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L156)）。

resolveSidebarPermissionStatus press `AndroidPermissionLevel` Five levels (STANDARD, DEBUGGER, ACCESSIBILITY, ADMIN, ROOT,[`app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidPermissionLevel.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidPermissionLevel.kt#L11)) branch parsing logo copy ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:77`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L77)）。

DEBUGGER file follows Shizuku installation/service operation/authorization three steps to give the logo ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L90)）。

produceState checks the number of enabled packages, the number of workflows and the permission logo on the IO thread ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:167`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L167)）。

Packages/Workflow shortcut cards with digital logo ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:481`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L481)）。

Click the navigation item first drawerState.close() and then execute the navigation ([`app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt:205`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/DrawerContent.kt#L205)）。

PhoneLayout is driven by updateTransition(drawerState.targetValue), with LowBouncy turned on and NoBouncy turned off ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt#L94)）。

spring stiffness 1000f ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt#L96)）。

Content displacement 0.82 times drawer width, drop 12dp, scale 0.92, Y-axis rotation -7°, rounded corners 24dp, shadow 18dp ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt:114`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt#L114)）。

Mask Color.Transparent, click to close the drawer ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt:139`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt#L139)）。

The global horizontal draggable threshold is 40px, and the chat screen gesture will not be grabbed when it is consumed ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt#L144)）。

Drawer displacement -drawerWidth \* (1 - progress), scale 0.92→1, transparency 0.72→1 ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt:129`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/PhoneLayout.kt#L129)）。

TabletLayout sidebar width animation 280ms, content Crossfade 160ms ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/TabletLayout.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/TabletLayout.kt#L72)）。

Content width = screen width - sidebar width + 1dp, the comment states how to solve the white line on the right ([`app/src/main/java/com/ai/assistance/operit/ui/main/layout/TabletLayout.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/layout/TabletLayout.kt#L109)）。

### 7\. Common components

rememberLocal is based on ui\_preferences DataStore, Boolean/Int/Long/Float/String uses native keys ([`app/src/main/java/com/ai/assistance/operit/ui/common/RememberLocal.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/RememberLocal.kt#L28)）。

LaunchedEffect(key) reads the initial value asynchronously and falls back to the default value if it fails ([`app/src/main/java/com/ai/assistance/operit/ui/common/RememberLocal.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/RememberLocal.kt#L42)）。

If the setter value remains unchanged, it will not be written to the disk. When it changes, the coroutine will write asynchronously ([`app/src/main/java/com/ai/assistance/operit/ui/common/RememberLocal.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/RememberLocal.kt#L80)）。

WaveVisualizer active 200dp, inactive 120dp ([`app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt#L115)）。

Volume smoothed by 100ms tween ([`app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt#L62)）。

rememberInfiniteTransition resident 4-way animation ([`app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt:56`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt#L56)）。

Inactive 3-circle wave ring (0.2/0.6/1.0) + radial halo + wireframe circle ([`app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt:98`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt#L98)）。

In the active state, two 120° arcs rotate 180° apart, and the line width varies with the volume 2\~14dp ([`app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/WaveVisualizer.kt#L130)）。

SimpleAnimatedVisibility only does alpha fade in and fade out, and removes the content after returning to zero ([`app/src/main/java/com/ai/assistance/operit/ui/common/animations/SimpleAnimation.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/animations/SimpleAnimation.kt#L18)）。

BrowserCallbackDialog's WebView prohibits multiple windows setSupportMultipleWindows(false)（[`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:58`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L58)）。

scheme/host/port/path four-tuple matching callback address ([`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L66)）。

Capture the callback URL in shouldOverrideUrlLoading ([`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L80)）。

onPageStarted secondary capture, hit is stopLoading([`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L89)）。

captureCompletion uses completionHandled to ensure that it is only triggered once ([`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L70)）。

If expiresAt is not called back, onFailure("Browser callback timed out")（[`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L113)）。

It is forbidden to close the external point, and the close and reload buttons are disabled during completion ([`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L137)）。

Destroy press stopLoading → about:blank → clearHistory → destroy to release WebView ([`app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/browser/BrowserCallbackDialog.kt#L150)）。

MaterialIconNameResolver uses ConcurrentHashMap to cache, and the icon name is converted to PascalCase ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/MaterialIconNameResolver.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/MaterialIconNameResolver.kt#L8)）。

Reflects the Kt class fetching icons from the filled icon pack ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/MaterialIconNameResolver.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/MaterialIconNameResolver.kt#L31)）。

resolveOrDefault fails and falls back to the default icon ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/MaterialIconNameResolver.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/MaterialIconNameResolver.kt#L40)）。

ProviderLogoLoader gets the first svg/png from assets/model\_logos/{type}/ ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt#L38)）。

load requires sizePx \> 0 otherwise require throws an exception ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt#L97)）。

AndroidSVG is rendered as ARGB\_8888 Bitmap and scaled and centered ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt:131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt#L131)）。

After scaling, source.recycle() recycles the original image ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt:157`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt#L157)）。

When the background is dark (brightness \< 0.5), providerLogoColorFilter adds onSurface coloring ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt:215`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/ProviderLogoLoader.kt#L215)）。

RemoteLogoLoader only allows https, non-https returns null ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt#L52)）。

The upper limit of a single image is 512KB (MAX\_LOGO\_BYTES), and the memory cache is 4MB ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt#L31)）。

Connection timeout 15 seconds, read 20 seconds, followSslRedirects(false)([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt#L43)）。

Check the contentLength first, if the streaming accumulation exceeds the limit, it will be interrupted ([`app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/icons/RemoteLogoLoader.kt#L81)）。

ImeBringIntoView.bringIntoViewOnImeFocus() Wait for one frame after focusing and then bringIntoView([`app/src/main/java/com/ai/assistance/operit/ui/common/input/ImeBringIntoView.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/input/ImeBringIntoView.kt#L25)）。

NavItem has a total of 15 navigation objects ([`app/src/main/java/com/ai/assistance/operit/ui/common/NavItem.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/NavItem.kt#L24)）。

The AiChat icon is Icons.Default.Email ([`app/src/main/java/com/ai/assistance/operit/ui/common/NavItem.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/NavItem.kt#L24)）。

Help uses Icons.AutoMirrored.Filled.Help for RTL adaptation ([`app/src/main/java/com/ai/assistance/operit/ui/common/NavItem.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/NavItem.kt#L46)）。

OperitUtilityTheme follows the system's dark and light color switching ([`app/src/main/java/com/ai/assistance/operit/ui/common/OperitUtilityTheme.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/OperitUtilityTheme.kt#L12)）。

PendingChatDraftHandler is a MutableStateFlow\<String?\> singleton ([`app/src/main/java/com/ai/assistance/operit/ui/main/PendingChatDraftHandler.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/PendingChatDraftHandler.kt#L7)）。

SharedFileHandler has three-way StateFlow (sharedFiles, sharedFileText, sharedText)[`app/src/main/java/com/ai/assistance/operit/ui/main/SharedFileHandler.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/SharedFileHandler.kt#L12)）。

clearSharedFiles clears three channels at the same time ([`app/src/main/java/com/ai/assistance/operit/ui/main/SharedFileHandler.kt:34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/SharedFileHandler.kt#L34)）。

LocalAppBarContentColor default Color.Unspecified([`app/src/main/java/com/ai/assistance/operit/ui/main/components/LocalAppBarContentColor.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/main/components/LocalAppBarContentColor.kt#L5)）。

## key symbols

| symbol | a word |
|---|---|
| MainActivity | Unique Activity: Intent offloading, plug-in loading, updating, display settings, double-click to exit |
| OperitApp | Compose root: driver routing stack, drawer/tablet layout, gateway installation, top bar status |
| AppRouterState | Observable RouteEntry list: navigate/resetTo/pop |
| AppRouterGateway | Global navigation singleton gateway, the script uses source=SCRIPT to adjust the navigation |
| AppRouteCatalog | Merge native + toolpkg routes and sort, resolveScreen resolves Screen |
| ScreenRouteRegistry | Reflection registration native route, toEntry/screenFromEntry/buildScreen |
| Screen | Sealed class, about 60 subclasses, 5 open attributes to control transition/keep alive/ViewModel |
| RouteBackGuardRegistry | Return to guard registry, token pairing |
| ScreenRouteViewModelStoreOwnerManager | Activity-level ViewModel, holds independent ViewModelStore according to routing key |
| AppContent | Top bar + transition state machine + screenCache + routing ViewModel cleanup |
| DrawerContent / CollapsedDrawerContent | Expand/collapse two-state sidebar |
| PhoneLayout / TabletLayout | Mobile phone drawer 3D transition/tablet permanent sidebar |
| NavItem | 15 navigation objects (route + titleResId + icon) |
| rememberLocal | Compose preferences for DataStore read-write penetration |
| WaveVisualizer | Voice wave animation |
| BrowserCallbackDialog | OAuth callback WebView dialog |
| MaterialIconNameResolver / ProviderLogoLoader / RemoteLogoLoader | Icon name reflection / assets logo / remote logo |
| SharedFileHandler / PendingChatDraftHandler | System sharing bridge/to-be-sent draft singleton |

## call chain

1. **cold start**: Input = click the icon → Processing = MainActivity.onCreate (Black background → handleIntent → Initialization → anrMonitor → Display settings → setAppContent → Update management) → Output = OperitApp renders the first screen Screen.AiChat.
2. **Shortcut/widget navigation**: Input = Intent with routeId and JSON args → Processing = handleIntent parsing → OperitApp deduplication → AppRouteCatalog.resolveScreen (native uses ScreenRouteRegistry.screenFromEntry, plug-in uses ToolPkgComposeDsl) → requestRouteTransition passes canLeaveRoute first → Output = AppRouterState.navigate is pushed onto the stack.
3. **Drawer navigation**: Input = click on the navigation item → Process = drawerState.close() → navigateTo(fromDrawer=true) → resetTo Clear the stack → Output = AppContent Run the drawer relay transition (320ms), the animation ends retainOnly Clear the old routing ViewModel.
4. **Return**: Input = system return key → Processing = BackHandler (non-chat page) → requestGoBack() → canLeaveRoute If intercepted, discard → Output = performGoBack (can pop, otherwise resetTo(AiChat)); Double-click to exit the chat page activity.
5. **System sharing into chat**: Input=ACTION\_SEND → Processing=pendingSharedFileUris/pendingSharedText → OnResume when SharedFileHandler.setSharedFiles/setSharedText → Output=AI chat screen consumption.
6. **OAuth callback**: input = authorization URL → processing = BrowserCallbackDialog loading → shouldOverrideUrlLoading/onPageStarted any hit quad → captureCompletion(completionHandled anti-repair) → stopLoading → output = onCompletion(uri); timeout output onFailure.
7. **Remember preferences**: Input=rememberLocal(key, default) → Processing=LaunchedEffect Read DataStore → Output=State; coroutine writes to disk when setter changes.

## Source

- Atomic Facts 173 (`ui-main.facts.json`), quoting all field experiments: the file exists, the line number is within bounds, and the assertion symbol falls within ±5 lines of the quoted line.
- Code walkthrough 14 items (`ui-main.quality.json`): Warning 7 (high brush attributes not setAttributes, invalid hardware acceleration flag, buildScreen silent failure, screenCache forward stacking, anrMonitor lateinit, rememberLocal read and write race, callback port exact match), recommendation 7 (gateway concurrency, main thread reflection icon, guard no feedback, logo redirection, wave idling, assets.list public API, drawer logo refresh key).
