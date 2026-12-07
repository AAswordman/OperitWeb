# Multimodal media linking and capability detection

## Overview

- This page covers `api/chat/llmprovider/` The following 3 files: generation and parsing of image/audio/video/file links in chat messages, and closed-form detection of the model’s multi-modal capabilities.
- In one sentence: Media usage in the chat text `<link type="image" id="...">` This XML-style tag reference,`MediaLinkBuilder` Responsible for generating tags,`MediaLinkParser` Responsible for extracting tags from messages and fetching data from the image pool/media pool;`MediaCapabilityProbe` Use the closed test of "hiding the short code in the picture and letting the model only return the short code" to detect whether the model can really see pictures/listen to audio/watch videos.
- Closed-form probe refers to the test with the only answer: the expected output is a fixed short code, which means it passes without manual judgment.

## A quick look at AI

- **core symbols**：`MediaLinkBuilder`(link generation),`MediaLinkParser`(Link analysis),`MediaLink` / `ImageLink` / `MediaLinkTag`(Analysis results),`MediaCapabilityProbe`(Multimodal capability detection),`matchesImage` / `matchesAudio` / `matchesVideo`(Detection judgment).
- **main entrance**: Generate `MediaLinkBuilder.image/audio/video/file(context, id)`; parse `MediaLinkParser.extractImageLinks(message)` / `extractMediaLinks(message)`;Detection `MediaCapabilityProbe.matchesImage(response)` Wait.
- **Data flow in one sentence**：`MediaLinkBuilder` Generate by id `<link>` Label embedded in message → before sending `MediaLinkParser` Use regular expressions to cut out tags → press type:id to remove duplicates and start from `ImagePoolManager` / `MediaPoolManager` Take base64 → send it to the model; show the hidden code media to the model during detection,`matches*` Compare the reply with the expected code.

## core mechanism

### Link generation (MediaLinkBuilder)

- `image/audio/video(context, id)` use `R.string.conversation_media_*_link` String template generates links by id.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt#L7)
- `file(context, id, fileName)` Fill in the id and XML-escaped file name `conversation_media_file_link` template.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt#L19)
- `escapeXmlAttribute` escape `&` `<` `>` `"` `'` Five characters (the file name must be escaped before entering the XML attribute).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt#L27)

### Link parsing (MediaLinkParser)

- `MediaLink(type,id,base64Data,mimeType,fileName?=null)`: Complete media data.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L7)
- `ImageLink(type,id,base64Data,mimeType)`: Exclusive for pictures, no fileName.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L15)
- `MediaLinkTag(type,id,fileName?=null)`: Lightweight tag, without base64.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L22)
- `LINK_PATTERN` match the entire `<link>` Block: type limited to image\|audio\|video\|file, attribute order is arbitrary,`DOT_MATCHES_ALL + IGNORE_CASE`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L30)
- `isMediaType` Refers to audio\|video\|file (excluding image, the image goes through a separate channel).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L35)
- `extractImageLinks`: skip `id=="error"`, remove duplicates by id, by `ImagePoolManager.getImage(id)` Get the picture, if you can't get it, skip it.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L70)
- `extractImageLinkIds`: The same matching is used to remove duplicates, but the image pool is not searched and only the ID list is returned.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L89)
- `removeImageLinks` Remove image link.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:101`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L101)
- `replaceImageLinks` put `"error"` Replace it with an empty string and the rest `replacer(id)`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L106)
- `hasImageLinks` Determine whether there is an image link.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L116)
- `extractMediaLinks`: Press `type:id` Remove duplicates; if the file type does not have fileName, skip it; `MediaPoolManager.getMedia(id)` Get the number and pass `MediaBase64Limiter.limitBase64ForAi` Limit size.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:118`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L118)
- `extractMediaLinkTags`: Same matching and deduplication, only output without base64 `MediaLinkTag`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:145`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L145)
- `replaceMediaLinks`：`"error"` Replace with an empty string and keep non-media types as they are.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:163`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L163)
- `removeMediaLinks` Remove media links.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:176`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L176)
- `hasMediaLinks` Determine whether a media link exists.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:181`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L181)
- `extractFileName` use `FILE_NAME_ATTRIBUTE_PATTERN` Extracts the filename attribute and unescapes it, or null for whitespace.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:58`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L58)
- `unescapeXml` press `&lt;` `&gt;` `&quot;` `&apos;` finally `&amp;` The order of unescaping (`&amp;` Must be last, avoid double escaping).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:184`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L184)

### Capability detection (MediaCapabilityProbe)

- Purpose: Closed media detection for model configuration/function configuration testing; the expectation code is placed in the test resource, not in the prompt, and the chat analysis prompt is not affected.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L3)
- Detection resources:`test/1.jpg`、`test/1.mp3`、`test/1.mp4`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L10)
- Expected code:`IMAGE_CODE="7K2Q"`、`AUDIO_CODE="375"`、`VIDEO_CODE="M4XP"`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L14)
- All three types of detection prompts require the model to only reply with short codes and not describe the media.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L18)
- `matchesImage` / `matchesVideo`：`alnumUpper(response)` If it is equal to the expected code, it passes.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L39)
- `matchesAudio`: Direct match, or via `extractStrictDigitWords` Convert numerical English words such as "three seven five" into numbers and then match them.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L43)
- `alnumUpper`: Keep only alphanumeric characters and convert them to uppercase letters (tolerate punctuation spaces in multiple model outputs).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L50)
- `extractStrictDigitWords`: Strictly scan; numbers are included directly; English words with numbers need to match letter boundaries; when encountering unmatched letters, null is returned (the entire paragraph is invalid).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L60)

## key symbols

| symbol | Responsibilities |
|---|---|
| `MediaLinkBuilder` | Generate by id `<link>` media label |
| `MediaLinkParser` | Parse media tags from message body |
| `MediaLink` / `ImageLink` / `MediaLinkTag` | Parsing results: with base64/picture-specific/lightweight tags |
| `MediaCapabilityProbe` | Picture/Audio/Video Closed Capability Detection |
| `matchesImage` / `matchesAudio` / `matchesVideo` | Probe reply and expected code comparison |
| `ImagePoolManager` / `MediaPoolManager` | Get the pool of media data by id |
| `MediaBase64Limiter` | Limit base64 size before sending to AI |

## call chain

1. **input**: The text of the chat message contains `MediaLinkBuilder.image(context, id)` generated `<link type="image" id="...">` label.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt#L7)
2. **Process**: Before sending `MediaLinkParser.extractImageLinks(message)` use `LINK_PATTERN` Cut out tags → Skip `"error"`, press id to remove duplicates → `ImagePoolManager` Take base64 (audio/video/file and go `extractMediaLinks`, through `MediaBase64Limiter` limited size).
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt#L70)
3. **output**：`ImageLink` / `MediaLink`(with base64Data + mimeType) is sent to the model; when detecting capabilities, start a new process: show the hidden code media to the model,`MediaCapabilityProbe.matchesImage(response)` Compare the short codes to determine whether the model really has multi-modal capabilities.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt#L39)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaCapabilityProbe.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkBuilder.kt`
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MediaLinkParser.kt`
