# Desktop widgets and document providers (widget-provider)

**Overview**: This page talks about Operit's two "exits" at the system level. The first is desktop widgets: users put Operit on the mobile phone desktop. One type is "toolkit widget" - displays the interface that comes with a certain tool package (ToolPkg), click to jump back to the corresponding page in the app; the other type is "voice assistant widget" - click on the desktop to directly enter a full-screen voice conversation. The second is the Documents Provider: it packages the three pieces of data within Operit (memory library, application private data directory, and workspace working directory) into "documents" that can be opened by the Android system's file browser. Users can browse, create, rename, and delete these data in the system file app, and changes will be written back to the database in real time.

## A quick look at AI

- **core symbols**：`ToolPkgDesktopGlanceWidget`、`ToolPkgDesktopWidgetHost`、`ToolPkgDesktopWidgetConfigActivity`、`ToolPkgDesktopWidgetDslRenderer`（`loadToolPkgDesktopWidgetRenderData` / `RenderToolPkgDesktopWidgetDsl`）、`VoiceAssistantGlanceWidget`、`MemoryDocumentsProvider`、`OperitDataDocumentsProvider`、`WorkspaceDocumentsProvider`。
- **main entrance**: The desktop widget rendering entry is `ToolPkgDesktopGlanceWidget.provideGlance`;The document access entrance is provided by three Providers `queryRoots` / `queryChildDocuments` / `openDocument`。
- **Data flow in one sentence**: Click to select on the desktop → The widget configuration page saves "which toolkit interface is selected" into SharedPreferences → Read the configuration when the system requests refresh, and render the interface using the JS DSL script of the toolkit; Browse/read-write requests from the system file app → DocumentsProvider translates the document ID into "memory space/folder/memory entry" or "real file path" → directly reads and writes the database or disk.

## core mechanism

### 1\. Toolkit desktop widget (Glance implementation)

Desktop widgets are implemented based on Jetpack Glance (Compose for Widgets), and the mounting point is `ToolPkgDesktopWidgetReceiver`（`GlanceAppWidgetReceiver` subclass), the actual rendering logic is in `ToolPkgDesktopGlanceWidget.provideGlance`。

**"Only one toolkit interface can be bound to a desktop location"**：`ToolPkgDesktopWidgetHost` Use SharedPreferences(filename `toolpkg_desktop_widget_host`) press `appWidgetId` Store 11 keys - selection keys (`容器包名:小组件ID`), jump routing, rendering routing, container package name, title/subtitle/description/icon/sort. When a user adds a widget,`android:configure` pointed `ToolPkgDesktopWidgetConfigActivity` A pop-up will appear for the user to select a toolkit interface; after selecting `saveSelection` sync `commit()` Place the offer, then `RESULT_OK` end.`onStop` Wait for 300ms (wait for the desktop to build the widget instance) and then `refreshAll` Trigger first render.

When rendering `provideGlance` Do three things: ① `GlanceAppWidgetManager.getAppWidgetId` Get the system widget ID; ② `resolveSelection` Read out the interface originally selected by the user (if the tool package has been uninstalled, return to the snapshot information saved originally); ③ `loadToolPkgDesktopWidgetRenderData` Really render.

**Rendering = Run the JS interface script of the toolkit**：`loadToolPkgDesktopWidgetRenderData` Press "container package name + renderRouteId" to find the UI route of the toolkit, take out its Compose DSL script, and use `PackageManager.acquireToolPkgExecutionEngine` Get a JS engine (the execution context key contains appWidgetId, container package name, and module ID to ensure isolation), first execute the script to get the initial interface tree, and then look at the root node of the interface tree. `onLoad` Properties - execute again if available `onLoad` Action takes the final interface tree. The engine is used up `finally` release.

`RenderToolPkgDesktopWidgetDsl` Translate the DSL node tree into Glance components:`column/row/box/text` Wait for the regular layout to be mapped one by one; the buttons are uniformly rendered with white text on a blue background; the progress bar cannot be drawn in the widget.`linearprogressindicator` was reduced to a percentage text like "87%",`circularprogressindicator` Display the "Loading" text directly; for unknown node types, flatten its child nodes into one column. Regardless of whether clicks are configured in the DSL, the entire widget is clickable by default - click the selected `routeId` start `MainActivity` Jump to the corresponding page; click on a widget that has not yet been configured to open the configuration page.

When the widget is deleted from the desktop,`ToolPkgDesktopWidgetReceiver.onDeleted` The configuration of the appWidgetId will be cleared and no garbage will be left.

Two details: in the widget description file `updatePeriodMillis="0"`, that is, it does not rely on the system to refresh regularly, but only when configuration changes or `refreshAll` refresh; both widgets only declare `home_screen` classification.

### 2\. Voice assistant widget

`VoiceAssistantGlanceWidget` It is a minimalist quick entrance: blue translucent bottom (during the day `#CC2196F3`, night `#CC1976D2`, 70% opaque), microphone icon + word "Operit". Click without passing `MainActivity`, directly `startForegroundService` start `FloatingChatService`, and bring `INITIAL_MODE=FULLSCREEN` and a sign to automatically enter voice chat. The mounted Receiver is `VoiceAssistantWidgetReceiver`。

### 3\. Three DocumentsProvider (system file access)

All three Providers are in the Manifest `exported="true"`, authority respectively are `${applicationId}.documents.memory`、`${applicationId}.documents.data`、`${applicationId}.documents.workspace`, both are needed `MANAGE_DOCUMENTS` Permissions can be called by system file apps.

**MemoryDocumentsProvider(memory → virtual file tree)**: The most complex one. It maps "memory space (Profile) → folder → memory entry" into a four-level document tree:

- root (`root`) → each memory space (`profile:<空间ID>`）
- Memory space → top-level folder + direct memory entry
- folder (`dir:<空间ID>:<Base64路径>`) → subfolder + memory entry for the folder
- memory entry (`mem:<空间ID>:<uuid>`)→ with `标题.json` single file displayed

There are two ways to write document ID: direct ID (the prefix format above) and "synthetic tree ID" (a path spelled out step by step with the display name, such as `root/我的空间/工作/会议纪要.json`), the latter depends on `parseSyntheticTreeDocumentId` It is parsed step by step by display name to facilitate access by external applications by path.

read file (`openDocument` Read mode): Serialize the memory entry into JSON with 13 fields (uuid, title, text, type, source, credibility, importance, folder path, whether it is a document node, creation time/update time, etc.), write it into a temporary file in the cache directory, open it in read-only mode, and delete the temporary file when it is closed.

Write file (write mode): Also first give a temporary file of the current JSON; after the user (external editor) completes the modification and closes it, the background single-thread pool parses the written content and calls it `repo.updateMemory`. When writing back, only update the title/text/type/source/credibility/importance,**Folder path never changes**(To prevent external editors from easily moving the entries); if it is a document-type memory node and the written back is not legal JSON, it will be ignored directly; if an ordinary memory node writes back non-JSON text, it will be stored as plain text.

Additions, deletions and modifications:`createDocument` Create a folder under a space or folder (call `repo.createFolder`) or create a new empty memory (source marked as `documents_provider`）；`deleteDocument` Delete memory entries, or delete entire folder subtrees in batches by uuid;`renameDocument` Change memory title, change folder name (including conflict check), change memory space name;`moveDocument` Move memory (change folderPath) or move folder (change path prefix),**Cross-space movement prohibited**, it is forbidden to move the folder into itself.

**OperitDataDocumentsProvider (application private data directory)**: put `applicationInfo.dataDir`(App private data root directory) is completely exposed, and the document ID is the relative path (the root is `/`). It is the most heavily protected of the three: all paths pass `ensureInsideDataRoot` Do canonical path verification, throw out of bounds directly `SecurityException`；`moveDocument` It also verifies that "the source parent directory does contain the source document". It is worth noting that it runs on a standalone `:repair` In the process (Manifest statement), recursive deletion is used to delete directories. The display name of the root directory uses the package name.

**WorkspaceDocumentsProvider (workspace working directory)**: put `filesDir/workspace` Exposed (automatically created if it does not exist). Document IDs are also relative paths. Its protection is looser than the one above:`getFileForDocId` Just a simple splicing path,`isChildDocument` use `startsWith` Do prefix judgment - these two places are high-risk items for code walkthrough on this page.

## key symbols

| symbol | Description |
|---|---|
| `ToolPkgDesktopGlanceWidget` | Glance implementation of toolkit widgets,`provideGlance` Is the rendering entrance |
| `ToolPkgDesktopWidgetHost` | Access and refresh of widget configuration (SharedPreferences), singleton object |
| `ToolPkgDesktopWidgetHost.WidgetSelection` | Snapshot of a selection: Select key + `ToolPkgDesktopWidget` |
| `ToolPkgDesktopWidgetConfigActivity` | The interface selection page that pops up when adding a widget |
| `loadToolPkgDesktopWidgetRenderData` | Use the JS engine to execute the toolkit DSL script to obtain the rendering tree |
| `RenderToolPkgDesktopWidgetDsl` | Composable that translates a DSL node tree into a Glance component |
| `ToolPkgDesktopWidgetRenderData` | Rendering result:`renderRouteId` / `renderResult` / `errorMessage` |
| `VoiceAssistantGlanceWidget` | Voice assistant shortcut widget, one click to enter full-screen voice |
| `VoiceAssistantWidgetReceiver` / `ToolPkgDesktopWidgetReceiver` | System mounting of two widgets Receiver |
| `MemoryDocumentsProvider` | DocumentsProvider of the memory library: Space → Folder → Virtual file tree of memory entries |
| `MemoryDocumentsProvider.DocRef` | Sealed class for document ID:`Root` / `Profile` / `Directory` / `Memory` |
| `OperitDataDocumentsProvider` | DocumentsProvider using private data directory, with path out-of-bounds protection |
| `WorkspaceDocumentsProvider` | `filesDir/workspace` DocumentsProvider |

## Input → Process → Output call chain

**Link 1: User adds toolkit widget on desktop**

1. Input: The user selects the Operit toolkit widget in "Add Widget" on the desktop, and the system presses `toolpkg_desktop_widget_info.xml` of `android:configure` start `ToolPkgDesktopWidgetConfigActivity`, included in the Intent `EXTRA_APPWIDGET_ID`。
2. Processing: The configuration page is adjusted in the IO thread `ToolPkgDesktopWidgetHost.listAvailableWidgets` Widget interface that lists all toolkit declarations; the user clicks on a card → `saveSelection` Put 10 fields `commit()` Write to SharedPreferences → `setResult(RESULT_OK)` end → `onStop` Delay 300ms `refreshAll`。
3. Output:`ToolPkgDesktopGlanceWidget().updateAll` Trigger system callback `provideGlance`, the widget displays the rendering results of the selected interface.

**Link 2: Render the widget once**

1. Input: System request refresh,`provideGlance(context, id)` is called.
2. Processing:`GlanceAppWidgetManager.getAppWidgetId` Convert system ID → `resolveSelection` Read configuration → `loadToolPkgDesktopWidgetRenderData` Find the UI route by "container package name + renderRouteId" → Get the DSL script → `acquireToolPkgExecutionEngine` Get the JS engine → Execute the script to get the initial tree → Yes `onLoad` Just execute it again to get the final tree → `finally` Release the engine.
3. Output:`provideContent { ToolPkgDesktopWidgetContent(...) }`, just go if there is a rendering tree `RenderToolPkgDesktopWidgetDsl` Draw the DSL interface, otherwise the title/subtitle/error message will be displayed; the entire widget can be clicked, click and press `routeId` open `MainActivity` corresponding page.

**Link 3: Open a memory in the external file app**

1. Input: System file App call `openDocument("mem:<空间ID>:<uuid>", "r")`。
2. Processing:`parseDocumentId` parse out `DocRef.Memory` → `getRepository` Got the space `MemoryRepository` → `findMemoryByUuid` Check entry → `buildMemoryJson` Serialize to 13 field JSON → write cache temporary file.
3. Output: Returns read-only `ParcelFileDescriptor`; Callback to delete temporary files when closing.

**Link 4: External editor completes changing the memory content**

1. Input: The external editor opens the memorized JSON in write mode and closes the file after making changes.
2. Processing:`openDocument` The shutdown callback throws the task into `writeBackExecutor` Single thread pool → Read back temporary file text → `applyWrittenContentToMemory` Parse JSON fields (document nodes only accept legal JSON, non-JSON writes are ignored; ordinary nodes that are not JSON are stored as plain text) → `repo.updateMemory`，`newFolderPath` Fixed transmission path.
3. Output: Memory entries in the database are updated; temporary files are deleted.

**Link 5: Cross-border protection of OperitData directory**

1. Input: Any document operation is passed in `documentId`(such as `"/../shared_prefs"`）。
2. Processing:`getFileForDocId` → `ensureInsideDataRoot` Perform "equality or starting with parent path + delimiter" verification on canonical paths.
3. Output: Throw out of bounds directly `SecurityException`, the request was denied.

## Source

- `app/src/main/java/com/ai/assistance/operit/widget/`(7 kt, 1164 lines total):`ToolPkgDesktopGlanceWidget.kt`（176）、`ToolPkgDesktopWidgetConfigActivity.kt`（230）、`ToolPkgDesktopWidgetDslRenderer.kt`（423）、`ToolPkgDesktopWidgetHost.kt`（177）、`ToolPkgDesktopWidgetReceiver.kt`（20）、`VoiceAssistantGlanceWidget.kt`（122）、`VoiceAssistantWidgetReceiver.kt`（16）
- `app/src/main/java/com/ai/assistance/operit/provider/`(3 kt, 1813 lines total):`MemoryDocumentsProvider.kt`（1199）、`OperitDataDocumentsProvider.kt`（320）、`WorkspaceDocumentsProvider.kt`（294）
- `app/src/main/AndroidManifest.xml`: Three Provider declarations (authority/exported/MANAGE\_DOCUMENTS,`OperitDataDocumentsProvider` running on `:repair` Process), two widgets Receiver and configuration Activity statement
- `app/src/main/res/xml/toolpkg_desktop_widget_info.xml`、`voice_assistant_widget_info.xml`: Widget size/refresh/category/configuration page declaration
