## Overview

Chat message body rendering layer: Responsible for distributing and rendering the custom XML tags output by the model (thinking process, tool call, search card, status, HTML card, etc.) into the Compose interface, with attachment preview pop-up window and Token description pop-up window.

## A quick look at AI

- Core symbols:`CustomXmlRenderer`(Total Distributor, implemented `XmlContentRenderer`）、`ThinkToolsXmlNodeGrouper`(Streaming think+tool grouping and folding),`CompactToolDisplay` / `DetailedToolDisplay`(Tool call in two forms: compact/detailed),`FileDiffDisplay`(file differences),`ParamVisualizer`(parameter visualization),`ContentDetailDialog`(General details pop-up window),`StatusCardHtmlDocument`(HTML card font packaging solution),`AttachmentViewerDialog`(Attachment preview),`TokenInfoDialog`(Token description).
- Main entrance:`CustomXmlRenderer.RenderXmlContent(content, xmlStream)`, internal `RenderXmlContentInternal` Distributed to each tag name `render*` private function;`ThinkToolsXmlNodeGrouper.group()` Merge consecutive think/tool blocks into collapsible groups on the markdown layer.
- Data flows in one sentence: XML text → (extractTagName / closure judgment / plug-in registry priority) → distributed to respective rendering functions by tag → Compose card/pop-up window/grouping.

## core mechanism

### 1\. Central label distributor (CustomXmlRenderer, line 1780)

`CustomXmlRenderer` Registers 12 built-in tags (think, thinking, search, tool, status, tool\_result, html, mood, font, details, detail, meta) when constructed, and accepts a `fallback = DefaultXmlRenderer()` Get the bottom of it.`RenderXmlContent` The process: trim → `extractTagName` Extract root tag → `shouldHideHiddenMeta` Filter out the model internal inference signature class meta (such as `provider=gemini:thought_signature`）→ `RenderXmlContentInternal`。

There are three rules when it comes to distribution:

- **Plug-ins first**:Ask first `XmlRenderPluginRegistry.RenderIfMatched`(e.g. deepsearch’s `<plan>` tag), the plug-in will render directly when it hits.
- **Unclosed protection**: For built-in tags other than tool/think/thinking/search, if they are not closed, they will be returned directly without display (waiting for flow completion); if unknown tags are not closed, they will be returned to fallback.
- **Distribute after closing**: Enter by tag name `renderThinkContent`、`renderToolRequest`、`renderToolResult`、`renderStatus`、`renderHtmlContent` Wait for a dozen private rendering functions.

For accessibility, each label has a read-aloud description (such as tool → `R.string.tool_call_block`), only the think/thinking series uses undescribed boxes to avoid interrupting screen reading.

### 2\. Thinking process rendering: flow perception and automatic folding

`renderThinkContent` It is the thinnest function on the entire page (about 300 lines):

- **Progress judgment**：`xmlStream != null && !isXmlFullyClosed`. The ongoing title does a 1400ms linear infinite streamer animation (displacement -140f → 220f).
- **Expand strategy**:Initial `initialThinkingExpanded` and Completed → Expand; In Progress → Follow User Preferences (`rememberLocal("expand_thinking_process_default")`); always automatically folds after completion (`skipCollapseAnimationOnce` Skip the folding animation once to avoid visual jumps).
- **Bottom scrolling**: The automatic bottom threshold is 80px. The user will stop tracking after manually scrolling away from the bottom.
- **streaming markdown**：`createThinkMarkdownCharStream` Filter out verbatim with tail buffer `</think>` Wait for the tail label and then hand it over `StreamMarkdownRenderer`(Text transparency 0.6).
- The default maximum height of the text is 300.dp. Click to switch to full height.

### 3\. Tool Calling: Compact and Detailed Dual Forms

`renderToolRequest` Use regular `name="([^"]+)"` Extract tool name, the form is determined by two rules:

- File operation tools (apply\_file/create\_file/edit\_file): closed → `CompactToolDisplay`(Single-line summary, first 120 words of first argument); unclosed → `DetailedToolDisplay`(Line-by-line code + line number for easy viewing of streaming parameters).
- Other tools: streaming with parameter token estimates over 50 → verbose, otherwise compact. token is estimated to be used `XmlInnerTokenCounter` + `IncrementalTokenEstimator`(Chinese 1.5, other characters 0.25).

`renderToolResult` Extract using the three rules of name/status/content. Status defaults to "success"; if the tool name is empty, it will be displayed. `R.string.unknown_tool`. The file tool is successful and the result contains `<file-diff` When parsing out the path/details/CDATA intersection `FileDiffDisplay`; Otherwise go `ToolResultDisplay`(On failure, start from `<error>` Extract error information).

### 4\. Think+Tool group folding (ThinkToolsXmlNodeGrouper)

Streaming messages generate a lot of think/tool/search blocks,`ThinkToolsXmlNodeGrouper` realize `MarkdownNodeGrouper` Combine them:

- Continuous think+tool/tool\_result/search → `think-tools-$i` Grouping; pure tool sequence → `tools-only-$i`;Pure search → `search-only-$i`. Allow pure white space between text nodes,`meta` Can be ignored.
- Whether to participate in the group press `ToolCollapseMode`：`ALL`/`FULL` Receive all; other modes only have search in their name or belong to the 10 read-only whitelists (read\_file, list\_files, grep\_code, etc.).
- Folding threshold:`FULL` constant folding;`ALL`/`READ_ONLY` Requires toolCount≥2 and xml related nodes≥2.
- Automatic expansion only occurs if the stream is still output (`hasLiveXmlStream`) and there are no non-compliant nodes at the end; it will be closed by default after the flow ends or the user cancels; after the user manually switches `userOverride` Take over.

### 5\. HTML card and offline font solution

`renderHtmlContent` put `<html>` The content is assembled into a complete document and rendered using WebView:`StatusCardHtmlDocument` Solved a specific incident (issue #930) - before pulling a 5.36MB variable font from fonts.googleapis.com, the icon name was drawn according to the original text when the network was weak and offline for 10-40 seconds; now the 456KB static woff2 is packaged with the APK, inline with data: URI, and the base64 cache is only read once per process. The document has built-in status-card and other 5 category name styles and `<metric>`、`<badge>`、`<progress>` Three inline components (progress 0-100 clamped, 80+ green/50+ blue/30+ orange/red).

### 6\. Pure Canvas summary lines and decorations

`XmlCanvasBlockComponents`(Line 316) with `XmlCanvasSummaryComponents`(470 lines) All hand-drawn: fold header (arrow rotated 90°, optional streamer), indent guides (default 10.dp fade vertical), font block (6.dp rounded base, alpha 0.18), capsule label; tool summary row (icon 16dp, title width 80-120.dp clamped, single line 160 characters truncated), results row (24.dp Indent, corner arrow, Check/Close status, copy button), status card (8.dp rounded corners, 1.dp border), warning line (2.dp red vertical bar).`font` Label renderer (size 1-7 → 10-24.sp, face supports monospace/serif/sans-serif/cursive) and `details` Collapse tag (`<summary>` as title,`open` Properties are expanded by default) all reuse these pieces.

### 7\. Attachment preview and token description

`AttachmentViewerDialog` Routing according to mimeType: image reading limit is 20MB and downsampling decoding;`media_pool:` prefix sutra `MediaPoolManager` Get data (20MB upper limit, write `cacheDir/media_pool_preview`); use the attached content first for text, and do not read files exceeding 512KB; use the ExoPlayer package for audio and video `StyledPlayerView` player (`autoPlay=false`); when there are local files `FileProvider` When calling an external application to open, a toast pops up if it fails.`TokenInfoDialog` It is a simple confirmation pop-up window, and the copy text is `token_info_*` Strings, return keys and external clicks can all be turned off.

## Key symbols (original English name)

- `CustomXmlRenderer`: Message body XML total distributor (part/CustomXmlRenderer.kt)
- `ThinkToolsXmlNodeGrouper`: Streaming think/tool group folder (part/ThinkToolsXmlNodeGrouper.kt)
- `CompactToolDisplay` / `DetailedToolDisplay`: Tool call compact/detailed card (part/ToolDisplayComponents.kt)
- `FileDiffDisplay` / `FileDiff`: File difference display (part/FileDiffDisplay.kt)
- `ToolResultDisplay` / `ToolResultDetailDialog`: Tool result display (part/ToolResultDisplay.kt)
- `ParamVisualizer` / `ParamItem`: Tool parameter visualization (part/ParamVisualizer.kt)
- `ContentDetailDialog` / `DiffContentLazyColumn`: General details pop-up window and diff line rendering (part/DialogComponents.kt)
- `FontTagRenderer`：`<font>` Tag rendering (part/FontTagRenderer.kt)
- `DetailsTagRenderer`：`<details>` Folded rendering (part/DetailsTagRenderer.kt)
- `StatusCardHtmlDocument`: HTML card document assembly and offline font (part/StatusCardHtmlDocument.kt)
- `CanvasToolSummaryRow` / `CanvasToolResultRow` / `CanvasStatusCard` / `CanvasWarningStatusRow`: Canvas summary components (part/XmlCanvasSummaryComponents.kt)
- `CanvasExpandableHeaderRow` / `CanvasIndentedGuide` / `CanvasFontTextBlock` / `CanvasPillLabel`：Canvas decoration parts (part/XmlCanvasBlockComponents.kt)
- `AttachmentViewerDialog` / `ChatAttachment`: Attachment preview pop-up window (attachments/AttachmentViewerDialog.kt)
- `AudioAttachmentPlayer` / `VideoAttachmentPlayer`: Audio and video attachment player (attachments/)
- `TokenInfoDialog`：Token description pop-up window (config/TokenInfoDialog.kt)

## Input → Process → Output call chain

1. **input**:Chat message text (incomplete XML fragment when streaming) comes in `CustomXmlRenderer.RenderXmlContent(content, xmlStream)`, or markdown layer call `ThinkToolsXmlNodeGrouper.group(nodes)`。
2. **Process**：
   - The grouper first merges consecutive think/tool/search nodes into `think-tools-$i` Grouping determines the folding state (expand in flow, collapse after flow, user manual override).
   - Distributor block by block `extractTagName` → Plug-in registry → Unclosed protection → Distributed by tags; the think block is used for streaming markdown tail tag filtering, the tool block is estimated to be compact/detailed based on the closed state and token, the search block is structured and then processed into cards or folded markdown, the html block is used to assemble documents into WebView, and the status block is matched with copywriting by type.
3. **output**: Compose card (folded header/summary line/result line/status card/HTML WebView), details pop-up window (parameter visualization/diff line/code line number), attachment preview (image/audio/video/text), Token description pop-up window.

## Source

- Source code:`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/part/`(12 files, about 4911 lines),`attachments/`(3 files),`config/TokenInfoDialog.kt`
- 100% full text reading of 16 torrent files (5282 lines in total), commit `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`
- For a list of facts see `ui-chat-parts.facts.json`, see the code walkthrough `ui-chat-parts.quality.json`
