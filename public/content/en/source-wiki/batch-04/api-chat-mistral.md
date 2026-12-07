# Mistral Suppliers

## Overview

- This page covers `MistralProvider`(Line 95): Dedicated vendor implementation of the Mistral AI model.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L9)
- Bottom line: it is a subclass of the OpenAI compatible protocol, the only special logic is**Translate the model's tool calls written in XML into tool\_calls in OpenAI format**——Because the Mistral model is used to output `<tool name="..."><param>...</param></tool>` Such markup instead of standard JSON.
- "XML tool call" refers to the tool call represented by the XML tag in the response body of the model; "tool\_calls" is a structured array of tool calls in the OpenAI protocol.

## A quick look at AI

- **core symbols**：`MistralProvider`(Mistral supplier),`parseXmlToolCalls`(XML tool calls parsing rewriting),`generateMistralToolCallId`(Tool call id generated),`unescapeXml`(XML anti-escaping),`ChatMarkupRegex.toolCallPattern` / `toolParamPattern`(match regular).
- **main entrance**：`AIServiceFactory` press `ApiProviderType.MISTRAL` branch construction `MistralProvider`;The key entry at runtime is rewritten `parseXmlToolCalls`。
- **Data flow in one sentence**: Text output by the model → `parseXmlToolCalls` Cut out the XML tool call block and convert it to OpenAI format `tool_calls`(9-digit hash id attached) → The remaining plain text is passed to the standard OpenAI process along with the array of tool calls.

## core mechanism

### Assembly

- Constructor `providerType` Parameter default `ApiProviderType.MISTRAL`, and forwarded to the parent class `OpenAIProvider`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L18)
- AIServiceFactory encountered `ApiProviderType.MISTRAL` Just structure `MistralProvider`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:578`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L578)

### XML tool call parsing

- rewrite `parseXmlToolCalls`: use `ChatMarkupRegex.toolCallPattern.findAll(content)` Find all XML tool call blocks in the text.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L37)
- Return directly when no one is found `Pair(content, null)`: The original text remains unchanged and the tool call is empty.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L41)
- Take each match `groupValues[2]` is the tool name,`groupValues[3]` is the tool body (original text of parameter area).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L49)
- For parameters `toolParamPattern` Match within tool body `<param name="...">...</param>`, the parameter value is `unescapeXml` Load after escaping `JSONObject`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L53)
- The id of each tool call is given by `generateMistralToolCallId(toolName, params, callIndex)` generate.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L59)
- The generated tool call JSON looks like `id` / `type="function"` / `function{name=工具名, arguments=params.toString()}`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L62)
- After processing a match, use `textContent.replace(match.value, "")` Remove the XML fragment from the text.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L71)
- eventually return `Pair(textContent.trim(), toolCalls)`: Remove the plain text after the tool call block and add the tool call array.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L74)

### Tool call id generation

- `generateMistralToolCallId` put `"$toolName:${params.toString()}:$index"` Take it after spelling it into a raw string `hashCode`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L78)
- `hash == Int.MIN_VALUE` Take 0 when , otherwise take the absolute value - to prevent `abs(Int.MIN_VALUE)` Overflow is still negative.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L80)
- The absolute value is converted into a hexadecimal string, and then filtered into lowercase alphanumeric characters.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L81)
- When the result is empty, the bottom line is `"0"`, left complement `0` to 9 digits; if more than 9 digits, the last 9 digits are used.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L84)

### XML escaping

- `unescapeXml` put in order `&lt;`、`&gt;`、`&quot;`、`&apos;` Restore and deal with it last `&amp;`——`&amp;` I put it last to avoid restoring the previous ones. `&` And escaped back.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L89)

### Match regular and parent class hooks

- `ChatMarkupRegex.toolCallPattern` match `<标签名 name="...">...</标签名>` Structure, case is ignored and periods match newlines.[`app/src/main/java/com/ai/assistance/operit/util/ChatMarkupRegex.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/ChatMarkupRegex.kt#L28)
- `toolParamPattern` match `<param\s+name="([^"]+)">([\s\S]*?)</param>`, group 1 is the parameter name, group 2 is the parameter value.[`app/src/main/java/com/ai/assistance/operit/util/ChatMarkupRegex.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/ChatMarkupRegex.kt#L91)
- parent class `OpenAIProvider.parseXmlToolCalls` declared as `open fun`, is to allow each vendor to rewrite their own XML tool call parsing.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt:1729`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt#L1729)

## key symbols

| symbol | meaning |
| --- | --- |
| `MistralProvider` | Mistral dedicated supplier,`OpenAIProvider` Subclasses, core differences in XML tool call parsing |
| `parseXmlToolCalls` | Rewrite: XML tool call block → OpenAI format `tool_calls` \+ plain text |
| `generateMistralToolCallId` | Private: tool name + parameter + serial number → 9-digit 36-digit id |
| `unescapeXml` | Private: XML entity escaping,`&amp;` final processing |
| `ChatMarkupRegex.toolCallPattern` | match `<tool name="...">...</tool>` Regular rules for class calling blocks |

## call chain

1. **Assembly**：`AIServiceFactory` press `ApiProviderType.MISTRAL` branch construction `MistralProvider`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt:578`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt#L578)
2. **parse**: Model output text enters `parseXmlToolCalls` → `toolCallPattern` Find the XML tool call block → match and escape parameters one by one → generate OpenAI format `tool_calls`(each with 9 digit id) → block deleted from text.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L37)
3. **output**: Returns the plain text and tool call array without the tool call block, and hands it over to the standard OpenAI process for continued processing.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt#L74)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MistralProvider.kt`(95 lines, 100% read)
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/AIServiceFactory.kt`(assembly branch)
- `app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/OpenAIProvider.kt`(parent class `open fun` hook)
- `app/src/main/java/com/ai/assistance/operit/util/ChatMarkupRegex.kt`(match regular)
