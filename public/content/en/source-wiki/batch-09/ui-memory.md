# ui-memory (memory and knowledge base interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/memory/`(12 Kotlin files), 12 files, \~5,150 lines in total @ `dbf71916`

> Covering the map visualization of the memory screen (self-research force-oriented layout), memory space switching, folder navigation, memory addition, deletion, modification, document block editing, edge connection between memories, search weight configuration, cloud vector index management and search simulation debugging.

## Overview

The Memory interface is Operit's "second brain" management console: all memorized facts and document fragments are stored in the form of nodes on an interactive knowledge graph. Users can search memories here, manually add, delete, and modify them, classify them by folders, and draw relationship lines (edges) between memories. They can also adjust the search scoring weight, configure the cloud vector model, and view the debugging details of the search scoring.

The memory is isolated by "memory space" (profile): the space can be switched at the top. After switching, the entire set of maps, folders, and search configurations will be changed, and the data will not interfere with each other. Document memory will be divided into multiple chunks, supporting chunk-level viewing, search, and rewriting.

## A quick look at AI

- Core symbol list: MemoryScreen, MemorySearchBar, MemoryAppBar, MemoryViewModel, MemoryUiState, MemoryViewModelFactory, GraphVisualizer, Graph, Node, Edge, FolderNavigator, FolderNode, FolderExpandedState, EditMem oryDialog, DocumentViewDialog, MemoryInfoDialog, EdgeInfoDialog, EditEdgeDialog, LinkMemoryDialog, BatchDeleteConfirmDialog, MemorySearchSettingsDialog, MemorySearchSimulationDialog, ToolTestDialog.
- Main entrance: MemoryScreen() → viewModel(key = selectedProfileId) → GraphVisualizer.
- Data flow in one sentence: MemoryRepository (ObjectBox + vector index) → MemoryViewModel.uiState (MemoryUiState) → GraphVisualizer force-directed layout rendering; user gestures and dialog box operations → ViewModel → Repository write back.

## core mechanism

### 1\. Memory space (multiple profiles)

profile list from `memorySpaceListFlow`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:138`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L138)）。

The current space id comes from `activeMemorySpaceIdFlow`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:143`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L143)）。

Each space name `getMemorySpaceFlow(profileId).first()` Loading one by one ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:147`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L147)）。

`viewModel` to `selectedProfileId` Created for key, ViewModel is rebuilt when switching memory spaces ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:158`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L158)）。

Triggered when entering the current screen `loadMemoryGraph()` with `loadFolderPaths()`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:167`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L167)）。

Called when switching spaces `setActiveMemorySpace` persistence ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:395`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L395)）。

The top bar puts the search box, settings button and space drop-down menu on the same line ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt#L49)）。

The search box occupies the remaining width and height 46.dp ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt#L75)）。

The maximum width of the space name is 100.dp. If it exceeds the width, it is omitted ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt#L127)）。

### 2\. Graph visualization and force-directed layout

`Graph` Contains only `nodes` with `edges` two lists ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L8)）。

`Node` There is id/label/color/metadata ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L10)）。

`Edge` There are Long type id, sourceId/targetId, and nullable label ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L17)）。

`Edge` The default weight is 1.0f ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L22)）。

side `isCrossFolderLink` Mark cross-folder connections ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L24)）。

`GraphVisualizer` Use Canvas to self-research and guide layout ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:212`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L212)）。

When the number of nodes exceeds 200, iterate 150 times, otherwise 300 times ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:402`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L402)）。

Incremental update takes 28/46/72 iterations according to changeScore and retains existing node positions to avoid full graph reset jitter ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:309`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L309)）。

The force calculation uses grid space partitioning to calculate the repulsive force ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:451`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L451)）。

Ideal side length 560f, repulsion strength 380000f ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:418`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L418)）。

The cross-folder edge attraction coefficient is only 0.45 and the ideal length is 1.35 times ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:541`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L541)）。

Draw a dotted line across folder edges (`dashPathEffect`）（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:1017`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L1017)）。

Clusters are divided according to the connected components BFS of solid edges, and dotted edges do not participate ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L95)）。

The node color matching is switched between dark and light sets according to the surface brightness 0.42 ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:228`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L228)）。

Node visual scaling clamp 0.15..2.2([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:181`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L181)）。

Render only draws edges with at least one end within the visible area ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:964`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L964)）。

Rendering only draws nodes within the visible area ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:1070`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L1070)）。

The selected edge is drawn with error color ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:1013`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L1013)）。

The edge width is scaled by weight ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:1004`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L1004)）。

For frame selection mode `detectDragGestures` capture drag([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:822`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L822)）。

For normal mode `detectTransformGestures` Do panning and zooming, zoom range 0.2..5 ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:897`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L897)）。

Node click hits the outer expansion 12px ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:918`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L918)）。

Use while clicking `distanceToSegment` Less than 20f Judgment ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:930`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L930)）。

### 3\. Three node interaction modes

`selectNode` Diversion according to the current mode: normal click to check memory, connection mode to add candidates, box selection mode to switch to select ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:473`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L473)）。

In connection mode, click to append the node id to `linkingNodeIds`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:478`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L478)）。

When 2 nodes are selected, the edge creation dialog box will pop up ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:522`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L522)）。

After confirmation `linkMemories` Press uuid to find the memory and create an edge, exit the connection mode ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:875`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L875)）。

Frame selection and dragging use the screen rectangle intersection to determine the hit node ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:845`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L845)）。

`deleteSelectedNodes` Execute batch deletion in the coroutine ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:734`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L734)）。

Batch deletion `deleteMemoriesByUuids`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:746`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L746)）。

Before deletion there was `BatchDeleteConfirmDialog` Second confirmation ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt:214`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt#L214)）。

Connection mode and frame selection mode are mutually exclusive. Entering one will clear the status of the other ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:827`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L827)）。

The node selected by the box is highlighted with a tertiary color ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:1199`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L1199)）。

### 4\. Folder navigation

The left folder tree is 250.dp wide and slides into the sidebar ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L141)）。

For sidebar `AnimatedVisibility` Slide left or right ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:374`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L374)）。

flat path press `/` Split into tree([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:472`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L472)）。

The "all" option corresponds to an empty path ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:228`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L228)）。

For expanded state `rememberLocal` persistence ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L126)）。

The persistence key is `folder_navigator_expanded_state`, the default expansion set is empty, that is, all are collapsed ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L125)）。

Long press the folder to pop up the right-click menu (rename/delete). The menu and dialog box are not displayed at the same time ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:330`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L330)）。

Create requires input to be non-null ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:566`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L566)）。

Renaming requires the new path to be non-empty and different from the current one ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:604`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L604)）。

`selectFolder` Set the selected path and refresh the map ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:419`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L419)）。

`refreshGraph` press `selectedFolderPath` Select full image or folder subimage ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L113)）。

For creating new folder `.folder_placeholder` memory placeholders to create ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:902`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L902)）。

New folders are automatically selected after creation ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:907`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L907)）。

### 5\. Addition, deletion, modification and review of memory

When creating a new `contentType` Default `text/plain`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt#L46)）。

When creating a new `source` Default `user_input`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt#L47)）。

`credibility` Default 0.8f,`importance` Default 0.5f ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt#L48)）。

The credibility and importance sliders range from 0f..1f ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt:139`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt#L139)）。

For labels `FlowRow` show ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt:234`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt#L234)）。

Label with `InputChip` Display, with delete button, deduplication when adding ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt:245`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt#L245)）。

`createMemory` Use the currently selected folder as folderPath([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:643`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L643)）。

`updateMemory` Keep the original content of the document node and do not update it ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:661`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L661)）。

Empty folder paths are treated as null (uncategorized) ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:686`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L686)）。

`deleteMemory` Then refresh the map and folder and clear the selection ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:705`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L705)）。

`MemoryInfoDialog` Display title, content, folder, uuid, source, importance, credibility, creation and update time ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt#L36)）。

The time format is `yyyy-MM-dd HH:mm:ss`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt#L43)）。

### 6\. Document node and block editing

When clicking on a document node: If there is a global search word, search for chunks by word, otherwise all chunks will be taken ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:498`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L498)）。

When opening the document view, prefill the global search terms into the search box within the document ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:513`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L513)）。

The height of the document dialog box occupies 0.85 of the screen ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt#L55)）。

chunked list with `chunk.id` render([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt#L108)）。

Each block is an independent input box, and the modification process `onChunkChange` postback([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt:112`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt#L112)）。

The in-document search box IME action is `ImeAction.Search`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt#L91)）。

Display all chunks when empty query ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:547`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L547)）。

When saving, only the chunks with title changes and content changes are updated ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:470`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L470)）。

Refresh the list after the block content is updated ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:613`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L613)）。

### 7\. Search and weight configuration

`searchMemories` use `searchConfig` The four types of weight adjustment `repository.searchMemories`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:148`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L148)）。

Search results via `getGraphForMemories` Convert to sub-picture display ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:167`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L167)）。

Keyword and tag weight slider range 0.0f..20.0f ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L125)）。

Vector and edge weight slider range 0.0f..2.0f ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:139`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L139)）。

The upper and lower limits of the auto-save interval slider are taken from `MemorySearchSettingsPreferences` MIN/MAX([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:155`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L155)）。

Configuration before saving `normalized()`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L100)）。

Configure persistence `Dispatchers.IO`（[`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:283`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L283)）。

reset button recovery `BALANCED` mode with four weights of 10.0/0.0/0.0/0.4 ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:369`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L369)）。

### 8\. Cloud vector and index reconstruction

Filter whitespace characters when endpoint is initialized ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L82)）。

apiKey default `PasswordVisualTransformation` Switchable plaintext ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:235`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L235)）。

Verify the endpoint when saving: If it is empty, does not start with http(s), and contains multiple URLs, an error will be reported separately. If it is illegal, the saving will be blocked ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:335`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L335)）。

Return directly during vector index reconstruction to prevent reentrancy ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:328`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L328)）。

After the reconstruction is completed, the dimension usage is refreshed and the number of completed items is prompted ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:348`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L348)）。

The progress area displays percentage, processed/total/failed and stage copy ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:308`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L308)）。

`stageText` Mapping 6 stages such as preparing ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:485`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L485)）。

### 9\. Search simulation debugging

Search simulated input box minLines=3([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt#L53)）。

`SummaryCard` Display scope count, four types of matching numbers, scoring/threshold/threshold and five weights ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt#L94)）。

`TokensCard` Show keywords and lexicalTokens ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt#L153)）。

`CandidatesCard` Take only the top 30 candidates ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt:192`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt#L192)）。

Candidate button `passedThreshold` Mark PASS or DROP ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt:214`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt#L214)）。

`runSearchSimulation` Execute search simulation in coroutine ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:218`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L218)）。

Search for analog tunes `searchMemoriesDebug` and limit the current folder ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:233`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L233)）。

Tool test results are formatted with Gson pretty printing ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:591`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L591)）。

### 10\. File import

The file selector limits four MIME types: text/\*, pdf, doc, and docx ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:305`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L305)）。

Text file directly reads text import ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L206)）。

Non-text files are first copied to the cacheDir temporary file, and then `read_file_full` Import after tool parsing ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:229`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L229)）。

Temporary files are deleted in finally ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:251`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L251)）。

`importDocument` Import to the currently selected folder and refresh the map and folder ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:623`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L623)）。

## key symbols

| symbol | Responsibilities | Quote |
|---|---|---|
| `MemoryScreen` | Memory screen root combination: multi-space, file import, FAB, dialog layer | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:135`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L135) |
| `MemoryViewModel` | Memory screen business logic: map loading, search, addition, deletion, modification, folder, index reconstruction | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L96) |
| `MemoryUiState` | Data class that carries all interface states | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L33) |
| `GraphVisualizer` | Canvas self-developed force-oriented graph rendering and gestures | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt:212`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt#L212) |
| `Graph` | Graph: only contains two lists: nodes and edges | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L5) |
| `Node` | Graph node: id/label/color/metadata | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L10) |
| `Edge` | Graph edge: Long id, start and end nodes, empty label, weight | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt#L17) |
| `FolderNavigator` | Left folder tree sidebar | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt:104`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt#L104) |
| `MemoryAppBar` | Top search box + settings + space drop-down | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt#L49) |
| `EditMemoryDialog` | New/Edit Memory Dialog | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt#L26) |
| `DocumentViewDialog` | Document viewing and editing dialog box | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt#L38) |
| `MemorySearchSettingsDialog` | Search weights/cloud vectors/index rebuild settings | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt#L54) |
| `MemorySearchSimulationDialog` | Search scoring simulation debugging | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt#L28) |
| `LinkMemoryDialog` | Two-node edge creation dialog box | [`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt:170`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt#L170) |

## call chain

1. Open the memory screen: input = enter the memory screen → process =`LaunchedEffect` Trigger entry loading → output = map and folder rendering completed ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt:167`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt#L167)）。

2. Search memory: input = search box query → process =`searchMemories` Adjust warehouse search with four types of weights → Output = Rotor graph only displays hit nodes ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:148`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L148)）。

3. Create a new memory: input = FAB → fill in the dialog box → process =`createMemory`, folderPath takes the currently selected folder → output = refresh the map and folder list ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:643`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L643)）。

4. Create an edge between two memories: Input = Connection mode, click 2 nodes → Fill in the dialog box with type/weight → Process =`linkMemories` Press uuid to check the memory and then create an edge → output = exit the connection mode, and the map will refresh with a new edge ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:875`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L875)）。

5. Import documents: Input = file selector selection → Processing = direct text reading / tool analysis → `importDocument` Cut into pieces to create document nodes → Output = Add new document nodes to the graph ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:623`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L623)）。

6. Rebuild vector index: input = set page point reconstruction → processing = run vector index reconstruction, progress callback update UI → output = refresh dimension usage and prompt the number of completed items ([`app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt:346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt#L346)）。

## Source

- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryScreen.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/MemoryAppBar.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/FolderNavigator.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/GraphVisualizer.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/graph/model/GraphModels.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/DocumentViewDialog.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/EditMemoryDialog.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemoryDialogs.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSettingsDialog.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/MemorySearchSimulationDialog.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/screens/dialogs/ToolTestDialog.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/memory/viewmodel/MemoryViewModel.kt`
