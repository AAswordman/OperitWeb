# Application Basics/Theme/Voice/Memory Search Configuration

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about: where and how Operit stores "things that can be adjusted by users". Includes three pieces of content:

1. **Application basics**: Language, theme, memory space (user profile), various display switches, by `UserPreferencesManager` Unified management, all through Android DataStore.
2. **Voice**: Which engine to use for TTS/STT and how to configure the wake word. Now is the "portrait system" - multiple sets of configurations coexist, and users can name, switch, and delete them; the old single configuration read by the old code is just a projection of the active portrait.
3. **memory search**: Search scoring weight, automatic memory saving interval, cloud embedding configuration, isolated storage according to user profile (profileId).

Note the boundaries: model configuration (`ApiPreferences`/`ModelConfigManager`) and character cards (`CharacterCardManager` etc.) are not on this page, that is the brother entry's site.`FunctionalConfigManager`(Function → Model Mapping) is essentially a model configuration item. This page only records its storage form for reference.

## A quick look at AI

- Core symbols:`UserPreferencesManager`(Application Basic Manager),`DisplayPreferencesManager`(display/behavioral preferences),`ThemePreferenceSnapshot`/`ThemePreferenceValues`(topic snapshot model),`ThemeScopeMigrationPolicy`(topic migration strategy),`ThemeTargetOperationCoordinator`(topic operation serialization),`SpeechServiceProfilesPreferences`(TTS/STT image),`SpeechServicesPreferences`(legacy old order configuration),`WakeWordPreferences`(Wake word configuration),`MemorySearchSettingsPreferences`(memory search configuration),`VersionedPreferencesDataStore`(DataStore schema migration infrastructure)
- Main entrance:`UserPreferencesManager.getInstance(context)` / `initUserPreferencesManager(context)`;Voice walking `SpeechServiceFactory.createSpeechService` / `VoiceServiceFactory.createVoiceService` Distribute according to current image
- Data flow direction in one sentence: Setup page calls suspend write → DataStore (`user_preferences` / `speech_service_profiles` / `wake_word_preferences` etc.) persistence → each `Flow` Emit new values → UI or engine factory responsive consumption.

## core mechanism

### 1\. UserPreferencesManager: the main gateway for application basic configuration

This is the largest preference management class in the application, named DataStore. `user_preferences` 's warehouse.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L30)

It uses a double-checked lock singleton (`@Volatile` + `synchronized`), and there is another one on top `preferencesManager` Global accessor - if the instance is not initialized, it will throw directly `IllegalStateException`。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L67)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L38)

The things it manages are divided into several categories:

- **application language**: key `app_language`, default `LanguageCodes.AUTO`(Follow the system). Read there `Flow` version `appLanguage`, written with suspend version `saveAppLanguage`, there is another one for `runBlocking` Synchronous reading of packages `getCurrentLanguage`。
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L82)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:351`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L351)
- **memory space**: This is the new form of "User Profile". Active space id exists `active_memory_space_id`, the space list exists `memory_space_list`(JSON encoded array of ids), metadata for each space exists `memory_space_<id>` key (JSON encoded `MemorySpace`). The default space id is `"default"`。
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L78)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L79)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:253`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L253)
- **Massive topic keys**：`THEME_MODE`、`CUSTOM_PRIMARY_COLOR`, bubble color/font/background image/blur/transparency and hundreds of keys (see theme mechanism below).
- **UI behavior switch**: Whether to display the thinking process, token statistics, timestamp, avatar shape, etc. `KEY_SHOW_*` series.
- **Layout fine-tuning**: Chat area inner margins, Markdown line height/kerning/paragraph spacing, long paste text conversion threshold (default 3000 characters), etc.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:341`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L341)
- **software identity**：`software_identity`, default `operit_ai`, and another `lingshu_ai` Alternative constant.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:271`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L271)

There are several hard rules for the life cycle of memory space:

- `ensureDefaultMemorySpace` Ensure that the default space must exist.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:432`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L432)
- `createMemorySpace` Use the id when creating a new space `memory_<时间戳>`, and put the spatial document warehouse (`MemorySpaceProfileDocumentRepository`) is also loaded.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:441`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L441)
- `setActiveMemorySpace` Directly for unknown id `require` Throwing error, wild id is not accepted.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:460`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L460)
- `deleteMemorySpace` It is forbidden to delete the default space; when deleting a space, the character card bound to the space will be reset to follow the global, and the space document and ObjectBox database will be deleted together.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:472`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L472)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:488`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L488)

There is also a set of "old profile → memory space" migration:`readLegacyUserProfiles` read old `profile_list` key,`migrateLegacyProfilesToMemorySpaces` Write the new key and delete the old key. During migration, the old 6 category locks (birthday/gender/personality, etc.) will be converted into the new space. `profileAutoUpdateLocked`(Document level locking).
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:497`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L497)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:544`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L544)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:572`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L572)

### 2\. Theme system: divided into scopes according to "target", rather than a global set

The theme of Operit is not a global one, but is stored in scopes according to "target" (role card/role group), all squeezed into the same `user_preferences` In DataStore, use key prefix isolation:

- Character card:`character_card_theme_<id>_`
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:797`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L797)
- Role group:`character_group_theme_<id>_`
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:800`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L800)

The topic data itself is modeled as an immutable snapshot.`ThemePreferenceValues` Is a container of four primitive value Maps (strings/booleans/ints/floats), providing `with*` immutable updater and `required*` Required reader;`defaultVisual()` A complete set of default visual configurations is given: light theme, follow the system theme, cursor chat style, agent input style, font scaling 1.0, background image transparency 0.3, tiled nine-square grid for bubble image rendering, etc.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt#L3)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt#L49)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt#L57)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt:123`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt#L123)

`ThemePreferenceSnapshot(source, sourceId, values)` It is a read-only view, and about 90 derived properties expose the fields required by the UI one by one. Snapshot by `readThemePreferenceValues` Generate: first with `defaultVisual()` as the base, and then superimpose the actual stored value with the prefix; there is also a compatibility logic to copy the horizontal repeat value to the missing vertical repeat key.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt:154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt#L154)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:939`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L939)

Historically there was an unprefixed "old global" topic key. The migration strategy is a pure function `ThemeScopeMigrationPolicy.shouldCopyLegacyThemeToDefaultCharacter`: Already migrated / The default role card already has a theme / Any sub-scope theme already exists → Do not migrate; otherwise, when the default role card is created this time, or the default card is currently activated, the old global key will be copied to the default card prefix. Pay attention to a real detail (see code walkthrough): the execution function will write the completion mark to true regardless of whether it is migrated or not. There is only one chance to migrate. If the timing is not right, the old theme will become orphan data.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicy.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicy.kt#L4)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicy.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicy.kt#L12)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:1150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L1150)

Concurrency control relies on `ThemeTargetOperationCoordinator`: a Mutex + `runTransition`, serialize "switch active prompt" and "topic reading and writing" to avoid writing topics to the wrong target.`ActivePromptManager` All theme-related operations (setting active prompt, submitting theme draft, resetting draft, etc.) are done through it.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinator.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinator.kt#L6)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinator.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinator.kt#L9)

For observing the subject `observeThemePreferenceSnapshot(characterCardId, characterGroupId)`, return with `distinctUntilChanged` of `Flow<ThemePreferenceSnapshot>`; If both ids are empty, an error will be thrown.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:1205`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L1205)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:1225`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L1225)

### 3\. Display preferences: DisplayPreferencesManager

This is a standalone DataStore (name `display_preferences`), manages "Display and Behavior" preferences: FPS counter, reply notification (switch/sound/vibration), enter to send, navigation animation, launch into new chat, global user avatar/nickname, background keepalive, experimental virtual screen, screenshot parameters (format JPG, quality 75, zoom 75%), seconds to wait for web page access, toolkit hook timeout (write clamp 1..60 seconds), virtual screen code rate (default) 3000), tool folding mode, etc.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt#L18)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt:172`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt#L172)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt:262`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt#L262)

Note: The screenshot parameters, web page waiting, hook timeout, etc. here are actually the execution parameters of the supply tool/automation capability (`PhoneAgent` screenshots,`StandardWebVisitTool` Wait, etc.), are just "anchored" under the display configuration name, do not understand them as pure UI items.

For writing `saveDisplaySettings`, all 19 parameters are nullable, only non-empty items are written (`?.let` package); another batch `runBlocking` Synchronous getters are for use by non-Compose callers, and there is an ANR risk when called from the main thread (see code walkthrough).
[`app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt:210`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt#L210)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt:231`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt#L231)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt#L270)

### 4\. Voice: Profiles, legacy old storage is just projection

This is the most worthwhile part of this page. The current voice configuration is a "portrait system": TTS and STT each have a set of portrait lists.

`TtsProfile` There are 10 fields: id, name, serviceType, httpConfig, vitsConfig, cleanerRegexs, speechRate, pitch, createdAt, updatedAt;`SttProfile` There are 6 fields, no speaking rate/pitch/cleanup regularization. Image storage DataStore `speech_service_profiles`(schema version 1), the current portrait id exists `current_tts_profile_id` / `current_stt_profile_id`。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L41)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L55)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L24)

Portrait support: creation (id uses random UUID, set to active immediately after creation), update (speech speed and pitch must be greater than 0,`createdAt` Keep only brush `updatedAt`), select, delete (it is forbidden to delete the currently active portrait). When starting for the first time, schema migration converts the legacy single configuration into `legacy-tts-profile` / `legacy-stt-profile` portrait.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:204`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L204)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:225`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L225)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:313`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L313)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L84)

Key design:**Portrait is the source of truth**, old file `SpeechServicesPreferences`(DataStore name `speech_services_preferences`) is just "active image projection". Will be called after each create/update/select `projectTtsProfile` / `projectSttProfile` Write the active image back to the old storage to ensure that the request contract of the old provider remains unchanged.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L346)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt#L28)

Default engine: TTS default `SIMPLE_TTS`(Android system TTS), STT default `SHERPA_NCNN`(local identification). old value `SHERPA_MNN` has been mapped to `SHERPA_NCNN`——MNN is a solution that has stopped maintenance and is compatible here.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt:77`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt#L77)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt#L78)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt#L113)

`TtsHttpConfig` It is the configuration structure of general HTTP TTS: urlTemplate, apiKey, headers, httpMethod (default GET), requestBody (support `{text}` placeholder), contentType, localeTag, voiceId, modelName, responsePipeline. The default STT HTTP default points to the OpenAI transliteration interface, model `whisper-1`, apiKey defaults to empty (no hardcoded key).
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt:37`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt#L37)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt#L100)

### 5\. Wake word configuration: WakeWordPreferences

DataStore name `wake_word_preferences`(schema version 1). Configurable parameters:

- Always listen to the main switch (default false), wake-up word text (default string resource), whether the wake-up word matches according to regular rules (default false)
- Recognition mode:`STT`(streaming recognition) or `PERSONAL_TEMPLATE`(Personal voiceprint template), default `stt`
- Personal wake-up template:`List<PersonalWakeTemplate>`, each item has only `features: List<Float>` Voiceprint feature vector——**There is no threshold/sensitivity/model path to configure**, the decision threshold is hard-coded in the recognizer (`PersonalWakeListener` 0.865f, etc.), the user cannot adjust
- Voice call no-operation timeout (default 5 seconds), wake-up greeting (default on), wake-up to create a new group (default off)
- Voice automatic attachment: on by default, default 4 items - screen OCR, notification, location, time; schema migration only fills in missing items without deleting existing items, and falls back to the default 4 items if parsing fails
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt#L21)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt#L36)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt#L42)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt#L64)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt:141`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt#L141)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt:244`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt#L244)

### 6\. Memory search configuration: MemorySearchSettingsPreferences

press `profileId` Isolation: Search Configuration Store `memory_search_settings_<profileId>`, the cloud embedding configuration is stored independently `cloud_embedding_settings_<profileId>`。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L10)

Take care of four things:

1. **Search scoring weight**: scoreMode (default BALANCED), keywordWeight (default 10.0), tagWeight (0.0), vectorWeight (0.0), edgeWeight (0.4). Can read and write well `normalized()` Do normalization.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L21)
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L27)
2. **Memory auto-save interval**: The default is 5 minutes, and both reading and writing are clamped at 1..30 minutes; when saving a new interval, the "next running time" will be written synchronously as the current + interval.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L46)
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L55)
3. **Memory extraction custom rules**: Default is empty string.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L63)
4. **Cloud embedding configuration**: Off by default, endpoint/apiKey/model is empty by default.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L89)

### 7\. Preference storage infrastructure: VersionedPreferencesDataStore

Add a common infrastructure for schema version migration to DataStore: version number exists `__operit_preferences_schema_version` In the key, if it is missing, it is regarded as version 0; migration is performed according to the version number incrementing one by one; if the saved version number is newer than the code declaration, it will be thrown `PreferencesSchemaVersionTooNewException`;The unregistered migration version will be thrown `MissingPreferencesSchemaMigrationException`. It is used for multiple storages such as voice portraits, wake words, and function configurations.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L12)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L84)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L71)

### 8\. Basic configuration of other applications

- **AgreementPreferences**: User agreement acceptance status. The judgment condition is that the stored version number is equal to `CURRENT_AGREEMENT_VERSION`(currently `"2026-07-15"`); if there is a substantial change to the agreement, the version number will be bumped, and the user must accept it again. exposed to the outside world `StateFlow<Boolean>`。
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/AgreementPreferences.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/AgreementPreferences.kt#L22)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/AgreementPreferences.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/AgreementPreferences.kt#L35)
- **MarketAgreementPreferences**: Plug-in market agreement, same model, current version `"2026-08-08.1"`。
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/MarketAgreementPreferences.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MarketAgreementPreferences.kt#L26)
- **RemoteAnnouncementPreferences**: The read version of the remote announcement, only one int is stored; the new announcement version number will be displayed only if it is greater than the read version.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/RemoteAnnouncementPreferences.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/RemoteAnnouncementPreferences.kt#L14)
- **ExternalHttpApiPreferences**: The switch (default off), port (default 8094, verification 1..65535), and bearer token (when empty, a random UUID with no dashes will be generated) for the local external HTTP API (for external programs to adjust the app).
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L31)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L109)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L130)
- **FreeUsagePreferences**: Free quota management. Exponential backoff: wait 2^(n-1) days after the nth use; use Downloads `Operit/usage_verification.dat` Prevent "clear data" cheating. But the "verification hash" is actually a splicing of plain text and can be forged (see code walkthrough).
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:138`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L138)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L91)
- **GitHubAuthPreferences / GitHubAuthBus**: GitHub OAuth login status, access/refresh token, user information, and ongoing OAuth transactions. The application scope is `notifications,public_repo,user:email,read:user`; A valid session requires authVersion\>=3 and the scope is complete; log out to clear the entire DataStore. auth code only takes the memory bus `GitHubAuthBus`(StateFlow), not persisted. Note: Token plain text storage is a high-risk item (see code walkthrough).
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt#L42)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt:227`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt#L227)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthBus.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthBus.kt#L6)
- **CustomEmojiPreferences**: Custom expression metadata (JSON stored in DataStore), stored by character card/role component target; the expression file itself is in `filesDir/custom_emoji/<target>/`. Built-in 9 types of emoticons; if JSON is broken, the log will return an empty list without throwing an error.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CustomEmojiPreferences.kt:58`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CustomEmojiPreferences.kt#L58)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CustomEmojiPreferences.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CustomEmojiPreferences.kt#L47)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CustomEmojiPreferences.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CustomEmojiPreferences.kt#L26)
- **SkillVisibilityPreferences**: Controls whether the skill is visible to AI. The storage key is derived from the skill name using SHA-256 and taking the first 16 hex digits; the old key format is compatible and automatically migrated; skills that have not been set are visible by default.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/SkillVisibilityPreferences.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SkillVisibilityPreferences.kt#L20)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/SkillVisibilityPreferences.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SkillVisibilityPreferences.kt#L57)
- **EnvPreferences**: The class environment variable center used by the tool package. Value order: SharedPreferences non-empty values take precedence, otherwise fall back `System.getenv`。
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/EnvPreferences.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/EnvPreferences.kt#L24)
- **ToolCollapseMode**: The tool calls the folding display mode enumeration on the UI:`read_only` / `all` / `full`;Unknown string fallback `all`。
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ToolCollapseMode.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ToolCollapseMode.kt#L4)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ToolCollapseMode.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ToolCollapseMode.kt#L9)
- **FunctionalConfigManager**: Function type → Mapping of model configuration ID (DataStore `functional_configs`, schema version 1), fall back to when referencing deleted configuration `("default", 0)`。**This content belongs to the model configuration entry**, this page only records its storage form.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt#L17)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt#L42)
- **AndroidPermissionPreferences**: Android permission level preferences. DataStore name `android_permission_preferences`, save three things: preferred permission level (`preferred_permission_level`, readout null is not set), root command execution mode (`root_execution_mode`, fallback AUTO is not set), custom su command (`custom_su_command`, if empty, it normalizes to `su`). execution mode enum `RootCommandExecutionMode`(AUTO/FORCE\_LIBSU/FORCE\_EXEC, unknown string falls back to AUTO). global singleton `initAndroidPermissionPreferences` Double-checked lock initialization (repeatable callable). Synchronous getters all use the runBlocking package `Flow.first()`(The documentation states that this is a blocking call and should be used on non-UI threads);`resetPermissionLevel` Delete permission level key,`resetRootExecutionSettings` Delete execution mode + customize su two keys. Note: DataStore officially does not support multi-process access, and the initialization entry document states that "can be called repeatedly by multiple process components" (see code walkthrough).
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/AndroidPermissionPreferences.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/AndroidPermissionPreferences.kt#L17)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/AndroidPermissionPreferences.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/AndroidPermissionPreferences.kt#L40)

## key symbols

| symbol | location | function |
|---|---|---|
| `UserPreferencesManager` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/UserPreferencesManager.kt#L62) | Application basic configuration manager (single case) |
| `DisplayPreferencesManager` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/DisplayPreferencesManager.kt#L26) | Display/behavioral preferences (standalone DataStore) |
| `ThemePreferenceValues` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt#L3) | Theme immutable value container (four types of Map) |
| `ThemePreferenceSnapshot` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt:154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemePreferenceSnapshot.kt#L154) | Topic read-only snapshot view |
| `ThemeScopeMigrationPolicy` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicy.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicy.kt#L3) | Old global topic migration decision (pure function) |
| `ThemeTargetOperationCoordinator` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinator.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinator.kt#L6) | Topic Operations Mutex Serialization |
| `SpeechServiceProfilesPreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServiceProfilesPreferences.kt#L38) | TTS/STT image management (source of truth) |
| `SpeechServicesPreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/SpeechServicesPreferences.kt#L30) | legacy old single configuration (active image projection) |
| `WakeWordPreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WakeWordPreferences.kt#L28) | Wake word/voice interaction configuration |
| `MemorySearchSettingsPreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySearchSettingsPreferences.kt#L8) | Memory search/auto-save/cloud embedding configuration |
| `VersionedPreferencesDataStore` | `app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt` | DataStore schema migration infrastructure |
| `GitHubAuthPreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt#L39) | GitHub OAuth credential management |
| `ExternalHttpApiPreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L27) | Native external HTTP API configuration |
| `FreeUsagePreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L16) | Free quota and withdrawal management |
| `ToolCollapseMode` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ToolCollapseMode.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ToolCollapseMode.kt#L3) | Tool calls fold mode enum |
| `AndroidPermissionPreferences` | [`app/src/main/java/com/ai/assistance/operit/data/preferences/AndroidPermissionPreferences.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/AndroidPermissionPreferences.kt#L54) | Privilege level/root execution mode/custom su command preference (stand-alone DataStore) |

## Input → Process → Output call chain

### Link A: Sub-target theme settings

1. **input**: User adjusts on the theme settings page → `ThemeEditorSession` accumulate `ThemePreferenceValues` → Adjust after confirming `ActivePromptManager.commitThemeDraft(target, values)`(or `mutateActiveThemeForPrompt` / `resetThemeDraft`）。
2. **Process**：`ThemeTargetOperationCoordinator.runTransition` Take Mutex → `UserPreferencesManager.replaceThemeForPrompt`: Calculated based on target `character_card_theme_<id>_` prefix → same `DataStore.edit` Write visual values within the transaction (null value delete key) + write metadata (AI avatar URI, custom chat title).
3. **output**:DataStore flow changes → `activeThemePreferenceSnapshotFlow`(Follow the active prompt toggle) Launch new `ThemePreferenceSnapshot` → Compose 书经 `LocalThemePreferenceSnapshot` Delivery → Each component is reorganized according to the attributes derived from the snapshot.

### Link B: Voice Service Selection (STT)

1. **input**: Setting page to create/select STT portrait → `SpeechServiceProfilesPreferences.createSttProfile` / `selectSttProfile` Write a list of portraits with `current_stt_profile_id` → `projectSttProfile()` Write the active image back to legacy storage.
2. **Process**：`SpeechServiceFactory.createSpeechService(context)` To read the current STT image, press `serviceType` Distribution:`SHERPA_NCNN` Use local Sherpa-ncnn identification,`OPENAI_STT` / `DEEPGRAM_STT` Go to the cloud (pass endpointUrl/apiKey/model). Wake up dedicated path `createWakeSpeechService` Force downgrade the cloud type to `SHERPA_NCNN`, wake detection is always done locally.
3. **output**: The caller gets `SpeechService` Example of speech recognition; TTS side manager `VoiceServiceFactory` Construct provider by image.

### Link C: Wake word detection

1. **input**：`WakeWordPreferences` Persistent frequent listening switch, wake word text, regular switch, recognition mode, personal voiceprint template, greeting/group creation/auto-attach configuration.
2. **Process**：`AIForegroundService` Subscribe to each flow;`STT` The pattern is streamed with the current STT service and `matchWakePhrase` Judgment (including regular switch);`PERSONAL_TEMPLATE` pattern go `PersonalWakeListener` Do voiceprint similarity comparison (the threshold is hard-coded and cannot be adjusted by the user).
3. **output**: Hit wakeup → wakeup greeting; if wakeup group establishment is enabled,`FloatingChatService` Create a group according to the configuration; the floating window automatically attaches the screen OCR/notification/location/time context according to the keywords of the auto-attach item.

### Link D: Automatic memory saving

1. **input**：`MemorySearchSettingsPreferences` Auto-save interval (default 5 minutes) and next run time.
2. **Process**：`MemoryAutoSaveScheduler` Read interval, write next running time;`MemoryQueryToolExecutor` Read the search weight and do scoring;`MemoryRepository` Read cloud embedding configuration.
3. **output**: Timing triggers memory extraction and saving; search is sorted by weight (keywords/labels/vectors/edges).

## Source

All facts on this page are from Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`) source code `app/src/main/java/com/ai/assistance/operit/data/preferences/` Read the full text of 22 files in the directory, and extract the following callers/callees:`ActivePromptManager.kt`、`api/speech/SpeechServiceFactory.kt`、`api/voice/VoiceServiceFactory.kt`、`api/chat/AIForegroundService.kt`(Wake word subscription segment),`services/FloatingChatService.kt`(Wake up the group building section),`core/tools/agent/PhoneAgent.kt`(Screenshot parameter section),`core/tools/defaultTool/standard/MemoryQueryToolExecutor.kt`、`api/chat/library/MemoryAutoSaveScheduler.kt`、`data/repository/MemoryRepository.kt`、`ui/theme/ThemePreferenceLocals.kt`. For a list of atomic facts see `data-prefs-app.facts.json`(245 items in total), please see the code walkthrough `data-prefs-app.quality.json`(Total 21, High Risk 2 / Warning 10 / Recommendation 9).
