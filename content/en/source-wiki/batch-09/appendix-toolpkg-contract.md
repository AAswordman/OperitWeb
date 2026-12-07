# appendix-toolpkg-contract (ToolPkg container contract)

> Seed:`core/tools/packTool/ToolPkgParser.kt`(container resolution),`core/tools/packTool/ToolPkgApiVersion.kt`(version model),`core/tools/javascript/JsToolPkgApiRuntime.kt`(when version access control is running),`core/tools/javascript/JsToolPkgRegistration.kt`(Registration entrance)@ `dbf71916`

> In a word: ToolPkg is for installing plug-ins.**container format**（`.toolpkg` = ZIP + `manifest.json/hjson` + `registerToolPkg()` Main entrance), the old JS sandbox package is installed as a subpackage inside. This page only covers the contract of the container: what the resolver guarantees and what happens if it is violated.

## Overview

Human words: If the JS sandbox package is a "one-page contract", ToolPkg is a "folder with attachments": a ZIP containing the manifest, main entry script, sub-packages, resource files, and even WASM modules. After the host gets the ZIP, it inspects the goods in a fixed order - the list cannot be found, the ID is empty, the entry is missing, the API version is incompatible, and the entire package will be rejected if any step is taken.

Relationship to other pages:`appendix-plugin-contract`(Plug-in Development Contract Manual) talks about**Old-school single-file JS bundle**contract;**This page talks about the new container format**contract. When both are satisfied, a ToolPkg can be loaded.

## A quick look at AI

- **Core symbol list**：`parseToolPkgFromIndexedEntries`(container resolution),`ToolPkgManifest`(list model),`ToolPkgApiVersion`(version model),`requireSupported`(version access),`buildToolPkgApiRuntimeScript`(when version access control is running),`registerToolPkg*`(Registration portal family).
- **main entrance**：`ToolPkgParser.parseToolPkgFromIndexedEntries(…)`（[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:402`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt#L402)）。
- **Data flow in one sentence**：`.toolpkg`(ZIP) → Find `manifest.hjson/json` → parse `ToolPkgManifest` → Verification `api_version` Admission → Verification `toolpkg_id` / `main` → Load sub-package (normal JS package parsing) → Execute the main entry `registerToolPkg()` Register Hook / UI / Menu.

## Contract 1: manifest discovery

- **Terms**:The parser looks in the ZIP entry `manifest.hjson` or `manifest.json`(Case insensitive,[`ToolPkgParser.kt:1764-1768`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/ToolPkgParser.kt#L1764-L1768)), not found → throw directly `IllegalArgumentException("manifest.hjson or manifest.json not found")`（`:413`), the entire package is rejected.
- **Terms**: Manifest content is parsed as Hjson/JSON `ToolPkgManifest`（`:1771`), the field uses snake\_case(`toolpkg_id`、`api_version`、`enabled_by_default`…，`:202-218`）。

## Contract 2: Required fields

- **Terms**：`toolpkg_id` It must not be empty after removing the blanks, otherwise it will be thrown `"manifest.toolpkg_id is required"`（`:422-423`). It is the stable identity of the container package, and is also the key for dependencies, hook context, and resource resolution - changing the ID is equivalent to changing the package.
- **Terms**：`main` Must not be empty and the entry pointed to must exist in the ZIP, otherwise throw `"manifest.main is required"` / `"Cannot find manifest.main entry"`（`:424-428`). The main entry script must be exported `registerToolPkg()`。
- **Terms**：`api_version` The default is `LEGACY_API_VERSION`（`:205`）；`schema_version` The default is `1`（`:202`) - It is only the manifest data format identifier, not equal to the API version.
- **Terms**：`enabled_by_default` The default is **`true`**（`:213`) - Note and old JS package `enabledByDefault` Default `false` Instead, don't mix it up.

## Contract 3: api\_version version access

- **Terms**：`api_version` must be strict `major.minor.patch` format(`ToolPkgApiVersion.kt`：`^(\d+)\.(\d+)\.(\d+)$`), the format is incorrect → an error will be thrown during parsing.
- **Terms**：`ToolPkgApiCompatibility.requireSupported(manifest.apiVersion)`（[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt:418`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt#L418)) - API versions not supported by the host will be directly rejected. The version gate is**while loading**, not when calling.

## Contract 4: subpackages

- **Terms**：`subpackages[]` Each item `{id, entry}`（`:221-224`），`entry` subpackage script pointed to**Must be parsable to normal JS toolkit**(Go old fashioned `parseJsPackage` process).
- **Terms**: A single sub-package is invalid → record the package loading error and**skip**;But if the manifest declares a sub-package**None loaded successfully** → Container package parsing failed. ——"The entire army is wiped out" is considered a failure, and individual laggards only remember it wrongly.

## Contract 5: Main Entrance Registration

- **Terms**: After the main entry script is executed, the host calls its exported `registerToolPkg()` Collect Registration Statement (`JsToolPkgRegistration.kt`). Registerable: UI module (`registerToolPkgToolboxUiModule`), UI routing (`registerToolPkgUiRoute`), navigation portal, desktop widgets, chat message menu items (`registerToolPkgChatMessageMenuItem`) etc.
- **Terms**：**Do not start resident logic in registered functions**——The registration phase only collects declarations, and Hook callbacks are executed in subsequent events. This is the same military rule as Pi's extension contract (no permanent resources are allowed in the factory).

## Contract 6: API version gate control (runtime)

- **Terms**：`JsToolPkgApiRuntime` Wrap the API into versioned methods:`method().since("1.0.1", impl).build("ToolPkg.xxx")`（`JsToolPkgApiRuntime.kt` of `buildToolPkgApiRuntimeScript`). Press current when calling `manifest.api_version` Choose to satisfy `since <= current` The latest implementation of (`selectVariant`）。
- **Terms**: The current version is lower than the method introduction version → throw an error `"xxx requires ToolPkg API 1.0.1, but manifest.api_version is …"`（`unsupported`）。——**If you want to use the new API, first change the manifest `api_version` lift up**, otherwise it will explode after adjustment.
- **Terms**：`@since` Annotations, type existence, and runtime access are three different things; they can only be `JsToolPkgApiRuntime` Only explicitly wrapped members will be version checked when called.

## Source

- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgParser.kt`：`ToolPkgManifest` Model(:202-218),`parseToolPkgFromIndexedEntries`(:402), manifest missing error (:413),`requireSupported`（:418）、`toolpkg_id`/`main` Required (:422-428), manifest file name matching (:1764-1771)
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/ToolPkgApiVersion.kt`: strict `major.minor.patch` parse
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsToolPkgApiRuntime.kt`：`buildToolPkgApiRuntimeScript`（`method()`/`since()`/`build()`、`selectVariant`、`unsupported`）
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsToolPkgRegistration.kt`：`registerToolPkg*` Register entrance family
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt`: Connection between containers and old-fashioned package parsing (:2062)
