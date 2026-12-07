# Streaming content parsing plug-in and native implementation

> Source code: Operat @ `dbf71916` ｜Issue #86 ｜Status: Pending review

## Overview

AI replies arrive word by word, and waiting for the entire paragraph to be collected before parsing the Markdown/JSON/XML will make the user wait. This page covers Operit’s two streaming parsing facilities:

1. **Kotlin plug-in system**（`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/`）：`StreamPlugin` Interface + 18 Markdown plug-ins,`StreamXmlPlugin`, two JSON plug-ins. Each plugin consumes the input stream character by character, using `true/false` The return value determines whether the character is emitted,`splitBy` Split the stream into labeled packets.
2. **JNI native implementation**（`app/src/main/java/com/ai/assistance/operit/util/streamnative/` + `app/src/main/cpp/streamnative/`): C++ porting of the same set of plug-in logic, running on `streamnative` Shared library. The Kotlin side only uses JNI thin packaging:`push(chunk)` Feed UTF-16 chunks, get back flattened ones `(type,start,end)` triplet int array.

Why are there two sets? The Kotlin plug-in is a universal streaming framework (JSON/XML/Markdown can be plugged in); C++ is natively an accelerated version of the Markdown rendering hot path——`WaifuMessageProcessor` If the UI rendering link directly uses native segmentation, character-by-character Kotlin callbacks will be too expensive.

## A quick look at AI

**Core symbol list**

- `StreamPlugin` / `PluginState`(IDLE/TRYING/PROCESSING/WAITFOR): plug-in interface and four-state machine
- `BaseJsonPlugin` → `StreamJsonPlugin`(Full emission),`StreamPureJsonPlugin`(Only content is emitted)
- 18 `StreamMarkdown*Plugin`: fenced code block, inline code, bold, italic, title, link, picture, quote, separator, strikethrough, underline, ordered/unordered list, 4 types of LaTeX, table
- `StreamXmlPlugin`: XML tag stream parsing (including C++ ported version)
- `NativeMarkdownSplitter`：`createBlockSession` / `createInlineSession` / `Session.push` / `parseInlineToStableNodes`
- `NativeXmlSplitter.splitXmlTag`: Native XML segmentation
- `nativeMarkdownSplitByBlock` / `nativeMarkdownSplitByInline`: Streaming operator (Char/String double load)
- C++ side:`MarkdownSession::push`、`splitByXml`、`Segment{type,start,end}`、`SEG_BREAK=-1`

**main entrance**

- Kotlin general:`Stream<Char>.splitBy(plugins)`(defined in `app/src/main/java/com/ai/assistance/operit/util/stream/StreamOperators.kt`）
- Native Markdown:`Stream<Char>.nativeMarkdownSplitByBlock()` / `.nativeMarkdownSplitByInline()`
- Native XML:`NativeXmlSplitter.splitXmlTag(content)`
- One-time inline parsing:`NativeMarkdownSplitter.parseInlineToStableNodes(content)`

**Data flow in one sentence**: Character stream → The plug-in determines and transmits character by character → `splitBy` Aggregate by plug-in `StreamGroup`;The native path is text block → JNI `push` → `(type,start,end)` Triplet → Kotlin sorts into different channels for emission by type `StreamGroup<MarkdownProcessorType?>`。

## core mechanism

### 1\. Four-state machine plug-in model

`StreamPlugin` Only recognize one method:`processChar(c, atStartOfLine): Boolean`. The return value is filter semantics -`true` emit the character,`false` Swallow. There are only four states:

- `IDLE`: Idle, no pattern hit
- `TRYING`: The beginning of the pattern has been hit and characters are being saved for confirmation.
- `PROCESSING`: Confirm hit, mode content is being processed
- `WAITFOR`: Suspended waiting, use the next character to decide whether to retain the saved character (used when quoting blocks or tables across rows)

`atStartOfLine` Maintained by the framework, row-level structures such as titles, lists, quotes, separators, and tables all rely on it.

### 2\. KMP graph matcher

Markdown plug-in internal use `StreamKmpGraph` / `kmpPattern` DSL description schema (e.g. `literal("**")`、`group{…}`、`greedyStar{…}`), return `Match` / `InProgress` / `NoMatch` Three outcomes. Capture groups (such as link text and URL) with `result.groups[GROUP_TEXT]` Remove. Note**Plug-in order**：`Bold` must be ranked `Italic` front, otherwise `**text**` It will be split into two pieces by the italic plug-in that hits first.

### 3\. JSON plugin: bracket counter

`BaseJsonPlugin` Is an abstract skeleton: IDLE `{`/`[` After entering PROCESSING, the parentheses are counted string-consciously (the parentheses within the string are not counted, and the escape characters are processed correctly). When the count returns to zero, the structure is complete.`reset()` Back to IDLE.`shouldEmit` Leave it to subclasses:

- `StreamJsonPlugin`：Heng `true`, the entire JSON is emitted unchanged
- `StreamPureJsonPlugin`: Remove escape characters and quotation marks within the string to emit content, and discard outside the string. `{}[]",:` and whitespace - leaving only "pure content"

### 4\. XML plug-in: tag state machine + Chinese context optimization

`StreamXmlPlugin` Grab with start tag matcher `<tag …>`, the tag name must start with an ASCII letter, followed only by alphanumeric underscores; it is dynamically constructed after hitting `</tag>` End matcher. Two practical details:

- self-closing tag (`<br/>`) is treated as normal text and does not enter XML mode
- Chinese punctuation (,.?!: ()《》) or emoji are allowed after `<` Open the label directly - this is for AI Chinese reply `<think>` This type of tag is made closely following the punctuation/emoji scene

Known limitations (source code readme):**Nested tags with the same name are not supported**。

### 5\. JNI native segmentation: session + triplet

The C++ side is a transplantation of the same set of plug-ins (`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.cpp` etc.), but the driving method is different:`MarkdownSession` holds the plugin table,`push(chars, len)` Feed a piece of UTF-16 and return `vector<Segment>`, each `Segment{type, start, end}`。`type` is with `MarkdownProcessorType` ordinal aligned int constant (`MD_HEADER=0 … MD_PLAIN_TEXT=17, MD_HTML_BREAK=18`），`SEG_BREAK=-1` Is the group boundary sentinel.

There are two types of sessions: Block session installs 11 block-level plug-ins (the order must be the same as `NestedMarkdownProcessor.getBlockPlugins()` Consistent), the Inline session is equipped with 8 inline plug-ins.`globalOffset_` let multiple times `push` The index is globally continuous.

JNI glue (`native_markdown_splitter.cpp` / `native_xml_splitter.cpp`）：`nativeCreateBlockSession` Wait for return `jlong` handle(`reinterpret_cast` pointer),`nativePush` use `GetStringChars` Take UTF-16,`ReleaseStringChars` Released, the result is flattened to 3 times the length `jintArray`. Library name `streamnative`，`System.loadLibrary("streamnative")`, CMake is the SHARED library.

### 6\. Kotlin streaming operator: channel sorting

`nativeMarkdownSplitBySession`(Char/String each set) is the core: every time a character comes from the upstream, it is appended to `fullContent` and `deltaBuffer`;Newline or increment reaches `maxDeltaChars` time `flushDelta()`——Feed the delta to the native session and sort the text into the channel according to the returned triple:`PLAIN_TEXT` Enter the default channel (tag=null), other types press `MarkdownProcessorType` Open/close plug-in channel, each segment is packaged into `StreamGroup(tag, stream)` launch.`SEG_BREAK`(Negative type) Directly close the current group.`initialContent` Parameter used to restore parser state without resending rendered prefixes (rolling back a re-rendered scene). at the end `finally` Cancel scheduled flush tasks, close channels, and destroy native sessions.

## key symbols

| symbol | location | Description |
|---|---|---|
| `StreamPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamPlugin.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamPlugin.kt#L24) | Plug-in interface: processChar/initPlugin/destroy/reset |
| `PluginState` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamPlugin.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamPlugin.kt#L6) | IDLE / TRYING / PROCESSING / WAITFOR |
| `BaseJsonPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/BaseJsonPlugin.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/BaseJsonPlugin.kt#L7) | JSON bracket counting abstract skeleton, emission strategy is implemented by subclasses |
| `StreamJsonPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamJsonPlugin.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamJsonPlugin.kt#L11) | Emit full JSON |
| `StreamPureJsonPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamPureJsonPlugin.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamPureJsonPlugin.kt#L12) | Only emit JSON content characters |
| `StreamMarkdownFencedCodeBlockPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L36) | fence code block |
| `StreamMarkdownInlineCodePlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:143`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L143) | Inline code (equal length backtick) |
| `StreamMarkdownBoldPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:223`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L223) | `**text**` |
| `StreamMarkdownItalicPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:295`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L295) | `*text*` |
| `StreamMarkdownHeaderPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:382`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L382) | `#` Title (1-6) |
| `StreamMarkdownLinkPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:469`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L469) | `[text]`(text in square brackets) + `(url)`(address in parentheses) |
| `StreamMarkdownImagePlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:559`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L559) | `![alt]`(exclamation point + square brackets) + `(url)`(address in parentheses) |
| `StreamMarkdownBlockQuotePlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:666`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L666) | `> ` Quote |
| `StreamMarkdownHorizontalRulePlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:751`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L751) | `---` / `***` / `___` |
| `StreamMarkdownStrikethroughPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:819`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L819) | `~~text~~` |
| `StreamMarkdownUnderlinePlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:892`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L892) | `__text__` |
| `StreamMarkdownOrderedListPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:965`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L965) | `1. ` ordered list |
| `StreamMarkdownUnorderedListPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:1037`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L1037) | `- ` / `+ ` / `* ` unordered list |
| `StreamMarkdownInlineLaTeXPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:1106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L1106) | `$…$` |
| `StreamMarkdownInlineParenLaTeXPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:1175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L1175) | `\(…\)` |
| `StreamMarkdownBlockLaTeXPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:1246`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L1246) | `$$…$$` |
| `StreamMarkdownBlockBracketLaTeXPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:1308`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L1308) | `\[…\]` |
| `StreamMarkdownTablePlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt:1374`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamMarkdownPlugin.kt#L1374) | `\|` table |
| `StreamXmlPlugin` | [`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamXmlPlugin.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/stream/plugins/StreamXmlPlugin.kt#L16) | XML tag stream parsing |
| `NativeMarkdownSplitter` | [`app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeMarkdownSplitter.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeMarkdownSplitter.kt#L38) | JNI encapsulation object, Session handle packaging class |
| `NativeXmlSplitter` | [`app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeXmlSplitter.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeXmlSplitter.kt#L4) | `splitXmlTag(content)` |
| `nativeMarkdownSplitByBlock` | [`app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeMarkdownStreamOperators.kt:419`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeMarkdownStreamOperators.kt#L419) | Block-level streaming segmentation operator |
| `nativeMarkdownSplitByInline` | [`app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeMarkdownStreamOperators.kt:443`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/streamnative/NativeMarkdownStreamOperators.kt#L443) | Inline streaming segmentation operator |
| `MarkdownSession::push` | `app/src/main/cpp/streamnative/StreamOperators.cpp` | Native character-by-character driver |
| `splitByXml` | `app/src/main/cpp/streamnative/StreamOperators.cpp` | Raw XML segmentation |
| `Segment` | [`app/src/main/cpp/streamnative/StreamGroup.h:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/cpp/streamnative/StreamGroup.h#L6) | `{type, start, end}` Triplet |
| `MarkdownProcessorType` | [`app/src/main/java/com/ai/assistance/operit/util/markdown/MarkdownProcessor.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/markdown/MarkdownProcessor.kt#L24) | 19 type enums, with C++ `MD_*` ordinal alignment |

## Input → Process → Output call chain

**Link A: Kotlin universal plug-in (taking XML as an example)**

1. **input**：`Stream<Char>` character stream + `listOf(StreamXmlPlugin())`, such as `ExternalChatResponseSanitizer` of `raw.charStream().splitBy(listOf(StreamXmlPlugin()))`
2. **Process**：`splitBy` Feed each plugin character by character `processChar`；`StreamXmlPlugin` Grab with start tag matcher `<tag>`, dynamically constructed after hitting `</tag>` End the matcher, the return value determines whether each character is emitted or not
3. **output**：`Stream<StreamGroup<StreamPlugin?>>`——Tag segments and ordinary text segments are cut into grouped streams with plug-in tags, and are consumed downstream by groups.

**Link B: Native Markdown streaming segmentation**

1. **input**：`Stream<Char>`(such as AI reply character stream) call `.nativeMarkdownSplitByBlock(flushIntervalMs, maxDeltaChars)`
2. **Process**:Character input `deltaBuffer`, line wrap/threshold reached/timed trigger `flushDelta()` → JNI `nativePush(handle, delta)` → C++ `MarkdownSession::push` Run 11 block-level plugins → Return `(type,start,end)` Triplet → Kotlin sort by type `Channel<String>`
3. **output**：`Stream<StreamGroup<MarkdownProcessorType?>>`——Each Markdown block (title/code block/table/plain text...) is a group with type tag,`WaifuMessageProcessor` Streaming rendering by group

**Link C: Native XML one-time segmentation**

1. **input**: complete string `content` → `NativeXmlSplitter.splitXmlTag(content)`
2. **Process**：JNI `nativeSplitXmlSegments` → C++ `splitByXml` run `StreamXmlPlugin`, type 0=text, type 1=XML segment
3. **output**：`List<List<String>>`, the elements are `[tagName, chunk]` or `["text", chunk]`, for `StructuredAssistantContentParser` parse

## Source

- `app/src/main/java/com/ai/assistance/operit/util/stream/plugins/`：`StreamPlugin.kt`、`BaseJsonPlugin.kt`、`StreamJsonPlugin.kt`、`StreamPureJsonPlugin.kt`、`StreamMarkdownPlugin.kt`(1509 lines, 18 plug-in classes),`StreamXmlPlugin.kt`
- `app/src/main/java/com/ai/assistance/operit/util/streamnative/`：`NativeMarkdownSplitter.kt`、`NativeMarkdownStreamOperators.kt`(line 503),`NativeXmlSplitter.kt`
- `app/src/main/cpp/streamnative/`：`native_markdown_splitter.cpp`、`native_xml_splitter.cpp`、`StreamOperators.cpp`(line 496),`StreamOperators.h`、`StreamGroup.h`、`app/src/main/java/com/ai/assistance/operit/util/stream/plugins/`(Markdown/Xml plug-in C++ porting)
- Caller:[`app/src/main/java/com/ai/assistance/operit/util/StructuredAssistantContentParser.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/StructuredAssistantContentParser.kt#L27)、[`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L116)
- Type enumeration:[`app/src/main/java/com/ai/assistance/operit/util/markdown/MarkdownProcessor.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/markdown/MarkdownProcessor.kt#L24)
