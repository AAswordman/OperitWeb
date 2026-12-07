# Application life cycle, performance monitoring and workflow scheduling

## Overview

This page covers the three pieces of infrastructure that Operit applications rely on to "live":

1. **Application life cycle**：`OperitApplication` Responsible for process-level startup orchestration,`ActivityLifecycleManager` Responsible for Activity front and back tracking and always-on screen control.`ForegroundServiceCompat` Responsible for cross-version front-end service startup compatibility.
2. **Performance monitoring**：`PerformanceMonitorManager` Sampling the CPU/memory/network of three types of entities: main process, plug-in container, and terminal session at a 1-second cycle to provide a performance analysis interface.
3. **Workflow scheduling**：`WorkflowScheduler` Based on WorkManager, three timing schedules of interval/specific\_time/cron are implemented.`WorkflowWorker` Trigger execution in the background,`WorkflowExecutor` Do topological sort execution,`WorkflowSchedulerInitializer` Reorder all enabled workflows on startup.

## A quick look at AI

- **core symbols**：`OperitApplication`、`ActivityLifecycleManager`、`ForegroundServiceCompat`、`PerformanceMonitorManager`、`PerformanceEntityKind`、`PerformanceSnapshot`、`WorkflowExecutor`、`NodeExecutionState`、`WorkflowScheduler`、`WorkflowWorker`、`WorkflowSchedulerInitializer`
- **main entrance**：`OperitApplication.initializeMainApplication()`(Application main initialization),`PerformanceMonitorManager.start()`(start sampling),`WorkflowScheduler.scheduleWorkflow()`(scheduling workflow),`WorkflowExecutor.executeWorkflow()`(Execute workflow)
- **Data flow in one sentence**: Application startup → Arrange initialization and rearrange workflow → WorkManager scheduled wake-up `WorkflowWorker` → `WorkflowExecutor` Topology execution node graph; performance sampling is performed independently at 1s intervals from `/proc` Read three types of entity indicators and push them to StateFlow for interface consumption.

## core mechanism

### Application startup orchestration (OperitApplication)

`OperitApplication` inheritance `Application`, and at the same time implement Coil's `ImageLoaderFactory` with WorkManager `WorkConfiguration.Provider` interface ([`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L73)）。

`onCreate()` Only do light initialization: record startup timestamp `appStartupTimeMs`（`:121`), set the global exception handler `GlobalExceptionHandler`（`:129`), initialize global `Json`（`:131`) with the default image loader (`:139`). All heavyweight work has been postponed until `initializeMainApplication()`, this function uses `synchronized(mainInitializationLock)` add `mainApplicationInitialized` flag is guaranteed to be executed only once (`:143`）。

Main initialization process (`initializeMainApplicationLocked`) arranged in a fixed order:

1. Consume crash recovery markers and decide whether to reset the log file (`:158`）
2. Make sure the WorkManager is initialized (`:163`）
3. Submit the cleanOnExit temporary directory cleaning task (`:172`）
4. Initialize User Preference Manager (`:175`）
5. Background migration of old version Token statistics (`:183`）
6. Apply language settings (`:191`）
7. Register `ActivityLifecycleManager`（`:196`）
8. initialization `AIMessageManager`, register built-in plug-ins, and distribute `APPLICATION_CREATE` plugin hook(`:200`）
9. Start on demand `AIForegroundService`（`:214`）
10. Start memory autosave poller `MemoryAutoSaveScheduler`（`:224`）
11. initialization `AndroidShellExecutor`（`:236`), Shower environment (`:240`）、PDFBox（`:270`）、`LanguageFactory`（`:274`）、`WaifuMessageProcessor`（`:285`）
12. Preheat the word segmenter, preload the database, configure the image loader and image/media pool (`:280`）
13. After a delay of 800ms, image pool preloading, media pool preloading, and default tool registration are executed serially to avoid competing for resources with first-screen rendering (`:345`）
14. Asynchronous initialization `WorkflowSchedulerInitializer`（`:364`）
15. Determine the scheduling or cancellation of daily backups of the Room database according to your preference (`:370`）
16. Pre-bundled accessibility services (`:386`）

Use it every step of the way `AppLogger.d` Output "\[Start Timing\]..." to facilitate troubleshooting the cause of slow startup.

Global exception handling call `Thread.setDefaultUncaughtExceptionHandler(GlobalExceptionHandler(this))` install(`:129`）。`configureOpenMpEnvironment()` Set up on Android 5.0+ `KMP_AFFINITY=disabled` with `OMP_PROC_BIND=false`, disable OpenMP thread affinity (`:108`）。

Image loader configuration: OkHttp connection 30s / read 60s / write 30s and automatically retry (`:302`);disk cache `filesDir/image_cache` Maximum 50MB (`:322`); the memory cache is capped at 15% of available memory (`:327`); for Android P+ `ImageDecoderDecoder` Interpret GIF, for older versions `GifDecoder`（`:310`）。

`onTerminate()` Clean in order: stop `AIForegroundService`（`:607`), destroyed `Terminal` Sessions and SSH connections (`:619`), stop `LocalWebServer`（`:630`), hide `VirtualDisplayOverlay`（`:639`), close `ShowerController`（`:644`）。`onLowMemory()`/`onTrimMemory()` Dispatching memory pressure events to plugin lifecycle hooks (`:650`）。

`startGlobalAIForegroundServiceIfNeeded()` Only starts when either the often-listened wake word or the external HTTP API is enabled `AIForegroundService`, to avoid unnecessary permanent (`:505`）。

### Activity lifecycle tracking (ActivityLifecycleManager)

`ActivityLifecycleManager` is realized `Application.ActivityLifecycleCallbacks` The singleton object ([`app/src/main/java/com/ai/assistance/operit/core/application/ActivityLifecycleManager.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ActivityLifecycleManager.kt#L26)), use standard callbacks to track the foreground Activity, and the current Activity starts with `WeakReference` hold (`:165`), cleared when paused or destroyed to avoid leakage.

For front and backend determination `startedActivityCount` Count: changing from 0 to greater than 0 is considered entering the foreground (`:150`), distribute `APPLICATION_FOREGROUND` Plugin hooks and calls `ExternalChatHttpAutoStarter.ensureRunningIfEnabled`（reason=`application_foreground`，`:152`); falling back to 0 is regarded as entering the background (`:219`), distribute `APPLICATION_BACKGROUND`。

`onActivityResumed` Time throttling (2500ms) call `AIForegroundService.ensureMicrophoneForeground` Keep-alive microphone front desk service (`:163`). Each lifecycle callback will send a request to `AppLifecycleHookPluginRegistry` Dispatch the corresponding hook with the Activity class name (`:121`）。

There are two types of requests for always-on screen:`checkAndApplyKeepScreenOn` Follow user preference switches,`forceKeepScreenOn` Forced addition and subtraction (`:69`). The two types of requests are counted separately, and the current window is added only when the sum is greater than 0. `FLAG_KEEP_SCREEN_ON`（`:108`), otherwise clear - reference counting prevents multiple callers from overwriting each other.

The last Activity is destroyed (`activityCount<=0`) `VirtualDisplayOverlay`（`:253`) and `ShowerController`（`:262`) to recycle virtual screen resources.

### Foreground Service Compatibility (ForegroundServiceCompat)

`ForegroundServiceCompat` is a pure tool object ([`app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt#L9)）：`buildTypes` press `dataSync`/`microphone`/`specialUse` Parameter assembly front-end service type bit mask, Android Q and below directly return 0 (`:15`），`specialUse` Android 14+ only (`:25`）。

`startForeground` Overloaded with three parameters when Q+ and type is non-0 ([`app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt#L30)）。

`startForegroundWithFallback` First start the foreground service with the main type ([`app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt#L38)), downgrade to an alternate type or no type on failure.

Main type startup throw `SecurityException` Keep a warning log and take the downgrade branch ([`app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt#L51))——Prevent the service from being unable to start due to lack of type declaration permissions.

### Performance sampling (PerformanceMonitorManager)

`PerformanceMonitorManager` Is the sampling engine singleton of the performance analysis interface ([`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L76)). Sampling entities are divided into three categories: main process, plug-in container, and terminal session.

Three types of entities corresponding to enumeration values `APP`、`PLUGIN`、`TERMINAL`（`:33`）。

The sampling period is fixed at 1000ms (`:84`), the upper limit of the history window is 180 snapshots (`:85`）。`start()` Called when the interface is opened ([`app/src/main/java/com/ai/assistance/operit/ui/features/performance/PerformanceMonitorScreen.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/performance/PerformanceMonitorScreen.kt#L90)), when the interface is closed `onDispose` Callback inside callback `stop()`（`:91`), the pause button adjusts `setPaused()`（`:106`）。

Indicator caliber:

- **CPU**: Percentage of all cores in the machine (consistent with Windows Task Manager), upper limit 100 (`:37`). Main process reads `/proc/self/stat` of `utime/stime` difference (`:241`), converted in 100Hz clock ticks (`:87`）。
- **memory**: APP uses PSS (`Debug.MemoryInfo.totalPss`，`:267`); PLUGIN uses QuickJS JS heap bytes used (`:291`); TERMINAL uses the sum of the number of RSS pages in the process tree (`:322`）。
- **network**: Only the software (UID) and the whole machine have value; the plug-in shares the same UID with the terminal and the main process. Linux does not measure the network by process, and the traffic is naturally included in the software (`:40`）。

Difference validity: When the sampling interval exceeds 5000ms (pause recovery, process is frozen), the difference loses the meaning of "current value", and only the base is reset (`:91`). stat parsing takes the field after the last right bracket, and the process name can be correctly positioned even if it contains spaces (`:381`). Note special reminder `/proc` The path must be an absolute path - relative paths will be parsed to the application working directory causing read failure (`:238`）。

Plug-in sampling is read by engine thread tid `/proc/self/task/<tid>/stat`, the difference base is recorded according to tid, and thread destruction and reconstruction will not bring the cumulative amount of the old thread into the difference (`:274`). Terminal sampling first enumerates the process tree that is readable by this UID, and then collects descendant processes according to the PTY session pid (`:300`). All status via `MutableStateFlow` Released for historical use `ArrayDeque` maintain (`:116`）。

### Workflow scheduling (WorkflowScheduler/WorkflowWorker/WorkflowSchedulerInitializer)

`WorkflowScheduler` Manage workflow timing based on WorkManager ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt#L22)), supporting three scheduling types (`:30`）：

- `interval`: Fixed interval, use `PeriodicWorkRequestBuilder`;Minimum interval clamped to 15 minutes (WorkManager limit,`:97`）
- `specific_time`: One-time timing, use `OneTimeWorkRequestBuilder` Adds initial delay; supports 4 date formats (`:318`), if the target time has passed, the schedule will be rejected (`:147`）
- `cron`: Simplified implementation, only supports three modes: daily timing, every N hours, and every N minutes (`:396`), other modes return null and record a warning; in periodic mode, if the interval is less than 15 minutes, it is downgraded to a one-time task (`:214`）

The task starts with `workflow_<workflowId>` Join the team as the only one, conflict strategy `REPLACE`（`:121`), retry backoff is exponential backoff, base 1 minute (`:27`）。`cancelWorkflow` Cancel by unique name (`:290`），`isWorkflowScheduled` check `ENQUEUED`/`RUNNING` status(`:298`），`getNextExecutionTime` Calculate next execution time by type (`:462`）。

`WorkflowWorker` Yes `CoroutineWorker` subclass([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt#L17)）。

it starts from `inputData` read `workflow_id` with `trigger_node_id`（[`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt#L22)）。

`workflowId` Return directly when empty `Result.failure()`（[`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt#L30)）。

Execute throw `WorkflowExecutionRetryableException` return when `Result.retry()`（[`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt#L46)), other failures return `Result.failure()`（`:49`）。

`WorkflowSchedulerInitializer.initialize` Read the entire workflow in the IO coroutine ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt#L25)）。

for each `enabled` workflow calls `scheduleWorkflow` And count the number of successful rearrangements ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt#L38))——The scheduled tasks will not be lost after the application is forcibly killed or upgraded.

### Workflow execution (WorkflowExecutor)

`WorkflowExecutor.executeWorkflow` Yes `suspend` function, the entire execution runs in `Dispatchers.IO`（[`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:527`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L527)）。

Each run generates a unique `runId`（[`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:534`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L534)）。

output `WorkflowExecutionRecord` Record start and end times, log entries and failure stages ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:548`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L548)）。

Execution process:

1. `prepareRuntime`: Register the default tool; when `ExecuteNode.actionType` List of packages available to the warmup package manager when containing a colon (package tool) (`:165`). Return on failure `shouldRetry=true`, failure stage `RUNTIME_INITIALIZATION`（`:585`）。
2. Determine trigger node: specify `triggerNodeId` Then only execute this node (timing trigger), otherwise only execute `triggerType=manual` node (manually triggered) (`:622`). The trigger node itself is not executed and is marked directly. `Success`, the result is `triggerExtras` the JSON(`:669`）。
3. `buildDependencyGraph` Combine explicit connections and parameter reference dependencies to create edges, and filter self-loops and repeated edges (`:726`）。
4. `detectCycle` Use DFS three-color marking to detect directed cycles, and reject execution if there is a cycle (`:760`）。
5. `executeTopologicalOrder`: First calculate the reachable subgraph of the trigger node, and then use the Kahn algorithm to execute it one by one according to the in-degree (`:801`）。

Node state machine `NodeExecutionState` Five states:`Pending` / `Running` / `Success` / `Skipped` / `Failed`（`:44`）。

Entry edge condition semantics:`success`/`ok`/`on_success` Request source success;`error`/`failed`/`on_error` Request source failed;`true`/`false` Match by boolean; blank default requires source to succeed (`:895`); also supports regular expressions acting directly on the source node result string (`:912`). Node tags whose conditions are not met `Skipped`, the subsequent in-degree decreases as usual (`:940`）。

Failure handling: if the failed node exists `error` If the conditional edge and the target node are finally executed successfully, the failure is considered to have been handled and will no longer cause an overall failure (`:1005`)——Support the "wrong branch" process.

Node type:

- `ExecuteNode`: via `AIToolHandler.executeTool` Execution tool, parameters are given by `resolveParameters` Resolve static values and node references (`:1275`). Referencing failed or incomplete nodes directly throws `IllegalStateException`（`:190`）。
- `ConditionNode`:Support `EQ/NE/GT/GTE/LT/LTE/CONTAINS/NOT_CONTAINS/IN/NOT_IN`, when the numerical value can be parsed, priority is given to numerical comparison (`:199`）；`IN` Supports JSON arrays or comma-separated lists. Mixing numbers and strings throws type mismatch (`:278`）。
- `LogicNode`: Do this for the successful node result of the incoming edge. `AND`/`OR` boolean aggregate(`:1147`）。
- `ExtractNode`：`REGEX` / `JSON` path / `SUB` substring / `CONCAT` splicing / `RANDOM_INT` / `RANDOM_STRING` Six modes (`:1189`）。

`CancellationException` It is re-thrown in each branch to ensure that coroutine cancellation is propagated upward (`:87`）。`WorkflowExecutionRetryableException` is an exception type marked retryable for `WorkflowWorker` Map as WorkManager retry (`:73`）。

### Reaching workflow execution results: The engine has no built-in push (boundary)

Human words: After the workflow is completed, the results will only be entered into the "account book" (execution records + statistics). It will not jump to the notification bar by itself, nor will it be written back to the chat. In order for users to see the results, they have to create a notification node in the workflow.

- **Only do two things after execution**：`saveExecutionRecord` Save execution records,`updateExecutionStatistics` update statistics ([`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:639`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L639)). There is no third thing, no code to push results to the notification bar or chat.
- **`notifyWorkflowsChanged` Not sending notifications to users**: it's just `workflowUpdateEvents.tryEmit(Unit)`, used to refresh the workflow list UI ([`app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/WorkflowRepository.kt#L82)). There is notify in the name, but it is an interface refresh event.
- The background Worker maps the execution results into `Result.success()` / `Result.retry()` / `Result.failure()` Return to WorkManager without sending notification ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt#L46)）。
- **negative conclusion**：core/workflow/ The next four files were confirmed by grep to have no Notification / NotificationManager / notify( references; there are only five node types: TriggerNode / ExecuteNode / ConditionNode / LogicNode / ExtractNode ([`app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Workflow.kt#L55)), no notification/message node type.
- **Assembly path (not built-in)**: Execution node handles `actionType` Load it as is `AITool`(name = actionType), handed over to toolHandler to execute any registered tool ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:1261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L1261)）。
- `send_notification` System tools actually exist ([`app/src/main/java/com/ai/assistance/operit/core/tools/ToolRegistration.kt:2282`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolRegistration.kt#L2282)）。
- In fact, the actual scripture `NotificationManager` Send notifications on high priority channels ([`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardSystemOperationTools.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardSystemOperationTools.kt#L153)）。
- Therefore, "scheduled greeting" wants users to see: add an execution node at the end of the workflow, fill in send\_notification as actionType, and refer to the greeting text generated by the previous node in the parameter - this is assembly usage, not the engine's "automatic contact after execution"; whether this tool can be directly selected in the workflow editor has not been verified this time.

## key symbols

| symbol | location | Description |
|---|---|---|
| `OperitApplication` | [`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L73) | Application class, start the orchestration center |
| `initializeMainApplication` | [`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:142`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L142) | Main initialization entry, executed only once |
| `ActivityLifecycleManager` | [`app/src/main/java/com/ai/assistance/operit/core/application/ActivityLifecycleManager.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ActivityLifecycleManager.kt#L26) | Activity life cycle tracking singleton |
| `ForegroundServiceCompat` | [`app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt#L10) | Front-end service cross-version compatibility tool |
| `PerformanceMonitorManager` | [`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L76) | Performance sampling engine singleton |
| `PerformanceEntityKind` | [`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L33) | Sample entity class enumeration |
| `PerformanceSnapshot` | [`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L49) | Single full sampling snapshot |
| `WorkflowExecutor` | [`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L79) | workflow executor |
| `NodeExecutionState` | [`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L44) | Node execution state five-state machine |
| `WorkflowScheduler` | [`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt#L22) | WorkManager-based scheduler |
| `WorkflowWorker` | [`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt#L17) | CoroutineWorker executed in the background |
| `WorkflowSchedulerInitializer` | [`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt#L17) | Initializers that are rescheduled at startup |
| `WorkflowExecutionRetryableException` | [`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L73) | Retryable exception flag |

## Input → Process → Output call chain

### Link 1: Application launch orchestration

1. **input**: The system creates a process and calls `OperitApplication.onCreate()`（[`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:118`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L118)）
2. **Process**：`onCreate` Do lightweight initialization → first Activity or entry trigger `initializeMainApplication()` → `synchronized` single guard (`:143`）→ `initializeMainApplicationLocked` Arranged in a 16-step sequence (Preferences/WorkManager/Log/Life Cycle/Plugins/Services/Memory Polling/Shell/Shower/PDFBox/Language/Image Pool/Tool Registration/Workflow Scheduler/Backup Scheduling/Accessibility Prebinding)
3. **output**: Each subsystem is ready;`AppLogger` Output a full set of "" management points; the application enters an interactive state

### Link 2: Front and back tracking

1. **input**:Activity's `onActivityCreated` Wait for the life cycle callback to enter the manager ([`app/src/main/java/com/ai/assistance/operit/core/application/ActivityLifecycleManager.kt:121`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/ActivityLifecycleManager.kt#L121)）
2. **Process**：`startedActivityCount` Switching between front and backend of counting judgment → dispatch plug-in hook → start external HTTP to automatically pull up when in the foreground;`onActivityResumed` update `WeakReference` Current Activity and throttling the keepalive microphone foreground service
3. **output**：`getCurrentActivity()` Return to the foreground Activity at any time; plug-in receives `APPLICATION_FOREGROUND`/`BACKGROUND` hook

### Link 3: Performance Sampling

1. **input**: The user opens the performance analysis interface, and the interface layer calls `PerformanceMonitorManager.start()`（[`app/src/main/java/com/ai/assistance/operit/ui/features/performance/PerformanceMonitorScreen.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/performance/PerformanceMonitorScreen.kt#L90)）
2. **Process**：
   - 1s periodic `samplingLoop` Loop sampling ([`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:181`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L181)）
   - `sampleOnce` Read three types of indicators: main process, plug-in engine thread, and terminal PTY process tree respectively ([`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:211`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L211)）
   - After differentially calculating CPU/memory/network, use `ArrayDeque` Keep the most recent 180 snapshots ([`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L120)）
3. **output**：
   - `stateFlow` publish `PerformanceMonitorState`, the three analysis pages of the interface take numbers from the same snapshot sequence ([`app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt:122`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt#L122)）
   - When the interface is closed `onDispose` callback call `stop()`（[`app/src/main/java/com/ai/assistance/operit/ui/features/performance/PerformanceMonitorScreen.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/performance/PerformanceMonitorScreen.kt#L91)）

### Link 4: Workflow scheduled scheduling and execution

1. **input**：
   - Application launch → `WorkflowSchedulerInitializer.initialize` Reorder all enabled workflows ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt#L25)）
   - User creates/modifies workflow → `WorkflowScheduler.scheduleWorkflow`（[`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt#L54)）
2. **Process**：
   - press `interval`/`specific_time`/`cron` Three types of WorkManager requests are generated ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt#L30)）
   - to `workflow_<id>` Be the only one to join the team ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt:129`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt#L129)）
   - By then `WorkflowWorker.doWork` Awakened, execution is triggered by the data layer warehouse ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt#L26)）
   - `WorkflowExecutor.executeWorkflow` Build dependency graph, do loop detection, and execute nodes in Kahn topological order ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:527`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L527)）
   - `executeTool` by `toolHandler` Call specific tool execution nodes ([`app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt:1275`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt#L1275)）
3. **output**：`WorkflowExecutionResult`(success/failure/whether to retry) and `WorkflowExecutionRecord`(Full log); can be retried after failure `WorkflowExecutionRetryableException` → `Result.retry()` Retry by WorkManager exponential backoff

## Source

- `app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt`(Line 678): Application startup orchestration, image loader configuration, termination cleanup
- `app/src/main/java/com/ai/assistance/operit/core/application/ActivityLifecycleManager.kt`(Line 269): Activity life cycle tracking, always-on control
- `app/src/main/java/com/ai/assistance/operit/core/application/ForegroundServiceCompat.kt`(Line 64): The front-end service is cross-version compatible
- `app/src/main/java/com/ai/assistance/operit/core/performance/PerformanceMonitorManager.kt`(Line 502): Performance sampling engine
- `app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowExecutor.kt`(line 1320): Workflow topology executor
- `app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowScheduler.kt`(Line 473): WorkManager scheduled scheduling
- `app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowSchedulerInitializer.kt`(Line 56): Rearrange scheduling at startup
- `app/src/main/java/com/ai/assistance/operit/core/workflow/WorkflowWorker.kt`(Line 59): Execute Worker in the background
- `app/src/main/java/com/ai/assistance/operit/ui/features/performance/PerformanceMonitorScreen.kt`(Partial reading): Sampling start and stop caller
