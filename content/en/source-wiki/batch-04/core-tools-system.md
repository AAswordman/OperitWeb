## Overview

`core/tools/system` It is the "hands and feet" of the Operit agent: it allows the AI to execute shell commands, sense user operations on the screen, open terminal sessions, and take screenshots. This layer does not make business decisions, it only solves one thing——**According to the permissions currently obtained by the mobile phone, the capabilities are sent to the intelligent agent.**。

Android's permissions are hierarchical: ordinary applications, device administrators, Shizuku debugging, Root, and their abilities vary greatly. The core design of this layer is**Five-level permission model**: The same call has a set of implementations for each permission level, and the best one is automatically selected according to "from high to low" during runtime.

There are 28 files and 6145 lines of code in the directory, covering five major sections:

1. **Shell executor**（`shell/`): 5 executors + factory, execute commands according to permission level.
2. **Action listener**（`action/`): 5 listeners + managers, sensing user operations such as clicks/swipes/inputs.
3. **terminal facade**（`Terminal.kt` + `OperitTerminalManager.kt`): Package the independent terminal App into a conversational interface.
4. **screenshot chain**（`MediaProjection*` / `ScreenCapture*`): MediaProjection full screencasting and screenshot process.
5. **Licensing and Installer**（`RootAuthorizer` / `ShizukuAuthorizer` / `ShizukuInstaller` / `AccessibilityProviderInstaller`): Detect, apply for, and install various permissions.

## A quick look at AI

Core symbols (one per line, one sentence of responsibility):

- `AndroidPermissionLevel` — Five-level permission enumeration: STANDARD \< ACCESSIBILITY \< DEBUGGER \< ADMIN \< ROOT.
- `ShellExecutor` — Shell executes the unified interface:`executeCommand` / `startProcess` /Permissions set of four.
- `ShellExecutorFactory` — Executor factory: caches instances and selects the best one based on permission level from high to low.
- `AndroidShellExecutor` — Backward compatibility facade: executed according to user preference level, strict mode does not downgrade.
- `ShellIdentity` — Command identity: DEFAULT/APP/ROOT/SHELL.
- `RootShellExecutor` — Root executor: libsu + exec dual mode, supports downgrading to SHELL identity.
- `DebuggerShellExecutor` — Shizuku Actuator: Warp `IShizukuService.newProcess` Start the process.
- `AdminShellExecutor` — Device Admin Executor: recognize only `lockscreen` / `wipe`。
- `AccessibilityShellExecutor` — Accessible Executor: Deny execution of shell commands.
- `StandardShellExecutor` — Ordinary actuator:`Runtime.exec`, timeout 30 seconds.
- `RootAuthorizer` — Root detection and authorization singleton, exposed `isRooted` / `hasRootAccess`。
- `ShizukuAuthorizer` — Shizuku connection management, only recognizes uid 0 / 2000.
- `ActionListener` — Operation monitoring interface:`ActionEvent`(10 types `ActionType`）。
- `ActionManager` — Listening manager singleton:`isListening` / `currentPermissionLevel` \+ Callback broadcast.
- `Terminal` — Terminal facade: session creation, command execution, event streaming.
- `MediaProjectionCaptureManager` — Screencasting and screenshots: Create VirtualDisplay, capture frames, and drop to disk.
- `MediaProjectionHolder` — Global singleton, temporarily storing screencast token and authorization data.
- `ScreenCaptureActivity` / `ScreenCaptureService` — Screenshot authorization Activity + keep-alive front-end service.
- `OperitShowerShellRunner` — showerclient to application shell execution identity mapping bridge.

Main entrance:`AndroidShellExecutor.executeShellCommand(command, identity)`（shell）、`ActionManager.getInstance(ctx).startListeningWithHighestPermission {}`(monitoring),`Terminal.getInstance(ctx)`(terminal).

The data flow direction is in one sentence: the agent sends commands → the facade selects the executor according to the permission level → the corresponding implementation runs the command and returns the results; user operation → the listener collects according to the permission level → `ActionEvent` Broadcast to callback; screenshot authorization → token stored in global singleton → VirtualDisplay out frame.

## core mechanism

### 1\. Five-level permission model

`AndroidPermissionLevel` Define 5 levels: STANDARD (normal application), ACCESSIBILITY (accessibility), DEBUGGER (Shizuku), ADMIN (device administrator), ROOT.`ShellExecutorFactory` and `ActionListenerFactory` Each implementation is implemented according to these five levels, and instances are cached according to levels.

Selection rules:`getHighestAvailableExecutor()` Try each level from ROOT to STANDARD, the first one that is "available and has permission" wins; if the whole army is wiped out, you will fall back to STANDARD.`ActionListenerFactory.getHighestAvailableListener()` isomorphism.

### 2\. Shell execution pipeline

unified interface `ShellExecutor` Regulations:`executeCommand`(one command),`startProcess`(long-term interactive process),`getPermissionLevel/isAvailable/requestPermission/hasPermission/initialize`(Permissions set of four). The result is unified as `CommandResult(success, stdout, stderr, exitCode)`。

Division of work for each actuator:

- **STANDARD**（`StandardShellExecutor`）：`Runtime.exec` Run directly; the command contains `| & > < ;` Change when waiting for shell operators (exempt within quotes) `sh -c`; 30 second timeout; grep exit code 1 (no match) is also considered successful; always available.
- **ACCESSIBILITY**（`AccessibilityShellExecutor`): Reject execution and return "Accessibility service cannot directly execute shell commands" - this level only contributes listening capabilities.
- **DEBUGGER**（`DebuggerShellExecutor`): by Shizuku `IShizukuService.newProcess` start process;`IShizukuService` Cache by uid,`pingBinder` Live verification; if failed, only "read interrupted" will be retried (up to 3 times, interval 500ms); grep in the pipeline is replaced with `/system/bin/grep` Absolute path; single at the end `&` Considered as a background command, only start without waiting; use in shell mode `sh -e -c`。
- **ADMIN**（`AdminShellExecutor`): Only supports two "commands" -`lockscreen` tune `lockNow()` lock screen,`wipe` tune `wipeData(0)` Clear data; others will be rejected.
- **ROOT**（`RootShellExecutor`): libsu mode (`FLAG_MOUNT_MASTER`, timeout 10 seconds) and `su -c` The exec mode is dual-track and can be forced by preference;`run-as` The wrapped command will be stripped out of the real command by regular expression;`ShellIdentity.SHELL` via private directory `operit_shell_exec` Binary downgrade execution.

facade `AndroidShellExecutor.executeShellCommand` Permission level to read user preferences (default STANDARD),**strict mode**: When the preferred executor is unavailable or does not have permission, it will directly return failure and will not be automatically downgraded.

`ShellIdentity`(DEFAULT/APP/ROOT/SHELL) determines the identity of the command to run, defined in `AndroidShellExecutor.kt`。

### 3\. Action monitoring: Turn user operations into events

unified interface `ActionListener`：`startListening(actionCallback)` Start monitoring and transmitting back `ActionEvent`，`stopListening()` Stop.`ActionEvent` Contains timestamp,`ActionType`(10 types in total: CLICK, LONG\_CLICK, SWIPE, TEXT\_INPUT, KEY\_PRESS, SCROLL, GESTURE, APP\_SWITCH, SCREEN\_CHANGE, SYSTEM\_EVENT), coordinates,`ElementInfo`(resourceId, className, text, contentDescription, bounds, packageName), input text, additional data.

Each listener has different collection methods:

- **ROOT**（`RootActionListener`): from `getevent -l` The resident process reads kernel input events, and BTN\_TOUCH is raised and interpreted as CLICK; the process automatically restarts when it exits and is still listening.
- **DEBUGGER**（`DebuggerActionListener`): Poll every second `dumpsys window windows`(window focus) vs. `dumpsys activity activities`(Activity stack), SCREEN\_CHANGE / APP\_SWITCH is emitted when changes occur; it also has built-in touch event analysis (DOWN/UP→CLICK, MOVE→SWIPE).
- **ACCESSIBILITY**（`AccessibilityActionListener`): Filter high-frequency noise (eventType 2048), map TYPE\_VIEW\_CLICKED, TEXT\_CHANGED, SCROLLED, WINDOW\_STATE\_CHANGED, etc. to the corresponding `ActionType`。
- **ADMIN**（`AdminActionListener`): The framework has been set up (the lock screen event is transferred to SYSTEM\_EVENT), and the monitoring startup is currently empty.
- **STANDARD**（`StandardActionListener`): Only monitor in-app touches and keys.

`ActionManager` It is a single instance master control:`isListening` / `currentPermissionLevel` Two StateFlows broadcast status externally;`startListeningWithHighestPermission` Start with optimal permissions with one click; event passed `registerEventCallback` The registered callback map is broadcast.

### 4\. Terminal: conversational packaging of independent apps

`Terminal` is for stand-alone terminal modules (package `com.ai.assistance.operit.terminal`), requires Android 8.0+. Usage is conversational:`createSession()` get session id → `executeCommand(sessionId, command)` Execute → `sendInput` / `sendInterruptSignal`(Ctrl+C) Interaction → `closeSession()` Close.`executeCommand` First subscribe to the command event stream before sending the command, and use commandId to pair it to prevent the output of the quick command from being lost before subscribing; and `executeCommandFlow` Return the entire process event flow,`executeHiddenCommand`(Default 120 second timeout) for background execution.

`OperitTerminalManager` Tube terminal App body: package name `com.ai.assistance.operit.terminal`, check whether it is installed, read the installed version, and download it from the GitHub repository `AAswordman/OperitTerminal` Release to check the latest version.

### 5\. Screenshot chain: Authorization → Keep alive → Out of frame

Take a screenshot in four steps:

1. `ScreenCaptureActivity`(Transparent Activity): Adjust the system `createScreenCaptureIntent()` Please authorize the user (REQUEST\_CODE\_CAPTURE=1001).
2. Android 14+ requires user consent**Start the front desk service first and then get the screencast token**：`ScreenCaptureService.start()` boot band `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` Type of foreground service (notification ID 2001), Activity polls at 30ms intervals `isMediaProjectionForegroundReady`, the longest wait is 1500ms.
3. Adjust when ready `getMediaProjection()` Get the token and store it together with the authorization data into the global singleton `MediaProjectionHolder`。
4. `MediaProjectionCaptureManager.setupDisplay()` Use token to create a name `OperitScreenCapture` VirtualDisplay(`VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR`), the screen enters `ImageReader(RGBA_8888, 最多 2 帧)`；`captureToBitmap()` Take the latest frame (handle line fill cropping),`captureToFile()` Dropped at PNG quality 100. When screencasting is stopped by the system, the Holder is cleared in the callback and the service is stopped.

### 6\. Authorizer and installer

- `RootAuthorizer`(Single case): Four methods to check whether Root——libsu `isAppGrantedRoot()`、KernelSU（`su --version` output), common su paths (/system/bin/su, etc.),`which su`;result into `isRooted` / `hasRootAccess` Two StateFlows;`requestRootPermission` Trigger the authorization pop-up window.
- `ShizukuAuthorizer`: Recognize the package name `moe.shizuku.privileged.api`, compatible with Sui backend; only accepts connections from uid 0 / 2000;`requestShizukuPermission` Use requestCode 100 for authorization; provide adb startup script instructions.
- `ShizukuInstaller`: Comes with assets `shizuku.apk`, use the system installation interface to install after getting the cacheDir; compare the major version number to decide whether to prompt for update; the version information is cached for 60 seconds.
- `AccessibilityProviderInstaller`: isomorphism, tube `com.ai.assistance.operit.provider` Package, version number exists `accessibility_version.txt`, install action delegate `UIHierarchyManager.launchProviderInstall`。
- `OperitShowerShellRunner`:showerclient library `ShellRunner` Bridge implementation, the library's `ShellIdentity`(DEFAULT/SHELL/ROOT) is mapped to the enumeration with the same name of the application, and then adjust `AndroidShellExecutor.executeShellCommand`。

## key symbols

**Shell execution**

- `ShellExecutor`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/shell/ShellExecutor.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/shell/ShellExecutor.kt#L7))—Executor Unified Interface
- `ShellExecutor.executeCommand`（`:13`)—execute a single command
- `ShellExecutor.startProcess`（`:50`)—Start an interactive process
- `ShellExecutor.CommandResult`（`:53`）— success/stdout/stderr/exitCode
- `ShellProcess`（`:75`）— stdout/stderr Flow、destroy、waitFor、isAlive
- `ShellExecutorFactory.getExecutor`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/shell/ShellExecutorFactory.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/shell/ShellExecutorFactory.kt#L22))—Get executors by level
- `ShellExecutorFactory.getHighestAvailableExecutor`（`:55`)—Select the best from high to low
- `AndroidPermissionLevel`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidPermissionLevel.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidPermissionLevel.kt#L12))—Five-level enumeration
- `AndroidShellExecutor.executeShellCommand`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidShellExecutor.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidShellExecutor.kt#L82)) — facade entrance
- `ShellIdentity`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidShellExecutor.kt:139`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/AndroidShellExecutor.kt#L139)）— DEFAULT/APP/ROOT/SHELL
- `RootShellExecutor`（`shell/RootShellExecutor.kt`)—libsu + exec dual mode
- `DebuggerShellExecutor`（`shell/DebuggerShellExecutor.kt`) — Shizuku Execution
- `AdminShellExecutor`（`shell/AdminShellExecutor.kt`）— lockscreen / wipe
- `AccessibilityShellExecutor`（`shell/AccessibilityShellExecutor.kt`)—Refuse to execute
- `StandardShellExecutor`（`shell/StandardShellExecutor.kt`) — Runtime.exec, 30 second timeout

**Authorization and installation**

- `RootAuthorizer`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/RootAuthorizer.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/RootAuthorizer.kt#L20))—Root detection authorization singleton
- `RootAuthorizer.isDeviceRooted`（`:188`)—Four detection methods
- `ShizukuAuthorizer`（`ShizukuAuthorizer.kt`) — Shizuku Connection Manager
- `ShizukuInstaller`（`ShizukuInstaller.kt`) — built-in APK installation
- `AccessibilityProviderInstaller`（`AccessibilityProviderInstaller.kt`)—Accessibility Provider Installation

**Action monitoring**

- `ActionListener`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/action/ActionListener.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/action/ActionListener.kt#L6))—Listen to the unified interface
- `ActionListener.ActionEvent`（`:54`）— timestamp/actionType/coordinates/elementInfo/inputText
- `ActionListener.ActionType`（`:64`)—10 operation types
- `ActionListenerFactory.getHighestAvailableListener`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/action/ActionListenerFactory.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/action/ActionListenerFactory.kt#L52)）
- `ActionManager`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/action/ActionManager.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/action/ActionManager.kt#L22))—Single instance master control
- `ActionManager.startListeningWithHighestPermission`（`:62`）
- `RootActionListener`（`action/RootActionListener.kt`）— `getevent -l`
- `DebuggerActionListener`（`action/DebuggerActionListener.kt`) — dumpsys polling
- `AccessibilityActionListener`（`action/AccessibilityActionListener.kt`) — Accessibility Event Mapping
- `AdminActionListener`（`action/AdminActionListener.kt`) - Empty shelf
- `StandardActionListener`（`action/StandardActionListener.kt`)—in-app

**Terminal and screenshots**

- `Terminal.getInstance`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/Terminal.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/Terminal.kt#L37))—Terminal facade singleton
- `Terminal.executeCommand`（`:101`)—Subscribe first and then send anti-lost output
- `OperitTerminalManager`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/OperitTerminalManager.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/OperitTerminalManager.kt#L14))—Terminal App installation and version
- `MediaProjectionCaptureManager.setupDisplay`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/MediaProjectionCaptureManager.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/MediaProjectionCaptureManager.kt#L38)）
- `MediaProjectionCaptureManager.captureToBitmap`（`:107`）/ `captureToFile`（`:152`）
- `MediaProjectionHolder`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/MediaProjectionHolder.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/MediaProjectionHolder.kt#L11))—token global singleton
- `ScreenCaptureActivity`（`ScreenCaptureActivity.kt`)—Authorization Activity
- `ScreenCaptureService`（`ScreenCaptureService.kt`) - Keep alive front desk service
- `OperitShowerShellRunner`（[`app/src/main/java/com/ai/assistance/operit/core/tools/system/shower/OperitShowerShellRunner.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/system/shower/OperitShowerShellRunner.kt#L13)) — Identity Mapping Bridge

## call chain

### Chain 1: Execute a shell command

1. **input**: Intelligent body tune `AndroidShellExecutor.executeShellCommand("ls /sdcard", ShellIdentity.DEFAULT)`。
2. **Selection**: The facade reads the user's preferred permission level (such as ROOT),`ShellExecutorFactory.getExecutor(ROOT)` Get cache or create new `RootShellExecutor` and `initialize()`。
3. **Check**: In strict mode, if the executor `isAvailable()==false` or `hasPermission()` Unauthorized, failure will be returned directly (no downgrade).
4. **execute**：`RootShellExecutor.executeCommand` By mode go libsu or `su -c`, Identity SHELL Shijing `operit_shell_exec` Reduce power.
5. **output**：`CommandResult(success=true, stdout="...", stderr="", exitCode=0)` Back to the agent.

### Chain 2: Monitor user operations

1. **input**：`ActionManager.getInstance(ctx).startListeningWithHighestPermission { event -> ... }`。
2. **Selection**：`ActionListenerFactory.getHighestAvailableListener()` Try going down from ROOT, assuming you get `DebuggerActionListener`。
3. **Collect**: The listener starts the coroutine and runs every second `dumpsys window windows | grep -E 'mCurrentFocus|mFocusedApp'`, constructed when the focus changes `ActionEvent(ActionType.SCREEN_CHANGE, ...)`。
4. **output**：`ActionManager` Broadcast event to all `registerEventCallback` Registered callback;`isListening` / `currentPermissionLevel` Synchronous updates.

### Chain 3: Take a screenshot

1. **input**：`ScreenCaptureActivity` start,`createScreenCaptureIntent()` The system authorization box pops up.
2. **keep alive**: User consent → `ScreenCaptureService.start()` Start front desk service → Polling `isMediaProjectionForegroundReady`(30ms interval, 1500ms upper limit).
3. **Get token**：`getMediaProjection(resultCode, data)`, token and authorization data are stored `MediaProjectionHolder`。
4. **Out of frame**：`MediaProjectionCaptureManager.setupDisplay()` Build VirtualDisplay → `captureToBitmap()` Get the latest frame (row filling) → return Bitmap; or `captureToFile()` Write PNG.

### Chain 4: Open a terminal session and run commands

1. **input**：`Terminal.getInstance(ctx).createSession("build")` Get the session id.
2. **execute**：`executeCommand(sessionId, "gradle build")` Subscribe first `commandEvents`(Filter by sessionId+commandId) Send the command again.
3. **output**:Command completion event arrives → splicing output returns a string; available in the middle `executeCommandFlow` See real-time output,`sendInterruptSignal` Send Ctrl+C.

## Source

- Source code:`app/src/main/java/com/ai/assistance/operit/core/tools/system/`(27 files, 6145 lines), Operit v1.12.2 (commit `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）
- Atomic facts:`review/batch-04/core-tools-system.facts.json`(127 items)
- Code walkthrough:`review/batch-04/core-tools-system.quality.json`(11 items, "Code Walkthrough" tab of the review station)
- The underlying implementation of the terminal is not in this directory:`com.ai.assistance.operit.terminal.TerminalManager`(standalone module)
