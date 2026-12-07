# ui-common-markdown (Markdown and rich text rendering)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/`(14 Kotlin files) + `app/src/main/java/com/ai/assistance/operit/ui/common/displays/`(10 Kotlin files), 24 files in total, about 10,947 lines @ `dbf71916`

## Overview

This is the "typography factory" for chat messages: the raw Markdown text of the AI ​​reply is turned into styled, interactive rich text here. The reason for self-research instead of using a ready-made Markdown library is the superposition of three hard requirements:

1. **Streaming output**: The text should come out piece by piece like a typewriter, and you cannot wait for the entire article to be collected before typesetting;
2. **Rich block native rendering**: Code blocks, tables, formulas, mermaid diagrams, audio and video must be interactive (copy, slide horizontally, zoom, full-screen preview);
3. **XML chunks are extensible**: The XML block returned by the tool call must be able to hang a plug-in renderer or even run the Compose DSL applet.

For this purpose, a set of "streaming slicing → stable nodes → grouping → Canvas/Compose hybrid rendering" pipeline is built: plain text paragraphs use self-developed Canvas rendering (for typewriter effect and scrolling performance), complex blocks such as code blocks/tables/formulas/media use Compose components, and LaTeX formulas use dual LRU caches. In the same directory `displays/` There are also three sets of floating windows: PhoneAgent automation progress card, UI operation visual feedback, virtual screen small window, as well as FPS counter, rainbow border and other small items.

## A quick look at AI

List of core symbols (one per line `符号 — 一句话职责`）：

- `StreamMarkdownRenderer` — Streaming/static dual-entry renderer, 200ms slicing, rollback and redrawing
- `CanvasMarkdownNodeRenderer` — Canvas node distribution and drawing core, distributed according to MarkdownProcessorType
- `UnifiedCanvasRenderer` — Canvas rendering of plain text paragraphs, including streaming typewriter effect
- `EnhancedCodeBlock` — Code block: toolbar/copy/line break switch/mermaid and HTML preview
- `CanvasMonospaceCodeBlockBody` — Canvas monowidth code text, bipartite virtualization + manual touch scrolling
- `EnhancedTableBlock` — Canvas table: horizontal sliding/fling/cell link click
- `MarkdownInlineSpannable` — Inline style Spannable builder (bold italic/link/inline code/inline formula)
- `LatexCache` — Formula drawable(LRU 50)/bitmap(maxMemory/8) double cache
- `JLatexMathCompatibility` — JLatexMath missing macros (color/oiint/oiiint) re-registration
- `MarkdownImageRenderer` — Image: Coil loading/full screen zoom preview/save to album
- `MarkdownVideoRenderer` / `MarkdownAudioRenderer` — Video/Audio: ExoPlayer + StyledPlayerView
- `markdownToPlainTextForCopy` — Copy plain text and reuse and render the same AST
- `XmlRenderPluginRegistry` — XML block plug-in registry, support ComposeDslScreen applet screen
- `MarkdownText` — External entrance is composable, delegates to StreamMarkdownRenderer and handles link clicks
- `RenderBatchCoordinator` — Render update combiner (revision count + delayed flush)
- `MarkdownNodeGrouper` — Node grouping interface (Single/Group), Noop implements node-by-node grouping
- `MarkdownCodeTypeface` — JetBrains Mono font singleton (terminal module resource, fallback to MONOSPACE on failure)
- `UIAutomationProgressOverlay` — PhoneAgent Automation Progress Hover Card (Pause/Continue/Cancel)
- `UIOperationOverlay` — UI operation visual feedback floating window (click ripple/sliding comet/input bubble)
- `VirtualDisplayOverlay` — Virtual screen window: video screen + touch forwarding + automation control bar
- `MessageContentParser` — XML/tool pattern proxy entry for ChatMarkupRegex
- `FpsCounter` / `RainbowBorderOverlay` / `ShowerSurfaceView` — FPS count, rainbow border, virtual screen Surface placeholder

Main entry function:`MarkdownText(text)`(static)/ `StreamMarkdownRenderer(markdownStream)`(Streaming).

The data flows in one sentence: character stream or full text → native layer is cut into pieces in 200ms → MarkdownNode → StableNode → grouping → Canvas/Compose mixed rendering; formulas go through LatexCache, XML blocks go through the plug-in registry, and the same AST is copied and converted into plain text.

## core mechanism

### 1\. Streaming rendering pipeline: slicing, throttling, rollback

There are two entrances to the streaming renderer. Streaming entry reception `Stream<Char>`，`StreamInterceptor`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L435)) forward and collect the characters.

The collection target is `collectedContent`（SmartString，[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:336`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L336)）。

`LaunchedEffect`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:451`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L451)) drives the streaming loop.

press `nativeMarkdownSplitByBlock`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:486`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L486)) dice every 200ms. The slicing rules are key:

- `HTML_BREAK` merge,`HORIZONTAL_RULE` independent blocks;
- `BLOCK_LATEX` Press first `PLAIN_TEXT` Accumulate, close and then turn back to avoid rendering the formula halfway through writing;
- `CODE_BLOCK`/`TABLE`/`XML_BLOCK` No inline parsing;
- `INLINE_LATEX` Press first `PLAIN_TEXT` After accumulation and closure, it is replaced by a formula node;
- `XML_BLOCK` characters used in `share(replay=Int.MAX_VALUE)` share ([`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:553`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L553)）。
- Stream credit after sharing `xmlNodeStreams`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:559`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L559)）。

Rendering update `BatchNodeUpdater`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:1131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L1131)) combined throttling.

The throttling interval is `RENDER_INTERVAL_MS`（200L，[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L80)）。

finally block call `synchronizeRenderNodes`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:1171`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L1171)) to complete the process in three steps: update/add nodes, cut off redundant nodes, clean up the XML stream, and start the animation after 16ms.

Line break normalization combines CRLF and suppresses consecutive line breaks to a maximum of 2 (`MAX_CONSECUTIVE_RENDERED_NEWLINES`，[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L82)）。

`replaceRollbackTail`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:170`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L170)) When the model is rolled back and rewritten, only the canceled tail will be redrawn, and the previous stable nodes will not be moved.

rollback prefix `StreamRollbackPrefix`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt:427`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/StreamMarkdownRenderer.kt#L427)) is passed in.

static entry `StreamMarkdownRenderer(content: String)` of `rendererId` for `"static-renderer-${content.hashCode()}"`; parsed in `Dispatchers.IO` Execute and return to the main thread `replaceStaticNodes`。`MarkdownNodeCache` Estimate the size limit in bytes (maxMemory/64, 256KB–4MB); if the content is consistent with the streaming collected content and synchronization is completed, parsing will be skipped.`RenderBatchCoordinator.kt` Do update merge:`requestUpdate` Increment `requestedRevision`, if there is already an active job, return directly; within the job `while(appliedRevision != requestedRevision){ delay(intervalMs); onFlush() }`。

For new node mounting `AnimatedNode` Do a 800ms fade in (`FADE_IN_DURATION_MS=800`），`graphicsLayer` Isolate to avoid full screen redrawing.`MarkdownRenderMode{STREAMING, STATIC}` + `LocalMarkdownRenderMode` Let downstream components know whether they are streaming or static, so they can degrade (such as skipping highlighting when code blocks are streaming).

### 2\. Canvas hybrid rendering: visibility clipping and typewriter

`CanvasMarkdownNodeRenderer.kt` It is the core of drawing.`drawOnlyWhenVisible` use `onGloballyPositioned` take `boundsInWindow`, with `getGlobalVisibleRect` Compare, when invisible `drawWithContent` Skip drawing directly - only draw the blocks within the screen when scrolling long messages.`PaintCache`(ConcurrentHashMap) with `LayoutCache`(LRU 100 StaticLayout) Cache draw objects. Constants:`MAX_CANVAS_HEIGHT_PX=250000f`、`FALLBACK_MAX_TEXT_CHARS=20000`、`TYPEWRITER_WINDOW_MS=200`, line spacing multiple 1.3f.

press `MarkdownProcessorType` Distribution: HEADER/list/PLAIN\_TEXT Go `UnifiedCanvasRenderer`；`HTML_BREAK` Rendered as a single `"\n"`；`CODE_BLOCK` parse ` ``` ` Language line post-delivery `EnhancedCodeBlock`；`TABLE` hand over `EnhancedTableBlock`；`BLOCK_QUOTE` Use Surface to add borders and remove them `"> "` prefix;`HORIZONTAL_RULE` for `HorizontalDivider`；`XML_BLOCK` hand over `xmlRenderer`；`IMAGE` Complete picture grammar walk `MarkdownImageRenderer(maxImageHeight=140)` Otherwise plain text;`BLOCK_LATEX` use `AndroidView` Hosted TextView, combined with `LatexCache.getDrawable` with `LatexDrawableSpan`, abnormal fallback to the original text of equal width.

`UnifiedCanvasRenderer` Create a typewriter effect on the end nodes in streaming mode: characters are cumulatively displayed within a 200ms window; the layout contains `ImageSpan`(inline formula), this effect is skipped. Canvas drawing clips the visible area. Link click through `URLSpan` Reverse check: within 500ms and within 10px of movement, it is judged as a tap.`calculateLayout` Reduce the font size of the title by one level (H1→headlineMedium...), use regular parsing serial numbers/symbols for the list, align the dots of the unordered list according to the baseline of the first line, and press the paragraph button `\n\n` Slice.`SafeMeasureOrFallback` Fallback to Compose when measure is abnormal `Text` Rendering, guaranteed not to crash.

### 3\. Code blocks: toolbar, streaming downgrade, mermaid/HTML preview

`EnhancedCodeBlock(code, language)` Yes VS Code Dark Style: Background `0xFF1E1E1E`, toolbar `0xFF252526`（[`EnhancedCodeBlock.kt:107-108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/EnhancedCodeBlock.kt#L107-L108)). Toolbar from left to right: language label, mermaid rendering switch, HTML preview switch, full screen button (preview state only), word wrap switch, copy button. The maximum scrollable height is half the screen height, sandwiched between 240.dp–560.dp (`:85`). Copy to the clipboard and display a blue "Copied" prompt for 1500ms (`:95`）。

Streaming downgrade:`preferStreamingBody` when true `highlightedLines` is an empty list (skipping syntax highlighting), the mermaid/HTML button is disabled and grayed out (`0xFF666666`), wait for the stream to end before opening again - to prevent WebView from being rebuilt repeatedly when characters continue to be appended. Line highlighting cache `lineCache` to `"$language:$line"` for key.

`MermaidRenderer` Load with WebView `mermaid@10.6.1`(jsdelivr CDN), dark theme,`securityLevel: 'loose'`（`:427`); the page comes with zoom controls (+/−/↺), dragging, and two-finger pinch zoom; WebView enables JS and DOM storage, mixed content mode `MIXED_CONTENT_ALWAYS_ALLOW`（`:607`）；`shouldOverrideUrlLoading` Return true to intercept all navigation;`DisposableEffect` Here destroy the WebView.`HtmlPreviewRenderer` On the contrary: JS, DOM storage, file access, and content access are all turned off, and white background static preview is provided.`highlightSyntaxLine` Handwriting Highlight: Keyword Blue `0xFF569CD6`, string orange red `0xFFCE9178`, annotation green `0xFF6A9955`, digital light green `0xFFB5CEA8`, type green `0xFF4EC9B0`, function yellow `0xFFDCDCAA`; kotlin/java/swift/typescript/javascript/dart share a set of branches, and the mermaid branch highlights keywords and arrows.`//` Comments (including inline) are processed separately.

Text drawing is handed over to `CanvasMonospaceCodeBlockBody.kt`：12sp JetBrains Mono（`MarkdownCodeTypeface` Singleton loading terminal module `R.font.jetbrains_mono_nerd_font_regular`, fallback on failure `Typeface.MONOSPACE`); character widening `ceil(measureText("M"))`, line height 1.25 times; line number gutter at least 2 digits wide, gray text `0xFF6A737D` With deep bottom `0xFF252526`;For automatic line wrapping `editorNextSymbolOffset`/`editorCellWidth` Correct processing of grapheme clusters and emoji widths; binary search of visible line intervals, virtualization of 6 overscan lines above and below; manual implementation of touch scrolling (`awaitEachGesture`, touchSlop, direction determination,`VelocityTracker` \+ spline decay fling); consecutive runs of the same color are merged into one `drawText`, emoji go `systemGlyphPaint`; The streaming time will automatically follow to the bottom within 80px from the bottom.

### 4\. Table: double measurement, horizontal sliding, link click

`EnhancedTableBlock.kt` of `parseTable`(internal) Parse the original table text into `TableData(rows, hasHeader)`:Regular identification of header separated rows,`parseCells` press `|` Cut into pieces and remove the leading and trailing vertical lines, `<br/>` Change to a newline, and fill in empty strings if there are insufficient columns.

`measureTableLayout` Do column width allocation: the initial minimum width of each column is 80.dp (`TABLE_MIN_COLUMN_WIDTH`，`:57`), measure the desired width according to the cell content and then sandwich it between 80.dp–320.dp (`:58`); the header row is in bold; the cell text is `buildMarkdownInlineSpannableFromText` Build inline styles;`StaticLayout` use `ALIGN_CENTER`、`includePad=false`. Note that each cell is constructed twice in the implementation. `StaticLayout`(Measure once, final layout once,`:533`), the overhead doubles when the table is large.

Interaction:`detectHorizontalDragGestures` Drag horizontally to scroll, release and press `exp(-4.5*dt)` Attenuation is done as fling (speed clip ±9000, stop below 120); click the link to use `awaitEachGesture` To make gesture judgment, press the cell rectangle and `StaticLayout` Line check `URLSpan`, if touchSlop is exceeded, cancel.`SideEffect` Clamp scroll offset back when content becomes narrower due to streaming append `maxScrollPx`. Accessibility semantics are `table_block` String.

### 5\. Inline styles and LaTeX formulas

`MarkdownInlineSpannable.kt` Convert inline nodes to `SpannableStringBuilder`。`NestedInlineNodeCache`(LRU 256) cache `NativeMarkdownSplitter.parseInlineToStableNodes` analysis results.`appendInlineNode` Hang span by type: LINK hang `URLSpan`+`UnderlineSpan`+`ForegroundColorSpan(primary)`;BOLD/ITALIC/STRIKETHROUGH/UNDERLINE corresponding `StyleSpan`;The inline code is hung with the same-width style span (font size 0.9 times JetBrains Mono) and rounded background marker (background transparency light text 0.18/dark text 0.12, horizontal padding 4dp, vertical indentation 2dp, rounded corners 4dp),`drawInlineCodeBackgrounds` Draw rounded rectangles segmented by row and process RTL;`HTML_BREAK` turn `'\n'`. Recursion has double insurance: depth ≥ 24 (`MAX_INLINE_RENDER_DEPTH`，`:34`) or the node has been accessed, the parsed text will be appended directly to prevent circular references.`selectedTextWithInlineCodeMarkers` Add backticks outside the in-line code range of the selected text to ensure that it is still legal markdown when copied.

The core of formula rendering is `LatexDrawableSpan`（`ReplacementSpan`): Do not use the bottom of the formula as the baseline (then the fractions, integrals, superscripts and subscripts will float as a whole), but place the formula in the visual center of the surrounding text——`getSize` press `textCenter ± height/2` Expand `fontMetrics`，`draw` Pan to `baseline + textCenter - height/2`. Block formulas share the same set of drawable metrics as inline formulas.

`LatexCache.kt` Yes object singleton double cache: drawable LRU 50 items; bitmap LRU press `maxMemory/8` KB (`sizeOf` press `byteCount/1024`），`entryRemoved` where recycle the evicted bitmap.`getDrawable` Adjust first `JLatexMathCompatibility.ensureRegistered()` Build again.`buildCacheKey` Use reflection to read the builder's textSize/color/align/padding/background field spell key. If reflection fails, it will fall back to pure formula (`:175-211`）。`JLatexMathCompatibility.kt` Register the missing macro of JLatexMath with a double-checked lock:`color→color_macro`、`oiint→oiint_macro`、`oiiint→oiiint_macro`, and U+222F→`\oiint`、U+2230→`\oiiint` character mapping;`advanceTeXParserPosition` Use reflection to change `TeXParser` private field `pos`, failure log.

### 6\. Pictures, videos, audios

`MarkdownImageRenderer(imageMarkdown, maxImageHeight=160, enableDialogs=true)`：`isCompleteImageMarkdown` Requirements include `![`、`(`…`)` and `)` in `(` After that, otherwise it will return directly without rendering (half of the picture syntax written in the stream will not flash). Return directly if the URL is empty; divert by extension - video URL transfer `MarkdownVideoRenderer(maxVideoHeight=220)`, audio URL transfer `MarkdownAudioRenderer`. Coil for pictures `SubcomposeAsyncImage`（crossfade、`ContentScale.Fit`, rounded corners 12dp), a 50dp light gray box + a 20dp progress circle is displayed during loading, a red single line of omitted text is displayed when failed; the alt description displays a line in the center.

Click on the picture (`enableDialogs` When) open full screen Dialog: black background 0.9 transparency,`detectTransformGestures` Zoom 0.5–3.0, pan press the zoom clamp, there is a reset zoom button; the download button adjusts the `saveImageFromUrl`:File name `markdown_yyyyMMdd_HHmmss.jpg`, Android Q and above are saved to `Pictures/Markdown`（MIME `image/jpeg`), the traditional file method will be used below; `java.net.URL.openConnection` Download, return false if exception occurs and log.

`MarkdownVideoRenderer` Support mp4/webm/mkv/mov/m4v/3gp/avi/ogv (`:34`），`MarkdownAudioRenderer` Support mp3/wav/ogg/oga/m4a/aac/flac/opus/weba (`:30`）；`normalizeMarkdownMediaUrl` remove `#`/`?` Suffix, trim, convert to lowercase and then take the extension. Both by URL `remember` one `ExoPlayer`，`LaunchedEffect` inside `setMediaItem` + `prepare`、`playWhenReady=false` Does not play automatically;`DisposableEffect` In stop/clearMediaItems/release. For video `StyledPlayerView`（`useController=true`、`RESIZE_MODE_FIT`, 16:9, height limit), audio uses a control bar style without aspect ratio.

### 7\. Copy plain text: share the same AST with rendering

`markdownToPlainTextForCopy`（[`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt#L11), internal suspend) reuse `parseMarkdownToNodes` The same AST produced ensures the start and end boundaries of the "copied content" and screen rendering shared code blocks/tables/formulas.

Details: When a newline is missing at the end, a newline is added to flush the lookahead of the native streaming parser; more than 2 newlines (including horizontal blanks, such as full-width space lines remaining in model output) are folded into double newlines; only a single newline is used between adjacent list items (ordered/unordered mixed arrangement), and a blank line is used between other blocks.`HTML_BREAK` Not participating ([`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt#L42)）。

Block rendering rules: When the code block has a language, the language separator plus the original code text is output; table rows use line breaks, and cells are connected with tabs; cell inline styles are `parseInlineToStableNodes` restore([`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt#L116)）。

The link output is in the form of "text (url)"; the image takes alt text; the title has the pound sign removed; the unordered list is prefixed with a dot. The formula is first recorded as a placeholder ([`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/common/markdown/MarkdownPlainTextRenderer.kt#L127)), and finally replaced by the latexToPlainText callback (default equal).

### 8\. XML block plug-in rendering (including Compose DSL applet)

`XmlRenderPluginRegistry.kt` definition `sealed XmlRenderResult{ComposableRender, Text, ComposeDslScreen(containerPackageName, screenPath, state, memo, moduleSpec)}` with `XmlRenderPlugin{id, supports(tagName), suspend resolve(...)}`. Registry use `CopyOnWriteArrayList` Save plug-in,`register`/`unregister` add `@Synchronized`，`changeVersion` for StateFlow.`@Composable RenderIfMatched` press `(renderInstanceKey, tagName, plugin.id, registryVersion)` remember，`LaunchedEffect` Li Tiao `plugin.resolve`: Display error text if failed or incomplete display `LinearProgressIndicator`（`:206`), returns a Boolean indicating whether it is hit - the missed XML block falls back to `DefaultXmlRenderer`(Surface wraps monowidth text).

`ComposeDslScreen` is the heaviest plugin result:`RenderComposeDslScreen` use `PackageManager.acquireToolPkgExecutionEngine` Get toolkit execution engine (`DisposableEffect` release), read the toolkit script resource adjustment `executeComposeDslScript`，`ToolPkgComposeDslParser` Render after parsing,`onLoad` Actions are automatically dispatched;`dispatchTextInputAction` use `CompletableDeferred` The ticket queue is synchronized and re-rendered after all is completed.`MessageContentParser.kt`(Line 19) is the companion object proxy `ChatMarkupRegex` of `xmlStatusPattern`/`xmlToolResultPattern`/`xmlToolRequestPattern`（private）/`namePattern`/`toolParamPattern`, for message content parsing and reuse.

### 9\. Three sets of floating windows

**UIAutomationProgressOverlay**(Line 534): PhoneAgent UI automation progress floating card, double check lock singleton. window type `TYPE_APPLICATION_OVERLAY`(Android O and below `TYPE_PHONE`），flags `FLAG_NOT_FOCUSABLE|FLAG_LAYOUT_IN_SCREEN|FLAG_LAYOUT_NO_LIMITS`;for content `ComposeView` + `DisposeOnDetachedFromWindow` + `ServiceLifecycleOwner` carry.`ProgressInfo(currentStep, totalSteps, statusText)` Describe progress, externally `show/updateProgress/hide`；`setOverlayVisible` It is a suspend function, which is temporarily hidden during screenshots/operations (add `FLAG_NOT_TOUCHABLE` And change alpha/visibility) to prevent floating windows from entering the mirror;`moveOverlayBy` Support drag and drop;`setBorderEnabled` Control full screen rainbow border `borderView`. Cards have pause/continue and cancel buttons,`statusIconFor` Select the icon according to the text containing "execut"/"done"/"success" and check before displaying `Settings.canDrawOverlays`。

**UIOperationOverlay**(Line 616): UI operation visual feedback floating window, singleton; additional flags `FLAG_NOT_TOUCHABLE|FLAG_NOT_TOUCH_MODAL`, does not intercept underlying touches. event type `TapEvent`/`SwipeEvent`/`TextInputEvent`(UUID identifier);`showTap/showSwipe/showTextInput` Both subtract y `statusBarHeight` alignment; event expiry `handler.postDelayed` remove(tap/swipe 1500ms, text 2000ms);`scheduleAutoCleanup` If the queue is completely empty after 500ms, it will be hidden;`hide()` Delay 600ms to let the animation finish.`hideImmediately()` Empty immediately. Visual: cyan ripple 600ms (click), orange comet 1000ms (swipe), black breathing bubble (text input).

**VirtualDisplayOverlay**(1296 lines, largest file): Press `agentId` use `ConcurrentHashMap` Manage singleton,`getInstance/hide(agentId)/hideAll()`。`mapOffsetToRemote` Normalize the overlay coordinates and map them to the remote device coordinates (`:112`）。`show(displayId)` display window,`captureCurrentFramePng()` by `surfaceView` Frame capture. Automation control strip (`showAutomationControls/updateAutomationProgress/hideAutomationControls`) takes up 56dp of the left panel;`hide(cancelAutomation)` tune `PhoneAgentJobRegistry.cancelAgent` and `ShowerController.shutdown`；`toggleFullScreen` Switch to full screen;`snapToEdge` The welt is minimized to a bar of 36dp visible, 12dp off-screen, and 48dp high.`animateToPosition` 300ms; the small window layout is the video area 0.4×screen width plus 56dp panel. Full screen `OverlayCard` use `pointerInteropFilter` Forward touch (single finger DOWN/MOVE/UP/CANCEL only), by `touchForwardMutex` Serialization, historical contacts one by one `mapOffsetToRemote` Back tone `ShowerController.injectTouchEvent`；`AndroidView` mount `ShowerSurfaceView`（`com.ai.assistance.showerclient.ui.ShowerSurfaceView` empty shell subclass) and `bindController`. Poll every 500ms `getVideoSize`, if the virtual screen is disconnected `cancelAgent`. control bar display `"n/m"` Progress, pause/continue, exit; display application icons or arrows in the edge state.

### 10\. Small items: FPS, rainbow border, link processing

`FpsCounter.kt`(Line 104):`Choreographer.FrameCallback` Statistical frames, FPS calculated once per second, ≥55 green/≥30 orange/remaining red;`DisposableEffect` Logout callback. There is another `while(true){delay(500)}` empty loop `LaunchedEffect`（`:86`), the loop body has no operations.

`RainbowBorderOverlay.kt`(Line 105):`rememberInfiniteTransition` 0→1、4000ms、`LinearEasing`、`Reverse` Mode; 6-color gradient; Canvas draws concentric rounded rectangular rings in 72 steps (`PathOperation.Difference` hollow), alpha press `(1-startT)^1.55` falloff, fade width `minDimension*0.046`。

`MarkdownTextComposable.kt`(Line 77):`MarkdownText` direct commission `StreamMarkdownRenderer(content=text, onLinkClick={ openMarkdownLink(context, url) })`（`:30`）。`openMarkdownLink` For relative links without scheme (such as in README `README.md`/`#anchor`) Only the Toast prompt is not opened (`:58`）；`ACTION_VIEW` Package try/catch,`ActivityNotFoundException` with `SecurityException` Keep logs + Toast, no crash.

## key symbols

| symbol | Responsibilities | location |
|---|---|---|
| `StreamMarkdownRenderer(markdownStream/content)` | Streaming/static dual entrance | StreamMarkdownRenderer.kt |
| `MarkdownText(text)` | external entrance composable | MarkdownTextComposable.kt:30 |
| `CanvasMarkdownNodeRenderer` | Canvas node distribution core | CanvasMarkdownNodeRenderer.kt |
| `UnifiedCanvasRenderer` | Text Paragraph Canvas Rendering + Typewriter | CanvasMarkdownNodeRenderer.kt |
| `drawOnlyWhenVisible` | Skip drawing when invisible | CanvasMarkdownNodeRenderer.kt |
| `EnhancedCodeBlock(code, language)` | Code block: Toolbar/Copy/mermaid/HTML Preview | EnhancedCodeBlock.kt |
| `CanvasMonospaceCodeBlockBody` | Canvas Monowidth Code Body (Virtualized) | CanvasMonospaceCodeBlockBody.kt |
| `MermaidRenderer` / `HtmlPreviewRenderer` | WebView Preview: mermaid diagram / HTML | EnhancedCodeBlock.kt |
| `highlightSyntaxLine` | Handwritten single line syntax highlighting | EnhancedCodeBlock.kt |
| `EnhancedTableBlock(tableContent)` | Canvas table: horizontal sliding/fling/link | EnhancedTableBlock.kt |
| `parseTable` | Table text parsing (internal) | EnhancedTableBlock.kt |
| `buildMarkdownInlineSpannableFromText` | Inline style Spannable build | MarkdownInlineSpannable.kt |
| `LatexDrawableSpan` | Formula center span (text visual center alignment) | MarkdownInlineSpannable.kt |
| `LatexCache.getDrawable/getLatexBitmap` | Formula dual LRU cache (@Synchronized) | LatexCache.kt |
| `JLatexMathCompatibility.ensureRegistered` | JLatexMath missing macro registration | JLatexMathCompatibility.kt |
| `MarkdownImageRenderer` | Picture: Coil/Full screen preview/Save album | MarkdownImageRenderer.kt |
| `MarkdownVideoRenderer` / `MarkdownAudioRenderer` | Video/Audio: ExoPlayer | MarkdownVideoRenderer.kt / MarkdownAudioRenderer.kt |
| `isLikelyVideoUrl` / `isLikelyAudioUrl` | Streaming by extension | MarkdownVideoRenderer.kt:39 / MarkdownAudioRenderer.kt:43 |
| `markdownToPlainTextForCopy` | Copy plain text (internal suspend) | MarkdownPlainTextRenderer.kt:14 |
| `XmlRenderPluginRegistry` | XML block plug-in registry | XmlRenderPluginRegistry.kt |
| `RenderIfMatched` | Plugin hit rendering (returns Boolean) | XmlRenderPluginRegistry.kt |
| `RenderBatchCoordinator` | Render update combiner | RenderBatchCoordinator.kt |
| `MarkdownNodeGrouper` / `NoopMarkdownNodeGrouper` | Node grouping interface/default implementation | MarkdownNodeGrouper.kt |
| `getMarkdownCodeTypeface` | JetBrains Mono Singleton | MarkdownCodeTypeface.kt |
| `UIAutomationProgressOverlay` | Automated progress floating card | UIAutomationProgressOverlay.kt |
| `UIOperationOverlay` | UI operation visual feedback floating window | UIOperationOverlay.kt |
| `VirtualDisplayOverlay` | Virtual screen window + touch forwarding | VirtualDisplayOverlay.kt |
| `MessageContentParser` | ChatMarkupRegex pattern agent | MessageContentParser.kt |

## call chain

1. **Static message rendering**：`MarkdownText(text)` → `StreamMarkdownRenderer(content)` → `Dispatchers.IO` parse → main thread `replaceStaticNodes` → `UnifiedMarkdownCanvas` Group by grouper → `CanvasMarkdownNodeRenderer` Distribute by type → Canvas is used for text, and Compose component is used for complex blocks.
2. **Streaming message rendering**：`StreamMarkdownRenderer(markdownStream)` → `StreamInterceptor` Collect characters → every 200ms `nativeMarkdownSplitByBlock` Cut into pieces → `BatchNodeUpdater` Throttle → `synchronizeRenderNodes`(Update/Add/Cut/Clear XML stream)→ `AnimatedNode` 800ms fade in; when rolling back `replaceRollbackTail` Only the tail is redrawn.
3. **formula**：`BLOCK_LATEX` → `extractLatexContent` Strip separator → `LatexCache.getDrawable`(First `ensureRegistered`）→ `JLatexMathDrawable` → `AndroidView` TextView + `LatexDrawableSpan`;Inline formula → `MarkdownInlineSpannable` within `LatexCache.getDrawable` → `\uFFFC` Placeholder + `LatexDrawableSpan`。
4. **code block**：`CODE_BLOCK` → `EnhancedCodeBlock`(Language line parsing) → `CanvasMonospaceCodeBlockBody`(Canvas virtualization text);`mermaid` Language + User Click Rendering → `MermaidRenderer`（WebView）；`html` Language → `HtmlPreviewRenderer`(No JS WebView).
5. **table**：`TABLE` → `EnhancedTableBlock` → `parseTable` → `measureTableLayout`(Double StaticLayout) → Canvas draws borders/grids/cells → horizontally slides/fling/URLSpan link clicks.
6. **media**：`IMAGE` → `isCompleteImageMarkdown` Verification → Extension diverts video/audio → Pictures go to Coil (click to open the full-screen Dialog, which can be zoomed/downloaded to save the photo album), and audio and video go to ExoPlayer + StyledPlayerView.
7. **XML block**：`XML_BLOCK` → `RenderIfMatched` → Plug-in `resolve` → `ComposableRender`(Direct combination)/`Text`(plain text)/`ComposeDslScreen`(Toolkit Compose DSL applet screen,`executeComposeDslScript` \+ Automatically dispatch onLoad); fallback on miss `DefaultXmlRenderer`。
8. **Copy**: Long press to copy → `markdownToPlainTextForCopy` → same AST → `joinBlocks`/`renderBlockNode` → Plain text (formulas replaced with placeholder callbacks).
9. **link click**：`openMarkdownLink` → Without scheme, only Toast; with scheme, then `ACTION_VIEW`, Exception logging + Toast.
10. **virtual screen**：`VirtualDisplayOverlay.show(displayId)` → `ShowerSurfaceView` tie `ShowerController` → Full screen touch experience `pointerInteropFilter` → `mapOffsetToRemote` → `injectTouchEvent`;Automated control bar movement `showAutomationControls/updateAutomationProgress/hideAutomationControls`。

## Source

- Atomic Facts 209:`review/batch-08/ui-common-markdown.facts.json`, each strip `文件:行号` Quote (verifiable within ref ±5 lines).
- 12 code walkthroughs:`review/batch-08/ui-common-markdown.quality.json`(Warn 7: XML stream unbounded replay, Mermaid WebView mixed content release, reflection vulnerability × 2, bitmap cache quota, ExoPlayer multiple instances, table double-pass measurement; suggestion 5: FpsCounter empty loop, isLargeImage dead code, hideAll swallow exception, download without timeout, 500ms polling).
- 24 torrent files (`app/src/main/java/com/ai/assistance/operit/ui/common/markdown/` 14 + `app/src/main/java/com/ai/assistance/operit/ui/common/displays/` 10), source version `dbf71916`(v1.12.2), reading status is registered.
