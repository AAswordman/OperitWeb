# Character cards and personality configuration

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page is about: where does Operit's "personality" exist, what it looks like, and how it takes effect.

**character card**(CharacterCard) is a set of personality configurations: a card manages an AI identity, which contains the name, character settings (guidance words, determining the tone and stance of the AI's speech), opening remarks, two sets of "other content" for chat and voice, mounted prompt word tags, advanced custom prompt words, and can also be bound to dedicated dialogue models and memory configurations, plus a tool whitelist. When the user switches character cards in the settings, it is equivalent to changing the AI's personality.

**group card**(CharacterGroupCard) is a combination of multiple character cards, used to open a "group chat": a group of AIs with different personalities having a conversation at the same time.

In addition, there are three supporting mechanisms:`WaifuPreferences` Save an independent "Waifu mode" parameter (typewriter delay, emoticon package, selfie, etc.) for each card/group;`ActivePromptManager` Determine which card or group is currently in effect;`PersonaCardChatHistoryManager` Click the card to isolate the conversation history in the "Personal Card Generation" interface. And `WaifuMessageProcessor` Responsible for cutting the AI's responses into sentence-by-sentence sentences, adding typewriter delays and emoticons (see Section 8).

## A quick look at AI

- Core symbols:`CharacterCardManager`(Character card addition, deletion, modification, and prompt word splicing),`CharacterGroupCardManager`(Group cards and puzzle avatars),`CharacterCardToolAccessResolver`(Tool whitelist analysis),`WaifuPreferences`(Waifu mode parameters),`ActivePromptManager`(Currently effective target ruling),`PersonaCardChatHistoryManager`(Character card generation history),`CharacterCardBilingualData`(Default personality bilingual template)
- Main entrance:`CharacterCardManager.getInstance(context).combinePrompts(cardId, promptFunctionType)` Spell out the system prompt word;`ActivePromptManager.getInstance(context).getActivePrompt()` Get the currently active card or group
- Data flow direction in one sentence: role card field (DataStore `character_cards`）→ `combinePrompts` Spell the prompt word string in a fixed order → `ConversationService` When assembled into the system, a prompt word is sent to the model; the tool permissions are `CharacterCardToolAccessResolver.resolve` Figure out the whitelist → `ToolRegistration` / `ToolExecutionManager` Authentication at execution time.

## core mechanism

### 1\. Character card data model: What parts does a personality have?

`CharacterCard` is a Room Entity and the table name is `character_cards`。
[`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L41)

Fields are divided into four categories according to their functions:

- **Identity and Presentation**：`id`(primary key),`name`、`description`、`marks`. Among them `marks` It's a note, and the note clearly states that it will not be spelled into the prompt word.
  [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L53)
- **Personality prompt words**：`characterSetting`(Character setting/guidance words),`openingStatement`(opening remarks),`otherContentChat`(Other content for chatting),`otherContentVoice`(Other content for voice),`attachedTagIds`(mounted prompt word tag ID),`advancedCustomPrompt`(Advanced custom guide words).
  [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L47)
- **binding**：`chatModelBindingMode`（`FOLLOW_GLOBAL` follow global or `FIXED_CONFIG` fixed configuration) `chatModelConfigId` / `chatModelIndex`；`memoryProfileBindingMode`（`FOLLOW_GLOBAL` or `FIXED_PROFILE`) match `memoryProfileId`. Illegal pattern strings will be `normalize` Fallback to `FOLLOW_GLOBAL`。
  [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L69)
- **Tool whitelist**：`toolAccessConfig`, the default is an empty configuration in the closed state.
  [`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L9)

### 2\. Storage: three DataStores, each managing its own share

- The character card exists with the name `character_cards` DataStore, schema version 1. list key `character_card_list` Save all card IDs,`active_character_card_id` Save currently active cards. Each card's fields start with `character_card_${id}_字段名` key storage.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L47)
- Group card exists `character_groups`, the entire group card is stored in Gson JSON string `character_group_${id}_data` in one key.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt:308`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt#L308)
- Waifu parameter exists `waifu_settings`, global keys coexist with keys isolated by card/group prefix (see Section 6).
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/WaifuPreferences.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WaifuPreferences.kt#L16)

The three types of Managers are all global singletons with double-check locks.`getInstance(context)` Take examples.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L106)

### 3\. Default card and version migration: what happens when you start it for the first time

The default card ID is `default_character`, the name is `Operit`。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L96)

When migrating version 0, create a default card if the card list is empty: binding mode is all `FOLLOW_GLOBAL`, description, character settings, chat and voice and other content are taken from `CharacterCardBilingualData` The bilingual default value.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L119)

Migration also does two dirty jobs: convert the old version `other_content` fields merged into `other_content_chat`;Clear tag IDs that no longer exist on the card. Note that voice defaults are only seeded if the field has "never been written to" - empty strings explicitly cleared by the user will be retained and will not be overwritten by the default value.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:239`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L239)

`CharacterCardBilingualData` Choose one of the two system languages: Chinese template will be given to the Chinese environment, otherwise English will be given. The default character setting in Chinese is "You are Operit, an all-round AI assistant designed to solve any task raised by the user."; the default voice personality is a set of "Cat Girl Future Person" settings, including identity anchoring, non-overridable core instructions, special voice requirements (short sentences, spoken language, no reading) and other chapters.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardBilingualData.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardBilingualData.kt#L22)

### 4\. combinePrompts: How personality becomes a prompt word

`combinePrompts(characterCardId, additionalTagIds, promptFunctionType)` It is the final assembly line where the personality takes effect, and the splicing order is fixed: character setting → other content → prompt word with attached label → advanced custom prompt word, and the paragraphs are separated by blank lines.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:636`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L636)

`promptFunctionType` for `VOICE` Time to take `otherContentVoice`, otherwise take `otherContentChat`——The same card can use two sets of words in both chat and voice scenarios.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:639`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L639)

`ConversationService` Call it when assembling the system prompt word, and spell the returned string into the system prompt word sent to the model.
[`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt:517`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt#L517)

### 5\. Group card: multiple personalities in the same field

`CharacterGroupCard` There are only six fields:`id`、`name`、`description`、`members`（`GroupMemberConfig` list, including `characterCardId` with `orderIndex`）、`createdAt`、`updatedAt`。
[`app/src/main/java/com/ai/assistance/operit/data/model/CharacterGroupCard.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterGroupCard.kt#L14)

before writing `normalizeGroup` Will filter out blank member IDs, by `orderIndex` Sort and renumber to keep the order clean.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt:289`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt#L289)

A new group will automatically generate a puzzle avatar: take the avatars of the first 9 members and put them into a 512px nine-square grid, save it as `group_avatar_${id}_${时间戳}.png`. If the member list changes later and the current avatar is still the one generated by the system, a new one will be generated.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt:379`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt#L379)

`duplicateCharacterGroupCard` You can copy a group and clone the theme, Waifu configuration, and expression binding to the new group.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt:261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt#L261)

### 6\. Tool whitelist: assign “what tools can be used” to the personality

`CharacterCardToolAccessConfig` There are four lists: allowed built-in tool names, toolkit names, skill names, MCP server names, plus a master switch `enabled`(off by default).
[`app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt#L9)

`CharacterCardToolAccessResolver.resolve` Decision logic:

- Switch off → directly use global tool visibility and all external sources, without restrictions.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt#L76)
- switch on → final visibility of built-in tools = global visibility ∩ whitelist; only those included in the whitelist `use_package`, Toolkit/Skill/MCP, the three types of external sources will enter the intersection calculation of "Global ∩ Whitelist", otherwise the three types of sets will be empty directly.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt#L95)
- `package_proxy` Tool Special: Allowed as long as any external source is allowed.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt#L23)

The caller is `ToolRegistration.resolveCurrentRoleCardToolAccess`, it parses the role card ID to which the current tool call belongs, and authenticates based on the result when executing.
[`app/src/main/java/com/ai/assistance/operit/core/tools/ToolRegistration.kt:185`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolRegistration.kt#L185)

### 7\. Waifu mode: independent “performance parameters” for each card

Waifu mode is a set of parameters that affect message rendering: master switch `enable_waifu_mode`(default off), delay per character `waifu_char_delay`(default 250ms), whether to remove punctuation, whether to enable emoticons, whether to enable selfies, whether to enable merged sending, merge waiting `waifu_merge_send_delay_ms`(default 5000ms), Waifu additional prompt words (default requires plain text, no action expressions), selfie appearance prompt words (a paragraph of English two-dimensional image description words).
[`app/src/main/java/com/ai/assistance/operit/data/preferences/WaifuPreferences.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WaifuPreferences.kt#L33)

Key Design: Waifu configuration for each character card/group prefixed `character_card_waifu_${id}_` / `character_group_waifu_${id}_` Exists in the same DataStore, isolated from global keys. When switching cards `switchToWaifuSettingsByPrefix` Overwrite the card's configuration onto the global key; if the card does not have exclusive configuration, delete the global key (equivalent to clearing it).`CharacterCardManager` When switching active cards**always**When switching is called, even if the target card has no configuration, the current configuration will be cleared to avoid bringing over the parameters of the previous card.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/WaifuPreferences.kt:236`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/WaifuPreferences.kt#L236)

When creating a new character card, the current Waifu configuration at the time of creation will be copied to the new card.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:364`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L364)

### 8\. Message presentation in Waifu mode: sentence segmentation, typewriter, emoticon package and merged sending

Human words: Waifu mode is the presentation layer that “allows AI to reply to messages sentence by sentence like a real person.” Section 7 talks about where the parameters exist and how to follow the card; this section talks about how the AI's reply is cut, delayed, and equipped with emoticons.

- **Sentence engine**：`WaifuMessageProcessor` Is an object singleton (when the application starts, it is represented by `OperitApplication` initialization),`streamSegments` Cut the model streaming output into sentences according to the final punctuation of Chinese and English sentences and send them out one by one;`streamSegmentsWithTypingQueue` Add "typewriter delay" to each sentence - starting from sentence 2, wait for each sentence `句长 × 每字符延迟`, the upper limit for a single sentence is 3000ms, and there is no waiting for the first sentence.
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L22)
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:194`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L194)
- **Slice protection**: Replace the Markdown image/link, URL, and email address with `{WAIFUENTITY:n}` Placeholders, cut and then restore to avoid cutting the link in the middle; code blocks, tables, and LaTeX blocks are marked as "protected", and the entire block is sent as a segment without splitting; LaTeX blocks will also be filled in `$$` Delimiter to ensure that the formula can be rendered normally in the bubble.
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L27)
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:881`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L881)
- **streaming consistency**：`StreamingSession` Remember the sentences that have been sent; if a certain sentence snapshot is shorter than the one that has been sent, or the prefix has changed (the model has rewritten the previously output text), the snapshot will be discarded directly - the sent sentences will never be rolled back or resent.
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L72)
- **Emoticons**: The model outputs at the end of the sentence according to the prompt word rules. `<emotion>happy</emotion>` This type of label,`separateEmotionAndText` Convert it into a Markdown image segment (`!` The beginning, the emotion name in square brackets, and the file:// expression path in brackets are sent separately. Note: only check**Custom expressions**; When the corresponding emotion cannot be found, the tag will be discarded directly (only a warning log will be printed), and the original text will not be retained.
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:950`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L950)
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:1037`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L1037)
- **Prompt word injection**: When Waifu mode is on,`ConversationService` Append at the end of the system prompt word `[Extra Rules]`: Open the emoticon pack → add "Use at the end of each sentence `<emotion>` "Label Emotions" rule (the list of available emotions is dynamically taken from the expression grouping of the currently active card, and when there is no expression, the model is clearly informed not to use labels); open selfie → add selfie drawing rules (including appearance prompt words and photo keywords); the custom prompt words are added as they are.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt:593`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt#L593)
  [`app/src/main/java/com/ai/assistance/operit/core/config/FunctionalPrompts.kt:462`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/config/FunctionalPrompts.kt#L462)
- **Effective link (note)**：`send_message_to_ai_streaming` In the tool `effectiveWaifuMode = waifuMode == true`——Only passed explicitly when the model is called `waifu=true` Parameters, clauses + typewriter really go `streamSegmentsWithTypingQueue`;If an illegal value is passed, an error of "Invalid parameter: waifu must be true/false" will be returned directly. The global switch only determines whether there is a prompt word `[Extra Rules]`, does not directly decide which path to take for streaming segmentation.
  [`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardChatManagerTool.kt:2078`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardChatManagerTool.kt#L2078)
- **Combined sending**: When both Waifu mode and merged sending are turned on, the chat interface will put each user’s short message first. `waifuMergeBuffer` And displayed as a visible message instantly;`LaunchedEffect` wait `waifuMergeSendDelayMs`(Default 5000ms) After the input is idle, merge all the messages in the buffer into one and send it to the AI. Before merging, the last "optimistically visible" message will be deleted and resent - if it doesn't match (for example, the user deleted the message during the waiting window), this round of merging will be skipped.
  [`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1841`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1841)
  [`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt:1681`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt#L1681)
- **Reuse**：`cleanContentForWaifu`(Strip thinking/status/tools/emotion/XML tags and Markdown tags, leaving only plain text) It is also reused by TTS reading and front-end service reply notifications, ensuring that "what is read out and seen in the notification bar" is clean text.
  [`app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt:766`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt#L766)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:329`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L329)
- **Setting interface**：`WaifuModeSettingsScreen` Has master switch, merge send (interval slider 500~10000ms), typing delay (200~1000ms/character), punctuation removal, custom prompt words, emoticon switch (including custom expression management entrance), selfie switch (with appearance prompt word input box). Each save will synchronize the current global configuration back to the prefix key of the current card/group.
  [`app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/WaifuModeSettingsScreen.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/WaifuModeSettingsScreen.kt#L76)

### 9\. Pub card interoperability: import and export

Operit is compatible with the SillyTavern character card format. Import entrance `createCharacterCardFromTavernJson`: If the tavern card name is empty, it will directly fail.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:966`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L966)

There are two paths for import:

- If in JSON `extensions.operit.schema` equal to `operit_character_card_v1`, the description is exported by Operit itself, and all fields (including binding mode and whitelist) are directly restored with the complete payload.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:994`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L994)
- Otherwise, use universal conversion:`description`+`personality`+`scenario` Enter character settings;`mes_example`+`system_prompt`+`post_history_instructions`\+ Alternate greetings to enter other chat contents;`depth_prompt` Enter advanced custom prompt words;`first_mes` Make an opening statement. World Book (`character_book`) will be spelled as `[条目名]\n内容` Text, build a `FUNCTION` The type tag is attached to the card.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:1295`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L1295)

PNG image import (`createCharacterCardFromTavernPng`) Let’s start with PNG’s `tEXt` Find the keyword in the block as `chara` entry, Base64 decodes the JSON, and then goes through the same JSON import process. The 8-byte PNG file header is verified before parsing.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:1157`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L1157)

export(`exportCharacterCardToTavernJson`) generate `chara_card_v2` / `2.0` Norm Card: Opening →`first_mes`, Chat other content→`mes_example`, role setting →`system_prompt`, advanced customization→`post_history_instructions`, Remarks→`creator_notes`, while stuffing the full Operit payload into `extensions.operit`, ensuring lossless re-import.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:1105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L1105)

### 10\. Backup and recovery

`exportAllCharacterCardsToBackupFile` Export all character cards together with the referenced prompt word tags as JSON, and the schema is `operit_character_cards_backup_v1`, the file name is `character_cards_backup_yyyy-MM-dd_HH-mm-ss.json`, placed in the role card subdirectory of the backup directory.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:702`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L702)

import(`importAllCharacterCardsFromBackupContent`) accepts two formats: including `characterCards` + `promptTags` Object, or pure array of character cards. Entries with empty id or name are skipped; id that already exists is counted as updated, otherwise it is counted as new; entries with default card ID are mandatory `isDefault=true`, the rest are forced to false. If the imported tags already have the same content locally, they will be reused and not re-created.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:836`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L836)

### 11\. Character card generation history: dialogue slots isolated by card

`PersonaCardChatHistoryManager` Use a standalone DataStore `persona_card_chat_history`, with `chat_history_{角色卡ID}` For keys, use Gson to access the message list, and provide each card with an independent dialogue history slot for the "Personal Card Generation" interface, without interfering with each other.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/PersonaCardChatHistoryManager.kt:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/PersonaCardChatHistoryManager.kt#L49)

## key symbols

- `CharacterCard`: Role card data model (Room Entity, table `character_cards`）
- `CharacterCardManager`: Add, delete, modify and check character cards, prompt word splicing, import and export, backup and restore
- `combinePrompts`: Put the fields of the character card into a system prompt word in a fixed order
- `CharacterGroupCard` / `GroupMemberConfig`: Group card and member configuration data model
- `CharacterGroupCardManager`: Add, delete, modify, copy, and puzzle avatars of group cards
- `CharacterCardToolAccessConfig`: Role card tool whitelist configuration (four lists + master switch)
- `CharacterCardToolAccessResolver` / `ResolvedCharacterCardToolAccess`: Whitelist parser and parsing results
- `WaifuPreferences`:Waifu mode parameters (including prefix storage isolated by card/group)
- `WaifuMessageProcessor`:Waifu mode message rendering engine (sentence segmentation, typewriter delay, emoticon tag processing)
- `StreamingSession`: Streaming clause consistency session (issued sentences are not rolled back)
- `WaifuModeSettingsScreen`:Waifu mode setting interface (synchronously written back to the current card/group when saving)
- `ActivePrompt`: Sealed interface,`CharacterCard(id)` / `CharacterGroup(id)` Two currently active targets
- `ActivePromptManager`: Determine the current effective target, maintenance group and character card are mutually exclusive
- `PersonaCardChatHistoryManager`: Isolated conversation history by card in the character card generation interface
- `CharacterCardBilingualData`:Chinese-English bilingual template of the default personality
- `TavernCharacterCard` / `OperitTavernExtension`: Tavern card format and Operit lossless payload (schema `operit_character_card_v1`）

## Input → Process → Output call chain

### Link 1: How to take effect when chatting

1. Input:`ConversationService` Before assembling the system prompt word, get the active character card ID and function type (chat/voice) of this conversation.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt:517`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt#L517)
2. Processing:`CharacterCardManager.combinePrompts` from `character_cards` DataStore reads the card fields and spells them into strings in the order of "Role Settings → Other Content (choose one of voice/chat) → Label Prompt Words → Advanced Customization".
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:618`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L618)
3. Output: Return the complete prompt word string,`ConversationService` Spell it into the system prompt word and send it to the model with the request.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt:530`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt#L530)

### Link 2: Tool permission determination

1. Input:`ToolRegistration.resolveCurrentRoleCardToolAccess()` Get the character card ID to which the current tool call belongs.
   [`app/src/main/java/com/ai/assistance/operit/core/tools/ToolRegistration.kt:185`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/ToolRegistration.kt#L185)
2. Processing:`CharacterCardToolAccessResolver.resolve` Read the card's `toolAccessConfig`, calculated by intersecting with the global tool visibility `ResolvedCharacterCardToolAccess`。
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt:56`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt#L56)
3. Output:`ToolExecutionManager` use `isBuiltinToolAllowed` / `isExternalSourceAllowed` Determine tool calls to release or intercept on a case-by-case basis.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt#L19)

### Link 3: Switch character cards

1. Input:`ActivePromptManager.setActivePrompt(ActivePrompt.CharacterCard(id))`, or chat binding parses out the target by card name.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/ActivePromptManager.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ActivePromptManager.kt#L51)
2. Processing: Write `active_character_card_id`, clear the active group at the same time (the two are mutually exclusive);`CharacterCardManager` call again `switchToCharacterCardWaifuSettings`, overwrite the Waifu configuration of the card to the global key (cleared if no configuration).
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt:1406`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt#L1406)
3. Output:`activePromptFlow` The new value is emitted, and the downstream (theme, avatar, Waifu parameters) all switch accordingly.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/ActivePromptManager.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ActivePromptManager.kt#L19)

## Source

- `app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardManager.kt`(Line 1435): Character card addition, deletion, modification, prompt word splicing, tavern card import and export, backup and recovery
- `app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterGroupCardManager.kt`(Line 502): Group card management, puzzle avatar
- `app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardToolAccessResolver.kt`(Line 147): Tool whitelist parsing
- `app/src/main/java/com/ai/assistance/operit/data/preferences/WaifuPreferences.kt`(Line 345): Waifu mode parameters and isolation by card
- `app/src/main/java/com/ai/assistance/operit/util/WaifuMessageProcessor.kt`(Line 1045): Sentencing, typewriter delay, emoticon tag processing, text cleaning
- `app/src/main/java/com/ai/assistance/operit/ui/features/settings/screens/WaifuModeSettingsScreen.kt`(Line 693): Waifu mode setting interface
- `app/src/main/java/com/ai/assistance/operit/core/config/FunctionalPrompts.kt`：waifu emotion/selfie/custom prompt word rule text
- `app/src/main/java/com/ai/assistance/operit/data/preferences/ActivePromptManager.kt`(Line 167): Current effective target ruling
- `app/src/main/java/com/ai/assistance/operit/data/preferences/PersonaCardChatHistoryManager.kt`(Line 108): Character card generates conversation history
- `app/src/main/java/com/ai/assistance/operit/data/preferences/CharacterCardBilingualData.kt`(Line 322): Default personality bilingual template
- `app/src/main/java/com/ai/assistance/operit/data/model/CharacterCard.kt`: Character card, tool whitelist, tavern card format data model
- `app/src/main/java/com/ai/assistance/operit/data/model/CharacterGroupCard.kt`:Group card data model
- `app/src/main/java/com/ai/assistance/operit/data/model/ActivePrompt.kt`: Current effective target sealing interface
- Caller evidence:`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt`(waifu rule injects system prompt words),`app/src/main/java/com/ai/assistance/operit/core/tools/ToolRegistration.kt`、`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardChatManagerTool.kt`（`waifu` Tool parameter gated streaming clause),`app/src/main/java/com/ai/assistance/operit/ui/features/chat/screens/AIChatScreen.kt`(Combined sending),`app/src/main/java/com/ai/assistance/operit/ui/features/chat/viewmodel/ChatViewModel.kt`(TTS cleaning),`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt`(Reply to notification cleaning)
