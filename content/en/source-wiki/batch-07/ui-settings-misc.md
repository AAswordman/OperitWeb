# ui-settings-misc (preferences and other settings interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/settings/`(14 Kotlin files, \~9,989 lines) @ `dbf71916`

> Covers setting home page (navigation center), external HTTP chat, GitHub account, character card generation assistant, tag market, tool permissions, memory space file management, voice service (TTS/STT), Waifu mode, as well as character card editing/assignment dialog box and avatar selector.

## Overview

Operit's configuration system is based on `SettingsScreen` It is a navigation center: it does not store business status itself, but only performs grouping and jumps - 8 groups and 19 navigation callbacks to send users to each function setting page. The real "Miscellaneous" settings page is divided into two:

- **External HTTP chat**: Turn the mobile phone into an HTTP/A2A server in the LAN and expose it to the outside world `/api/external-chat` Interfaces such as this can be called using curl or adb broadcast.
- **GitHub account**: Only login status display and logout are performed, the login process is in the pop-up window `GitHubLoginDialog` Completed.
- **Personality card generation**: A "role card assistant" chat interface, the user describes the desired role in natural language, and the LLM reply contains `<tool>` The call will be executed automatically and the fields will be written directly into the character card.
- **tag market**: No network, 13 Chinese and English bilingual preset tags are stored locally. Click "Add" to copy them into the local tag library.
- **Tool permissions**: Global three-position switch (allow/ask/disable, default query) + single tool differential coverage;`package_proxy`、`proxy`、`search` Three tools were hard-coded to be excluded.
- **User preferences**: The name is "preference", but the actual**memory space file manager**——Create/switch/delete multiple files, personal document editor (Markdown highlighting), automatic update and lock two policy switches.
- **Voice service**: TTS 9 engines, STT 3 engines, all managed by "profile": create/rename/switch/delete; any input changes will be automatically saved to disk after 500ms of anti-shake, and there is no save button.
- **Waifu mode**: Display and behavior switches for two-dimensional chat (typewriter effect, combined sending, selfie, etc.), double-write global preferences and current character card each time you modify it.
- **Character Card Dialog**: A 1860-line character card full-field editor (one-click translation of the opening statement, two-level binding of model/memory space, and four-page tab tool permissions); there are also two "assignment" dialog boxes (role card/role group two-choice binding and unbound chat), with the same structure;`AvatarPicker` It is a pure callback avatar selector.

## A quick look at AI

- **core symbols**：`SettingsScreen`(Navigation hub, 19 callback),`ExternalHttpApiPreferences`(external chat configuration),`LocalCharacterToolExecutor`(The local tool executor of Personal Card Assistant only processes `save_character_info`）、`ToolPermissionSystem`(permission persistence),`SpeechServiceProfilesPreferences`(Voice File DataStore),`WaifuPreferences`(two-dimensional mode preference),`CharacterCardDialog`(Character Card Editor).
- **main entrance**：[`app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/SettingsScreen.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/SettingsScreen.kt#L40);Each subpage is an independent Composable and can be accessed via callback navigation.
- **Data flow in one sentence**: Setting page UI status → Each `*Preferences` Single instance/DataStore placement → call that needs to take effect immediately (such as voice service) `*Factory.resetInstance()` Rebuild the runtime instance.

## core mechanism

### 1\. Set up the homepage: pure navigation hub

`SettingsScreen` Received 19 `() -> Unit` Navigation callback does not hold business status. The scroll position exists at the file level `SettingsScreenScrollPosition`（`mutableStateOf(0)`), damn `LaunchedEffect + snapshotFlow` Write back, preserved across reorganizations. Login status comes from `GitHubAuthPreferences.isLoggedInFlow`: Login display `@login` and provide an "opt-out" (direct `githubAuth.logout()`), "Login to GitHub" is displayed and pops up when not logged in `GitHubLoginDialog`. 8 groups: account and external calls, personalization (user preferences/language/theme appearance/global display/layout adjustment), AI model configuration (model parameters/functional model/voice service), prompt words (system prompt words/personality card generation/Waifu mode), context and summary settings, data and permissions (tool permissions/data backup/chat record management/Token usage statistics/performance monitoring), privacy and data cleaning (clearing cookies), external calls. "Clear Cookies" after confirmation `CookiePrivacyManager.clearAllCookies()`。

### 2\. External HTTP chat: turn your phone into a LAN server

Configuration status comes from `ExternalHttpApiPreferences` Singleton. When turning on the service switch, first `ensureBearerToken()`(If there is no token, press `UUID.randomUUID().toString().replace("-","")` Generate 32-bit hex), then start the service; call it when shutting down `AIForegroundService.stopExternalHttp(context)`. The port input box only accepts numbers, up to 5 digits, and checks 1..65535 (default 8094) when saving. Illegal Toast prompts. The minimum length of a token is 6 characters; the "Copy" button writes the complete token in clear text to the clipboard, and after "reset" the new token is automatically put into the clipboard.

The page directly teaches users how to access: local LAN IPv4 spelling `http://$ip:$savedPort`（**Clear text HTTP**); A2A address `$baseUrl/.well-known/agent-card.json` with `$baseUrl/a2a`;Synchronization example `POST /api/external-chat` bring `Authorization: Bearer` header; asynchronous example `response_mode: async_callback` add `callback_url`;Health check `GET /api/health`;There are also adb broadcast examples (action `com.ai.assistance.operit.EXTERNAL_CHAT`, parameters `request_id/message/show_floating/initial_mode/reply_package`). The broadcast receiver `ExternalChatReceiver` in manifest `exported="true"` And there is no permission protection (see code walkthrough).

### 3\. GitHub account: only display and exit

Page without parameters, login status and user information respectively come from `GitHubAuthPreferences.isLoggedInFlow` / `userInfoFlow`. The avatar is loaded with coil (72dp circular cropping), the information card displays id / publicRepos / followers / following, and email and bio are only displayed if they are not empty. Exit first `clearGitHubOAuthBrowserSession()` Clear the OAuth browser session and then `githubAuth.logout()`——Note that the "Exit" item in setting the home page lacks the step of clearing the session, and the two paths are inconsistent (see code walkthrough).

### 4\. Character card generation: LLM’s assistant for directly writing character cards

top level `PersonaCardGenerationScreen` Built-in private objects `LocalCharacterToolExecutor`——"local minimal tool executor", only recognize `save_character_info` This is a tool name. Process: User message → History `toPromptTurns()` turn `PromptTurns` → `EnhancedAIService.getInstance(context).getAIServiceForFunction(FunctionType.CHAT)` Get service → Streaming Reply. Use regular expression to strip it before displaying `<tool>`、`<toolResult>`、`<status>` block;**After the stream ends, adjust the original buffer `processToolInvocations`, use `ChatMarkupRegex.toolCallPattern` The regular extraction tool is called in `Dispatchers.IO` on `manager.updateCharacterCard` Write library directly**, no user confirmation (see code walkthrough). Field whitelist 8 (name/description/characterSetting/openingStatement/otherContentChat/otherContentVoice/advancedCustomPrompt/marks),`otherContent` Yes `otherContentChat` Alias, out-of-bounds fields return `error_unsupported_field`。

Conversation limit `MESSAGE_LIMIT = 40`(By number of items); if all fields in card 7 are not empty, then `isCharacterCardComplete()` If it is true, then send a message and directly reply "Completed". Chat history by role card id `PersonaCardChatHistoryManager` Persistence. Right drawer (`ModalNavigationDrawer`) is the role card configuration editor; only non-default cards have a delete button; use to create new cards `CharacterCardBilingualData` The default copy. The system prompt word is switched according to whether the system language is Chinese (`FunctionalPrompts.personaCardGenerationSystemPrompt(useEnglish)`）。

### 5\. Tag market: local preset, one-click copy

No network.`PresetTagBilingual` Store two sets of name/description/promptContent/category (10 string fields) in Chinese and English,`isChineseLocale` judge `zh`/`zho`。`bilingualPresetTags` There are 13 items in total: 3 items for tone style (TONE), 3 items for character setting (CHARACTER), and 7 items for special functions (FUNCTION). Click "Add" to adjust `promptTagManager.createPromptTag(...)` Save to the local tag library, prompt bar at the bottom `delay(1500)` disappear automatically. Note that the "Story Story Creation" default lets LLM press `![image](https://image.pollinations.ai/prompt/{description})` Output illustrations, the third-party image bed URL is hard-coded in 6 places (see code walkthrough).

### 6\. Tool permissions: global third level + differential coverage

`CompactPermissionLevelSelector` It is a publicly reusable three-speed selector (ALLOW/ASK/FORBID). The global switch defaults to ASK, after modification `saveMasterSwitch` Asynchronous persistence to `ToolPermissionSystem`. Single tool permissions have "overwrite" semantics: only entries that deviate from the default are saved, and tools that are not covered are not displayed and ASK is used; clicking on the selected gear will clear the override and fall back to ASK.`package_proxy`、`proxy`、`search` Hard coding is excluded, and the tool selection dialog box supports ignoring case searches and displaying each line. `AIToolHandler` Description provided.

### 7\. User Preferences: Memory Space File Manager

active profile id `activeMemorySpaceIdFlow` Subscribe (initial `"default"`), the file id and the memory space id are consistent to be compatible with the existing ObjectBox library and character card binding. Enter the initialization repository for the first time and make sure the default archive exists. For character documentation `BasicTextField` Editing (monospaced font + Markdown syntax highlighting), maximum length `MemorySpaceProfileDocumentRepository.MAX_CONTENT_CHARS`, the number of words exceeding the limit turns red, and the save button is disabled; the draft is compared with the saved text string and it is judged as "not saved"; the preview tab is used `MarkdownTextComposable` render. Automatically update/lock two policy switch bindings `MemorySpace.profileAutoUpdateEnabled/Locked`, modified by `updateMemorySpace` Persistence and rollback on failure.`default` There are no deleted items in the file; the confirmation dialog box will be called when deleting. `deleteMemorySpace`;The system return key is `BackHandler` Intercept, discard confirmation when there are unsaved changes; prohibit new files when there are unsaved changes; automatically set to active after new creation.

### 8\. Voice service: 9+3 engine, full file management

top `SpeechServicesModeTabs` TabRow cut TTS/STT. 9 types of TTS: system (SIMPLE\_TTS), general HTTP, VITS (offline), silicon-based flow, MiniMax, Mimo, Beanbao, OpenAI WS, OpenAI compatible; 3 types of STT: SHERPA\_NCNN (offline, no configuration items on the interface), OpenAI, Deepgram. Configuration management by file:`ttsProfilesFlow` / `sttProfilesFlow` Collection, new creation uses the current file as a template to copy, and can only delete non-current files.**All inputs are automatically saved to DataStore after 500ms of anti-shake.**（`speechServiceProfilesDataStore`), no save button; save successfully `VoiceServiceFactory.resetInstance()` with `SpeechServiceFactory.resetInstance()` Effective immediately; invalid JSON in HTTP headers/response pipeline/VITS options will prevent saving.

Key points of each engine: speaking speed/pitch Slider are both 0.5\~2.0 (steps=5); system TTS language tag empty string = follow the system, timbre pop-up list selection; general HTTP only GET/POST two-select one (the request body input box is displayed only for POST), and is used for the response pipeline `HttpTtsResponsePipelineStep` DSL text parsing; select the bean package to automatically fill in the default access point/tone and set the Content-Type `application/json`, its AppID/Token input box is bound separately `ttsModelNameInput`/`ttsApiKeyInput`;VITS is equipped with model package path + speaker ID + options JSON; text cleaning supports custom regular expressions + 5 built-in templates (single/double asterisks, English/Chinese brackets, XML tags); OpenAI compatibility supports refreshing the search model/tone list with the current URL+Key (failure to fallback built-in); silicon-based flow/Mimo/bean bag timbres are both "preset drop-down + custom ID input". "Test TTS" at the bottom of the tab will jump to the external listening page. There is no built-in playback on this page.**Each engine API Key/Token is stored in plain text and unencrypted in the DataStore.**(See code walkthrough).

### 9\. Waifu mode: double-write global preferences and character cards

The main switch comes from `enableWaifuModeFlow`(default off).`saveSettings` Each time a modification is made, global preferences are written and synchronized to the currently active character card/character group (`saveCurrentWaifuSettingsToCharacterCard`; Activate prompt to bind role group when it is role group). Typewriter delay default 250ms (slider 200~1000ms, 39 steps), press the interface `1000/charDelay` Converted words/second display; combined send delay slider 500~10000ms, 94 steps. The appearance prompt word input box is displayed only when the selfie is turned on; the customized prompt word/appearance prompt word input box is saved every time a key is pressed; the prompt card disappears in 2 seconds after saving; the custom expression management function is `onNavigateToCustomEmoji` Jump.

### 10\. Character card dialog box and avatar selector

`CharacterCardDialog`(Line 1860) is the character card full field editor: name/introduction/character settings/opening/chat extras/voice extras; tags `attachedTagIds` use `FilterChip` Multiple selection; one-click translation of the opening statement `EnhancedAIService.translateText`(Disable + circle while in progress, exceptions will be swallowed silently); Chat model binding and memory space binding each support two levels of "Follow global/fixed", and the fixed model configuration will automatically backfill the first one available when the configuration fails; tool permissions are divided into four tabs: built-in tools/toolkit/skill/MCP, support search by key/title/subtitle, toolkit options automatically filter container packages; if external tools are selected but built-in is not checked when saving `use_package` Then Toast and abort; when saving in non-fixed mode `chatModelConfigId=null`、`chatModelIndex=0`; avatar from `getAiAvatarForCharacterCardFlow(card.id)` Read; each text field can be edited in full screen (`fullScreenEditField` routing).

`CharacterCardAssignDialog` / `CharacterGroupAssignDialog` Structural isomorphism: display the number of unbound chats (`missingChatCount`), when there is no card/group, it prompts to create first. The confirmation button is only available when "not in progress, selected, and the list is not empty". In progress, the double button is disabled + circle. If there is no avatar, the first letter of the name is used as a placeholder (for groups) `getAiAvatarForCharacterGroupFlow(group.id)`）。

`AvatarPicker`(Line 86) Pure callback delegation: triggered by clicking the circular avatar `onAvatarChange`, the reset button is only available when the avatar is used,`Uri.parse(avatarUri)` Handle coil loading; photo album/photography/cropping/permission application is not implemented.

## key symbols

| symbol | location | Description |
|---|---|---|
| `SettingsScreen` | screens/SettingsScreen.kt:40 | Set home page, 19 navigation callbacks |
| `ExternalHttpApiPreferences` | data/preferences/ExternalHttpApiPreferences.kt | External chat configuration singleton (default port is 8094, token generation) |
| `ExternalChatReceiver` | integrations/intent/ExternalChatReceiver | External chat broadcast receiver, manifest export without permission |
| `LocalCharacterToolExecutor` | screens/PersonaCardGenerationScreen.kt:48 | Personal card assistant local tool executor, only `save_character_info` |
| `bilingualPresetTags` | screens/TagMarketBilingualData.kt:68 | 13 bilingual preset tags |
| `ToolPermissionSystem` | — | Tool permission persistence (`saveMasterSwitch`/`saveToolPermission`/`clearToolPermission`） |
| `CompactPermissionLevelSelector` | screens/ToolPermissionSettingsScreen.kt:371 | Publicly reusable three-level permission selector |
| `SpeechServiceProfilesPreferences` | data/preferences/SpeechServiceProfilesPreferences.kt | Voice File DataStore(`speechServiceProfilesDataStore`） |
| `VoiceServiceFactory` / `SpeechServiceFactory` | — | TTS/STT runtime factory, after configuration changes `resetInstance()` |
| `WaifuPreferences` | — | Waifu mode preference (including `DEFAULT_WAIFU_MERGE_SEND_DELAY_MS`） |
| `CharacterCardDialog` | components/CharacterCardDialog.kt:60 | Character card full field editor |
| `AvatarPicker` | components/AvatarPicker.kt | Pure callback avatar selector |

## Input → Process → Output call chain

1. **External HTTP chat switch**: User toggle switch → `ensureBearerToken()`(If none, a 32-bit hex is generated) → `AIForegroundService` Start service → External manager `http://<lan-ip>:8094/api/external-chat`(Bearer head) call; turn off the switch → `AIForegroundService.stopExternalHttp(context)`。
2. **Personal card assistant**: User input → History `toPromptTurns()` → `getAIServiceForFunction(FunctionType.CHAT)` Streaming reply (stripped `<tool>`/`<status>` (displayed after) → end of stream `processToolInvocations` regular mention `<tool>` → `LocalCharacterToolExecutor.executeSaveCharacterInfo` → `Dispatchers.IO` on `updateCharacterCard` Write library → main thread `refreshData()`。
3. **Voice configuration modification**: Any input box `onValueChange` → 500ms anti-shake `LaunchedEffect`(JSON non-rule interception)→ `SpeechServiceProfilesPreferences` Write DataStore → `VoiceServiceFactory.resetInstance()` / `SpeechServiceFactory.resetInstance()` → The new configuration takes effect immediately.
4. **Waifu settings modification**: Input box/slider change → `saveSettings { waifuPreferences.saveXxx }` → Write global preferences + `saveCurrentWaifuSettingsToCharacterCard` Synchronize current character cards/groups.
5. **Tool permission changes**: Global switch → `saveMasterSwitch`;Single tool click → Local `toolPermissions` Optimistic Update + `saveToolPermission`/`clearToolPermission` Differential persistence.

## Source

- Source code:`~/workspace/Operit` @ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`
- Torrent files (14):`ui/features/settings/screens/` down SettingsScreen.kt, ExternalHttpChatSettingsScreen.kt, GitHubAccountScreen.kt, PersonaCardGenerationScreen.kt, TagMarketScreen.kt, TagMarketBil ingualData.kt, ToolPermissionSettingsScreen.kt, UserPreferencesSettingsScreen.kt, SpeechServicesSettingsScreen.kt, WaifuModeSettingsScreen.kt;`ui/features/settings/components/` Next CharacterCardDialog.kt, CharacterCardAssignDialog.kt, CharacterGroupAssignDialog.kt, AvatarPicker.kt
- Atomic Facts 212 views `ui-settings-misc.facts.json`; Code walkthrough 43 items (high risk 3 / warning 14 / suggestion 26) see `ui-settings-misc.quality.json`
