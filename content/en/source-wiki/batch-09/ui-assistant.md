# ui-assistant (assistant configuration interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/`(7 Kotlin files, \~3,118 lines) @ `dbf71916`

> Cover assistant (available image) configuration screen: model switching/renaming/delete/import, zoom displacement and classification camera parameter sliders, emotion trigger-animation mapping, custom emotion type, real-time preview, and voice wake-up (wake words/frequently heard/personal voiceprint templates/greetings/keyword attachments) configuration.

## Overview

The assistant configuration interface is the place to personalize the "assistant" (virtual image on the screen) in Operit. It is divided into two tabs:

- **Avatar configuration**: Change models, rename, delete, import new models from files; drag the slider to adjust the size and position; adjust camera parameters according to model type (MMD/GLTF/FBX); bind which animation to play to the emotion (happy, angry, shy...); add your own custom emotion type.
- **Voice wake-up**: Set the wake-up word, "always listen" switch, record three pieces of your own voice to make a voiceprint template (personal wake-up mode), greeting after wake-up, whether to create a new session after wake-up, and contextual attachments automatically carried when speaking (screenshot OCR, notification, location, time).

Two Tabs share one `AssistantConfigViewModel`: Avatar configuration goes `AvatarRepository` Persistence, voice configuration goes `WakeWordPreferences` Flow; there is a 220.dp high real-time preview area at the top of the interface. If you change any parameter, you can immediately see the effect on the model. Enter from the sidebar of the main interface, see \[\[ui-main\|Main interface and navigation skeleton\]\].

## A quick look at AI

- **Core symbol list**：AssistantConfigScreen、AssistantConfigViewModel、UiState、AvatarConfigSection、AvatarPreviewSection、AvatarView、ModelSelector、MoodTriggerMappingSection、MoodMappingCard、AnimationSelectionField、MoodTypeEditorDialog、HowToImportSection、AllAvatarImportGuideSection、CompactSwitchRow、VoiceAutoAttachGrid、SettingItem、PersonalWakeEnrollment、WakeWordPreferences。
- **main entrance**: AssistantConfigScreen() → TabRow (avatar configuration/voice wake-up) → AvatarConfigSection/voice wake-up form.
- **Data flow in one sentence**: User operation → AssistantConfigViewModel → AvatarRepository (avatar) or WakeWordPreferences (voice) persistence → UiState/Flow reflow → Compose reorganization; the preview area pushes the mapping and settings to AvatarController in real time.

## core mechanism

### 1\. Double Tab structure

`AssistantConfigScreen` Is the entrance to the configuration screen Composable ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L45)）。

At the top of the page is `TabRow`, the two Tabs are avatar configuration and voice wake-up ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:200`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L200)）。

Used for current Tab and preview collapsed state `rememberSaveable` Save and rotate the screen without losing it ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:98`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L98)）。

The avatar preview area has a fixed height of 220.dp, and there is a fold button next to it to collapse ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:221`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L221)）。

### 2\. ViewModel and UiState

`AssistantConfigViewModel` constructor injection `AvatarRepository` with `Context`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L30)）。

`init` in `combine` Combine four flows:`repository.configs`、`currentAvatar`、`instanceSettings`、`settings`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L54)）。

If there is no selected model, take the default `AvatarInstanceSettings`;DragonBones new model is selected for the first time with a default scaling of 0.5f ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L65)）。

Current configuration press `currentAvatar.id` in `configs` Search in ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L69)）。

The emotion animation map is taken from `currentConfig.getEmotionAnimationMapping()`, when empty, take the empty Map ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L70)）。

### 3\. Model management: switch/rename/delete/import

Called when the model is selected in the drop-down menu `viewModel.switchAvatar`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:164`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L164)）。

Each model has a rename and delete icon at the end. Delete it. `viewModel.deleteAvatar`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:168`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L168)）。

Pop before deletion `confirm_delete_model_title` Confirmation box ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:984`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L984)）。

Rename the pop-up window title to `rename_avatar_model_title`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:1006`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L1006)）。

`deleteAvatar` preset `isLoading=true` Adjust again `repository.deleteAvatar`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:293`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L293)）。

Import system file selector `ACTION_OPEN_DOCUMENT`, through `EXTRA_MIME_TYPES` Qualified type ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:143`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L143)）。

Optional types include zip, fbx, gltf-binary, gltf+json, mp4, octet-stream ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:149`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L149)）。

Called after selecting return OK `viewModel.importAvatarFromZip`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:135`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L135)）。

Full screen mask display during import `importing_model` Copywriting ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:709`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L709)）。

### 4\. Real-time preview

`sharedAvatarController` by `AvatarControllerFactoryImpl` Create a controller for the current model ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L53)）。

Called when the emotion map changes `avatarController.updateEmotionAnimationMapping` push([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt#L74)）。

Automatically when mapping changes `setEmotion` Preview the changed emotion ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt:85`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt#L85)）。

For actual rendering `AvatarView`, rendering error note `AppLogger.e`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt#L119)）。

Displayed when there is no available controller for the current model `unsupported_model_type` Tip([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt:136`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt#L136)）。

### 5\. Zoom/Displacement/Camera Parameters

The zoom slider range is 0.1f..2.0f, drag to adjust `viewModel.updateScale`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:205`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L205)）。

The X/Y displacement slider range is -500f..500f ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:216`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L216)）。

MMD type additionally displays 4 sets of camera sliders, the first set of keys is `AvatarSettingKeys.MMD_INITIAL_ROTATION_X`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:232`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L232)）。

MMD camera pitch range -90f..90f ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:257`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L257)）。

GLTF camera pitch defaults to 8f ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:323`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L323)）。

FBX camera pitch default is 8f ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:414`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L414)）。

FBX camera distance range 0.02f..12.0f ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:479`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L479)）。

### 6\. Emotion trigger mapping and custom emotions

Emotion trigger mapping area traversal `AvatarMoodTypes.builtInDefinitions` Render built-in emotion cards ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:595`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L595)）。

`MoodMappingCard` Provides animation selection, preview and clear mapping buttons for each emotion ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:668`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L668)）。

`AnimationSelectionField` is a read-only dropdown with options from the model's list of available animations ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:795`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L795)）。

The list of available animations starts every 300ms from `avatarController.availableAnimations` Poll to refresh ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:136`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L136)）。

Try preview first `playTrigger`, the mapping animation will be played if it is not processed ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:1141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L1141)）。

After the preview is over, delay according to the estimated duration, and then switch back to the mood `IDLE`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:1152`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L1152)）。

Add/edit pop-up window for custom emotions `canConfirm` It is required that both key and promptHint are not empty ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:860`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L860)）。

ViewModel layer verification promptHint is required, otherwise it will report `avatar_custom_type_prompt_hint_required`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:217`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L217)）。

Migrate the animation mapping of the old key to the new key when renaming a custom emotion ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:256`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L256)）。

Displayed when there is no custom emotion `avatar_custom_type_none` Tip([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:634`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L634)）。

### 7\. Voice wake-up configuration

Wake up configure all subscriptions `WakeWordPreferences` Flow([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L57)）。

Recognition mode default `STT`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L60)）。

Check before turning on "Always Listen" `RECORD_AUDIO` Permission, if not granted, initiate a permission request ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:389`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L389)）。

When the wake word is empty, fallback to `DEFAULT_WAKE_PHRASE`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:418`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L418)）。

No-operation timeout input only retains numbers and uses `coerceIn` limited to 1..600 seconds ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:456`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L456)）。

Fallback to when greeting text is empty `DEFAULT_WAKE_GREETING_TEXT`（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:495`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L495)）。

For personal voiceprint mode `PersonalWakeEnrollment.recordOneTemplate` Record each template ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:639`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L639)）。

All three templates have been recorded and are not in the recording process (`canSave`) to save ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:663`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L663)）。

The three recordings are saved as `PersonalWakeTemplate(features)` list([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:671`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L671)）。

### 8\. Voice keyword attachment

`VoiceAutoAttachGrid` Render clickable attachment cards by attachment type ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt#L83)）。

There are 4 types of attachments:`SCREEN_OCR`、NOTIFICATIONS、LOCATION、TIME（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt:382`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt#L382)）。

Used types from `VoiceAutoAttachType.entries` is excluded and no longer appears in the add list ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt:92`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt#L92)）。

Get the new entry id `item_` Add millisecond timestamp ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt:360`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt#L360)）。

Attachment grid changes `saveVoiceAutoAttachItems` persistence ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:576`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L576)）。

### 9\. Import tutorial

`HowToImportSection` It is a collapsible model import tutorial area ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt#L38)）。

The tutorial area provides a link to the loongbones online editor ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt#L39)）。

DragonBones Precautions `errorContainer` Background color highlight ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt:129`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt#L129)）。

## key symbols

- `AssistantConfigScreen` ——Configuration screen entry Composable（[`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L45)）
- `AssistantConfigViewModel` ——Screen ViewModel, the only writing outlet for avatar configuration ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L30)）
- `AssistantConfigViewModel.UiState` ——Interface status: model list/current model/instance settings/mapping/custom emotions/loading state ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt#L33)）
- `AvatarConfigSection` ——Avatar configuration area: switch/mapping/model selection/slider/tutorial ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L59)）
- `AvatarPreviewSection` ——Real-time preview area, pushing mapping and settings to the controller ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt#L30)）
- `ModelSelector` ——Model drop-down selector, supports switching/renaming/delete ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:968`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L968)）
- `MoodTriggerMappingSection` ——Emotional trigger mapping area ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:514`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L514)）
- `MoodMappingCard` ——Single emotion mapping card: select/preview/clear ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:668`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L668)）
- `AnimationSelectionField` ——Animated read-only drop-down ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:795`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L795)）
- `MoodTypeEditorDialog` —— Custom emotion new/edit pop-up window ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:846`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L846)）
- `HowToImportSection` ——Model import tutorial area ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt#L38)）
- `AllAvatarImportGuideSection` ——Import structure guide folding area ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt:931`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt#L931)）
- `AvatarView` ——Model rendering view ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt#L119)）
- `CompactSwitchRow` ——Compact setting row of title + description + switch ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt#L52)）
- `VoiceAutoAttachGrid` —— Voice keyword attachment grid ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt:83`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt#L83)）
- `SettingItem` ——General settings row for icon+title+value+arrow ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/SettingItem.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/SettingItem.kt#L38)）
- `PersonalWakeEnrollment.recordOneTemplate` ——Record a voiceprint template ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:639`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L639)）
- `WakeWordPreferences` —— Voice wake-up preference storage ([`app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt#L57)）

## call chain

1. Open the configuration screen: enter - route to enter the assistant configuration page → process -`AssistantConfigScreen` Combination, ViewModel `init` use `combine` Merge four-way flow generation `UiState` → Output – Dual-Tab interface and real-time preview rendering.
2. Switch model: input——`ModelSelector` Select → Process——`viewModel.switchAvatar` → `repository.switchAvatar` → `currentAvatar` Flow update → Output - Preview area and configuration area are reorganized, DragonBones new model is scaled to 0.5f by default.
3. Drag the zoom slider: input - slider value change → processing -`updateScale` do `copy(scale)` → `repository.updateAvatarSettings` persistence → output——`AvatarPreviewSection` by `updateSettings` Push controllers to preview changes on the fly.
4. Bind emotion animation: input——`MoodMappingCard` Select Animation → Process -`updateMoodAnimationMapping` Persistence after normalizing the key → Output - Preview area `updateTriggerAnimationMapping`; Click to preview `previewMoodTrigger` Switch back to IDLE after playback.
5. Import model: Input - click the import button → Process -`openZipFilePicker` Open system file selection → Result OK Call `importAvatarFromZip` → `repository.importAvatarFromUri` → Output - success/failure Snackbar, full process `isImporting` Mask.
6. Configure voice wake-up: input——change switch/input box→process——`wakePrefs.saveXxx` Write preferences → Output - Flow reflow, the interface will be reflected immediately; go through it before turning on "Always listen" `RECORD_AUDIO` permissions.
7. Record personal voiceprint: Input - open the configuration pop-up window → Process - 3 times `PersonalWakeEnrollment.recordOneTemplate` Recording → Save as `PersonalWakeTemplate` list → output -`savePersonalWakeTemplates` Persistence.

## Source

- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/screens/AssistantConfigScreen.kt`(Line 718): Dual Tab entrance, voice wake-up form, file selector, voiceprint recording pop-up window
- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/viewmodel/AssistantConfigViewModel.kt`(Line 393): UiState, model addition, deletion, modification, mapping and custom emotion verification
- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarConfigSection.kt`(Line 1,155): Model selector, emotion mapping card, slider parameters, custom emotion pop-up window
- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/AvatarPreviewSection.kt`(Line 159): Live preview, mapping/settings push
- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/HowToImportSection.kt`(Line 163): Import tutorials, editor external links
- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/VoiceAutoAttachComponents.kt`(Line 416): switch row, voice keyword attachment grid
- `app/src/main/java/com/ai/assistance/operit/ui/features/assistant/components/SettingItem.kt`(Line 114): Common settings row component
