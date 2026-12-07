# appendix-js-package-dev (JS sandbox package development interface)

> Seed:`core/tools/packTool/PackageManager.kt`(Package parsing),`core/tools/ToolPackage.kt`(metadata model),`core/tools/javascript/JsExecutionScriptBuilder.kt`(Execution entry and runtime bridge),`core/tools/javascript/JsLibraries.kt`(Sandbox global object list),`core/tools/javascript/JsTimeoutConfig.kt`、`app/src/main/assets/packages/`(31 built-in package demonstrations) @ `dbf71916`

> In a word: write a `.js` file, put at the top `/* METADATA {...} */`(Hjson), each tool is a JS function with the same name,`exports.工具名` Export; automatically inject network, Java bridge, env reading and other global objects and functions at runtime `return` Or tune `complete()` That is, the result is returned.

## Overview

Human words: Android development is not required to write plugins for Operit. A JS sandbox package is a `.js` Text file: Use comments in the file header to write "what is the package called, which tools are there, and what parameters does each tool require?" Each tool in the file body corresponds to a JavaScript function with the same name. After installing Operit, AI can adjust your functions just like native tools. In the function, you can directly send HTTP requests, adjust Java/Android APIs, and read and write configurations.

Relationship to other pages:`plugins`(Plug-in mechanism and toolkit bridging) talks about how Operit is loaded and executed internally;`core-tools-packtool` Talk about ToolPkg bundle container;`appendix-plugin-capabilities`(Plug-in capability directory) talks about what existing plug-ins can do.**This page is from the author’s perspective**: Write a sandbox package from scratch and what the interface looks like.

## A quick look at AI

- **Core symbol list**：`extractMetadataFromJs`(METADATA extraction),`parseJsPackage`(Package parsing),`validateToolFunctionExists`(Tool function existence check),`ToolPackage`/`PackageTool`/`PackageToolParameter`(metadata model),`__operitExecuteScriptFunction`(execution entry),`findTargetFunction`(objective function search),`createFactory`(CommonJS module packaging),`getEnv`(env read),`complete`/`done`(Results returned),`JsTimeoutConfig`(timeout).
- **main entrance**：`PackageManager.parseJsPackage(jsContent)` parse package ([`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2249`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2249)); when executing `JsToolManager.executeScript(script, tool)` tune `__operitExecuteScriptFunction(callId, params, scriptText, targetFunctionName, …)`（[`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt:400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt#L400)）。
- **Data flow in one sentence**：`.js` File → Top METADATA (Hjson) parsed into `ToolPackage` → Each tool starts with `包名:工具名` Register into the AI tool table → When calling AI, the entire script is loaded into the CommonJS module shell, find the function by name and `targetFunction(params)` call → return value/`complete()` Passed back to AI.

## Package file format

### Files and METADATA blocks

- A bag is one `.js` Documents (also accepted `.ts`, pure `.hjson` metadata file), relying on the file**top comment block**declare metadata ([`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2466`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2466)）：
  - Extract regular rules:`/\*\s*METADATA\s*([\s\S]*?)\*/`（`:2467`)——Get the content of the first matching comment block
  - content press **Hjson** parse (`:2258`，`JsonValue.readHjson`), comments, trailing commas, and unquoted keys are all legal
  - METADATA block not found → treated as empty `{}`（`:2473`), if the package name is missing, the parsing will fail.
- Key: each tool `script` Field**No need for an author to write**——The parser automatically**entire file content**Fill it in (`:2296`), and then search for the function by the tool name during execution. Therefore, one file can contain multiple tools without interfering with each other.
- Tool function existence check (`:2444`): tool must appear in the file in any of the following forms, otherwise only the warning log will be recorded (not blocked):
  - `async function 工具名(`
  - `function 工具名(`
  - `exports.工具名 = …`
  - `const/let/var 工具名 = …`
- Exceptions:`advice: true` tools are exempt from inspection (see below).

### METADATA field full table

Data model see [`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:301`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L301). Use camel case keys in Hjson;`enabled_by_default`、`is_built_in` Two underscore aliases are also recognized (`normalizeJsPackageMetadata`，[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2337`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2337)), unknown keys are ignored directly (`ignoreUnknownKeys`，`:2288`）。

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | Yes | Package name; tool registered as `包名:工具名`（[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3458`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L3458)） |
| `display_name` | `{zh,en}` | No | display name, multilingual object |
| `description` | `{zh,en}` | No | package description, multilingual object |
| `category` | string | No | Category, default `"Other"` |
| `version` | string | No | version number |
| `author` | string \| string[] | No | Author |
| `enabledByDefault` | boolean | No | Whether enabled by default, default `false` |
| `isBuiltIn` | boolean | No | Built-in tags (released with APK) |
| `env` | object[] | No | Environment variable declaration, see "env mechanism" |
| `states` | object[] | No | Conditional toolset, see "states mechanism" |
| `tools` | object[] | Yes | Tool definition array |

tool definition (`PackageTool`，[`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:340`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L340)）：

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | Yes | The tool name must have the same name as the function in the file |
| `description` | `{zh,en}` | No | Tool instructions for AI |
| `parameters` | object[] | No | Parameter table, see below |
| `advice` | boolean | No | `true` = Only enter prompt's suggested instructions, do not register as an executable tool (`:3452`、`:3554`） |

Parameter definition (`PackageToolParameter`，[`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:352`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L352)）：

| Field | Type | Description |
|---|---|---|
| `name` | string | Parameter name |
| `description` | `{zh,en}` | Parameter description |
| `type` | string | `"string"` / `"number"` / `"boolean"` |
| `required` | boolean | Is it required?**Default `true`** |

## Tool function convention

### Find and call

- The script is wrapped into a CommonJS module shell:`new Function('module','exports','require','__operit_call_runtime', prelude + source)`（[`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt:307`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt#L307))——so it can be used directly in the bag `module` / `exports` / `require`。
- Objective function search order (`findTargetFunction`，`:370`）：`module.exports[工具名]` → `globalThis[工具名]`. Not Found → The tool reports an error and lists available function names.
- Call signature fixed:`targetFunction(params)`（`:1386`）——**single object parameter**, all the parameters passed by AI are in this object. The return value or error throw determines the outcome of the tool.
- Empirical writing (`time.js` / `duckduckgo.js` It’s all this routine):
  ```js
  const myPkg = (function () {
      async function my_tool(params) {
          // params.xxx 取参数
          return { ok: true, data: … };   // return 即结果
      }
      return { my_tool };
  })();
  exports.my_tool = myPkg.my_tool;   // 必须导出，名字 = METADATA 里 tools[].name
  ```

### Returns, streaming and errors

- **Synchronous return**: function `return` Any JSON serializable value is the tool result;`async` Function automatically await(`handleAsync`，`:581`）。
- **explicit end**:Tune `complete(value)` / `done(value)` Actively end and return (`:566`), subsequent adjustments will be invalid.`duckduckgo.js` use `complete({success:true,…})` Package a layer of unified format.
- **Streaming intermediate output**：`emit(value)` / `delta(value)` / `log(value)` / `update(value)` / `sendIntermediateResult(value)`——The same implementation, pushing the intermediate results to the caller (`:607` before and after).
- **Log**：`console.log/info/warn/error` The log context of this call can be viewed in the package management interface (see the upper limit of retention for each package) `ToolPkgRuntimeMonitor`）。
- **failed**: The function throws an error or Promise reject → the tool call fails, and the error message (including stack) is returned.

### timeout

`JsTimeoutConfig`: Main timeout for a single tool call **1800 seconds (30 minutes)**（`MAIN_TIMEOUT_SECONDS`), the pre-timeout is triggered 5 seconds in advance. You don’t need to worry about your heartbeat during long-term tasks.

## Sandbox global object

Each execution is preceded by [`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsLibraries.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsLibraries.kt#L20) Injection, package authors can use it directly without import:

| global object | source file | Purpose |
|---|---|---|
| `OkHttp` / `OkHttpClient` / `OkHttpClientBuilder` / `RequestBuilder` | `assets/js/OkHttp3.js` | Send HTTP requests (networking packages use this, such as [`app/src/main/assets/packages/duckduckgo.js:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/duckduckgo.js#L46) of `OkHttp.newClient()`） |
| `Java` / `Kotlin` | `quickjs/init/java-bridge.js` | Java class bridging, directly calling JVM API |
| `Android` / `Intent` / `PackageManager` / `ContentProvider` / `SystemManager` / `DeviceController` | `assets/js/AndroidUtils.js` | Android system capabilities |
| `Tools` | `quickjs/init/tools.js` | Operit built-in tool definitions (such as `Tools.Files.exists`，[`app/src/main/assets/packages/github.js:797`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/github.js#L797) in use) |
| `ToolPkg` | `quickjs/init/toolpkg-bridge.js` | ToolPkg bundle registration API (generally not used in sandbox packages) |
| `CryptoJS` | `assets/js/CryptoJS.js` | Encryption and decryption |
| `Jimp` | `assets/js/Jimp.js` | Image processing |
| `UINode` | `assets/js/UINode.js` | UI node |
| `pako` | `assets/js/pako.js` | gzip compression |
| `_` / `dataUtils` / `Icons` | `quickjs/init/third-party-libs.js` | Utility functions (lodash subset, etc.) |
| `OperitComposeDslRuntime` | `quickjs/init/compose-dsl-bridge.js` | Compose DSL |

`require()` Supports relative/absolute path modules within packages (`resolveModulePath`，[`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt:234`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt#L234);candidate `x` → `x.js` → `x.json` → `x/index.js`), the single-file sandbox package is not used, only the multi-file bundle structure is needed.

## Every time a runtime function is called

Execute prelude (`buildExecutionPreludeSource`，[`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt#L7)) give**every tool call**Injected context function:

| function | Description |
|---|---|
| `getEnv(key)` | read `env` Declared environment variable; returns unset `undefined`（`:607`). Evidence:`getEnv("GITHUB_TOKEN")`（[`app/src/main/assets/packages/github.js:289`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/github.js#L289)）、`getEnv("MINIMAX_API_KEY")`（[`app/src/main/assets/packages/minimax_draw.js:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/minimax_draw.js#L100)） |
| `getPluginConfigDir([pluginId])` | Plug-in configuration directory path, the default is the current package |
| `getState()` | The state selected by the current package (see below) |
| `getLang()` / `getCallerName()` / `getChatId()` / `getCallerCardId()` | Calling context: language, caller, session id, etc. |
| `reportDetailedError(…)` | Report structured error details |

## env mechanism

- Statement in METADATA ([`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:303`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L303) Comments have complete format examples):
  ```hjson
  env: [
    { name: "GITHUB_TOKEN", description: { zh: "GitHub API 认证令牌" }, required: true }
    { name: "GITHUB_API_BASE_URL", description: { zh: "基础 URL" }, required: false, defaultValue: "https://api.github.com" }
  ]
  ```
- `required: true` When the variable of is missing,`PackageManager` in**Before activating the package**Verify and prompt the user to fill in the key class configuration through this channel, do not hardcode it in the script.
- for reading `getEnv("变量名")`;Attention [`app/src/main/assets/packages/github.js:285`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/github.js#L285) Defense writing method:`typeof getEnv === "function" ? getEnv(…) : void 0`。

## states mechanism

- Used for "the same package exposing different tools in different environments".`states[]` Each item:`{id, condition, inheritTools, excludeTools, tools}`（[`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:338`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L338)）。
- Evaluated sequentially when activated `condition`，**The first hit state takes effect**（`selectToolPackageState`，[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3468`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L3468)); if neither hits, the package will be processed as no state.
- `condition` The evaluation context of is the capability snapshot (`:3497`), available keys:`platform.name`（`"android"`）、`platform.android/windows/linux/macos`、`android.permission_level`、`android.shizuku_available`、`ui.virtual_display`、`ui.shower_display`。
- Tool Merge Rules (`mergeToolsForState`，`:3489`）：`inheritTools=true` Inherit the basic tools first → `excludeTools` Cull → `state.tools` Override/Add.

## Minimal example

```js
/* METADATA
{
  name: hello
  display_name: { zh: "打招呼", en: "Hello" }
  description: { zh: "第一个沙盒包", en: "My first sandbox package" }
  category: "Utility"
  enabledByDefault: false
  tools: [
    {
      name: greet
      description: { zh: "向某人打招呼", en: "Greet someone" }
      parameters: [
        { name: "who", description: { zh: "名字", en: "Name" }, type: "string", required: true }
      ]
    }
  ]
}*/
const helloPkg = (function () {
    async function greet(params) {
        return "你好，" + params.who + "！";
    }
    return { greet };
})();
exports.greet = helloPkg.greet;
```

save `hello.js`, "import" or put in through the package management interface `Android/data/<应用包名>/files/packages/`（`getExternalPackagesPath`，[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2482`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2482)), after enabling it, AI can adjust `hello:greet`。

## Source

- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt`：`parseJsPackage`（:2249）、`extractMetadataFromJs`（:2466）、`validateToolFunctionExists`（:2444）、`normalizeJsPackageMetadata`（:2337）、`registerPackageTools`（:3449）、`selectToolPackageState`（:3468）、`getExternalPackagesPath`（:2482）
- `app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt`：`ToolPackage`（:301）、`PackageTool`（:340）、`PackageToolParameter`（:352）
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt`: Execute prelude (:7),`createFactory`（:307）、`findTargetFunction`(:370), entry function (:400),`complete`（:566）、`handleAsync`（:581）、`targetFunction(params)`（:1386）
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsLibraries.kt`: Sandbox global object list (:20)
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsTimeoutConfig.kt`: timeout constant
- Evidence package:`app/src/main/assets/packages/time.js`(IIFE + exports writing method),`duckduckgo.js`（`OkHttp.newClient()`、`complete()` package),`github.js`（`env` Statement + `getEnv` defense read)
