# Text-to-speech (TTS) service

## Overview

TTS (Text-to-Speech, text-to-speech) is a service that turns text into playable audio. Operit's voice reading all uses this layer: chat replies, notification broadcasts, and long text reading all call the same entrance.

This layer provides 9 speech engines: Android system comes with TTS, general HTTP TTS, Beanbao, MiniMax, MiMo, silicon-based flow, OpenAI HTTP, OpenAI Realtime WebSocket, and locally running VITS (offline speech synthesis based on ONNX Runtime). The upper-level business only recognizes `VoiceService` Interface, not aware of specific engines.

## A quick look at AI

**Core symbol list**

- Interface:`VoiceService`(unified contract),`Voice`(Tone data type)
- Factory:`VoiceServiceFactory`、`VoiceServiceType`(9 enumeration values)
- Generic HTTP base class:`HttpVoiceProvider`、`HttpTtsResponsePipelineStep`(6 pipeline steps),`TtsException`
- Each engine provider:`DoubaoVoiceProvider`、`MiniMaxVoiceProvider`、`MimoVoiceProvider`、`SiliconFlowVoiceProvider`、`OpenAIVoiceProvider`、`OpenAIRealtimeVoiceProvider`、`VitsVoiceProvider`、`SimpleVoiceProvider`(filename `AccessibilityVoiceProvider.kt`）
- Play and Tools:`QueuedTtsPlayback`(dual queue player),`VoiceListFetcher`(Remote tone list pull)

**main entrance**：`VoiceServiceFactory.getInstance(context)` Return to singleton according to current TTS profile `VoiceService`；`createVoiceService` press `VoiceServiceType` Distribution construct.

**Data flow in one sentence**：Text → Factory selects Provider according to configuration → Provider turns text into audio bytes (network request or local inference) → Audio is placed on disk as a temporary file → `QueuedTtsPlayback`/`MediaPlayer` Serial playback.

## core mechanism

### 1\. Unified interface and factory selection

`VoiceService` Define contracts for all engines:`initialize()` initialization,`speak(text, interrupt, rate, pitch, extraParams)` read aloud,`stop/pause/resume` playback control,`shutdown` release resources,`getAvailableVoices/setVoice` tone management, and `isInitialized`、`isSpeaking`、`speakingStateFlow` Three status exposure points.`speak` of `interrupt` Default `true`, indicating that a new request interrupts the content being played.

`VoiceServiceFactory` Is an object singleton.`createVoiceService` use `runBlocking` Synchronously read the current TTS profile, and then use when to map 9 types `VoiceServiceType` To the specific Provider: SIMPLE\_TTS→System TTS, HTTP\_TTS→General HTTP, DOUBAO\_TTS/MINIMAX\_TTS/MIMO\_TTS→Respective Provider, SILICONFLOW\_TTS, OPENAI\_TTS, OPENAI\_WS\_TTS (Realtime), and VITS\_TTS each have their own implementation.`getInstance` Cache singleton, shutdown the old instance and rebuild it when profile id changes.

### 2\. Universal HTTP TTS and response pipeline

`HttpVoiceProvider` It is the open base class, which abstracts "adjusting any HTTP TTS interface" into a configuration driver:`TtsHttpConfig` There are URL templates, HTTP methods, request body templates, request headers, API Keys, response pipelines, etc. Doubao, MiniMax, and MiMo all reuse it (inherited or internally delegated).

Four checks are made during initialization: the URL template is not empty; the template must contain `{text}` Placeholder (see request body template for POST, URL for GET); URL starts with `http://`/`https://` Beginning; each step of the response pipeline is of legal type.`setConfiguration` Forced after updating configuration `_isInitialized=false`, next time `speak` Reinitialize.

response pipeline (`HttpTtsResponsePipelineStep` List) to solve the problem of "different interface return formats", there are 6 steps in total:`parse_json`(parse JSON),`pick`(Extract child nodes by path, such as `data.audio`、`choices[0].message.audio.data`）、`parse_json_string`(Parse the string into JSON),`http_get`(Pull the string as a URL twice),`http_request_from_object`(Send GET/POST according to object description),`base64_decode`(Base64 decoded into audio bytes). When the pipeline is empty, the original response bytes are used directly; if the final result is not binary, an error will be thrown.

Request process:`speak` Give the request first `QueuedTtsPlayback`;Check the work protocol first `audioCache`(Memory mapping, the key is spliced by text hash + speaking speed + pitch + timbre + parameters), if it hits and the file exists, it will be reused directly; if it doesn’t hit, it will send an HTTP request and POST `{text}/{rate}/{pitch}/{apiKey}/{model}/{locale}/{uuid}/{voice}` Fill in the request body template with placeholders, and fill in the URL with GET.`extraParams` Each key of can also be used as a placeholder. Automatically added when apiKey is not empty and the request header is not configured with Authorization `Bearer` header; request log file `HttpLogSanitizer` Desensitization. The audio is first downloaded to cacheDir. `tts_<uuid>.bin` Play again.

### 3\. Differences among cloud providers

- **bean bag**（`DoubaoVoiceProvider`): endpoint fixed `https://openspeech.bytedance.com/api/v1/tts`, cluster default `volcano_tts`, default tone `BV700_V2_streaming`, there is only one tone in the built-in list. The pipeline is parse\_json→pick(`data`)→base64\_decode. The request body is organized into four sections of app/user/audio/request in beanbao v1 format;`initialize`/`speak` Each time the configuration is rebuilt,`extraParams` of `voice`/`cluster` Default can be overridden.
- **MiniMax**（`MiniMaxVoiceProvider`）：endpoint `https://api.minimaxi.com/v1/t2a_v2`, model default `speech-2.8-hd`, default tone `male-qn-qingse`. The interface returns the audio URL instead of bytes, and the pipeline is parse\_json→pick(`data.audio`)→http\_get secondary pull. Throw it directly when apiKey is empty `TtsException`。
- **MiMo**（`MimoVoiceProvider`）：endpoint `https://api.xiaomimimo.com/v1/chat/completions`, model `mimo-v2.5-tts`, built-in 9 sounds. The request is in OpenAI chat completions format (including audio.format=wav), and the apiKey is `api-key` Request header. pipeline from `choices[0].message.audio.data` Base64 decoded after extraction.
- **silicon based flow**（`SiliconFlowVoiceProvider`): Don’t use the base class, use it yourself `HttpURLConnection` Realize. Fixed address `https://api.siliconflow.cn/v1/audio/speech`, output mp3/32000Hz. Built-in 8 Chinese sounds (alex/benjamin/charles/david/anna/bella/claire/diana), the default is charles. voice value passing rules:`speech:` The user-defined tone at the beginning is used directly, otherwise it is spelled as `model:voice`. When inputting, HTML tags are stripped off using regular expressions, and empty text is skipped.
- **OpenAI HTTP**（`OpenAIVoiceProvider`): direct adjustment `/audio/speech`, 6 built-in sounds (alloy/echo/fable/onyx/nova/shimmer). Initialization verification endpoint contains `/audio/speech`; Speech rate clamped 0.25\~4.0; Audio is placed to disk according to the response header extension (whitelist mp3/opus/aac/flac/wav/pcm), and the file name is `openai_tts_<uuid>.<ext>`; Automatically delete files after playing.
- **OpenAI Realtime**（`OpenAIRealtimeVoiceProvider`): Use WebSocket long connection (read timeout 0, ping 20 seconds). Start after establishing connection `conversation.item.create` Send again `response.create`;The audio arrives as a base64 delta event stream, is put into the byte buffer, and after completion, the handwritten 44-byte WAV header is encapsulated into a wav file for playback. The output is fixed PCM/24000Hz/mono, and the speech rate is clamped 0.25\~1.5.

### 4\. Local engine: system TTS and VITS

`SimpleVoiceProvider`(The file name is `AccessibilityVoiceProvider.kt`, the class name is inconsistent with the file name) encapsulates the Android system `TextToSpeech`. use `ArrayDeque` Maintain the queue to be read aloud,`UtteranceProgressListener` Track the start/end/error of each segment and use `onRangeStart` Record the character offset of the current segment that has been read - this is the basis for pause/resume to be able to resume playback at breakpoints: when paused, the "remaining part of the current segment + subsequent queue" is intercepted, and when resuming, the first segment FLUSH (cleared and then played) and the rest ADD (appended).

`VitsVoiceProvider` It is purely local offline TTS and runs the VITS/Piper model based on ONNX Runtime. The model is provided in the form of "package": directory or zip. When decompressing the zip, canonical path verification is performed to prevent ZipSlip (compressed package path traversal attack). The decompression cache directory name takes the first 16 digits of "path\|length\|modification time" sha256. Four steps of initialization: locate the package file (manifest \> explicit path \> automatic inference, 0 or more candidates will throw an error) → parse runtime configurations such as sample\_rate → select candidates by input name (`input`/`input_ids`/`ids`/`text`/`x` etc.) Bind model input → Create session. The text is first segmented into words and converted into token ids (supporting both dictionary longest matching and symbol table frontends), and the inference output float array is converted into 16-bit PCM (clamped to ±1), using `AudioTrack` Streaming.

### 5\. Queue playback and interruption

`QueuedTtsPlayback` Is an internal dual-queue player:`speakQueue`(Unbounded Channel) receives requests,`playbackQueue`(Capacity 1) Guaranteed to play only one section at a time.`stopGeneration`(AtomicLong) is a generational counter for interruptions -`interrupt=true` New requests for the new generation will clear both queues and invalidate all requests for the old generation. Each request comes with `CompletableDeferred`, the caller waits for the playback to end, and throws it to the caller when an exception occurs.`shutdown` Release the MediaPlayer, cancel the coroutine domain, and close the Channel.

### 6\. Remote tone list

`VoiceListFetcher` Is the object tool: spell out 3 candidate paths by endpoint (`/v1/audio/voices`、`/v1/voices`、`/voices`, first use regular expressions to truncate the version number), GET with Bearer header one by one, the first one to return a non-empty list wins; parsing compatible `data` or `voices` Array; remove duplicates by id, and keep the one with more complete fields in case of conflict.

## key symbols

| symbol | role |
|---|---|
| `VoiceService` | Unified interface for all speech engines |
| `VoiceServiceFactory.getInstance` | Return to the main entrance of the singleton according to the current profile |
| `VoiceServiceType` | Enumeration of 9 engine types |
| `HttpVoiceProvider` | Generic HTTP TTS base class (configuration driver) |
| `HttpTtsResponsePipelineStep` | Definition of 6 response pipeline steps |
| `TtsException` | TTS custom exception, carrying HTTP status code and error body |
| `QueuedTtsPlayback` | Dual queue serial player, managing queuing and interrupting |
| `DoubaoVoiceProvider` / `MiniMaxVoiceProvider` / `MimoVoiceProvider` | Three cloud providers that reuse base classes |
| `SiliconFlowVoiceProvider` | Silicon-based flow independent implementation (HttpURLConnection) |
| `OpenAIVoiceProvider` | OpenAI `/audio/speech` Straight tune |
| `OpenAIRealtimeVoiceProvider` | OpenAI Realtime WebSocket streaming |
| `SimpleVoiceProvider` | Android system TTS package (file `AccessibilityVoiceProvider.kt`） |
| `VitsVoiceProvider` | Native ONNX VITS offline synthesis |
| `VoiceListFetcher` | Remote tone list pulling and deduplication |

## call chain

Take "the user clicks to read aloud, and the Beanbao engine will make a sound" as an example:

**input**

1. Business layer call `VoiceServiceFactory.getInstance(context)`, the factory reads the current TTS profile and finds that the type is `DOUBAO_TTS`, construct `DoubaoVoiceProvider` And cache the singleton.
2. Business layer call `provider.speak("你好", interrupt=true)`, requesting entry `QueuedTtsPlayback.speakQueue`, the request for the old generation is invalidated.

**Process**

3. The work coroutine takes the request from the queue and checks first `audioCache`, if not hit, adjust `fetchAudioFromServer`: put `{text}` Wait for the placeholders to be filled in the beanbao request body template, and POST to `https://openspeech.bytedance.com/api/v1/tts`。
4. The response is pipelined parse\_json→pick(`data`)→base64\_decode, get the audio bytes, and the disk is `tts_<uuid>.bin`, recorded in the cache.

**output**

5. `playbackQueue` Remove audio files,`MediaPlayer` Play (CONTENT\_TYPE\_SPEECH), release the player in finally after playing; the caller's `CompletableDeferred` done,`speak` Return.

## Source

- Repository: Operit, commit `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`（v1.12.2）
- Source code directory:`app/src/main/java/com/ai/assistance/operit/api/voice/`(15 files)
  - `VoiceService.kt`、`VoiceServiceFactory.kt`、`TtsException.kt`
  - `HttpVoiceProvider.kt`、`HttpTtsResponsePipelineStep.kt`
  - `DoubaoVoiceProvider.kt`、`MiniMaxVoiceProvider.kt`、`MimoVoiceProvider.kt`
  - `OpenAIVoiceProvider.kt`、`OpenAIRealtimeVoiceProvider.kt`、`SiliconFlowVoiceProvider.kt`
  - `AccessibilityVoiceProvider.kt`(Class `SimpleVoiceProvider`）、`VitsVoiceProvider.kt`
  - `QueuedTtsPlayback.kt`、`VoiceListFetcher.kt`
- Atomic facts:`api-voice.facts.json`(194 items); Code walkthrough:`api-voice.quality.json`(7 items)
