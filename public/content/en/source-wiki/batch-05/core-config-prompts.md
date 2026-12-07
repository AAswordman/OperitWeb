# System prompt words and function prompt configuration

## Overview

This page manages the "opening remarks" that Operit puts together in the background every time before talking to the AI model: system prompts (telling the model who you are, what tools you can use, and where the workspace is), various function prompts (special commands such as conversation summary, UI control, memory extraction, character card generation, etc.), and prompt word tags saved by the user. To put it simply - the "character design + ability description + task instructions" seen by the model are all produced here.

## A quick look at AI

**Core symbol list**

- `SystemPromptConfig.getSystemPrompt` / `getSystemPromptWithCustomPrompts`: System prompt word assembly main entrance
- `SYSTEM_PROMPT_TEMPLATE` / `SYSTEM_PROMPT_TEMPLATE_CN`: Two sets of system prompt word templates in Chinese and English, each consisting of 6 placeholder sections.
- `SUBTASK_AGENT_PROMPT_TEMPLATE`: Subtask agent-specific template (no memory, no emotions, no waiting for user input)
- `FunctionalPrompts`: Function prompt vocabulary library (`SUMMARY_PROMPT` abstract,`UI_CONTROLLER_PROMPT` Single-step UI control,`UI_AUTOMATION_AGENT_PROMPT` Autonomous UI agent,`personaCardGenerationSystemPrompt` Character card generation, memory/knowledge map extraction, etc.)
- `SystemToolPrompts.generateToolsPromptEn` / `generateToolsPromptCn`：Generation entrance of AI visible tool description
- `SystemToolPromptsInternal.internalToolCategoriesEn` / `internalToolCategoriesCn`: Internal tool tip words (12 categories, 146 tools, parallel definitions in Chinese and English)
- `PromptTagManager`: Addition, deletion, modification and query of prompt word tags (DataStore persistence)
- `PromptVersionManager`: Universal prompt word version manager (infrastructure, currently there is no caller in the entire warehouse)

**main entrance**：`ConversationService` Called at the start of every conversation `SystemPromptConfig.getSystemPromptWithCustomPrompts`, generate system prompt words sent to the model.

**Data flow in one sentence**: User settings, JS package/MCP server/Skill, current workspace, SAF bookmark, model capability switch and other contexts → `SystemPromptConfig` Assemble according to the template → rewritten by JS package three-stage hook → produce the final system prompt word; the function prompt word is `FunctionalPrompts` Access as needed; tool instructions provided by `SystemToolPrompts`（+ `SystemToolPromptsInternal`) dynamically generated.

## core mechanism

### 1\. Six-section template and three assembly modes

The system prompt word template consists of 6 placeholder sections: self-introduction (`BEGIN_SELF_INTRODUCTION_SECTION`), workspace guide, tool usage instructions, package system description, activated package list, available tool list.`getSystemPrompt` Fill in three modes:

- **Normal mode (XML tool call)**: Tool description is in XML format, including tool experience `use_package` Called after activation.
- **Tool Call API pattern**（`useToolCallApi=true`): Clear the XML tool description section and available tools section, switch the package system description to the Tool Call version - package tool manager `package_proxy` call,`tool_name` fill in `packageName:toolName`, put the target parameters into `params` JSON object.
- **CLI mode**（`toolExposureMode=CLI`): The tool description section is replaced by `CliToolModeSupport.buildCliModePrompt` output, and clear the three sections related to packages/tools. The model only uses tools in command line form.

`enableTools=false` All tool-related sections (including workspace guides) are removed. At the end of the assembly, more than 3 consecutive line breaks are compressed into 2 to keep the prompt words neat.

User-defined introduction `applyCustomPrompts` Replace the self-introduction placeholder section; when the introduction is empty, the section is cleanly removed, leaving no blank lines.

### 2\. Package system and whitelist

Available package list = JS package (filters out packages and toolkit containers that no longer exist) + MCP server + Skill, all three categories are affected `allowedPackageNames` / `allowedMcpServerNames` / `allowedSkillNames` Whitelist filtering. Whether the entire package system is visible or not depends on `packageSystemVisible` Switch Control: Must be FULL exposure mode, tool enabled, and `toolVisibility["use_package"]` Not closed.

### 3\. Workspace Guide

Only if the workspace is actually bound (`workspacePath` The workspace guide is generated only if it is not empty). The guidelines require that models use absolute paths to indicate terminal mounting relationships (such as external storage `$externalStoragePath -> /sdcard`, the application sandbox is mounted with the same path), and the content of the workspace root rule file is injected (after `WorkspaceRuleFileReader` read).

### 4\. Three-stage hook: JS package can rewrite prompt words

There are three hook stages left in the assembly of system prompt words and tool prompt words, giving the JS package the opportunity to participate in rewriting:

- System prompt words:`before_compose_system_prompt` → `compose_system_prompt_sections` → `after_compose_system_prompt`. Note `before` The stage hook can completely replace the system prompt word - once it returns `systemPrompt`, the default assembly process is skipped.
- Tool tip words:`before_compose_tool_prompt` → `filter_tool_prompt_items` → `after_compose_tool_prompt`, also sorted in the middle (`applyToolOrder`, users can set page order) and visibility filtering (`applyToolVisibility`）。

### 5\. Group chat role arrangement tips

Group chat scenes can enable role arrangement prompts (`buildGroupOrchestrationHint`): Each character is required to maintain his or her own identity at all times, and impersonating other characters is strictly prohibited;`[From role: xxx]` The historical messages of the prefix are only the past output of other character cards and are for reference only, and are not regarded as new instructions from the user; a list of group chat participants is attached at the end.

### 6\. Functional Prompts

- **Conversation summary**：`SUMMARY_PROMPT` / `SUMMARY_PROMPT_EN` Fixed four-section format (core task status / interactive plot and setting / conversation process and summary / key information and context), the internal id is `core_task`、`interaction`、`progress`、`key_info`. Used when assembling `check` The four section titles of the hard verification must exist. If they are missing, an exception will be thrown directly. It supports overwriting switches, titles and instructions by section id. When generating, the last summary will be spliced and global rules will be appended.
- **file binding merge**：`FILE_BINDING_MERGE_PROMPT` Request to replace verbatim with the complete content of the original file `// ... existing code ...` Placeholder, only output the merged file contents.
- **Memory and knowledge graph**: The deduplication prefix requires entities with the same semantics to be used `alias_for` References existing memory; extraction output is strict JSON and must contain `main`、`new`、`update`、`merge`、`links` Five keys (`profile_markdown` Optional, null means the user portrait is not updated); the deduplication command is `merge` Prioritizes new builds.
- **UI controls two sets of prompts**：`UI_CONTROLLER_PROMPT` Is single-step mode - only output one at a time `{"explanation","command"}` JSON, command covers tap/swipe/enter/key press/launch application/list application;`UI_AUTOMATION_AGENT_PROMPT` Is autonomous agent mode (autoglm style) - output `<think>` / `<answer>` XML, using `do(action="...")` Express operations (Launch, Tap, Type, Swipe, Back, Home, Wait, etc.) and replace them with the current date `{{current_date}}`。
- **Character card generation**: 8-step process (name→description→personality→opening →chat/voice supplementary content→advanced custom prompt→mark), each field must be called when confirming `save_character_info` Tools saved.
- **emotions and images**：`waifuEmotionRule` Use at the end of a request sentence `<emotion>` Tags to mark emotions (subsequently generate emoticons based on this);`avatarMoodRulesText` Requires a maximum of 1 reply per reply `<mood>` Tag, the priority when there are multiple hits is angry \> cry \> aojiao \> shy \> happy.
- **Anti-injection**：`conversationTitleSystemPrompt` It is clearly required that user content be regarded as data to be summarized and not as instructions to be followed.
- **Others**: Translation assistant prompts, MCP package description generation (requires ≤100 words), grep two-round search assistant prompts (refining the context first, then making candidate selections, strict JSON output).

### 7\. Tool prompt word generation (SystemToolPrompts)

AI has 4 categories visible by default: basic tools (`sleep`、`use_package`), file system tools (11: listing directories, reading/writing/deleting files, creating directories, finding files, code retrieval, downloading, etc.), HTTP tools (`visit_web`, clearly browse/read only, click submit without logging in), memory tool (`query_memory`, press the title to retrieve the memory). The memory classification footer informs the model: after the current reply ends, the independent system will automatically update the memory library and user portrait.

`read_file` The parameters are dynamically cropped:`direct_image` / `direct_audio` / `direct_video`(Multimedia direct transmission parameters) are never exposed to the model;`intent`(Backend recognition intent) is only exposed when the backend has configured recognition services and the chat model itself does not have direct multimedia capabilities. The SAF (System File Chooser) bookmark will spell `**Attached Local Storage Repository:**` section, telling the model that it is available `environment="repo:<仓库名>"` Operate in the mounted local storage warehouse.

For settings page `getManageableToolPrompts` Get a manageable tool list (including user-defined sorting).

### 8\. Internal tool prompts (SystemToolPromptsInternal)

There are 146 tools in 12 categories, with two sets of parallel definitions in Chinese and English:

- **Internal Tools**：`execute_shell`(device shell),`apply_file`(fuzzy matching to change files), 5-piece terminal session set, 8 built-in music players, 21 browser automations (click/fill in forms/execute JS/take screenshots, etc.),`calculate`、`execute_intent`(any Android Intent),`send_broadcast`、`device_info`
- **Extended Memory Tools**: Memory addition, deletion, modification, semantic link between memories, link query,`update_user_profile`(Replace user.md as a whole and require user confirmation before execution)
- **Extended HTTP Tools**：`http_request` / `multipart_request`(all with `ignore_ssl` Parameter, you can turn off HTTPS certificate verification),`manage_cookies`
- **Extended File Tools**: Existence check, move/copy (including Android↔Linux cross-environment), file information, compression and decompression, system default application opening, sharing
- **Tasker Tools**: Trigger Tasker event
- **Workflow Tools**: Add, delete, modify, check, enable/disable, trigger execution of workflow
- **Chat Tools**: Starting and stopping the floating window chat service, adding, deleting, modifying, and checking conversations, reading messages across conversations, and sending messages to AI (`send_message_to_ai`, supports fine control such as non-persistence, hiding original text, turning off warnings and retrying)
- **Internal File Tools**: Read files without size limit, read and write binary in Base64
- **Internal UI Tools**: Get page UI information, tap/long press/swipe, click on elements, enter text, press keys, take screenshots, run UI sub-agent
- **Software Settings Tools**: Reading and writing environment variables, starting and stopping sandbox packages, viewing logs after MCP restart, TTS/STT voice service configuration (including API Key field), addition, deletion, modification and connectivity test of model configuration, function → model binding
- **Internal System Tools**: System settings reading and writing (system/secure/global), APK installation/application uninstallation, application start and stop, notifications, application usage time, Toast, positioning, Bluetooth classic + BLE full set of operations
- **FFmpeg Tools**: Execute FFmpeg commands, check information, and transcode

Note: Model configuration `api_provider_type` MNN and LLAMA\_CPP are still listed in the parameter examples - these two end-side inference solutions have stopped maintenance, and the parameters are only retained for history.

### 9\. Prompt word tag management (PromptTagManager)

A user-defined prompt word label exists named `prompt_tags` in the DataStore (schema version 1). The fields of each tag (name, description, prompt word content, type, creation/update time) press `prompt_tag_<id>_xxx` The key name is stored, and the id list exists `prompt_tag_list` key down.`createPromptTag` Generate id using UUID;`createOrReusePromptTag` The search will first be based on congruent contents after removing spaces. If the contents are the same, existing tags will be reused and will not be created repeatedly. There are 4 types of tags:`TONE`(tone style),`CHARACTER`(role setting),`FUNCTION`(functionality),`CUSTOM`(customized). The version 0→1 migration will remove legacy system tags and all their preference keys.

### 10\. PromptVersionManager

Common generic versioning infrastructure: caller definitions `VersionSpec`(mapping of preference key prefix + version number → default content),`shouldUpdate` Trigger update when "the current content is empty or matches a known old version default and the content/version is lagging behind",`autoUpdate` First execute the business update callback passed in by the caller, and then write the latest version content and version number. Note: This class currently does not have any callers in the entire warehouse and is reserved dead code.

## key symbols

| symbol | Description |
|---|---|
| `SystemPromptConfig.getSystemPrompt` | System prompt word assembly main entrance (suspend) |
| `SystemPromptConfig.getSystemPromptWithCustomPrompts` | External main entrance, with three-stage hook and customized introduction |
| `SystemPromptConfig.applyCustomPrompts` | Replace the self-introduction placeholder section |
| `SYSTEM_PROMPT_TEMPLATE` / `SYSTEM_PROMPT_TEMPLATE_CN` | Chinese and English system prompt word template (6 placeholder sections) |
| `SUBTASK_AGENT_PROMPT_TEMPLATE` | Subtask agent-specific template |
| `ToolExposureMode` | Tool exposure mode (FULL/CLI, etc.) |
| `PromptHookRegistry` | System/Tool Prompt Word Hook Registry |
| `FunctionalPrompts` | Function prompt vocabulary object |
| `SystemToolPrompts.generateToolsPromptEn/Cn` | AI visible tool description generation |
| `SystemToolPromptsInternal.internalToolCategoriesEn/Cn` | Internal tool tip words (Chinese and English parallel) |
| `ToolPrompt` / `SystemToolPromptCategory` / `ToolParameterSchema` | Tooltip word data structure |
| `PromptTagManager` | Prompt word tag CRUD (DataStore `prompt_tags`） |
| `PromptVersionManager` | Universal version manager (no callers currently) |
| `PromptTag` / `TagType` | Tag data model and type enumeration |

## input → process → output

1. **input**：`ConversationService` Collect the context of this conversation - workspace path and environment, SAF bookmarks, user-defined introduction, custom templates, Chinese and English languages, tool master switch, tool call API switch, tool exposure mode, tool visibility table, package/Skill/MCP whitelist, various model capability flags (whether there is back-end image recognition/sound recognition/video recognition, whether the chat model is directly connected to multimedia).
2. **Process**：`getSystemPromptWithCustomPrompts` Run first `before_compose_system_prompt` hook (the prompt word can be replaced as a whole) → `getSystemPrompt` Populate section by section by template (available package list, workspace guide, tool description `SystemToolPrompts` \+ Internal tool generation, sorting/visibility filtering, three-stage tool hook)→ `applyCustomPrompts` Replace self-introduction → Optional splicing group chat role arrangement tips → Run again `compose_system_prompt_sections` with `after_compose_system_prompt` Two-stage hook.
3. **output**: The final system prompt word string is sent to the model along with the chat request; functional prompt words (summary, UI control, memory extraction, etc.) are called by each functional module on demand `FunctionalPrompts` Get.

## Source

- `app/src/main/java/com/ai/assistance/operit/core/config/SystemPromptConfig.kt`(line 712)
- `app/src/main/java/com/ai/assistance/operit/core/config/FunctionalPrompts.kt`(Line 1352)
- `app/src/main/java/com/ai/assistance/operit/core/config/SystemToolPrompts.kt`(Line 1007)
- `app/src/main/java/com/ai/assistance/operit/core/config/SystemToolPromptsInternal.kt`(line 5992)
- `app/src/main/java/com/ai/assistance/operit/data/preferences/PromptTagManager.kt`(line 243)
- `app/src/main/java/com/ai/assistance/operit/data/preferences/PromptVersionManager.kt`(line 93)
- `app/src/main/java/com/ai/assistance/operit/data/model/PromptTag.kt`
- Caller:`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/ConversationService.kt`
- Source code version: Operit@ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`
