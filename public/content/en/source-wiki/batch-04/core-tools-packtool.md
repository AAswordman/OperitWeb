## Overview

ToolPkg (plugin package) is Operit's plug-in distribution format: a `.toolpkg` Contained in a compressed package `manifest.hjson` Manifest, a main JS script, several sub-packages, resource files, WASM module and UI description.

`PackageManager` It is the overall control, responsible for scanning, caching, enabling/disabling, activating, and registering the tools and hooks in the package into the system.
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L62)

`ToolPkgArchiveParser` Responsible for parsing the compressed package into a runtime structure.
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:401`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt#L401)

`ToolPkgManager` Manage the reuse and destruction of JS execution engine.
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManager.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManager.kt#L24)

`PackageManagerToolPkgFacade` It is the internal facet of the package manager exposed to upper layers such as UI/workflow.
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt#L17)

The difference from ordinary JS toolkit: JS package (`.js`) is a single script file that parses read-only headers `/* METADATA */`;ToolPkg is a complete container with a manifest, multiple sub-packages, multiple resources, and declared dependencies. The package itself does not directly provide AI tools (parsed `ToolPackage.tools` is an empty list), instead relying on sub-packages to provide tools and main scripts to register hooks to extend App behavior.

## A quick look at AI

Core symbol list:

- `PackageManager` — Total package management control: Scan/Cache/Enable/Disable/Activate/Register
- `ToolPkgArchiveParser`(in `ToolPkgParser.kt`）— `.toolpkg` Compressed package parser: manifest, subpackage, resource, WASM, UI routing, hook
- `ToolPkgMainRegistrationScriptParser` — Execute the main script `registerToolPkg()` And parse the JS return values of 23 registered buckets
- `ToolPkgManager` — Container Runtime Registry + `JsEngine` Execution engine pool (reused by contextKey, with lease count)
- `ToolPkgLoadOrderResolver` — Dependent topological ordering of containers enabled
- `PackageManagerToolPkgFacade` — Internal aspect: template import, resource reading and writing, main hook execution, compose\_dsl script reading
- `ToolPkgApiCompatibility` — API version access control:`1.0.0` constant support,`1.0.1` Requires Operat ≥ `1.12.1+4`
- `ToolPkgRuntimeMonitor` — Plug-in call time/memory/log sampling (maximum of 120 logs per package)
- `ToolPkgMarketOriginCodec` — XOR encoding, decoding and verification of market source claims

Main entrance:`PackageManager.ensureInitialized()` Trigger full initialization;`PackageManager.usePackage(name)` Activate the package and register the tool;`PackageManagerToolPkgFacade.runToolPkgMainHook(container, function, event, …)` Execute the plugin main script hook.
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:637`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L637)
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:891`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt#L891)

Data flow in one sentence: external directory/assets scanning `.toolpkg` → Signature cache determines whether to re-parse → Manifest+main script+sub-package is parsed into `ToolPkgContainerRuntime` → Depend on topological sorting → Execute after enabling `registerToolPkg()` Register 23 class hooks → subpackage tools to `包名:工具名` Register to AI, main hook warp `JsEngine` Execute by event.

## core mechanism

### Packet tri-state and scan pipeline

The package has three states: Available (all scanned packages) → Enabled (user-enabled) → Used (the current session has been loaded and registered for AI) (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:58 `）。初始化序列是：清旧缓存 → 建外部目录 → 读插件排序 → `loadAvailablePackages()` → `initializeDefaultPackages()` → `reconcileToolPkgCaches()` → 刷新运行时状态（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:672`）。`ensureInitialized` Return directly without blocking when called by the main thread, because toolpkg parsing relies on the WebView main thread callback (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:637\`).

Scanning is divided into two ways:`scanAssetPackages`(phase=asset, built-in package) and `scanExternalPackages`(phase=external), then merge, verify dependencies, and apply snapshots (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:1830 `）。外部包先过远程安全拒绝名单（`PluginDenylistRepository.findDeniedImport[`），且拒绝名单的签名混入缓存签名——名单一变缓存即失效重扫（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:1327`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/），且拒绝名单的签名混入缓存签名——名单一变缓存即失效重扫（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L1327)). External toolpkg is only allowed to overwrite built-in containers. Duplicate names will be reported. `Duplicate package name`（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:1016`）。

Cache signature: external package = path\|size\|modification time\|version\|main entry; assets package = CRC in APK\|size (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:859 `）。缓存目录名为清洗后包名 + `-` + hashCode 十六进制（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:749`）。`reconcileToolPkgCaches` Only keep the cache of assets containers and enabled containers, delete the rest (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:919\`).

### Manifest parsing and registration

`parseToolPkgFromIndexedEntries` It is the general process of parsing: find the manifest (root `manifest.hjson` First, second root `manifest.json`, then nested)→ `ToolPkgApiCompatibility.requireSupported` Do API version access control → `toolpkg_id` Required → The main entry is required and must exist in the package → Parse by sub-package → Resources/WASM/Template/UI Routing/Navigation/Widget/Hook/AI Provider Verify item by item → Output `ToolPackage`(category fixed `ToolPkg`, tools is empty) + `ToolPkgContainerRuntime`（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:402`）。

Security details:`normalizeZipEntryPath` reject any `..` The path is ZipSlip protection. Illegal entries will be skipped directly during decompression (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:1614[`）。条目索引大小写不敏感、首个命中为准（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:1557`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/）。条目索引大小写不敏感、首个命中为准（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt#L1557)）。

Registration stage:`ToolPkgMainRegistrationScriptParser.parse` Execute the main script in the JS engine `registerToolPkg()`, inject `__operit_registration_mode=true` Wait for parameters, and parse the 23 registration buckets returned by JS into strongly typed structures one by one (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMainRegistrationScriptParser.kt:12 `）。UI 模块/路由缺 `runtime` 时默认 `compose_dsl`；路由 id 缺省按 ` toolpkg:\<container package name\>:ui:\<route id\>` 生成（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgCommonPluginConstants.kt:86`）。`parseMainRegistration` Once it fails, the entire package fails to load (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:660\`).

API version gating is an exact match: the declared version must fall exactly on the supported list (`1.0.0` constant support;`1.0.1` Requires Operat ≥ `1.12.1+4`), otherwise an error is thrown and the supported version is listed (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgApiVersion.kt:102\`).

### Dependencies, enablement and execution engines

`enablePackage` Xian Jing `collectRequiredToolPkgPackages` parse `requires`: Missing packages, unsatisfied versions, and self-dependencies are thrown away `IllegalArgumentException`（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3158`）。已启用容器的加载顺序由 `ToolPkgLoadOrderResolver` 做拓扑排序：被依赖的包必须已启用、自依赖记失败、依赖的容器加载失败会级联标记、环则把环内包全部记失败（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgLoadOrder.kt:30`）。`disablePackage` Reject directly when an enabled package depends on it (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3800\`).

The execution engine consists of `ToolPkgManager` Reuse by contextKey `JsEngine`(The default key is `toolpkg_main:<容器包名>`), an error is thrown when the contextKey is inconsistent with the container ownership; there is another set of `activeLeases` Lease-counted acquire/release, old key-only release reserved for old callers (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManager.kt:134 `）。插件包注册阶段则反其道而行：每个包用全新 `JsEngine`，finally 里销毁，超时 runtime 不保留、不阻塞下一个包（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2052`）。

activate(`usePackage`): the container itself cannot be activated; verify required environment variables;`advice=true` The tools are filtered and not registered; the remaining tools are `包名:工具名` Register to AI; multi-state package `ConditionEvaluator` Select state (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3220\`).

### UI, templates and monitoring

`runToolPkgMainHook` It is the unified entrance to execute the main script function of the plug-in: assembly `event`/`eventPayload`/`toolPkgId` Wait for parameters, get the execution engine and then adjust `executeScriptFunction`, the whole process `runCatching` package; only `toolpkg_message_processing` Event recording segmentation takes time (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:891\`).

Template import: The workflow template requires that the container is enabled and the resource is a file. When importing, a new UUID is generated and execution statistics are cleared. `WorkflowRepository` Drop library (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:405 `）；工作空间模板要求目标目录为空或新建，导入后必须含 `.operit/config.json[`（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:484`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt#L484)）。

`ToolPkgRuntimeMonitor` Record the number of calls and time taken for each package (`elapsedRealtime`, anti-clock rollback), JS heap memory increment and recent log: each package has a maximum of 120 entries, a single entry has 4000 characters, and the earliest error is discarded if it exceeds the limit (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgRuntimeMonitor.kt:7 `）。包名从调用参数的 6 个键或 `registerToolPkg:` 前缀解析，解析不出就不记录（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgRuntimeMonitor.kt:92`）。

Market Source Statement (`ToolPkgMarketOrigin`) is the "official market" identity information that comes with the package:`encodeForMetadata` output `xor-v1:` \+ with `0x5a` XORed byte sequence;`validateForPackage` Only verify that market is `Operit`, toolpkgId is consistent, version is not empty - no signature, it is a self-certifying declaration (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMarketOrigin.kt:16\`).

Debug channel: The three broadcast receivers (debug installation/refresh external package/compose\_dsl snapshot download) are all in the manifest. `exported=true`, but subject to `android.permission.DUMP` protect ([`app/src/main/AndroidManifest.xml:358`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/AndroidManifest.xml#L358)）。

## key symbols

- `PackageManager.ensureInitialized()` — Initialization entry, the main thread is not blocked (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:637\`)
- `PackageManager.loadAvailablePackages()` — Scanning pipeline (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:1830\`)
- `PackageManager.enablePackage()` / `disablePackage()` / `usePackage()` / `deletePackage()` — Package state machine operation (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3145 ` / `3791` / `3246` / `3952`）
- `PackageManager.installDebugToolPkg()` — Debug installation (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2730\`)
- `PackageManager.importPackageFileFromExternalStorage()` — External file import (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2507\`)
- `ToolPkgArchiveParser.parseToolPkgFromIndexedEntries()` — Overall parsing process (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:402\`)
- `ToolPkgArchiveParser.normalizeZipEntryPath()` — ZipSlip protection (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:1614\`)
- `ToolPkgMainRegistrationScriptParser.parse()` — Execute `registerToolPkg()` And parse 23 registration buckets (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMainRegistrationScriptParser.kt:12\`)
- `ToolPkgManager.getToolPkgExecutionEngine()` / `acquireToolPkgExecutionEngine()` / `releaseToolPkgExecutionEngine()` — Engine reuse and lease release (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManager.kt:134\`)
- `ToolPkgLoadOrderResolver.resolve()` — Dependent on topological sorting (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgLoadOrder.kt:30\`)
- `ToolPkgApiCompatibility.requireSupported()` — API version access control (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgApiVersion.kt:102\`)
- `PackageManagerToolPkgFacade.runToolPkgMainHook()` — Main script hook unified execution entry (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:891\`)
- `PackageManagerToolPkgFacade.importToolPkgWorkflowTemplate()` / `importToolPkgWorkspaceTemplate()` — Template import (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:405 ` / `484`）
- `ToolPkgRuntimeMonitor.beginCall()` / `finishCall()` / `snapshot()` — Call monitoring (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgRuntimeMonitor.kt:92\`)
- `ToolPkgMarketOriginCodec.validateForPackage()` — Market origin verification (app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMarketOrigin.kt:50\`)
- `ToolPkgComposeDslParser.parseRenderResult()` — compose\_dsl rendering result analysis ([`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgComposeDslParser.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgComposeDslParser.kt#L21)）
- `buildToolPkgRouteId()` — Route id generation `toolpkg:<容器>:ui:<路由>`（app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgCommonPluginConstants.kt:86`）

## call chain

**Link 1: External `.toolpkg` import**

1. Input: User selected `.toolpkg` File → `importPackageFileFromExternalStorage`
2. Processing: Pass Deny List → Copy to `Android/data/<包名>/files/packages` → Reload from target path → `ToolPkgLoader.loadToolPkgFromExternalFile` Create zip index → `parseToolPkgFromIndexedEntries` Full analysis → `canRegisterToolPkg` Prevent duplicate names → `registerToolPkg` Enter the registry
3. Output: The container + sub-package enters the Available state; a market source statement is appended to the success message
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2507`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2507)

**Link 2: Package activation and tool registration**

1. Input:`enablePackage(包名)`
2. Processing:`collectRequiredToolPkgPackages` Parse requires (missing package/version incompatibility/self-dependency error) → enable the container and open the sub-package → ensure caching → `ToolPkgLoadOrderResolver` Defined loading sequence → `usePackage` Verify environment variables → `registerPackageTools` Filter advice tool → by `包名:工具名` Register
3. Output: The package enters the Used state, and the tool is visible to AI; 23 types of hooks are `registerToolPkg()` Register into the system
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3145`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L3145)

**Link 3: Main script hook execution**

1. Input:`runToolPkgMainHook(容器包名, 函数名, 事件, 事件载荷, …)`
2. Processing: Assembly parameters (including `toolPkgId`、`__operit_script_screen`, if there is chatId, inject it `__operit_package_chat_id`）→ `resolveToolPkgExecutionContextKey` Got `toolpkg_main:<容器>` → `getToolPkgExecutionEngine` Get multiplexing engine → `executeScriptFunction` Execute → `ToolPkgRuntimeMonitor` Record time consumption/memory
3. Output:`Result<Any?>`；`toolpkg_message_processing` Event extra segment time-consuming log
[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt:891`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt#L891)

## Source

- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManagerToolPkgFacade.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMainRegistrationScriptParser.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgRuntimeMonitor.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManager.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgLoadOrder.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgComposeDslParser.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgApiVersion.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgLoader.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgCommonPluginConstants.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgManifestRequirement.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgMarketOrigin.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgDebugInstallReceiver.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageDebugRefreshReceiver.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgHookModels.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgComposeDslDebugDumpReceiver.kt`
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgTemplateModels.kt`
