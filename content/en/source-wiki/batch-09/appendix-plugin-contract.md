# appendix-plugin-contract (Plug-in Development Contract Manual)

> Seed:`core/tools/packTool/PackageManager.kt`(Package parsing and registration),`core/tools/ToolPackage.kt`(metadata model),`core/tools/javascript/JsExecutionScriptBuilder.kt`(execution entry),`core/tools/javascript/JsLibraries.kt`(Sandbox global object),`core/tools/javascript/JsTimeoutConfig.kt`(timeout) @ `dbf71916`

> In a word: This page does not talk about "what APIs are there", but only about "what the machine guarantees" - a full-link contract of a JS sandbox package from the file to being called by the AI. The only consequence of violating the contract is: package loading fails, the tool does not appear, or an error is reported directly when calling, there is no "almost usable".

## Overview

In human words: Writing a plug-in for Operit is essentially signing three contracts with the parser, registrar, and executor. You are responsible for delivering according to the contract (file format, function signature, return agreement), and the machine is responsible for performing according to the contract (parsing, registration, calling, timeout, error reporting). This page lists the terms of each contract and the consequences of breach of contract. If you follow it, you will not be in the situation of "I can run away, but I don't recognize it".

Relationship to other pages:`appendix-js-package-dev`(JS sandbox package development interface) is "what there is" (field table, function table);**This page is "How to behave"**。`appendix-plugin-examples`(Minimum instance set) is an example to follow.

## A quick look at AI

- **Core symbol list**：`parseJsPackage`(Package parsing),`extractMetadataFromJs`(METADATA extraction),`validateToolFunctionExists`(Function existence check),`registerPackageTools`(Tool registration),`selectToolPackageState`(state selection),`findTargetFunction`(objective function search),`__operitExecuteScriptFunction`(execution entry),`complete` / `emit`(Results returned),`getEnv`(environment variable reading),`JsTimeoutConfig`(timeout).
- **main entrance**：`PackageManager.parseJsPackage(jsContent)`（[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2249`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2249)); execute `JsToolManager.executeScript` → `__operitExecuteScriptFunction(callId, params, scriptText, targetFunctionName, …)`（[`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt:400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt#L400)）。
- **Data flow in one sentence**：`.js` File → Top METADATA (Hjson) → `ToolPackage` → Tools with `包名:工具名` Register → When calling AI, the script is loaded into the CommonJS shell, and the function is found by name to `targetFunction(params)` Single object parameter call → return / `complete()` / Throwing an error determines the outcome.

## Contract 1: Package files

- **Terms**: A package is one `.js` Documents (also accepted `.ts`, pure `.hjson` metadata file). Metadata only recognizes files**top**first match `/\*\s*METADATA\s*([\s\S]*?)\*/` comment block ([`PackageManager.kt:2466-2467`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/PackageManager.kt#L2466-L2467)）。
- **Terms**:Comment block content press **Hjson** parse (`:2258`), comments, trailing commas, and unquoted keys are all legal; unknown keys are ignored (`ignoreUnknownKeys`，`:2288`）。
- **breach of contract**: METADATA block not found → treated as empty `{}`（`:2473`); The package name is missing → Parsing failed and the package will not appear.
- **Terms**: for each tool `script` Field**No need for an author to write**——The parser automatically**entire file content**Fill it in (`:2296`). One file can contain multiple tools without interfering with each other.

## Contract 2: Tool Registration

- **Terms**: Tool registration name `包名:工具名`（`:3458`), what the AI sees and calls is this name. Rename package = rename all tools.
- **Terms**：`enabledByDefault` The default is `false`（[`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:330`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L330)); if the user does not manually enable it, the tool will not enter the AI tool list.
- **Terms**：`advice: true` tools**Not registered as an executable tool**, just put its description into the prompt and give it to AI as a suggestion (`:3452`、`:3554`). If you want the AI ​​to "know but not adjust", use it; if you want the AI ​​to adjust, don't set it.
- **Terms**: Tool function existence check (`:2444`) only recognizes 5 forms:`async function 名(`、`function 名(`、`exports.名 =`、`const/let/var 名 =`. Not satisfied → only record warning log,**Not blocking**(The tool is registered but the function cannot be found and an error is reported when calling).

## Contract 3: Function lookup and calling

- **Terms**: The script is packaged into the CommonJS module shell for execution:`new Function('module','exports','require','__operit_call_runtime', prelude + source)`（[`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt:298`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt#L298)). Can be used directly in the bag `module` / `exports` / `require`，`require` parsing order `x` → `x.js` → `x.json` → `x/index.js`（[`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt:234`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt#L234)）。
- **Terms**: Objective function search order (`findTargetFunction`，`:370`）：`module.exports[工具名]` → `globalThis[工具名]`. Not found in both places → the call fails and the available function names are shown to the AI.
- **Terms**: call signature**Fixed**for `targetFunction(params)`（`:1386`）——**single object parameter**, all parameters passed by AI are in this object. There are no multiple parameters or callback parameters.

## Contract 4: Returns, Streaming and Errors

- **Terms**：`async` Function automatically await(`handleAsync`，`:581`); synchronization `return` Any JSON-serializable value is the tool result.
- **Terms**：`complete(value)` / `done(value)` Actively end and return (`:566`), it will be invalid to adjust again after adjustment. Suitable for long processes that "end early when you get the results".
- **Terms**：`emit(value)` / `delta(value)` / `log(value)` / `update(value)` / `sendIntermediateResult(value)` Is the same implementation - push the intermediate results to the caller without ending the call (`:607` before and after).
- **Terms**: The function throws an error or Promise reject → the tool call fails, and the error message (including stack) is returned to the AI.**Don't swallow exceptions**, if you swallow AI, you won’t know what happened.
- **Terms**：`console.log/info/warn/error` The log context of this call can be viewed in the package management interface.

## Contract 5: Timeout

- **Terms**: Main timeout for a single tool call **1800 seconds (30 minutes)**（`JsTimeoutConfig.MAIN_TIMEOUT_SECONDS`), the pre-timeout is triggered 5 seconds in advance. You don’t need to worry about your heartbeat for long tasks, but don’t expect calls that exceed 30 minutes to survive.

## Contract 6: env (environment variable)

- **Terms**:env in METADATA**Statement**（[`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:303`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L303)）：`{name, description, required, defaultValue}`。`required: true` When the variable of is missing,`PackageManager` in**Before activating the package**Verify and prompt the user to fill in - the key goes through this channel, do not hardcode it in the script.
- **Terms**: for reading `getEnv("变量名")`;return not set `undefined`. Empirical defense writing method ([`app/src/main/assets/packages/github.js:285`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/github.js#L285)）：`typeof getEnv === "function" ? getEnv(…) : void 0`。
- **breach of contract**：`required` The env is not filled → The package cannot be activated and the tool will not appear. It's not that you get an error when you call it, it's that you won't be allowed to use it at all.

## Contract 7: states (conditional toolset)

- **Terms**: Used for "the same package exposes different tools in different environments". Each item `{id, condition, inheritTools, excludeTools, tools}`（[`app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt:338`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt#L338)）。
- **Terms**: Evaluated sequentially when activated `condition`，**The first hit state takes effect**（`selectToolPackageState`，[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:3468`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L3468)); neither hit → the package is processed as no state (basic toolset).
- **Terms**：`condition` The evaluation context is a capability snapshot (`:3497`), available keys:`platform.name`（`"android"`）、`platform.android/windows/linux/macos`、`android.permission_level`、`android.shizuku_available`、`ui.virtual_display`、`ui.shower_display`. Writing other keys will always be false.
- **Terms**: Tool merge rules (`mergeToolsForState`，`:3489`）：`inheritTools=true` Inherit the basic tools first → `excludeTools` Cull → `state.tools` Override/Add.

## Contract 8: Sandbox global objects

- **Terms**: Before each execution, the [`app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsLibraries.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsLibraries.kt#L20) Injection, used directly by package authors without import:`OkHttp`(network),`Java`/`Kotlin`(JVM Bridge),`Android`/`Intent`/`SystemManager` etc. (Android capabilities),`Tools`(Operit built-in tool),`CryptoJS`(encryption and decryption),`Jimp`(picture),`UINode`(UI node),`pako`(compression),`_`/`dataUtils`/`Icons`(tool function).
- **Terms**: These global objects are**Runtime injection**Yes, don’t do it at the top level of the module `typeof X === "undefined"` Assumptions other than `JsLibraries.kt` shall prevail.

## Source

- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt`：`parseJsPackage`（:2249）、`extractMetadataFromJs`（:2466）、`validateToolFunctionExists`（:2444）、`normalizeJsPackageMetadata`（:2337）、`registerPackageTools`（:3449）、`selectToolPackageState`（:3468）、`mergeToolsForState`（:3489）
- `app/src/main/java/com/ai/assistance/operit/core/tools/ToolPackage.kt`：`ToolPackage`（:301）、`PackageTool`（:340）、`PackageToolParameter`（:352）
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt`：`createFactory`（:307）、`findTargetFunction`(:370), execution entry (:400),`complete`（:566）、`handleAsync`（:581）、`targetFunction(params)`（:1386）
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsLibraries.kt`: Sandbox global object list (:20)
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsTimeoutConfig.kt`：`MAIN_TIMEOUT_SECONDS`
