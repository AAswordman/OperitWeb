# avatar engine

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about: How the "virtual image" of Operit Assistant moves.

The entire engine lives in `core/avatar`, a total of 35 Kotlin files, 5150 lines. It abstracts 6 image technology routes: DragonBones skeletal animation, WebP frame-by-frame animation, MP4 video, glTF 3D model, FBX 3D model, MMD 3D model (`avator/` The directory is the native rendering library of DragonBones/MMD/FBX).

The architecture is a classic three-layer:**model**（`AvatarModel`, describe what the image is and where the resources are) → **controller**（`AvatarController`, regardless of "what emotion to play, which animation to play") → **Renderer**(Composable, draw the picture). The upper-level business (floating window voice interface, assistant configuration page) only talks to the controller and does not touch the rendering details - changing to another image technology, the business code does not need to be changed.

## A quick look at AI

- Core symbols:`AvatarType`(6 image types enumeration),`AvatarModel`(Model interface: id/name/type),`ISkeletalAvatarModel`(Skeletal three-path),`IFrameSequenceAvatarModel`(frame-by-frame animation path),`AvatarController`(playback control interface),`AvatarState`（emotion/currentAnimation/isLooping/playbackNonce）、`AvatarEmotion`(7 emotions),`AvatarMoodTypes`(5 built-in mood + key normalization),`AvatarSettingKeys`(zoom/displacement/camera parameter key name),`AvatarView`(Unified distribution of Composable),`AvatarModelFactoryImpl`/`AvatarControllerFactoryImpl`/`AvatarRendererFactoryImpl`(Third factory impl)
- Main entrance:`AvatarView(model, controller, rendererFactory)` press `model.type` Distribute renderer;`AvatarControllerFactoryImpl.createController(model)` Construct controllers by type;`AvatarRendererFactoryImpl.createRenderer(model)` Rendering by type constructor Composable
- Data flow in one sentence: model data (resource path/animation list) → The third factory creates the model + controller + renderer → the controller controls the "emotion or `<mood>` Tag "parse into animation name, write `AvatarState` StateFlow → The renderer subscribes to the state and is rendered using the native player of each technology stack (DragonBones JNI / ImageDecoder / ExoPlayer / Filament / MMD native).

## core mechanism

### 1\. Type and model abstraction: 6 routes, a set of interfaces

`AvatarType` The enumeration lists 6 images: DRAGONBONES, WEBP, MP4, GLTF, FBX, MMD.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/AvatarType.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/AvatarType.kt#L9)

`AvatarModel` The interface is only available in three-piece sets:`id`、`name`、`type`。
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/AvatarModel.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/AvatarModel.kt#L7)

Skeleton image implementation `ISkeletalAvatarModel`, three more paths: skeleton file `skeletonPath`, texture atlas `textureAtlasPath`, texture map `texturePath`。
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/ISkeletalAvatarModel.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/ISkeletalAvatarModel.kt#L11)

Frame-by-frame image implementation `IFrameSequenceAvatarModel`, there is one `animationPath`, and the default loop `shouldLoop`(default true) and `repeatCount`(default 0).
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/IFrameSequenceAvatarModel.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/model/IFrameSequenceAvatarModel.kt#L11)

### 2\. Emotion and mood: The model spits out labels and the engine plays animations

`AvatarEmotion` Defines 7 emotions: IDLE, LISTENING, THINKING, HAPPY, SAD, CONFUSED, SURPRISED.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarEmotion.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarEmotion.kt#L9)

`AvatarMoodTypes` There are 5 built-in moods, each of which is brought to the model. `promptHint`(Write in the prompt word to teach the model when to use it) and when it cannot be played `fallbackEmotion`：angry→SAD、happy→HAPPY、shy→CONFUSED、aojiao→CONFUSED、cry→SAD。
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarMoodType.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarMoodType.kt#L22)

`normalizeKey` Normalize user-defined mood keys (unify uppercase and lowercase/blank spaces),`builtInFallbackEmotion` Check the underlying emotions of the built-in mood.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarMoodType.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarMoodType.kt#L62)

`AvatarController.playTrigger` Specially eat what is returned in the model’s reply `<mood>` Tag value (exactly what the document says), returns true if parsed successfully.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt#L55)

### 3\. Controller state machine: StateFlow is the only source of truth

`AvatarState` Four fields: current mood `emotion`(default IDLE), current animation name `currentAnimation`, whether to loop infinitely `isLooping`, monotonically increasing `playbackNonce`。
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarState.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarState.kt#L14)

`playbackNonce` It’s a little ingenious idea: every time `playAnimation` Both +1, the renderer relies on it to determine that "the same animation has been clicked again" and replay it.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarState.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/state/AvatarState.kt#L11)

`playAnimation` of `loop` Parameter semantics: 0 means infinite loop (in DragonBones and other implementations `isLooping = loop == 0`）。
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt#L45)

`estimateEmotionDurationMillis` / `estimateTriggerDurationMillis` Let the upper level estimate how long an emotional animation will last - it is useful to calculate "how long the image will move and how long the voice will play" in the voice dialogue; if it cannot be calculated, it will return null.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt#L51)

`lookAt(x, y)` It's an advanced feature: making the image look at a certain point on the screen. The documentation clearly states that unsupported types are directly implemented as empty (the implementation of DragonBones is empty).
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarController.kt#L74)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt:99`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt#L99)

`AvatarSettingKeys` Collect various adjustable parameters into string keys: general `scale`/`translateX`/`translateY`, MMD exclusive `mmd.initialRotationX/Y/Z`、`mmd.cameraDistanceScale`、`mmd.cameraTargetHeight`, glTF/FBX each has one set `*.cameraPitch/Yaw/DistanceScale/TargetHeight`。
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarSettingKeys.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/control/AvatarSettingKeys.kt#L4)

### 4\. Three factories: one each for model, controller and renderer

`AvatarModelFactoryImpl.createModel` press `AvatarType` Distributed to 6 private constructors;`createModelFromData` Able to identify the data layer `DragonBonesModel` or Map.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarModelFactoryImpl.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarModelFactoryImpl.kt#L25)

`createDefaultModel` Create a built-in default image for each type - only FBX returns null, that is, FBX does not have a built-in default image.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarModelFactoryImpl.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarModelFactoryImpl.kt#L97)

The WebP/MP4 default model infers sentiment mapping by file name alias: file names containing idle/default/normal/standby → IDLE, containing listening/talking/speak/speaking/chat → LISTENING, containing sad/cry/crying/angry/mad → SAD.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarModelFactoryImpl.kt:356`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarModelFactoryImpl.kt#L356)

`AvatarControllerFactoryImpl.createController` Construct controllers by type; DragonBones requires model implementation `ISkeletalAvatarModel`, otherwise it cannot be created.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarControllerFactoryImpl.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/factory/AvatarControllerFactoryImpl.kt#L27)

`AvatarView` It is a unified entrance Composable: draw when you get the renderer, callback if you can’t get it (the type is not supported) `onError` And display an error message.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/common/view/AvatarView.kt:34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/common/view/AvatarView.kt#L34)

### 5\. Six rendering routes

**DragonBones (skeletal animation)**:Model puts the data layer `DragonBonesModel` The relative file name is spelled into an absolute path (`File(folderPath, file).absolutePath`); controller packaging `avator/dragonbones` of `DragonBonesController`(JNI), by `JniBridge.getAnimationDuration` Estimated duration; the parsing priority of emotion → animation is "emotion mapping → lowercase emotion name (such as happy) → IDLE";`updateSettings` Clamp the scale at 0.1–5.0 and the displacement at ±2000.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/model/DragonBonesAvatarModel.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/model/DragonBonesAvatarModel.kt#L29)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt#L69)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt:155`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt#L155)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt:110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/dragonbones/control/DragonBonesAvatarController.kt#L110)

**WebP (frame-by-frame animation)**：`animationPathFor` The back-up chain is "specified file → emotion corresponding file → IDLE file → first available animation"; after the non-loop animation is played `onAnimationPlaybackCompleted` Automatically switch back to IDLE; used for rendering `ImageDecoder` Decode from bytes (API 28+, can read webp in APK compressed assets), API 28 and below only display the first frame static image; loop using `REPEAT_INFINITE`, non-cyclic registration `Animatable2.AnimationCallback` The monitoring is finished.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/webp/model/WebPAvatarModel.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/webp/model/WebPAvatarModel.kt#L37)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/webp/control/WebPAvatarController.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/webp/control/WebPAvatarController.kt#L120)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/webp/view/WebPRenderer.kt:85`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/webp/view/WebPRenderer.kt#L85)

**MP4 (video)**: For controller `MediaMetadataRetriever.METADATA_KEY_DURATION` Read the video duration to estimate; use ExoPlayer for rendering, and force the volume to 0 (`volume = 0f`）、`playWhenReady = true`, used for recycling `REPEAT_MODE_ONE` Otherwise `REPEAT_MODE_OFF`;The screen is `StyledPlayerView`, turn off player controls, seamless zoom (`RESIZE_MODE_ZOOM`), transparent background; resource positioning `resolveMediaUri`: Absolute path to go `Uri.fromFile`, otherwise spell `asset:///` scheme reads assets.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/control/Mp4AvatarController.kt:93`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/control/Mp4AvatarController.kt#L93)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/view/Mp4Renderer.kt:56`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/view/Mp4Renderer.kt#L56)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/view/Mp4Renderer.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/view/Mp4Renderer.kt#L80)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/view/Mp4Renderer.kt:133`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mp4/view/Mp4Renderer.kt#L133)

**glTF（3D，Filament）**：`GltfSurfaceView` Based on Filament `ModelViewer` + `Choreographer.FrameCallback` Rendering frame by frame, Surface transparent; lighting is programmed with three point light sources (key 175000, fill 52000, rim 16000) + IBL 16000,`skybox = null`;Data-URI embedded buffer/map is first normalized to `context.cacheDir/gltf_prepared/<hash>` In the workspace, sniff the real mime according to the magic number; for materials without texture binding, automatically fill in the file name (diffuse/basecolor/albedo) `baseColorTexture`, and force `KHR_materials_unlit`, metallic returns to 0, roughness is no less than 0.82, baseColor is brightened 1.22 times in MMD style (upper limit 1.6); after loading `onAnimationsDiscoveredListener` Pass the animation name and duration back to the controller `updateAnimationMetadata`;The camera track is taken first by reflection. `ModelViewer` Manipulator, if you can't get it, use "Model Space Rotation".
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt#L87)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt:1243`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt#L1243)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt:624`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt#L624)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt:707`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt#L707)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt:1121`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/view/GltfSurfaceView.kt#L1121)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/control/GltfAvatarController.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/gltf/control/GltfAvatarController.kt#L55)

**FBX（3D）**: For renderer `com.ai.assistance.fbx.FbxGlSurfaceView`（`avator/fbx` module), also relies on animation discovery callback to backfill metadata; camera parameter clamping: pitch ±89°, yaw ±180°, distance multiple 0.02–12, target height -2..2; there is `@Suppress("DEPRECATION")`。
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/fbx/view/FbxRenderer.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/fbx/view/FbxRenderer.kt#L88)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/fbx/control/FbxAvatarController.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/fbx/control/FbxAvatarController.kt#L156)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/fbx/view/FbxRenderer.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/fbx/view/FbxRenderer.kt#L33)

**MMD（3D，MikuMikuDance）**: The model contains basePath/modelFile/motionFile(s); used by the controller `MmdNative.nativeReadMotionMaxFrame` Read the maximum frame number of the action, convert it to milliseconds and estimate the duration according to 30fps; for rendering `com.ai.assistance.mmd.MmdGlSurfaceView`（`avator/mmd` module), follow Lifecycle onResume/onPause, and a red prompt bar will pop up at the bottom if there is a rendering error. The MMD rendering code is now fully available and has no deprecation mark.
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mmd/control/MmdAvatarController.kt:81`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mmd/control/MmdAvatarController.kt#L81)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mmd/view/MmdRenderer.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mmd/view/MmdRenderer.kt#L27)
[`app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mmd/view/MmdRenderer.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/avatar/impl/mmd/view/MmdRenderer.kt#L65)

### 6\. Who is using it?

`ConversationService` use `AvatarModelFactoryImpl` initialization `AvatarRepository`(warehouse layer of image data).
[`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt#L84)

Assistant configuration page `AvatarPreviewSection` use `AvatarView` + `AvatarRendererFactoryImpl` Make an image preview.
[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt#L119)

Floating window full-screen voice interface `FloatingFullscreenScreen` Is the heaviest caller: send emotions → animation mapping (`updateEmotionAnimationMapping`), mood→animation mapping (`updateTriggerAnimationMapping`), zoom/camera settings (`updateSettings`), adjust again `playTrigger(triggerName)` Play the mood label animation spit out by the model,`playEmotion(emotion, loop = 1)` Play emotional animations.
[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/screen/FloatingFullscreenScreen.kt:271`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/screen/FloatingFullscreenScreen.kt#L271)
[`app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/screen/FloatingFullscreenScreen.kt:293`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/screen/FloatingFullscreenScreen.kt#L293)

## key symbols

| symbol | Description |
|---|---|
| `AvatarType` | Image technology route enumeration: DRAGONBONES/WEBP/MP4/GLTF/FBX/MMD |
| `AvatarModel` | Model interface:`id`、`name`、`type` three piece set |
| `ISkeletalAvatarModel` | Skeleton model: three paths of skeleton/texture atlas/texture map |
| `IFrameSequenceAvatarModel` | Frame-by-frame model:`animationPath` \+ cycle switch |
| `AvatarController` | Playback control interface: emotion/animation/trigger/estimated duration/lookAt/settings/mapping |
| `AvatarState` | Four fields of status: emotion, currentAnimation, isLooping, playbackNonce |
| `AvatarEmotion` | 7 emotions: IDLE/LISTENING/THINKING/HAPPY/SAD/CONFUSED/SURPRISED |
| `AvatarMoodTypes` | 5 built-in mood (angry/happy/shy/aojiao/cry) + promptHint + fallbackEmotion + key normalization |
| `AvatarSettingKeys` | Setting keys: scale/translateX/Y, mmd.*、gltf.*, fbx.\* camera parameters |
| `AvatarView` | Unify the Composable entry, distribute renderers by type, and display error text on failure |
| `AvatarModelFactoryImpl` | Model Factory: Construct by type, identify data layer models, and infer sentiment from file name aliases |
| `AvatarControllerFactoryImpl` | Controller factory: constructing controllers by type |
| `AvatarRendererFactoryImpl` | Renderer Factory: Returns rendering by type Composable |
| `DragonBonesAvatarController` | DragonBones controller: JNI bridge, emotion analysis three-level priority, parameter clamping |
| `WebPAvatarController` | WebP controller: animation path chain, return to IDLE after playing |
| `Mp4AvatarController` | MP4 controller: MediaMetadataRetriever estimated time |
| `GltfAvatarController` | glTF controller: merge animation metadata discovered by renderer |
| `FbxAvatarController` | FBX controller: camera parameter clamping, declared animation normalization |
| `MmdAvatarController` | MMD controller: native reading maximum frame number is estimated at 30fps. |
| `GltfSurfaceView` | glTF rendering view: Filament, light writing, data-URI preprocessing, material automatic repair |

## call chain

1. **input**: Upper layer (such as `FloatingFullscreenScreen`) get `AvatarModel`(including resource path and animation list), `AvatarControllerFactoryImpl.createController(model)` Get the controller, experience `AvatarRendererFactoryImpl.createRenderer(model)` Get the rendered Composable and hand it over together `AvatarView` display.
2. **Process**:Business call `controller.playTrigger("<mood>标签值")` or `playEmotion(情绪)`;Controller uses emotion→animation mapping/mood→animation mapping/`normalizeKey` Parse out the animation name and put `currentAnimation`、`isLooping`、`playbackNonce+1` write `AvatarState` StateFlow; glTF/FBX renderer backfills the real animation name and duration through the animation discovery callback after loading the model. `updateAnimationMetadata`。
3. **output**: Each renderer subscribes `controller.state`, drive native player rendering - DragonBones uses JNI skeleton library, WebP uses ImageDecoder (API 28+)/first frame static (API 28-), MP4 uses ExoPlayer silent loop, glTF/FBX/MMD uses their respective GLSurfaceView; after playing the non-loop animation, WebP automatically returns to IDLE, and the bottom prompt bar or error text is provided when the rendering fails.

## Source

- `app/src/main/java/com/ai/assistance/operit/core/avatar/`(common + impl/dragonbones + impl/fbx + impl/gltf + impl/mmd + impl/mp4 + impl/webp + impl/factory, 35 Kotlin files in total)
- `app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt`(AvatarRepository initialization)
- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt`(Configuration page preview)
- `app/src/main/java/com/ai/assistance/operit/ui/floating/ui/fullscreen/screen/FloatingFullscreenScreen.kt`(voice interface call)
- `avator/dragonbones/`、`avator/mmd/`、`avator/fbx/`(native rendering library module)
- Source code version: Operit v1.12.2, commit `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`
