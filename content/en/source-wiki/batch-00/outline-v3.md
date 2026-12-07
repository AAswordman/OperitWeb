# Operit-wiki Outline v3 (draft, pending review)

> Full fine-grained outline:**116 pages / 11 chapters**, covering app module 1359/1362 kt files (est. 478,237 lines, excluding 5 overview pages).
\> Replaces approved outline-v2 (page 27). The 5 pages of v2 and batch-01 are retained as history/overview and will not be redone.
\> Not covered for maintenance: llm/mnn, llm/llama, avator/mmd (3 files have been excluded). Source version pinned `dbf71916`（v1.12.2）。

## Chapters and Pages (116 pages, est. 489,304 lines)

### Architecture Overview (1 page, est. 976 lines)
1. **Overall architecture (overview)** `arch-overview`(5 seeds, est. line 976)

### Tool Systems (13 pages, est. 90,122 lines)
2. **Tool system (overview)** `core-tools`(2 seeds, est. line 830)
3. **Tool registration and execution framework** `core-tools-registry`(7 seeds, est. 6,568 lines)
4. **Standard Tools·File System** `core-tools-standard-filesystem`(1 seeds, est. 7,808 lines) - This page only covers 3 file systems under standard/ (StandardFileSystemTools/SafFileSystemTools/LinuxFileSystemTools); other files in the directory belong to core-tools-standard-webchat / core-tools-standard-system
5. **Standard Tools·Browser/Web/Chat/Workflow** `core-tools-standard-webchat`(1 seeds, est. 9,430 lines) - This page only covers 6 files under standard/: StandardBrowserSessionTools, StandardWebVisitTool, StandardHttpTools, StandardChatManagerTool, StandardWorkflowTools, and MemoryQueryToolExecutor; other files in the directory belong to core-tools-standard-filesystem / core-tools-standard-system
6. **Standard Tools·System Operation/Multimedia/UI** `core-tools-standard-system`(1 seeds, est. 8,164 lines) - This page covers the remaining 13 items under standard/ (System Operation/Software Settings/Device Information/Broadcast/Intent/Terminal/Shell/Bluetooth/Music/FFmpeg/UI/Calculator/Cookie)
7. **Web session·browser hosting** `core-tools-websession-browser`(1 seeds, est. 8,225 lines)
8. **Web session user script engine** `core-tools-websession-userscript`(1 seeds, est. 5,522 lines)
9. **Tool execution mode (Debugger/Root/Accessibility/Admin)** `core-tools-execmodes`(6 seeds, est. 6,578 lines)
10. **JS engine and Java interop bridge** `core-tools-jsengine`(1 seeds, est. 10,061 lines) - This page only covers 12 javascript/under-engine and bridge items (JsEngine/JsJavaBridge/JsJavaBridgeDelegates, etc.); 9 script execution and registration items belong to core-tools-jstools
11. **JS tool script execution and registration** `core-tools-jstools`(1 seeds, est. 5,077 lines) - This page only covers javascript/ under JsTools/JsExecutionScriptBuilder/JsToolPkgExecutionContext/JsToolPkgRegistration/JsToolManager/JsExecutionResultProtocol/JsExecutionTrace/ScriptExecutionReceiver/JsTimeoutConfig 9 pieces
12. **Plug-in package (ToolPkg) management and analysis** `core-tools-packtool`(1 seeds, est. 9,791 lines)
13. **The underlying capabilities of the system (Shell executor/Action listener/terminal/screenshot and projection)** `core-tools-system`(1 seeds, est. line 6,145)
14. **Special tools (PhoneAgent/Calculator/MCP/Skill/CLI mode/condition)** `core-tools-misc`(6 seeds, est. 5,923 lines)

### Chat & Messaging (2 pages, est. 11,184 lines)
15. **Chat and Messaging (Overview)** `core-chat`(8 seeds, est. 9,000 lines)
16. **Chat runtime (message management/Hook/plug-in)** `core-chat-runtime`(1 seeds, est. 2,184 lines)

### Cloud Chat API (32 pages, est. 30,186 lines)
17. **Cloud Chat API access (overview)** `api-chat`(2 seeds, est. line 261)
18. **OpenAI Supplier** `api-chat-openai`(1 seeds, est. line 3,509)
19. **Gemini Suppliers** `api-chat-gemini`(1 seeds, est. 2,252 lines)
20. **Claude Suppliers** `api-chat-claude`(1 seeds, est. 2,080 lines)
21. **DeepSeek Supplier** `api-chat-deepseek`(1 seeds, est. 1,462 lines)
22. **MNN end-side supplier (maintenance has stopped)** `api-chat-mnn`(1 seeds, est. 1,021 lines) - The end-side MNN engine has been out of maintenance for a long time. This page only archives the encapsulation layer implementation.
23. **OpenAI Responses Supplier** `api-chat-openai-responses`(1 seeds, est. line 791)
24. **Kimi Suppliers** `api-chat-kimi`(1 seeds, est. line 512)
25. **OpenCode Supplier** `api-chat-opencode`(1 seeds, est. line 434)
26. **Llama end-side supplier (maintenance has stopped)** `api-chat-llama`(1 seeds, est. Line 410) - The client-side Llama engine has been out of maintenance for a long time. This page only archives the encapsulation layer implementation.
27. **Codex Supplier** `api-chat-codex`(1 seeds, est. line 303)
28. **OpenRouter Supplier** `api-chat-openrouter`(1 seeds, est. Line 129) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
29. **Tongyi Qianwen Supplier** `api-chat-qwen`(1 seeds, est. Line 125) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
30. **Mistral Suppliers** `api-chat-mistral`(1 seeds, est. 95 lines) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
31. **NVIDIA AI Supplier** `api-chat-nvidia`(1 seeds, est. Line 81) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
32. **xAI Supplier** `api-chat-xai`(1 seeds, est. 75 lines) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
33. **bean bag supplier** `api-chat-doubao`(1 seeds, est. Line 73) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
34. **Xiaomi Mimo Supplier** `api-chat-mimo`(1 seeds, est. 48 lines) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
35. **Ollama Suppliers** `api-chat-ollama`(1 seeds, est. 36 lines) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
36. **NousPortal Suppliers** `api-chat-nousportal`(1 seeds, est. Line 32) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
37. **FourRouter Supplier** `api-chat-fourrouter`(1 seeds, est. Line 32) - Small-volume suppliers, mostly thin packages with OpenAI compatible interfaces
38. **Key pool polling (ApiKeyProvider)** `api-chat-keypool`(2 seeds, est. line 317) - ApiKeyProvider is not a provider but a key pool mechanism, separate page
39. **Supplier access infrastructure** `api-chat-providers-base`(6 seeds, est. 1,736 lines)
40. **thinking configuration mechanism** `api-chat-thinking`(1 seeds, est. line 581)
41. **Unified parameter model and custom parameters** `api-chat-params`(2 seeds, est. Line 411) - There is no independent unified parameter model file in api/, and custom parameters are scattered inline in each Provider
42. **Error/limit/retry** `api-chat-errors`(6 seeds, est. line 256)
43. **Tool calling and streaming protocols** `api-chat-tools-stream`(2 seeds, est. 1,572 lines)
44. **Token statistics and usage reporting** `api-chat-tokens`(1 seeds, est. line 360)
45. **Multimodal media linking and capability detection** `api-chat-media`(3 seeds, est. line 321)
46. **Conversation orchestration runtime** `api-chat-runtime`(4 seeds, est. 5,514 lines)
47. **Conversation Enhancement Pipeline** `api-chat-enhance`(1 seeds, est. 3,763 lines)
48. **Conversation memory and context summarization** `api-chat-memory`(1 seeds, est. 1,594 lines)

### Speech Services (2 pages, est. 9,855 lines)
49. **Speech recognition pipeline** `api-speech`(1 seeds, est. line 4,147)
50. **Text-to-speech (TTS) service** `api-voice`(1 seeds, est. 5,708 lines)

### Data layer (14 pages, est. 45,546 lines)
51. **Data model (overview)** `data-model`(0 seeds, est. 0 lines) - The overview page has been reviewed and approved, seed\_files needs to be filled in; for details, see data-\* pages in this chapter.
52. **Room database and DAO** `data-room-db`(2 seeds, est. 1,901 lines)
53. **Data model and entity class** `data-models`(2 seeds, est. 3,669 lines)
54. **memory warehouse** `data-repo-memory`(2 seeds, est. 2,939 lines)
55. **Chat history warehouse** `data-repo-chat`(1 seeds, est. 2,889 lines)
56. **Extension warehouse (Avatar/expression/workflow/Skill/plug-in blacklist/UI level)** `data-repo-misc`(3 seeds, est. 3,856 lines) - MemoryRepository, MemoryAutoSaveCandidateRepository, and ChatHistoryManager under repository/ belong to data-repo-memory / data-repo-chat. This page is the remaining 5 files.
57. **Model and API Configuration (Preferences)** `data-prefs-model`(1 seeds, est. 2,802 lines) - This page only covers the model and API configuration 9 files under preferences/ (ModelConfigManager, ApiPreferences, GitHubAuthPreferences, etc.)
58. **Character cards and personality configuration** `data-prefs-character`(1 seeds, est. 3,687 lines) - This page only covers character cards and personality 10 files (CharacterCardManager, PromptTagManager, etc.) under preferences/
59. **Application Basics/Theme/Voice/Memory Search Configuration** `data-prefs-app`(1 seeds, est. 3,843 lines) - This page covers the remaining 18 files under preferences/
60. **Token usage statistics and model pricing data** `data-stats-pricing`(2 seeds, est. 3,416 lines)
61. **Data backup, recovery, import and export** `data-backup-export`(4 seeds, est. 4,796 lines)
62. **MCP service and plug-in bridging** `data-mcp`(1 seeds, est. 6,973 lines)
63. **OAuth and external API clients** `data-api-oauth`(1 seeds, est. 2,885 lines)
64. **Application updates and announcements** `data-update-announce`(2 seeds, est. 1,890 lines)

### Engine Miscellaneous (4 pages, est. 18,800 lines)
65. **avatar engine** `core-avatar`(7 seeds, est. 4,777 lines) - avatar/impl/mmd/ (3 files/373 lines) is no longer maintained and is not in seed
66. **System prompt words and function prompt configuration** `core-config-prompts`(1 seeds, est. 9,063 lines)
67. **Application life cycle, performance monitoring and workflow scheduling** `core-app-workflow`(3 seeds, est. line 3,421)
68. **Installation package editing and reverse engineering (APK/EXE)** `core-subpack`(1 seeds, est. 1,539 lines)

### System Services and Integration (6 pages, est. 25,259 lines)
69. **Chat service core delegate group** `services-chatservice`(1 seeds, est. 7,954 lines) - Overlapping with batch-01/core-chat, this page digs into the Delegate-level implementation details
70. **System services and floating windows** `services-system`(10 seeds, est. 3,728 lines)
71. **Plug-in mechanism and toolkit bridging** `plugins`(1 seeds, est. 3,911 lines)
72. **WebChat local HTTP service** `integrations-webchat`(1 seeds, est. 4,671 lines)
73. **External chat portal and automation integration** `integrations-external`(4 seeds, est. 2,018 lines)
74. **Desktop widgets and document providers** `widget-provider`(2 seeds, est. 2,977 lines)

### Utilities Library (6 pages, est. 16,466 lines)
75. **File, media and document processing tools** `util-file-media`(19 seeds, est. line 5,819)
76. **Message rendering and text processing** `util-text-chat`(13 seeds, est. line 3,263)
77. **Reactive streaming framework** `util-stream-core`(10 seeds, est. line 2,689) -- stream/plugins/ belongs to util-stream-parse
78. **Streaming content parsing plug-in and native implementation** `util-stream-parse`(2 seeds, est. 2,551 lines)
79. **System diagnostics, logs and platform services** `util-system`(16 seeds, est. 2,001 lines)
80. **Vector indexing and local retrieval** `util-search`(2 seeds, est. line 143)

### User Interface (32 pages, est. 220,372 lines)
81. **Chat main interface and status management** `ui-chat-screen`(5 seeds, est. 9,081 lines)
82. **Chat message content area and interactive components** `ui-chat-components`(28 seeds, est. 10,817 lines) —— 28 files in the components/ root directory (ChatHistorySelector.kt belongs to ui-chat-screen; each lazy/part/style/input/attachments/config subdirectory has its own page)
83. **Chat input area** `ui-chat-input`(1 seeds, est. 7,037 lines)
84. **Message bubbles and styles** `ui-chat-styles`(3 seeds, est. 4,023 lines) —— style/input/ belongs to ui-chat-input
85. **Message body rendering (XML/tool call/file diff)** `ui-chat-parts`(3 seeds, est. 5,282 lines)
86. **Localized LazyColumn chat list** `ui-chat-lazylist`(1 seeds, est. 10,029 lines) ——Localized androidx LazyColumn source code, focusing on "magic changes/why to localize" when extracting instead of rereading the upstream logic
87. **Workspaces and WebView Infrastructure** `ui-chat-workspace`(17 seeds, est. 9,758 lines) - webview/ root 4 files (LocalWebServer/WebViewHandler, etc.) + workspace root file + workspace/process + webview/computer; editor/ belongs to ui-chat-editor
88. **Built-in code editor** `ui-chat-editor`(1 seeds, est. 5,416 lines)
89. **Model and prompt word configuration interface** `ui-settings-model`(8 seeds, est. line 11,349)
90. **Theme and display settings interface** `ui-settings-theme`(15 seeds, est. line 12,184)
91. **Chat/backup/history setting interface** `ui-settings-chat`(13 seeds, est. line 9,341)
92. **Preferences and other settings interface** `ui-settings-misc`(14 seeds, est. 9,989 lines)
93. **Expansion package management interface** `ui-packages-manager`(14 seeds, est. Line 6,395) —— packages/components/ root file is subject to actual; components/dialogs/ belongs to ui-packages-mcp
94. **Expanded market browsing interface** `ui-packages-market`(21 seeds, est. 7,527 lines)
95. **Extended publishing interface** `ui-packages-publish`(10 seeds, est. 5,450 lines)
96. **MCP configuration and deployment interface** `ui-packages-mcp`(4 seeds, est. 5,097 lines)
97. **File manager interface** `ui-toolbox-filemanager`(1 seeds, est. 3,533 lines)
98. **Develop debugging tool interface** `ui-toolbox-dev`(6 seeds, est. 5,035 lines)
99. **System and media tool interface** `ui-toolbox-apps`(10 seeds, est. 6,046 lines)
100. **Toolkit Compose DSL rendering** `ui-common-dsl`(1 seeds, est. 11,098 lines)
101. **Markdown and rich text rendering** `ui-common-markdown`(2 seeds, est. 10,947 lines)
102. **Main interface frame and navigation** `ui-main`(9 seeds, est. 7,568 lines)
103. **Floating window interface** `ui-floating`(1 seeds, est. 8,093 lines) - floating/ui/pet/AvatarEmotionManager.kt (108 lines, avatar related) excluded
104. **Memory/Knowledge Base Interface** `ui-memory`(1 seeds, est. 5,150 lines)
105. **Token usage statistics interface** `ui-tokenstats`(1 seeds, est. 4,862 lines)
106. **Workflow interface** `ui-workflow`(1 seeds, est. 7,032 lines)
107. **Built-in browser interface** `ui-websession`(1 seeds, est. 3,531 lines)
108. **Assistant configuration interface** `ui-assistant`(1 seeds, est. line 3,118)
109. **Permission guidance and demonstration interface** `ui-demo`(1 seeds, est. 4,761 lines)
110. **Permission and Token configuration interface** `ui-permission`(3 seeds, est. line 3,208)
111. **About/Update/Login/Help interface** `ui-about`(8 seeds, est. line 4,123)
112. **Startup/Resume/Performance interface** `ui-startup`(3 seeds, est. 3,492 lines)

### Appendix (4 pages, est. 20,538 lines)
113. **Unit testing·api/core (Appendix)** `appendix-tests-unit-api-core`(2 seeds, est. 7,608 lines) - appendix page, non-product code
114. **Unit test·data (Appendix)** `appendix-tests-unit-data`(3 seeds, est. 4,343 lines) - Appendix page, non-product code
115. **Unit testing·ui/util (Appendix)** `appendix-tests-unit-ui-util`(2 seeds, est. 3,248 lines) - appendix page, non-product code
116. **Instrumentation testing, templates and localization three-party source code (Appendix)** `appendix-tests-android`(5 seeds, est. line 5,339) - appendix page, non-product code

## Please focus on your review

1. Is 116 pages an appropriate split granularity? Are any of them too thin/too thick and need to be combined or dismantled?
2. Are there any missing mechanisms in the division of 21 supplier pages + 7 cross-supplier mechanism pages?
3. Is the splitting of 83 files across pages (attributed in notes) correct?
4. Are 42 small pages of est.\<3000 lines acceptable (mostly for small vendors), or should they be consolidated?
5. Is the chapter structure (11 chapters) reasonable?
