# ui-chat-editor (built-in code editor)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/chat/webview/workspace/editor/`(24 Kotlin files, \~5,416 lines) @ `dbf71916`

## Overview

This is a self-developed one in the Operit chat workspace**Mobile code editor**: Instead of using WebView or the system EditText, I used Android's Canvas to draw the code, cursor, line number and selection one by one on the SurfaceView. The reason for self-research is that it is necessary to simultaneously handle monowidth typesetting, CJK/emoji wide characters, Chinese input method (IME), code highlighting, auto-completion and two-finger zoom on the mobile phone - these requirements are not available in the system controls.

The entire editor is divided into four layers:

1. **Compose entry layer**（`CodeEditor.kt`) - a composable function for the Compose interface, and also provides a bottom symbol toolbar (`{ } ( ) [ ]` etc. Quick input) and the anchor point calculation of the completion pop-up window.
2. **Rendering and interaction layer**（`CanvasCodeEditorView.kt`, 1953 lines, largest file) - SurfaceView + independent rendering thread, responsible for drawing, touch, gestures, scrolling, zooming, selection, clipboard, input method connection.
3. **Document model layer**（`EditorDocument.kt`) - Pure Kotlin text model: line index, undo/redo, grapheme cluster (grapheme cluster, "a character" seen by the human eye, such as emoji with skin color modification) cursor movement, automatic indentation.
4. **language services layer**——`language/`(Keyword/type color matching and keyword table for each language),`EditorSyntaxHighlighter.kt`(Background thread does highlighting),`completion/`(code completion),`LanguageDetector.kt`(Language is judged by extension),`CodeFormatter.kt`(JS/CSS/HTML formatting),`theme/`(topic),`EditorMetrics.kt`(font metric).

## A quick look at AI

- **core symbols**：`CodeEditor`(Compose entrance),`NativeCodeEditor`(ViewGroup wrapper),`CanvasCodeEditorView`(SurfaceView rendering + interaction),`EditorDocument`(Document model),`EditorSyntaxHighlighter`(Background highlight),`EditorCompletionCallback`(Complete callback interface),`CompletionProviderFactory`(Complete distribution),`LanguageSupportRegistry`(Language Registry),`EditorTheme`/`getThemeForLanguage`(topic),`EditorMetrics`(font metric),`CodeFormatter.format`(formatting),`LanguageDetector.detectLanguage`(Language detection).
- **main entrance**: Compose side adjustment `CodeEditor(code, language, onCodeChange, …)`; All abilities on the native side `CanvasCodeEditorView` public method (`setTextContent` / `insertSymbol` / `applyCompletion` / `undo` / `redo`）。
- **Data flow in one sentence**:User touch/keyboard/IME → `CanvasCodeEditorView` change `EditorDocument` → `onDocumentMutated()` Trigger "redraw + background highlighting + completion update + onCodeChange callback".

## core mechanism

### 1\. Dual-threaded rendering: the UI thread changes data, and the rendering thread only draws.

`CanvasCodeEditorView` inheritance `SurfaceView`, he named himself `CanvasCodeEditorRenderer` rendering thread. The UI thread (touch, input method, keys) only changes `EditorDocument` the data in it, and then call `requestRender()` put `isDirty` Flag position true and wake up the rendering thread; after the rendering thread wakes up `lockCanvas()` Get the canvas and draw the background, line numbers, indent guides, text, selection, cursor, and selection handles in one go. `unlockCanvasAndPost` on screen. Only visible rows are redrawn (`firstVisibleLine..lastVisibleLine` Calculated from the scroll offset), long files will not get stuck.

A detail: fling (inertial scrolling) `OverScroller` step by step**Deliberately placed on the main thread**use `postOnAnimation` Run frame by frame - the reason is written in the comments: some models (such as HONOR) are running in the rendering thread. `computeScrollOffset()` It will crash due to no looper (#798), and the rendering thread only draws the scroll offset published by the main thread.

### 2\. Document model: Move the cursor according to "human eye characters"

`EditorDocument` The bottom layer is `SpannableStringBuilder`, maintained separately `lineStarts` Row start index does O(1) row positioning. Cursor moves without pressing Java `char`(which would split the emoji proxy in half), instead press**grapheme cluster**：`editorNextSymbolOffset` / `editorPreviousSymbolOffset` Correctly skips ZWJ sequences (👨‍👩‍👧), diacritical marks, emoji skin color modifiers, regional indicators (flag), keycap numeric keys. Width model: Tab=4 cells, CJK/emoji=2 cells, and the remaining 1 cell; when selecting positioning, press "Half Cell Rounding" to determine whether the cursor falls before or after the character.

For editing history `EditorEditCommand(before/after 文本 + 前后选区)` press in `undoStack`/`redoStack` Two deques; carriage return `insertNewlineWithIndent` Copy the current line indentation, the end of the line is `{`/`[`/`(` Add 4 extra spaces. Note: input method**Pre-edit**(composing, the underlined word before the pinyin candidate appears on the screen) is not recorded in history, only the final `commitText` Only remembered once.

### 3\. Background highlighting: versions are discarded and expired results are discarded directly.

`EditorSyntaxHighlighter` in**Single-threaded executor** Run up,`AtomicInteger latestRequestedVersion` Make version number. Each time the document changes `document.version` Request a highlight; after the background calculation is completed, compare it in the main thread callback - if the calculated version is not the latest version, discard it directly to ensure that the old color will not be painted on the screen on slow machines. The highlighting rules are handwritten lexical scans:`//` to the end of the line,`/* */` to end tag, string escape, numbers (including `0x`/`0b` prefix,`L/F/D` suffix), identifier `Character.isJavaIdentifierStart` After recognition, check the keyword/type table (including `(` The type is determined by the function name and the first letter capitalized). The color scheme is VSCode Dark+ (keyword `#569CD6` etc.). Note that there is a slight glitch in digital consumption:`1-2` Will be treated as a number and colored with a digital color (see code walkthrough).

### 4\. Completion: Provider is distributed according to language, and pop-up windows do not steal the focus.

`CompletionProviderFactory.getProvider(language)` Distributed to four dedicated providers of Kotlin/JavaScript/HTML/Dart by language name, default `DefaultCompletionProvider`(Extracted from text using regular expressions `var/let/const/val` defined variable name). The default trigger character is `.` and `:`；`getPrefix` Scan the alphanumeric underline forward from the cursor to get the prefix. Kotlin provider has built-in common method table and `fun`/`if` Code snippets (including `${1}` placeholder); HTML provider distinguishes "inside tags" (complement attributes, insert `attr="$1"`) and "ordinary positions" (complementary label pairs `<tag>$1</tag>`), and also extract `id`/`class` generate `#id`/`.class` Selector completion.

The pop-up window is Compose `Popup`, deliberately set `focusable=false`(Do not grab input method focus), width 260.dp, maximum height 220.dp. Anchor point consists of `CodeEditor` Calculation: Editor window offset + `getCursorScreenPosition()` \+ 6.dp moves down; when the keyboard pops up, leave 24.dp at the bottom to avoid it.

### 5\. Input method (IME) docking

`onCreateInputConnection` return internal `EditorInputConnection`(Inherited `BaseInputConnection`）：`commitText`/`setComposingText`/`deleteSurroundingText` Translate pinyin/handwriting/voice input into document operations and normalize line breaks (`\r\n`→`\n`); the pre-edited interval is underlined by `drawComposingUnderline` painting;`updateSelection` Notify the input method of selection changes in real time.`onCheckIsTextEditor` Returns false in read-only mode, and the input method will not play.

### 6\. Gestures and Selection

Click to collapse the selection and play the keyboard; long press/double-click to select the word and pop it up**Floating selection menu**(Copy/cut/paste/select all, no cut and paste when read-only); after selection, circular selection handles appear at both ends, and you can drag the handles to change the area (hit threshold `handleRadiusPx * 2.25f`). Use two fingers to zoom the font size. The range is clamped at 0.5x–3.0x. The zoom is centered around the gesture focus to maintain visual anchoring. The hardware keyboard supports arrow keys/Shift selection/Home/End/Ctrl+A/C/V/X/Z/Y, and Tab inserts 4 spaces.

### 7\. Miscellaneous services

- `LanguageDetector.detectLanguage(fileName)`:Map 20+ languages by extension (kotlin/java/js/ts/html/css/xml/json/md/python/cpp/csharp/php/ruby/go/rust/swift/dart/shell/sql/yaml), unknown →`text`。
- `CodeFormatter.format(code, language)`：Only supports javascript/css/html, other logs will be returned as they are if a warn is hit; if an error occurs, the original text will be returned. HTML formatting has 14 self-closing tag tables and 22 inline tag tables.`<script>`/`<style>` Content is transparently transmitted without formatting.
- `EditorMetrics`: Take the basis of equal width `ceil(measureText("M"))`, line height = word height × 1.25, baseline vertically centered.
- `EditorTheme`:data class theme;`getThemeForLanguage` Currently**Ignore parameters and always return to dark theme**(See walk-through).
- Fonts are loaded first `jetbrains_mono_nerd_font_regular`, the system will fall back to the same width if it is missing; emoji and symbol ranges (0x1F000–0x1FAFF, etc.) are drawn using the system font instead, to avoid the missing glyphs in the same width font being drawn as tofu.

## key symbols

| symbol | location | human language |
|---|---|---|
| `CodeEditor` | CodeEditor.kt:51 | Compose entry composable function |
| `NativeCodeEditor` | CodeEditor.kt:233 | ViewGroup wrapper, bridging Compose and canvas view |
| `CanvasCodeEditorView` | CanvasCodeEditorView.kt | SurfaceView ontology: drawing + touch + input method |
| `RenderThread` | CanvasCodeEditorView.kt:1892 | Independent rendering thread, thread name CanvasCodeEditorRenderer |
| `EditorInputConnection` | CanvasCodeEditorView.kt:1760 | Input method connection, translating IME operations into document operations |
| `EditorCompletionCallback` | CanvasCodeEditorView.kt:49 | Completion pop-up window callback interface (show/hide/visible or not) |
| `EditorDocument` | EditorDocument.kt | Document model: text, line index, undo/redo, selection |
| `EditorEditCommand` | EditorDocument.kt:256 | Records that can be undone once edited (before and after text + selection) |
| `editorNextSymbolOffset` / `editorPreviousSymbolOffset` | EditorDocument.kt:75/125 | Move cursor by grapheme cluster |
| `EditorSyntaxHighlighter` | EditorSyntaxHighlighter.kt | Background thread highlighter, version discarding to prevent expiration |
| `HighlightSnapshot` | EditorSyntaxHighlighter.kt:13 | Highlight result snapshot (version + colors array) |
| `CompletionProviderFactory.getProvider` | completion/CompletionProviderFactory.kt:12 | Distribute completion providers by language |
| `CompletionProvider.getPrefix` | completion/CompletionProvider.kt:82 | Extract completion prefix from cursor forward |
| `LanguageSupportRegistry` | language/LanguageSupportRegistry.kt | Language support registry (self-registration for each implementation class) |
| `LanguageFactory.init` | language/LanguageFactory.kt:10 | Trigger the initialization of four language classes |
| `LanguageDetector.detectLanguage` | LanguageDetector.kt:12 | Determine language by extension |
| `CodeFormatter.format` | CodeFormatter.kt:17 | JS/CSS/HTML code formatting |
| `EditorTheme` / `getThemeForLanguage` | theme/EditorTheme.kt:10/105 | Theme data class / theme acquisition (constantly returns to dark color) |
| `EditorMetrics` | EditorMetrics.kt:7 | Character width/line height/baseline measurements |

## Input → Process → Output call chain

**Link 1: Typing on the screen**
1. Input: IME via `EditorInputConnection.commitText`(Pinyin word selection/handwriting/voice) or hardware keyboard `handleKeyEvent`。
2. Processing:`document.replaceSelection(normalized, recordHistory=true)` Change buffer → `onDocumentMutated()`(Clear the preference bar→make sure the cursor is visible→`notifySelectionChanged` Notify IME→`requestHighlight` Throw backstage →`requestRender` Wake up the rendering thread →`updateCompletion`→`textChangedListener` callback Compose).
3. Output: rendering thread `drawEditor` Redraw visible rows;`onCodeChange` Synchronize new text back to Compose state.

**Link 2: Click to locate**
1. Input:`onTouchEvent` ACTION\_UP, judged as tap (not exceeding touchSlop, not multi-fingered, not zooming).
2. Processing:`screenToOffset(x, y)` Press "Half Division Rounding" to map touch coordinates to character offsets → `document.collapseSelection(offset)`。
3. Output:`ensureCursorVisible` Scroll to follow → redraw cursor → when not read-only `showSoftKeyboard()` Play the keyboard.

**Link 3: Code completion**
1. Input: after document changes `updateCompletion()`(Read-only/selected/hidden if not enabled).
2. Processing:`completionProvider.shouldShowCompletion`(See trigger characters by default) → `getCompletionItems(text, cursor)` Take candidates → `getPrefix` Take the prefix.
3. Output:`EditorCompletionCallback.showCompletions(items, prefix)` → The Compose pop-up window pops up at "Window offset + cursor coordinates + 6.dp"; after the user clicks `applyCompletion` replace prefix insertion `insertText`。

**Link 4: Background Highlighting**
1. Input:`requestHighlight()` bring `document.version`。
2. Processing: Lexically scan the entire text on a single-threaded executor and fill in the array character by character.
3. Output: The main thread callback compares the versions and replaces them only if they match. `highlightSnapshot` + `requestRender()`, discarded directly after expiration.

## Source

- seed catalog `app/src/main/java/com/ai/assistance/operit/ui/features/chat/webview/workspace/editor/` Full 24 files (`CanvasCodeEditorView.kt` Line 1953,`EditorDocument.kt` Line 812,`CodeFormatter.kt` 452 lines,`CodeEditor.kt` 373 lines,`EditorSyntaxHighlighter.kt` 271 lines, etc.), source code commit `dbf71916`。
- Atomic facts see `ui-chat-editor.facts.json`(105 items), see code walkthrough `ui-chat-editor.quality.json`(12 items: 1 high / 5 warning / 6 suggestion), see lint report `ui-chat-editor.lint.md`。
