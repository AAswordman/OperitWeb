## Overview

> ⚠️Status: Out of maintenance. This page records the vendor's final implementation of Operit v1.12.2. It is for archival purposes only and is not recommended for use in new configurations.

`MNNProvider` It is implemented by the on-device (on-device) supplier of Operit, where large models run locally on the mobile phone and do not go through the network. It directly uses the MNN official LLM engine for inference on the device.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L35)

it implements `AIService` interface.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L45)

Why is it there: Cloud providers need to be connected to the Internet and equipped with API Keys; MNN providers allow mobile phones to run conversations offline, at the cost of users downloading the model themselves, and the performance of the mobile phone determines the inference speed.

it implements `AIService` interface, so the upper layer calls it in the same way as calling the cloud provider: send messages to get streaming output, test connectivity, and release resources.

## A quick look at AI

- `MNNProvider` — MNN end-side inference `AIService` Implementation, single file 1021 lines
- `getModelDir` — Model directory location: public download directory Download/Operit/models/mnn/model name
- `initModel` — Lazy initialization: Verify directory and configuration → Select hardware backend → Build `MNNLlmSession`
- `sendMessage` — Main entrance: Multi-modal preprocessing → Historical clipping → `generateStream` streaming reasoning
- `preprocessMultimodalText` — Convert images/audio/videos into local temporary files and then spell them into tags recognized by MNN
- `trimHistoryToTokenBudget` — When the budget exceeds the budget, the old history will be cut into two parts, and the first system will be retained.
- `applyModelParameters` — Sampling parameter mapping (top\_p→topP, etc.) `setConfig` Take effect
- `testConnection` — Connectivity check: directory, four key files, actual initialization model
- `getModelsList` — Scan downloaded local models from a fixed directory
- `release` — Release native inference resources
- Main entry function:`sendMessage`
- Data flow direction in one sentence: user messages → multi-modal preprocessing into local file tags → history clipping based on token budget → `MNNLlmSession.generateStream` Token-by-token callback → emit directly or convert XML and then emit.

## core mechanism

### Where to place the model and how to initialize it

`getModelDir` Fix the model directory to Download/Operit/models/mnn/model name in the public download directory.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L55)

`initModel` Only initialize (lazy loading) when it is really needed for the first time, running on the IO thread: first check the existence of the model directory, and then check whether there is llm\_config.json in the directory. If one is missing, an error will be returned directly.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:132`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L132)

The hardware backend consists of construction parameters `forwardType` Decision: 0 for cpu, 3 for opencl, 4 for auto, 6 for opengl, 7 for vulkan; if an unknown value is passed, write a warning and use cpu.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:158`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L158)

The memory mode follows the backend: vulkan/opencl/opengl uses normal memory mode (the comment is written to avoid Clone errors), and CPU uses memory-saving low memory mode.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L175)

Temporary files such as KV cache during inference are placed in the application cache directory. `cacheDir`/mnn\_cache, the directory will be created if it does not exist.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L183)

`MNNLlmSession.create` Create sessions with low precision, trading speed for precision.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:194`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L194)

### How to calculate Token

Prioritize using the one that comes with session `countTokens` Calculation is based on real word segmentation; if the session has not been established or has failed, a guaranteed number is estimated based on 4 characters and approximately 1 token.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L219)

The maximum number of tokens in the model is read from max\_all\_tokens in llm\_config.json. If it cannot be read or the file is missing, press 2048.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:236`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L236)

Model capabilities (whether visual/audio support) are read from llm\_config.json, and cached in `cachedModelIsVisual`/`cachedModelIsAudio` in the field.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L270)

### Multi-modal: convert to local file first

MNN only understands text and local file paths, so images, audio, and videos must be preprocessed first.`preprocessMultimodalText` Determine which modalities are allowed based on model capabilities and structure switches, and delete those that are not supported directly.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:350`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L350)

The picture is taken from the picture pool and written in base64 into a temporary file. `MediaLinkParser` Replace with img tag plus path.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:388`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L388)

Audio first `transcodeToWav16kMono` use `FFmpegUtil` Convert to 16k mono wav, and then package it into audio tag; if the transcoding fails, use the original path.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:322`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L322)

The video is extracted one frame (reduced to 640 pixels wide), the audio is converted, and the two segments are put together.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:418`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L418)

base64 writes temporary files by `writeBase64ToTempFile` Responsible for deleting the semi-finished product and returning empty when it fails.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:306`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L306)

The request ends at `finally` Delete all multi-modal temporary files generated this time.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:745`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L745)

### Historical clipping: If the budget exceeds the budget, old news will be cut into two parts

`trimHistoryToTokenBudget` First calculate the number of tokens in the entire history, and return them as they are if they are not exceeded; if they are exceeded, use binary search to cut off the previous old rounds, and the first system message will be retained forever.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L435)

The max\_tokens parameter defaults to 512 and the upper limit is 8192.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:659`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L659)

The budget left for prompt = the maximum number of tokens in the model − the number of newly generated tokens, at least 128.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:660`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L660)

### Tool calls go through the internal channel

`shouldUseInternalToolCall` request `enableToolCall` is true and there is indeed a tool available.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:526`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L526)

When calling internal tools, the history `StructuredToolCallBridge.buildMnnChatHistory` Build, otherwise flatten with normal.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:650`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L650)

`applyRequestJinjaContext` Responsible for writing jinja context into session.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:530`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L530)

The context contains the thinking switch and the tools array. `setConfig` Write, throw exception if failed.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:555`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L555)

The inference output is buffered first and then processed after `StructuredToolCallBridge.convertToolCallPayloadToXml` Convert it to XML format and emit it to the upper layer.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:721`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L721)

### Sampling parameter mapping

`applyModelParameters` Only enabled parameters are processed.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:816`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L816)

Mapping rules:`temperature` Direct transmission,`top_p`→`topP`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:825`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L825)

`top_k`→`topK`，`min_p`→`minP`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:835`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L835)

Three types of penalties (presence/frequency/repetition) are unified into MNN's `penalty`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:843`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L843)

max\_tokens is extracted separately from the parameters as `requestedMaxNewTokens`(default -1).[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:655`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L655)

This value is passed in as a build cap `session.generateStream`。[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:686`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L686)

write simultaneously `configMap['max_new_tokens']`, enter the parameter configuration table.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:848`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L848)

Advanced sampling parameters `tfsZ`、`typical` Direct passthrough.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:856`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L856)

Advanced sampling parameters `n_gram`、`ngram_factor` Direct passthrough.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:866`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L866)

If the parameter set is not empty, it will be spelled into JSON. `setConfig`, only a warning will be recorded on failure and no exception will be thrown.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:941`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L941)

### Connectivity check and model list

`testConnection` Do connectivity checks and run on the IO thread.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:752`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L752)

It summarizes the model directory file size and checks one by one whether the four key files llm.mnn, llm.mnn.weight, llm\_config.json, and tokenizer.txt exist.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:774`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L774)

The final inspection will actually adjust the `initModel` Initialize the model once.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:787`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L787)

`getModelsList` Don’t go online, call directly `ModelListFetcher.getMnnLocalModels` Scan the downloaded models in the fixed directory.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:1002`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L1002)

`release` release `llmSession` The native memory is empty.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:1011`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L1011)

`cancelStreaming` Set the cancellation flag and call `llmSession?.cancel()` Immediately interrupt the underlying reasoning.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L97)

## key symbols

| symbol | Responsibilities |
|---|---|
| `MNNProvider` | MNN end-side reasoning `AIService` realize |
| `getModelDir` | Spell out the model directory path (download directory/Operit/models/mnn/model name) |
| `initModel` | Lazy initialization: Verification → Select backend → Create `MNNLlmSession` |
| `MNNLlmSession` | MNN official LLM session (native inference entrance, external module) |
| `sendMessage` | The main entrance for sending messages and returning the streaming string stream |
| `generateStream` | Session streaming reasoning method, token-by-token callback |
| `preprocessMultimodalText` | Multimodal content to local file tags |
| `trimHistoryToTokenBudget` | token budget bisection clipping history |
| `flattenTypedHistory` | PromptTurn to role/content tuple |
| `applyRequestJinjaContext` | Write to jinja context via setConfig |
| `applyModelParameters` | Sampling parameter mapping and setConfig takes effect |
| `testConnection` | Connectivity check |
| `getModelsList` | Scan local downloaded models |
| `cancelStreaming` | Set the cancel flag and interrupt the underlying reasoning |
| `release` | Release native resources |

## call chain

1. **input**: Upper tone `sendMessage`, passing in PromptTurn history, model parameters, tool list, etc.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:599`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L599)
2. **Process**：`initModel` Lazy initialization of the model.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:620`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L620)
3. **Process**：`applyModelParameters` Apply sampling parameters.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:816`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L816)
4. **Process**: Each round of messages is converted into local file tags through multi-modal preprocessing. If the history is flattened and the budget is exceeded, `trimHistoryToTokenBudget` Cut in half.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L435)
5. **Process**：`applyRequestJinjaContext` Write to jinja context.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:530`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L530)
6. **output**：`session.generateStream` Callback by token, emit directly in non-tool calling mode, buffer in tool calling mode, then convert to XML and then emit.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:687`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L687)
7. **output**：`LocalGenerationEnd.end` Unify the ending (usage reporting/cancellation/throw error on failure), and finally delete this multi-modal temporary file.[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:711`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L711)

## Source

- Class definition:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L35)
- Model directory:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L55)
- Initialization:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:132`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L132)
- Backend mapping:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:158`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L158)
- Token count:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L219)
- Multimodal preprocessing:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:350`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L350)
- Historical clipping:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L435)
- Main entrance:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:599`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L599)
- Streaming reasoning:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:687`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L687)
- Connectivity check:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:752`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L752)
- Parameter mapping:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:816`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L816)
- Model list:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:1002`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L1002)
- Resource release:[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt:1011`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/MNNProvider.kt#L1011)
