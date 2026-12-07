# ui-floating (floating window interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/floating/`(28 Kotlin files, 8,093 lines) + `ui/pet/AvatarEmotionManager.kt`(108 lines, reasoning about levitating pet expressions, supplemented in this round, originally excluded according to the outline) @ `dbf71916`

> Covers six forms of Operit floating windows: window chat (can be dragged and zoomed), chat ball, voice ball, full-screen voice dialogue, result bubble, screen circle OCR; as well as shared status container, speech recognition/TTS interaction, and independent theme.

## Overview

The floating window is Operit's permanent entrance that floats on top of other applications. It has six forms:

- **window chat**: A draggable, resizable small chat window with a title bar (history/full screen/minimize/return to main app/close), message list and bottom input bar.
- **chat ball**: The small ball on the desktop, click it to expand into a window chat; after the AI replies, it will pop up the result bubble first, and then automatically retract the ball after 3 seconds.
- **speech ball**: Click to directly enter the full-screen voice conversation, also using Siri-style dynamic sphere rendering.
- **Full screen voice/conversation**: Full-screen immersive interface, with an input bar with a luminous border at the bottom, supporting press and hold to speak, voice waveform visualization, and text recognition editing.
- **result bubble**: A lightweight bubble that displays the last AI reply in the voice ball scene. Click to return the ball.
- **Screen selection OCR**: Take a screenshot first, circle the area on the screenshot for OCR recognition, and bring the recognized text back to the chat as an attachment.

The six forms are composed of `FloatingChatWindow` Unified scheduling switching, different transition animations are played according to the direction when switching (window ↔ full screen is 220ms zoom fade, in and out ball mode is explosive zoom). All forms share one `FloatContext` State container, speech recognition/TTS/audio focus is encapsulated in `SpeechInteractionManager` inside.

## A quick look at AI

- **Core symbol list**：FloatingMode、FloatingChatWindow、FloatContext、rememberFloatContext、FloatingChatBallMode、FloatingVoiceBallMode、FloatingResultDisplay、SiriBall、BallParticles、SpeechInteractionManager、FloatingFullscreenMode、FloatingFullscreenModeViewModel、XmlTextProcessor、BottomControlBar、MessageDisplay、EditPanel、WaveVisualizerSection、FloatingChatWindowMode、FloatingChatWindowModeViewModel、FloatingChatWindowInputControls、FloatingAttachmentPanel、ResizeEdge、FloatingScreenOcrScreen、FloatingWindowTheme、AvatarEmotionManager、analyzeEmotion、inferEmotionFromText、extractMoodTagValue、stripXmlLikeTags。
- **main entrance**: FloatingChatWindow() → AnimatedContent is distributed according to currentMode → six forms composable.
- **Data flow in one sentence**: User gesture/voice input → Various forms of ViewModel or FloatContext callback (onSendMessage/onModeChange) → ChatCore processing of chatService → inputProcessingState/messages reflow → Compose reorganization and refresh interface.

## core mechanism

### 1\. Six forms and main entrance

`FloatingMode` is an enumeration of floating window shapes, defining 6 values ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingMode.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingMode.kt#L4)）。

`WINDOW` for window chat,`BALL` For the chat ball,`VOICE_BALL` For the speech ball,`FULLSCREEN` for full screen voice/conversation,`RESULT_DISPLAY` for the result bubble,`SCREEN_OCR` Circle OCR for the screen ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingMode.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingMode.kt#L4)）。

`FloatingChatWindow` Is the main entrance of the floating window composable ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt#L70)）。

Entry parameters `currentMode`/`previousMode` The default is `WINDOW`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt#L79)）。

For entrance `AnimatedContent` press `currentMode` Switch between six interfaces and only listen `currentMode`, to avoid accidentally triggering the switching animation when the message is updated ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt:157`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt#L157)）。

Use 220ms scaling (initialScale 0.92) + fade in and out for window ↔ full screen switching; 150ms delay for the ball to appear explosively from scale 0 when in other forms → ball; 100ms delay for the new interface to expand from scale 0 when ball → other forms; 250ms crossfade between balls ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt:175`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt#L175)）。

`BALL` Click within the branch `previousMode` Distinguish between rendering a chat ball or a speech ball to ensure that the shape is consistent when returned ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt:208`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt#L208)）。

The content of the floating window passes `CompositionLocalProvider` provide `LocalThemePreferenceSnapshot` topic snapshot ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt:155`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt#L155)）。

### 2\. FloatContext shared state container

`rememberFloatContext` It is the construction entrance of the floating window shared state container ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L22)）。

The construction parameters include `previousMode`(default WINDOW),`onModeChange`、`saveWindowState` Wait for callback ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L36)）。

All callbacks `rememberUpdatedState` Hold the latest value and avoid treating callbacks as `remember` The key causes the instance to be rebuilt ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:85`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L85)）。

`SideEffect` Write back the latest callback `floatContext.onModeChange` and other fields to ensure that the latest callback is always available in the closure ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L105)）。

`FloatContext.previousMode` use `mutableStateOf` Save the previous form for use when OCR and other forms return ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:172`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L172)）。

`pendingScreenSelection` Mark and circle the OCR to automatically check the "Screen Content" attachment after returning ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:196`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L196)）。

### 3\. Ball mode: chat ball / voice ball / result bubble

`FloatingChatBallMode` Click to enter `WINDOW` Window form ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingChatBallMode.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingChatBallMode.kt#L19)）。

`FloatingVoiceBallMode` Click to enter directly `FULLSCREEN` Full screen voice mode ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingVoiceBallMode.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingVoiceBallMode.kt#L19)）。

After the AI reply is completed, the ball cuts `RESULT_DISPLAY` Display the results and automatically reply after 3 seconds `BALL`, check that the current state is still the result state before switching back to prevent the user from manually switching ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingVoiceBallMode.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingVoiceBallMode.kt#L27)）。

`SiriBall` It is a sphere rendering composable shared by chat ball/voice ball ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt#L47)）。

The sphere uses Canvas to draw 4-color light spots (main blue 0xFF0A84FF, purple, pink, cyan), with a 15-second slow rotation and a 3-second breathing scaling animation, and there are 3 layers of sound wave diffusion rings on the outer circle ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt#L53)）。

Built-in sphere rendering `SpeechInteractionManager`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt#L67)）。

The speech recognition results are `PromptFunctionType.VOICE` by `onSendMessage` send([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt#L72)）。

When the ball is in the Loading state and AI processing is complete (`InputProcessingState.Completed`) triggered when `onTriggerResult` Cut result bubble ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt#L108)）。

`FloatingResultDisplay` Display the last AI message ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt#L25)）。

Displayed when there is no message `floating_hello` Copywriting ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt#L31)）。

Click on the bubble to return `BALL`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt#L46)）。

Spherical particles trail at `LaunchedEffect(Unit)` Chinese use `while(true)`+`withFrameNanos` Update frame by frame ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/BallParticles.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/BallParticles.kt#L116)）。

### 4\. Voice interaction: SpeechInteractionManager

`SpeechInteractionManager.startListening` It is the voice monitoring entrance ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:121`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L121)）。

Identify and go `SpeechServiceFactory`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:58`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L58)）。

Identify configuration `continuousMode` with `partialResults` are all true([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:166`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L166)）。

Retry within the coroutine when startup fails, up to 12 times ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:160`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L160)）。

`handleRecognitionResult` Processing of recognition results: When the new text is not a continuation of the prefix of the previous part of the text, use "." `latestPartialText` Spelling cumulative text ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L219)）。

There will be 2000ms of silence during recognition and the accumulated text will be automatically sent ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:228`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L228)）。

After stopping listening, there is still a 3000ms fallback timeout to send ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:280`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L280)）。

`stripWakePhrasePrefixIfNeeded` Remove the wake word prefix in the recognition text (supports regular configuration) ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:243`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L243)）。

Clear every time you start monitoring `latestPartialText`, it is also cleared after the sending is completed to avoid cross-round conversations ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:134`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L134)）。

### 5\. Full-screen voice dialogue

ui layer `FloatingFullscreenMode` It is just forwarded to the function of the same name in the screen package, which is actually implemented in `FloatingFullscreenScreen.kt`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/FloatingFullscreenMode.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/FloatingFullscreenMode.kt#L20)）。

Full screen voice ViewModel for use `isWaveActive` Whether the marker is in phonetic mode (wavy mode) ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L49)）。

`enterWaveMode` Enter voice mode ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:330`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L330)）。

`exitWaveMode` Exit voice mode ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:357`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L357)）。

Before AI round starts `prepareVoiceCaptureForAiTurn` Pause recording to avoid recording the AI’s own voice ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L144)）。

`awaitAiTurnAndResumeVoiceCapture` Poll AI busy every 120ms, and automatically resume recording after the round ends ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:158`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L158)）。

`startInactivityMonitor` Do no-operation timeout monitoring, and automatically exit the full screen when timeout occurs; the timeout is not counted during AI reading or tool calling/generation ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:481`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L481)）。

Passed when reading the first sentence of TTS `FULLSCREEN_TTS_CAPTURE_SUPPRESS_MS=1200L` Suppress the microphone for 1200ms to prevent false echo triggering ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L30)）。

`maybeAutoAttachByKeyword` Automatically attach attachments based on user input keywords, the delimiter is `|`、`,`、`，`、`;`、`；`, newline ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:609`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L609)）。

Used in voice mode `AvatarEmotionManager.analyzeEmotion` Analyze AI reply sentiment,`extractMoodTagValue` Extract mood tags to drive voice avatar expressions ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:679`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L679)）。

`XmlTextProcessor.processStreamToText` Convert the AI reply string stream into a character stream and remove the XML tags and content, and then send it to TTS for reading ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/XmlTextProcessor.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/XmlTextProcessor.kt#L25)）。

### 6\. Bottom input bar BottomControlBar

`BottomControlBar` is the capsule input bar at the bottom of the full screen ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt#L115)）。

When the input box is empty, press and hold for 450ms (`holdToSpeakTriggerMs`) to enter press-and-talk mode ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt:163`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt#L163)）。

The input bar border is `AnimatedGlowBorder`: 9 seconds of flowing light effect superposition and 1.8 seconds of breathing bump ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt:525`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt#L525)）。

`MicrophoneButton` Click to enter the voice mode, long press to start recording; the cancellation/editing threshold of dragging during recording is 60px ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt:858`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt#L858)）。

The attachment chips contains five options: reading mute, screen content, notifications, location, circle recognition ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt:224`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt#L224)）。

### 7\. Message display/editing/wave visualization

For full screen message list `LazyColumn(reverseLayout=true)` Display in reverse order ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt:77`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt#L77)）。

And filter out the thinking messages whose sender is think ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt#L55)）。

Use 96dp at the top of the message list and 72dp at the bottom to fade in and out. `BlendMode.DstIn` implement ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt#L83)）。

`EditPanel` It is an editing panel for speech recognition text, with an input box height of 120dp and a cancel/send button ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/EditPanel.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/EditPanel.kt#L52)）。

`WaveVisualizerSection` Is the visualization of voice waveforms ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt#L52)）。

Default voice wave is 300dp, non-voice wave is 120dp ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt#L61)）。

`AiLoadingWaveOverlay` Use double counter-rotating arcs and multi-orbit dots to indicate that the AI is loading ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt:154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt#L154)）。

### 8\. Window mode

`FloatingChatWindowMode` Is the window mode interface entrance ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L94)）。

Window content can be customized `Layout` To achieve overall scaling ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:171`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L171)）。

layout press `windowState` The width, height and zoom value measurement ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:188`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L188)）。

Title bar height 48dp ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:445`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L445)）。

On the left is the history/full screen/minimize button, on the right is the return to main application/close button, and the middle area can be dragged ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:433`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L433)）。

Title bar full screen button cuts to `FULLSCREEN`, the minimize button switches to `BALL`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:479`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L479)）。

The Home button first synchronizes the current session id to the global one, and then uses `FLAG_ACTIVITY_NEW_TASK` start `MainActivity`, then close the floating window ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:531`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L531)）。

Fade out first 200ms after the close button is triggered (`animatedAlpha` animation to 0) and then call `onClose`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:424`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L424)）。

The session selector takes the last 20 sessions in reverse order of update time ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:234`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L234)）。

Switch session and go `chatCore.switchChatLocal`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:294`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L294)）。

`FloatingChatWindowModeViewModel.handleResize` Clamp the window size between 150dp–0.8×screen width / 200dp–0.8×screen height ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt#L90)）。

`handleScaleChange` Clamp the scale to 0.3–1.0 ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt:106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt#L106)）。

`toggleScale` Cycles among the four gears 0.3→0.5→0.7→1.0 ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt:121`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt#L121)）。

The window has three zoom handles:`RightEdgeScaleHandle` Adjust width ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:1103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L1103)）。

`CornerScaleHandle` Convert the zoom increment according to the drag direction ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:1185`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L1185)）。

`BottomResizeHandle` Adjust height ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:1266`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L1266)）。

For window mode messages `CursorStyleChatMessage` render([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/ChatMessages.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/ChatMessages.kt#L32)）。

When rendering `enableDialogs=false`, to avoid pop-up dialog boxes in the floating window and causing crashes ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/ChatMessages.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/ChatMessages.kt#L45)）。

`ProcessingStatusIndicator` press `InputProcessingState` Display the processing/tool calling/error status bar above the input area ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:1348`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L1348)）。

`FloatingChatWindowInputControls` Is the entrance to the window mode input area ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt#L74)）。

Bottom input box `maxLines=2`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt:153`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt#L153)）。

When AI is processing, the send button changes to the cancel button, click to call `onCancelMessage` and does not clear the current input ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt#L161)）。

Accessories panel (`FloatingAttachmentPanel`) provides five options: screen content/notification/location/circling OCR/application package name ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/AttachmentPanel.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/AttachmentPanel.kt#L57)）。

Delay 500ms to close panel after attachment request is sent ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt:276`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt#L276)）。

Circle the OCR and switch directly to `SCREEN_OCR` form ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt:295`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt#L295)）。

`ReportFloatingChatViewEffect` Report the open/update/close events of the floating window chat view ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L110)）。

event history `ChatViewHookPluginRegistry` Distributed for use by chat view plugin hooks ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:145`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L145)）。

### 9\. Screen selection OCR

`FloatingScreenOcrMode` forward to `FloatingScreenOcrScreen`（[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/FloatingScreenOcrMode.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/FloatingScreenOcrMode.kt#L8)）。

Called after entering circle selection mode `capture_screenshot` The tool takes a screenshot and displays an error when decoding fails or the path is empty ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:336`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L336)）。

Drag and select on the screenshot:`hitTestHandle` Identify selection 8 direction handles and internal movement ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:124`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L124)）。

`clampSelectionRect` Clamp the selection to the screen and keep it to a minimum size ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L150)）。

For mask layer `graphicsLayer { alpha = 0.99f }` Turn on off-screen buffering and cooperate with `BlendMode.Clear` "Dig a hole" in the selection to reveal the screenshot ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:418`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L418)）。

After confirmation `computeCropBounds` Map the UI selection rectangle back to the original image cropping pixel boundary ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L95)）。

For cropping `OCRUtils.recognizeText`(Quality `HIGH`) identify ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:772`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L772)）。

Recognize text spelling `text/plain` of `AttachmentInfo`(screen\_ocr.txt) Add attachment ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:797`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L797)）。

completion postposition `pendingScreenSelection=true` and return `previousMode`, the full-screen side automatically checks the "Screen Content" attachment ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:812`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L812)）。

### 10\. Independent theme

`FloatingWindowTheme` It is an independent theme of the floating window: it uses static colors and does not depend on the Activity context ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingWindowTheme.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingWindowTheme.kt#L14)）。

Main color is Purple40 `0xFF6650a4`, matching the default main color of the main application; Typography defaults to one size smaller than the main application (such as bodyLarge 14sp) ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingWindowTheme.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingWindowTheme.kt#L27)）。

### 11\. Expression reasoning of levitating pets

The floating pet (little assistant image) will "change its face" according to the content of the AI reply. Who cares about this? `AvatarEmotionManager`(Single case, logic moved from PetOverlayService) ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L11)）。
It first checks whether there is any `<mood>` Tags - AI can actively write `<mood>开心</mood>` To specify the expression, just press the label: take the last label, and `AvatarMoodTypes.normalizeKey` Standardize and then convert expressions ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L40)）。
If not, fall back to keyword matching:`inferEmotionFromText` Convert the text to lowercase and then perform substring matching. "Happy", "Great"😊 and the like are judged happy, "angry", "hate"😡 and the like are judged angry, "sad", "cry"😭 are judged sad, "shy" "///" are judged shy, and no hits are the default expressions ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L17)）。

Note one design limitation:`AvatarEmotion` There is no "angry" category in the enumeration, so "angry" is approximated as "sad" (`SAD`)display([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L29)）。
In addition, it has a `stripXmlLikeTags` Tool function, responsible for converting the AI reply before displaying it to the user `<mood>` This type of tag label removal: paired label cyclic replacement for up to 5 rounds, self-closing, and residual three-step cleaning ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L84)）。

## key symbols

- `FloatingMode` —— Enumeration of six forms of floating windows ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingMode.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingMode.kt#L4)）
- `FloatingChatWindow` ——The main entrance of the floating window, distributes six interfaces according to currentMode ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt#L70)）
- `FloatContext` —— Floating window shared status container ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:132`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L132)）
- `rememberFloatContext` ——The state container construction entry, the callback is held by rememberUpdatedState ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt#L22)）
- `FloatingChatBallMode` ——Chat ball, click to enter the window ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingChatBallMode.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingChatBallMode.kt#L15)）
- `FloatingVoiceBallMode` ——Voice ball, click to enter full screen ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingVoiceBallMode.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingVoiceBallMode.kt#L15)）
- `FloatingResultDisplay` ——Result bubble, showing the last AI message ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt#L25)）
- `SiriBall` ——Sphere rendering: 4 color spots/15s rotation/3s breathing/3 layers of sound waves ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt#L47)）
- `rememberParticleSystem` —— Entrance to constructing the spherical particle trailing system ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/BallParticles.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/BallParticles.kt#L47)）
- `SpeechInteractionManager` ——Speech recognition + TTS + audio focus package ([`app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt#L31)）
- `FloatingFullscreenMode` —— Full screen mode forwarding entrance ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/FloatingFullscreenMode.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/FloatingFullscreenMode.kt#L20)）
- `FloatingFullscreenModeViewModel` —— Full-screen voice mode ViewModel: recording pause/resume/idle timeout/keyword attachment ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt#L39)）
- `XmlTextProcessor` ——Streaming removes the AI reply XML tag and then sends TTS ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/XmlTextProcessor.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/XmlTextProcessor.kt#L16)）
- `BottomControlBar` ——Full-screen bottom capsule input bar: attachment chips/hold to speak/glow border ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt#L115)）
- `MessageDisplay` ——Full-screen message list: reverse order/think filter/fade ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt#L39)）
- `EditPanel` ——Recognize text editing panel ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/EditPanel.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/EditPanel.kt#L52)）
- `WaveVisualizerSection` ——Voice wave visualization ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt#L52)）
- `FloatingChatWindowMode` ——Window mode interface entrance ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt#L94)）
- `FloatingChatWindowModeViewModel` ——Window dragging/zooming/attachment panel status ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt#L17)）
- `FloatingChatWindowInputControls` —— Entrance to the window mode input area ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt#L74)）
- `FloatingAttachmentPanel` ——Window mode attachment panel: five attachment options ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/AttachmentPanel.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/AttachmentPanel.kt#L59)）
- `ResizeEdge` ——Window edge adjustment direction enumeration ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/models/ChatModels.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/models/ChatModels.kt#L4)）
- `FloatingScreenOcrMode` ——Circle the OCR forwarding entrance ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/FloatingScreenOcrMode.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/FloatingScreenOcrMode.kt#L8)）
- `FloatingScreenOcrScreen` —— Circle selection OCR implementation: screenshot/circle selection/identification/backfill attachment ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt:278`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt#L278)）
- `FloatingWindowTheme` —— Floating window independent static theme ([`app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingWindowTheme.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingWindowTheme.kt#L18)）
- `AvatarEmotionManager` —— Single example of suspended pet expression reasoning: mood tag priority, keyword matching fallback ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L11)）
- `analyzeEmotion` ——Comprehensive analysis of text returns expression: parse first `<mood>` Tags, fallback keyword reasoning on failure ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L61)）
- `inferEmotionFromText` ——Chinese keywords + emoji substring matching: happy → HAPPY, angry/sad → SAD, shy → CONFUSED ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L17)）
- `extractMoodTagValue` —— Take the last one `<mood>` label and normalized by normalizeKey ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L40)）
- `stripXmlLikeTags` ——Clean XML markup tags before display: three steps of pairing/self-closing/residual, up to 5 levels of nesting ([`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt#L84)）

## call chain

1. Open the floating window: input - system service to create floating window → process -`FloatingChatWindow` press `currentMode` by `AnimatedContent` Distribution → Output - Corresponding form interface, window ↔ full screen broadcast 220ms zoom fade in and out.
2. Click on the chat ball: input - click on the sphere → Process -`FloatingChatBallMode` The onClick call `onModeChange(WINDOW)` → Output - Explodes into window chat.
3. Say a word with the voice ball: input - click the voice ball to enter full screen → Process -`SiriBall` Built-in `SpeechInteractionManager` identification, the result is `PromptFunctionType.VOICE` by `onSendMessage` Send → Output - after the AI reply is completed `onTriggerResult` Cut the resulting bubble and automatically return the ball after 3 seconds.
4. Full-screen voice dialogue: input——`enterWaveMode` Enter speech state → Processing - before AI round `prepareVoiceCaptureForAiTurn` Pause recording, after it ends `awaitAiTurnAndResumeVoiceCapture` Poll for recovery every 120ms; no-operation timeout `startInactivityMonitor` Automatically exit → Output - wave visualization + TTS reading (first sentence 1200ms microphone suppression).
5. Press and hold to speak: input - press and hold for 450ms when the input box is empty → Process -`BottomControlBar` Enter hold-to-talk mode, drag out beyond the height of the capsule to cancel → Output - recognize text and enter `EditPanel` Edit and send as VOICE.
6. Send a message in window chat: input - enter in the bottom input box → process -`FloatingChatWindowInputControls` tune `onSendMessage(userMessage, CHAT)`;The button changes to Cancel during AI processing → Output——`ChatMessagesView` Refresh in reverse order,`ProcessingStatusIndicator` Display processing status.
7. Circle OCR: Input - Attachment panel select circle OCR → Process - Cut `SCREEN_OCR`, adjust `capture_screenshot` Take a screenshot and drag to select `computeCropBounds` map clipping,`OCRUtils.recognizeText(HIGH)` Recognize → Output - Recognize text spelling `screen_ocr.txt` attachment, place `pendingScreenSelection` Return to original form.

## Source

- `app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingMode.kt`(Line 10): Six morphological enumerations
- `app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingChatWindow.kt`(Line 233): General entrance, AnimatedContent form switching and transition animation
- `app/src/main/java/com/ai/assistance/operit/ui/floating/FloatContext.kt`(Line 197): Shared state container, rememberedUpdatedState callback holds
- `app/src/main/java/com/ai/assistance/operit/ui/floating/FloatingWindowTheme.kt`(Line 129): Floating window independent static theme
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/SiriBall.kt`(Line 529): Sphere Canvas rendering, built-in voice interaction
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/BallParticles.kt`(Line 233): Sphere particle trailing system
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingChatBallMode.kt`(Line 35): Chat ball, click to enter the window
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingVoiceBallMode.kt`(Line 35): Voice ball, click to enter full screen, automatically return the ball in 3 seconds
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/ball/FloatingResultDisplay.kt`(line 56): result bubble
- `app/src/main/java/com/ai/assistance/operit/ui/floating/voice/SpeechInteractionManager.kt`(Line 322): Speech recognition + TTS + focus, incremental accumulation, silent sending
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/FloatingFullscreenMode.kt`(Line 23): Full screen forwarding entrance
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/screen/FloatingFullscreenScreen.kt`(Line 650): Full-screen voice interface implementation
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/viewmodel/FloatingFullscreenModeViewModel.kt`(Line 754): Voice state, recording pause/resume, idle timeout, keyword attachment
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/XmlTextProcessor.kt`(Line 64): Streaming to XML tags and sending TTS
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/BottomControlBar.kt`(Line 1,003): bottom capsule input bar, accessory chips, hold to talk, glowing border
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/MessageDisplay.kt`(Line 167): Reverse message list, fade
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/EditPanel.kt`(Line 167): Identify the text editing panel
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/WaveVisualizerSection.kt`(Line 269): Wave visualization, AI loading animation
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/components/GlassyChip.kt`(Line 88): Glass mimic chip component
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/screen/FloatingChatWindowScreen.kt`(Line 1,402): Windowed interface, title bar, zoom handles, session selector
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/viewmodel/FloatingChatWindowViewModel.kt`(Line 172): Window Drag/Zoom/Attachment Panel
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/FloatingChatWindowInputControls.kt`(Line 304): Window input field, attachment panel overlay
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/AttachmentPanel.kt`(Line 229): Five attachment options panels
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/ChatMessages.kt`(Line 48): Message entry, disable pop-up window and anti-flashback
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/components/ChatIndicators.kt`(Line 62): Load dot indicator
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/window/models/ChatModels.kt`(Line 19): ResizeEdge enumeration
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/FloatingScreenOcrMode.kt`(10 lines): Circle the OCR forwarding entry
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/screenocr/screen/FloatingScreenOcrScreen.kt`(Line 883): screenshot, circle selection, OCR recognition, attachment backfill
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/pet/AvatarEmotionManager.kt`(108 lines): floating pet expression reasoning, mood tag parsing, XML tag cleaning
