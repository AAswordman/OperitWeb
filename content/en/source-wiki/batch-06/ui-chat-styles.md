# Chat message styles: Bubble style and Cursor style

## Overview

Operit’s chat interface has two appearance styles:**Bubble style (bubble)**——WeChat-style left and right bubbles, and **Cursor style (cursor)**——Editor-style layout imitating Cursor IDE. Both styles have a dispatch function that routes messages to their respective rendering components by message sender (user/AI/summary); both styles of summary messages share the same implementation.

This page covers `ui/features/chat/components/style/` There are a total of 9 Kotlin files in the bubble, cursor, and common directories.

## A quick look at AI

- **Distribution entrance**：`BubbleStyleChatMessage`（bubble）、`CursorStyleChatMessage`(cursor), both press `message.sender` Three-way distribution:`user` / `ai` / `summary`。
- **AI rendering**：`BubbleAiMessageComposable` / `AiMessageComposable`(cursor); shared `StreamMarkdownRenderer` + `StreamMarkdownRendererState`(Press `message.timestamp` cache).
- **User rendering**：`BubbleUserMessageComposable` / `UserMessageComposable`(cursor); shared `parseMessageContent` Parse rich text tags and attachments.
- **summarize message**：`SummaryMessageComposable`(Common to both styles) - Subdivided separators + click to pop up the details dialog box.
- **Hide placeholder**：`HiddenUserMessagePlaceholderContent`(220.dp wide dashed lines separate placeholder rows).
- **bubble picture background**：`BubbleImageBackgroundSurface` + `BubbleImageStyleConfig` + `BubbleImageRenderMode`(Nine-square grid picture background).
- **Data flow in one sentence**：`ChatMessage.sender` → Distributor → Specific composable (AI uses fluid Markdown rendering, user uses tag parsing) → Surface bubble (rounded corners/glass/image background are mutually exclusive).

## core mechanism

1. **three-way distribution**: Press both distributors `message.sender` routing.`enableDialogs`(default true) is the master switch for pop-up window functions, controlling link preview, attachment preview, summary details and other dialog boxes.
2. **Bubble style visual system**: AI message is left bubble (rounded corners `4,20,20,20` dp, small rounded corners on the upper left), user messages are bubbles on the right (rounded corners `20,4,20,20` dp); the maximum width of bubbles in narrow layout is 85% of the container;`bubbleWideLayoutEnabled` Switch between wide and narrow layouts (wide layout displays avatar + character name + model information header); there are two types of glass mimicry: waterGlass and liquidGlass. They are mutually exclusive, and the picture background is blank when either glass is enabled.
3. **AI message rendering**：`StreamMarkdownRenderer` Responsible for streaming Markdown;`CustomXmlRenderer` Dealing with thought processes and status labels;`ThinkToolsXmlNodeGrouper` Group and collapse tool calls (default `ToolCollapseMode.ALL` Fully folded); when the content contains code blocks/tables/pictures with equal width nodes, the bubbles are rendered with full width; used for streaming messages `markdownStream`, for static messages `content`, sharing the same `rendererState`; When a new message appears, do a 300ms fade-in and move-up animation; a long press on the avatar can trigger a "mention".
4. **Nine palace grid picture background**：`BubbleImageStyleConfig` Configure image URI, crop ratio (clamp 0–0.45), repeat area (default 0.35–0.65), scaling (clamp 0.2–3), and rendering mode.`TILED_NINE_SLICE` The four corners of the mode are fixed, the top and bottom edges are tiled horizontally, the left and right edges are tiled vertically, and the center is tiled bidirectionally;`NINE_PATCH` All nine areas of the pattern are stretched.
5. **User message analysis**：`parseMessageContent` Parse the rich text tags in the message text into structures: memory tags, sender tags, image links (via `ImagePoolManager` Image retrieval, Base64 decoding,`ImageBitmapLimiter` Downsampling), media links, reply quotes, workspace context, attachments (supports two formats: paired tags and self-closing tags); attachments are further divided into tail attachments (continuous attachment blocks at the end of the message, right-aligned display) and inline attachments (retained in the text as `@filename`）。
6. **Cursor style differences**: AI messages have a "Response" title bar, and the character name/model name/service provider are spliced on the right side according to preference; user messages have a "Prompt" ("Prompt by X" when sending on behalf of the sender) title; supported `overrideStream` Parameters cover the message flow; tool output folding follows user preferences: the Cursor version reads preferences from displayPreferencesManager.toolCollapseMode and transmits them transparently to ThinkToolsXmlNodeGrouper, instead of forcing folding (the "persistent folding execution mode" noted in the KDoc here has expired). Pay attention to the behavior difference: when the pop-up window is closed, the bubble-style link will not respond directly when clicked, while the Cursor-style link will fall back to the system browser to open.
7. **summarize message**: Rendered as a subdivided divider (In the center is the Info icon + the rounded logo of the label), click to pop up the details dialog box (16.dp rounded corners, 8.dp shadow, maximum content area 400.dp scrollable), editable/deleted at the bottom, and double confirmation for deletion.
8. **Hide user message placeholder**: The hidden user message is rendered as a 220.dp wide placeholder row, with theme color 28% transparency dividers on both sides, and the badge copy in the center.

## key symbols

| symbol | function |
|---|---|
| `BubbleStyleChatMessage` / `CursorStyleChatMessage` | Two styles of message distribution portals |
| `BubbleAiMessageComposable` / `AiMessageComposable` | AI message rendering component |
| `BubbleUserMessageComposable` / `UserMessageComposable` | User message rendering component |
| `SummaryMessageComposable` | Summary message (common to both styles) |
| `StreamMarkdownRenderer` / `StreamMarkdownRendererState` / `rememberRevisableTextStream` | Streaming Markdown rendering |
| `CustomXmlRenderer` / `ThinkToolsXmlNodeGrouper` / `ToolCollapseMode` | Thought Process and Tool Output Rendering |
| `BubbleImageStyleConfig` / `BubbleImageRenderMode` / `BubbleImageBackgroundSurface` | Nine palace grid picture background |
| `parseMessageContent` / `MessageParseResult` / `AttachmentData` / `AttachmentTag` | User message tag parsing and attachment display |
| `HiddenUserMessagePlaceholderContent` | Hide placeholder rows for user messages |
| `enableDialogs` | Pop-up function master switch |
| `heightMemory` | Message height memory for scroll positioning |

## input → process → output

1. **input**：`ChatMessage`（`sender` / `content` / `contentStream` / `roleName` / `modelName` / `provider` fields) + theme preferences (rounded corners switch, font, glass effect, wide and narrow layout, etc.).
2. **Process**: Dispenser press `sender` Routing to three rendering components → AI message routing `StreamMarkdownRenderer` Streaming rendering (including XML thinking blocks, tool folding, link preview), user message routing `parseMessageContent` Parse tags and attachments → Put on Surface bubbles (choose one of three options: rounded corners / glass mimicry / image background, mutually exclusive logic); highly experienced `onSizeChanged` write `heightMemory`。
3. **output**: Left and right message bubbles on the screen (bubble style) / Cursor style entries / summary separator bars; click behavior (link preview, attachment preview, summary details) is affected by `enableDialogs` Gating.

## Source

- Source code: Operat @ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`，`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/style/`。
- Torrent files (9, 100% full text reading):`bubble/BubbleStyleChatMessage.kt`(line 101),`bubble/BubbleAiMessageComposable.kt`(line 692),`bubble/BubbleImageBackgroundSurface.kt`(Line 822),`bubble/BubbleUserMessageComposable.kt`(line 1103),`common/HiddenUserMessagePlaceholderContent.kt`(line 50),`cursor/CursorStyleChatMessage.kt`(line 80),`cursor/AiMessageComposable.kt`(line 225),`cursor/SummaryMessageComposable.kt`(line 203),`cursor/UserMessageComposable.kt`(line 747).
