# Plug-in mechanism and toolkit bridging

## Overview

This page covers Operit's plugin architecture: it consists of two layers.

1. **Kotlin native plugin layer**：`OperitPlugin` interface (`id` + `register()`) and `PluginRegistry` Singleton. When application starts `PluginRegistry.initializeBuiltins()` Register three built-in plugins and install them one by one. The five hook registries/plugins (Application Lifecycle, Chat View, Chat Message Menu Item, Toolbox, Workflow Lifecycle) are the bus for hooks between Kotlin code.
2. **ToolPkg bridging layer**: If the plug-in in the toolkit (ToolPkg, a JS container package) wants to participate in App behavior, it must pass through 13 "bridges" - one end of each bridge implements a certain Kotlin hook interface, and the other end translates events into `PackageManager.runToolPkgMainHook` The call is sent to JS, and the JS return is translated back to platform semantics.

Human summary:**The Kotlin plug-in is a "local" and calls functions directly; the ToolPkg plug-in is a "foreign guest" and everything goes through the translator (bridging)**. The bridge is responsible for three things: event translation, timeout budget, and converging various return formats of JS into decisions that the platform can understand (interception/replacement/release/rendering).

## A quick look at AI

- **core symbols**：`OperitPlugin`、`PluginRegistry`、`AppLifecycleHookPluginRegistry`、`ChatViewHookPluginRegistry`、`ChatMessageMenuItemRegistry`、`ToolboxPlugin`、`WorkflowLifecyclePlugin`、`ToolPkgCommonBridgePlugin`、`ToolPkgPromptHookBridge`、`ToolPkgSummaryHookBridge`、`ToolPkgToolLifecycleBridge`、`ToolPkgChatInputHookBridge`、`ToolPkgChatViewHookBridge`、`ToolPkgChatMessageHookBridge`、`ToolPkgChatMessageMenuItemBridge`、`ToolPkgChatRuntimeHookBridge`、`ToolPkgAiProviderRegistry`、`ToolPkgHookExecutionBudget`、`ToolPkgMessageProcessingCancellationRegistry`、`decodeToolPkgHookResult`、`sortedByToolPkgLoadOrder`
- **main entrance**：`PluginRegistry.initializeBuiltins()`(Built-in plug-ins are installed when the application starts,[`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L201) call),`ToolPkgCommonBridgePlugin.register()`(12 ToolPkg bridges registered),`ToolboxPlugin.register()`(Registration No. 13: Application Lifecycle Bridge)
- **Data flow in one sentence**: Platform events → Kotlin hook registry dispatch → Each bridge translates events into `runToolPkgMainHook` Send to JS container → JS returns `decodeToolPkgHookResult` Decoding → Bridge acceptance converges to platform decisions (intercept/replace/pass/render/menu items/switches defined), timeout is defined by `ToolPkgHookExecutionBudget` Uniform ruling.

## core mechanism

### Plugin registry (PluginRegistry)

`OperitPlugin` The interface is minimalist, only `val id: String` with `fun register()`（[`app/src/main/java/com/ai/assistance/operit/plugins/PluginRegistry.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/PluginRegistry.kt#L12)）。`PluginRegistry` Is an object singleton: use `CopyOnWriteArrayList` Save plug-in, use `ConcurrentHashMap.newKeySet()` Record installed id (`:15`）。

- `register(plugin)`: Remove the old plug-in with the same ID first and then add it - registration with the same ID will overwrite it (`:23`）。
- `initializeBuiltins()`：`builtinsInitialized` Logo guaranteed to run only once; register `ToolboxPlugin`、`ToolPkgCommonBridgePlugin`、`WorkflowLifecyclePlugin` three built-ins, then `installAll()`（`:29`）。
- `installAll()`: only `installedPluginIds.add` Only successful plug-ins will be adjusted `register()`, a single plug-in will never be installed repeatedly (`:40`）。

The minimal form of writing a new plug-in can be seen in `WorkflowLifecyclePlugin`:realize `OperitPlugin`，`id = "builtin.workflow.lifecycle"`，`register()` There is only one thing to do - to `AppLifecycleHookPluginRegistry` Register internal hook([`app/src/main/java/com/ai/assistance/operit/plugins/workflow/WorkflowLifecyclePlugin.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/workflow/WorkflowLifecyclePlugin.kt#L50)）。

### Five Kotlin hook registries

`plugins/` There are five independent hook buses below, with highly consistent styles: plug-in implementation with `id` The interface is registered and the registry dispatches events. If a single plug-in is abnormal, only logs will be recorded and no harm will be done to others.

| Registry | hook interface | Distribution features |
|---|---|---|
| `lifecycle/AppLifecycleHookPluginRegistry` | `AppLifecycleHookPlugin.onEvent(event, params)` | 12 kinds `AppLifecycleEvent`(Application + Activity two levels);`dispatch`/`dispatchAsync`; playback only `APPLICATION_CREATE` with `APPLICATION_FOREGROUND`（`:99`） |
| `chatview/ChatViewHookPluginRegistry` | `ChatViewHookPlugin.onEvent(event, params)` | `VIEW_OPENED/UPDATED/CLOSED`; use `LinkedHashMap` Remember the currently open view for playback by newly loaded hooks (`:41`） |
| `chatmessage/ChatMessageMenuItemRegistry` | `ChatMessageMenuItemPlugin.createMenuItems(params)` | To return to the menu item list, press `order/title/id` sort;`changeVersion` StateFlow broadcast changes (`:44`） |
| `toolbox/ToolboxPlugin` | internal `ToolPkgAppLifecycleHookPlugin` | Pass application lifecycle events to ToolPkg (see below) |
| `workflow/WorkflowLifecyclePlugin` | internal `WorkflowAppLifecycleHookPlugin` | first time `ACTIVITY_START` Trigger cold start workflow (`firstActivityStartHandled` Be careful,`:25`） |

The wire name (wireName) of the life cycle event directly reuses the packTool package `TOOLPKG_EVENT_*` constants, e.g. `TOOLPKG_EVENT_APPLICATION_ON_CREATE = "application_on_create"`（[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgCommonPluginConstants.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgCommonPluginConstants.kt#L5)）。

`AppLifecycleEvent` of `wireName` taken directly from these constants ([`app/src/main/java/com/ai/assistance/operit/plugins/lifecycle/AppLifecycleHookPluginRegistry.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/lifecycle/AppLifecycleHookPluginRegistry.kt#L24)）。

The replay is "latecomer compensation":`APPLICATION_BACKGROUND` Will clear the saved foreground parameters (`:136`), so background events will not be played back - only CREATE and FOREGROUND events are worthy of reissue.

### 13-seat ToolPkg bridge

`ToolPkgCommonBridgePlugin.register()` Register 12 bridges at once ([`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt:905`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt#L905)）。

Plus Application Lifecycle Bridge ([`app/src/main/java/com/ai/assistance/operit/plugins/toolbox/ToolboxPlugin.kt:149`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolbox/ToolboxPlugin.kt#L149)), 13 bridges are now complete:

1. `ToolPkgMessageProcessingBridgePlugin`（`builtin.toolpkg.message-processing-bridge`，`:90`)——Message processing
2. `ToolPkgXmlRenderBridgePlugin`（`builtin.toolpkg.xml-render-bridge`，`:454`)——XML tag rendering
3. `ToolPkgInputMenuToggleBridgePlugin`（`builtin.toolpkg.input-menu-toggle-bridge`，`:639`)——Input menu switch
4. `ToolPkgPromptHookBridge`(Contains 7 sub-bridges,`:53`)——prompt pipeline
5. `ToolPkgSummaryHookBridge`（`builtin.toolpkg.summary-generate-hook-bridge`)——Summary generation
6. `ToolPkgToolLifecycleBridge`（`builtin.toolpkg.tool-lifecycle`)——Tool call life cycle
7. `ToolPkgChatInputHookBridge`（`builtin.toolpkg.chat-input-hook-bridge`)——Chat input
8. `ToolPkgChatViewHookBridge`（`builtin.toolpkg.chat-view-hook-bridge`)——Chat view
9. `ToolPkgChatMessageHookBridge`——News placement
10. `ToolPkgChatMessageMenuItemBridge`（`builtin.toolpkg.chat-message-menu-item-bridge`)——Message menu item
11. `ToolPkgChatRuntimeHookBridge`（`builtin.toolpkg.chat-runtime-hook-bridge`)——Chat runtime status
12. `ToolPkgAiProviderRegistry`——AI provider (model list/message sending/connectivity test/token calculation)
13. `ToolPkgAppLifecycleHookPlugin`（`builtin.toolbox.toolpkg-app-lifecycle`，[`app/src/main/java/com/ai/assistance/operit/plugins/toolbox/ToolboxPlugin.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolbox/ToolboxPlugin.kt#L26))——Application life cycle

The "synchronization" logic of each bridge is the same: monitoring `PackageManager` of `ToolPkgRuntimeChangeListener`, when the container changes, from each container `*Hooks` List recollection registration.

Sort by `sortedByToolPkgLoadOrder`(Container loading order → package name in lower case → registration id) ([`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt:170`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt#L170)). Registration data class (`ToolPkg*Registration`) are all defined centrally in `ToolPkgHookBridgeSupport.kt`(from `:14` from).

### Message processing bridge: test first, then execute

This is the most complex bridge.`createExecutionIfMatched`（[`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt:98`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt#L98)) Test each message first and then execute it.

Test load zone `probeOnly=true`（[`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt#L113)）。

Returned by test `matched` The field defaults to true ([`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt:383`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt#L383)）。

Only matching hooks will create real streaming execution and return immediately (`:177`), if neither match, return null (`:185`）。

Three forms of trial results (`:364`）：`Boolean true` Treated as a match but no chunk; not empty `String` Treat as a match and the content as a single chunk;`JSONObject` press `matched` Field determination (default true,`:383`). During formal execution, the intermediate results of JS are `runCatching { decodeHookResult }` After decoding, from `chunk/chunks/text/content` Four keys to extract text (`:396`), through `Channel<String>(UNLIMITED)` Forwarded as streaming chunk (`:301`). The execution id is of the form `toolpkg-msg:<包名>:<插件id>:<uuid>`（`:286`），`finally` block closes the queue and starts with `ToolPkgMessageProcessingCancellationRegistry` logout(`:346`）。

Canceling the registration form supports "cancel first, then register":`cancel` Enter the id when the controller cannot be found `pendingCancels`, the subsequent register will be immediately supplemented and canceled and return false ([`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgMessageProcessingCancellationRegistry.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgMessageProcessingCancellationRegistry.kt#L53)）。

### XML rendering bridge

`ToolPkgXmlRenderBridgePlugin` Implementing the platform `XmlRenderPlugin` interface.`supports(tagName)` Press tag to remove spaces and convert it to lower case to check the hook table (`:468`）；`resolve` Send hook by hook `TOOLPKG_EVENT_XML_RENDER`, the load includes `xmlContent` with `tagName`（`:476`). JS return `handled=false` Just change the next hook (`:527`); return `composeDsl` then converted to `XmlRenderResult.ComposeDslScreen`(Required `screen` Not empty,`:585`), plain text is converted to `XmlRenderResult.Text`（`:542`). Hook table change time adjustment `XmlRenderPluginRegistry.notifyChanged()`（`:458`）。

### Input menu switch bridge

`ToolPkgInputMenuToggleBridgePlugin` Provide switchable function items for the input box menu. The switch definition is cached in memory, and the cache key is `"$runtime|$chatId"`（`:694`); parameter changes or `replaceHooks` Clear cache and increment `hookRegistryVersion`（`:655`). When the cache misses, an id is returned first. `toolpkg_input_menu_loading` Disable loading switch placeholder, background `loadSpecs` Send to each hook `action="create"` Pull the true definition (`:797`), define the requirements `id` with `title` None are empty (`:867`）。`onToggle` When: If the switch is already on the platform `featureStates` , use the platform's own switching; otherwise, call JS hook `toggle` Action(`:725`）。

### Input/Prompt/Summary: Three Sets of "Serial on a Budget"

- **chat input**（`ToolPkgChatInputHookBridge`): All hooks of an input event share one `ToolPkgHookExecutionBudget`（`:59`); each hook call takes `timeoutMillis=budget.remainingMillis()`, the remaining hooks will be skipped when the budget is exhausted.`SUBMIT_REQUESTED` Generate a prompt message when timeout occurs (`toolpkg_hook_timeout_continue_sending_with_plugin`) and interrupt subsequent hook——**Timeout failure is "release + prompt"**, the message is sent as usual (`:72`）。`REPLACE` Action chain accumulated text (`:139`），`BLOCK`/`CONSUME` Directly terminate the chain (`:137`); the results of non-commit events are discarded directly (`:132`). eventually return `ALLOW`（`:153`）。
- **Prompt pipeline**（`ToolPkgPromptHookBridge`): 7 sub-bridge coverage `prompt-input`、`prompt-history`、`prompt-estimate-history`、`system-prompt-compose`、`tool-prompt-compose`、`prompt-finalize`、`prompt-estimate-finalize` seven stages (`:53`）。`dispatchPromptHooks` Serial execution, mutation chain accumulation (`:176`); called back when the budget is exhausted `current.onHookTimeout` Inform the specific plug-in that timed out (`:185`). String returns are interpreted by stages: the input stage is treated as `processedInput`（`:410`), the system stage is regarded as `systemPrompt`（`:441`）；`prompt-history` stage `JSONArray` Write according to current stage `chatHistory` or `preparedHistory`（`:422`), unknown `kind` messages are skipped (`:515`）。
- **Summary**（`ToolPkgSummaryHookBridge`): The string returned in `after_generate_summary` stage as `summaryResult`, otherwise it is regarded as `summaryPrompt`（`:196`). Note that it is not symmetrical with prompt bridging: timeout directly `break`, no callback `onHookTimeout`（`:75`）。

### Tool life cycle bridging: interception on failure

`ToolPkgToolLifecycleBridge` realize `AIToolHook`，`init` Block starts single consumer coroutine serial consumption `dispatchChannel`（`:40`）。`onToolCallRequested`/`onToolExecutionResult` Wait is just async enqueue(`:60`); only `onToolCallIntercept` Yes**sync**——Hook returns directly if execution fails `Block`（`:86`), the return value is illegal and direct `Block`（`:99`), it will be released only if a clear decision is parsed (no decision is returned `Allow`，`:107`). Decision-making only `action="block"` and `reason` is the result of a string (`:203`）。`enqueue` use `trySend`, when it is full, remember to warn and discard (`:156`）；`deliver` Call each hook serially,**No overtime budget**（`:168`）。

### AI Provider Registry

`ToolPkgAiProviderRegistry.get(providerId)` Execute first `register()` Then press trim+lowercase to look up the table (`:25`）。

Each provider registers 4 pairs of JS handlers:`listModels`、`sendMessage`、`testConnection`、`calculateInputTokens`(Function name + inline source code) ([`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgAiProviderRegistry.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgAiProviderRegistry.kt#L62)）。

There are four ways to write token aliases:`id`、`TOOLPKG_<id>`、`TOOLPKG_<小写id>`、`displayName`（[`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt#L126)）。

Aliases conflict directly `require` ThrowException([`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgAiProviderRegistry.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgAiProviderRegistry.kt#L40)）。

### Shared support: decoding, budgeting, sorting

- `decodeToolPkgHookResult`（[`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt:138`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt#L138)): Empty string → null; JSON parsing failed → fallback to the original text.

Thrown when JS execution error message is detected `IllegalStateException`（[`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt:146`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt#L146)）。
- `ToolPkgHookExecutionBudget`（[`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookExecutionBudget.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookExecutionBudget.kt#L23)): timeout seconds from `DisplayPreferencesManager`；`remainingMillis()` Returns null if exhausted, otherwise at least 1ms (`:33`）。

`logTimeoutIfPresent` Only accept failures with "timed out" (ignoring case) ([`app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookExecutionBudget.kt:56`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookExecutionBudget.kt#L56)）。
- Event line name constants all come from `core/tools/packTool/ToolPkgCommonPluginConstants.kt`(such as `TOOLPKG_EVENT_CHAT_VIEW`、`TOOLPKG_EVENT_TOOL_LIFECYCLE`), Kotlin and JS share the same set of names.

### Lifecycle Replay: Compensation for Latecomers

The ToolPkg container is installed later than the application starts, and the CREATE event is dispatched before it is installed. "Replay" was done in two places:

- Application life cycle:`ToolboxPlugin` When the container changes, only**New**hook(`syncToolPkgRegistrations` Returns the difference between the old and new,`:72`) playback to `getReplayableApplicationEvents()` Recorded replayable events (`:156`）。
- Chat view:`ToolPkgChatViewHookBridge` During synchronization, only newly added hooks will be played back (`:96`), for each currently open view use `VIEW_OPENED` The line name retriggers (`:129`）。

## key symbols

- `OperitPlugin` / `PluginRegistry`（`plugins/PluginRegistry.kt`)——Plug-in interface and registry;`initializeBuiltins()` / `register()` / `installAll()`
- `AppLifecycleHookPluginRegistry`（`plugins/lifecycle/`)——12 kinds of application/Activity life cycle events;`dispatch` / `dispatchAsync` / `getReplayableApplicationEvents`
- `ChatViewHookPluginRegistry`（`plugins/chatview/`)——View opens/updates/closes;`getReplayableOpenViewParams`
- `ChatMessageMenuItemRegistry`（`plugins/chatmessage/`)——Message menu item;`createMenuItems` / `notifyChanged` / `changeVersion`
- `ToolboxPlugin`（`plugins/toolbox/`）——`builtin.toolbox`;Includes Bridge 13 `ToolPkgAppLifecycleHookPlugin`
- `WorkflowLifecyclePlugin`（`plugins/workflow/`）——`builtin.workflow.lifecycle`;Minimum plug-in example for cold start triggering workflow
- `ToolPkgCommonBridgePlugin`（`plugins/toolpkg/`）——`builtin.toolpkg.common-bridge`；`register()` Register 12 bridges
- `ToolPkgMessageProcessingBridgePlugin`——`createExecutionIfMatched` / `createStreamingExecution`;Test-execution two phases
- `ToolPkgXmlRenderBridgePlugin`——`supports` / `resolve`；`XmlRenderResult.ComposeDslScreen` / `Text`
- `ToolPkgInputMenuToggleBridgePlugin`——`createToggles`；`"$runtime|$chatId"` cache key;`toolpkg_input_menu_loading` occupancy switch
- `ToolPkgPromptHookBridge`——7 sub-bridges;`dispatchPromptHooks`；`PromptHookMutation` / `applyMutation`
- `ToolPkgSummaryHookBridge`——`after_generate_summary` stage semantics
- `ToolPkgToolLifecycleBridge`——`onToolCallIntercept`(synchronous fail-closed);`AIToolHookDecision.Block` / `Allow`
- `ToolPkgChatInputHookBridge`——`dispatchChatInputHooks`；`REPLACE` chain accumulation;`ALLOW` Finishing
- `ToolPkgChatViewHookBridge` / `ToolPkgChatMessageHookBridge` / `ToolPkgChatMessageMenuItemBridge` / `ToolPkgChatRuntimeHookBridge`——View/Message Drop/Menu Item/Runtime Four Bridges
- `ToolPkgAiProviderRegistry`——`get(providerId)`; Four pairs of JS processors; Four token aliases
- `ToolPkgHookExecutionBudget`——`create()` / `remainingMillis()` / `logTimeoutIfPresent()` / `logDeadlineReached()`
- `ToolPkgMessageProcessingCancellationRegistry`——`register` / `cancel`；`pendingCancels` Cancellation
- `decodeToolPkgHookResult` / `sortedByToolPkgLoadOrder`（`ToolPkgHookBridgeSupport.kt`)——Result decoding and container sorting

## Input → Process → Output call chain

1. **Application startup installation plug-in**：
   - Input:`OperitApplication.onCreate()`（[`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L201)）
   - Processing:`PluginRegistry.initializeBuiltins()` Register `ToolboxPlugin`、`ToolPkgCommonBridgePlugin`、`WorkflowLifecyclePlugin` → `installAll()` tune one by one `register()`;Each bridge registers with its own Kotlin registry and `PackageManager` add `ToolPkgRuntimeChangeListener`
   - Output: All 13 ToolPkg bridges are in place;`APPLICATION_CREATE` event history `AppLifecycleHookPluginRegistry.dispatch` Dispatched to Kotlin plugins and ToolPkg lifecycle hooks
2. **User sends message (input hook → prompt hook → tool interception)**：
   - Input: The user submits text in the input box,`ChatInputHookRegistry` trigger `SUBMIT_REQUESTED`
   - Processing:`ToolPkgChatInputHookBridge.dispatchChatInputHooks` Serially tune JS hooks within a shared budget,`REPLACE` Chain text modification,`BLOCK`/`CONSUME` Stop; the text enters the prompt pipeline, and the 7 sub-bridges are modified by JS in turn. `processedInput`/`systemPrompt`/History opportunity; before tool call `ToolPkgToolLifecycleBridge.onToolCallIntercept` Synchronously ask JS whether to intercept
   - Output:`ALLOW`(Text + timeout prompt) → model request; intercept `Block(reason)`, the tool call is blocked
3. **ToolPkg container post-installation (synchronization and playback)**：
   - Input:`PackageManager` trigger `ToolPkgRuntimeChangeListener`(new container enabled)
   - Processing: for each bridge `syncToolPkgRegistrations` from container `*Hooks` List reconstruction registration and sorting;`ToolboxPlugin` Calculate the new lifecycle hook,`ToolPkgChatViewHookBridge` Calculate new view hook
   - Output: The new hook receives the playback event (application CREATE/FOREGROUND, VIEW\_OPENED of the opened view), and sees the same world as the earlier hook.

## Source

- `app/src/main/java/com/ai/assistance/operit/plugins/PluginRegistry.kt`(Line 47): Plug-in interface and registry
- `app/src/main/java/com/ai/assistance/operit/plugins/lifecycle/AppLifecycleHookPluginRegistry.kt`(Line 146): Application life cycle hook registry
- `app/src/main/java/com/ai/assistance/operit/plugins/chatview/ChatViewHookPluginRegistry.kt`(Line 103): Chat view hook registry
- `app/src/main/java/com/ai/assistance/operit/plugins/chatmessage/ChatMessageMenuItemRegistry.kt`(Line 79): Chat message menu item registry
- `app/src/main/java/com/ai/assistance/operit/plugins/toolbox/ToolboxPlugin.kt`(Line 173): builtin.toolbox, Bridge 13 (Application Lifecycle)
- `app/src/main/java/com/ai/assistance/operit/plugins/workflow/WorkflowLifecyclePlugin.kt`(Line 56): builtin.workflow.lifecycle, cold start workflow trigger
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgCommonBridgePlugin.kt`(Line 982): Registration entrance for 12 bridges; message processing/XML rendering/input menu switch for three bridges
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgPromptHookBridge.kt`(line 526): prompt pipeline 7 subbridge
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgSummaryHookBridge.kt`(Line 243): Summary generation bridge
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgToolLifecycleBridge.kt`(Line 262): Tool Lifecycle Bridge (synchronous fail-closed interception)
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgChatInputHookBridge.kt`(line 240): Chat input bridge (serial within budget)
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgChatViewHookBridge.kt`(Line 155): Chat view bridge (with playback)
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgChatMessageHookBridge.kt`(Line 113): The message falls on Panqiao
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgChatMessageMenuItemBridge.kt`(line 228): Message menu item bridge
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgChatRuntimeHookBridge.kt`(Line 156): Chat Runtime State Bridge
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgAiProviderRegistry.kt`(Line 79): AI provider registry
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookBridgeSupport.kt`(Line 184): Register data class, result decoding, container sorting, token alias
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgHookExecutionBudget.kt`(Line 75): hook execution budget
- `app/src/main/java/com/ai/assistance/operit/plugins/toolpkg/ToolPkgMessageProcessingCancellationRegistry.kt`(Line 64): Message processing cancels the registry
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgCommonPluginConstants.kt`: Event line name constant (common to Kotlin/JS)
- [`app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/application/OperitApplication.kt#L201): Plug-in system startup call point
- [`app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt:1191`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ChatHistoryDelegate.kt#L1191)：Message placement hook driving point
