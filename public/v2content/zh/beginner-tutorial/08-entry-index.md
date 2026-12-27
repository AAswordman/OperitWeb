# 08. 官方插件注册索引

按包名、入口 id 或注册函数搜索。路径相对于 Operit2 `v2.0.0-rc.3` 的 `plugins/packages/`，冒号后为行号。

导航列按 **位置 · 标题** 和 **入口 id → 页面 id** 排列，`()` 表示执行函数。最后一列省略 `ToolPkg.` 前缀。包的用途见[第 6 篇](/#/v2/guide/beginner-tutorial/06-packages)。

## 内置插件 · 12 个

| 包名、包 id 和注册文件 | 导航、页面及其他入口 | 注册函数 |
| --- | --- | --- |
| **UI 自动化** · 2.0.1<br>`com.operit.ui_automation`<br>`buildin/automatic_ui_base/src/main.ts:17` | `main_sidebar_plugins` · UI 自动化<br>`quick` → `quick`<br>另有运行提示页 `indicator` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerApi`<br>`registerAppLifecycleHook`<br>`registerChatRuntimeHook`<br>`registerToolLifecycleHook` |
| **变更审阅** · 2.0.0<br>`com.operit.change_review`<br>`buildin/change_review/src/main.ts:10` | `chat_message_after` · 文件变更<br>`message_changes` → `summary`<br>`workspace` · 变更<br>`workspace_changes` → `workspace`<br>`workspace_home` · 代码变更审查<br>`home_changes` → `home` | `registerUiRoute`<br>`registerNavigationEntry` |
| **角色卡** · 2.0.1<br>`com.operit.character_cards`<br>`buildin/character_cards/src/host.ts:13`<br>`buildin/character_cards/src/main.ts:51` | `main_sidebar_plugins` · 角色卡<br>`sidebar` → `main`<br>`main_sidebar_plugins` · 记忆<br>`memory-settings` → `memory`<br>`toolbox` · 角色卡<br>`toolbox` → `main`<br>`chat_sidebar_tabs` · 角色卡<br>`sidebar-characters` → `chat-sidebar`<br>`chat_input_menu` · 当前角色卡<br>`current-character` → `chat-input-menu`<br>`chat_input_menu_sections` · 记忆<br>`memory-menu` → `chat-input-memory`<br>`chat_attachments` · 记忆附件<br>`memory-attachment` → `memory-attachment`<br>另有 `selection`、`group-execution`、`memory-status`。命令和钩子见文末 | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerCoreCommand`<br>`registerApi`<br>`registerAppLifecycleHook`<br>`registerChatInputHook`<br>`registerChatLifecycleHook`<br>`registerChatMessageHook`<br>`registerChatViewHook`<br>`registerHostEventHook`<br>`registerPromptInputHook`<br>`registerToolLifecycleHook`<br>`registerToolPromptComposeHook` |
| **编程套装** · 2.0.0<br>`com.operit.coding_suite`<br>`buildin/coding_suite/src/main.ts:45` | `main_sidebar_plugins` · 编程套装<br>`coding-settings-sidebar` → `settings`<br>`toolbox` · 编程套装<br>`coding-settings` → `settings` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerChatMessageHook`<br>`registerHostEventHook`<br>`registerPromptFinalizeHook`<br>`registerSystemPromptComposeHook` |
| **日常生活工具包** · 2.0.0<br>`com.operit.daily_life`<br>`buildin/daily_life/src/main.ts:7` | 无导航。定时、启动、恢复分别搜 `daily_life_reminder_clock`、`daily_life_reminder_start`、`daily_life_reminder_resume` | `registerAppLifecycleHook`<br>`registerHostEventHook` |
| **Office 文档** · 2.0.1<br>`com.operit.office`<br>`buildin/docs_editor/src/main.ts:35` | `workspace_file` · Office 文档<br>`office_files` → `editor`<br>文件后缀 `docx`、`pptx`、`pdf` | `registerUiRoute`<br>`registerNavigationEntry` |
| **目标模式** · 2.0.0<br>`com.operit.goal_mode_bundle`<br>`buildin/goal_mode/src/plugin/goal_mode_plugin.ts:362` | 开关 `goal_mode_input_menu` → 任务目标 `goal_mode_input_slot`<br>`above_input` 槽位 `goal_mode_above_input`<br>`/goal` 命令 `goal_mode_command` | `registerInputMenuTogglePlugin`<br>`registerChatComposerSlot`<br>`registerCoreCommand`<br>`registerApi`<br>`registerChatInputHook`<br>`registerChatMessageHook`<br>`registerChatViewHook`<br>`registerPromptEstimateFinalizeHook`<br>`registerPromptFinalizeHook` |
| **HTML 卡片** · 2.0.1<br>`com.operit.html_cards`<br>`buildin/html_cards/src/main.ts:10` | XML 标签 `html`，渲染器 `html_cards.render` | `registerXmlRenderPlugin` |
| **消息翻译** · 2.0.0<br>`com.operit.message_translation`<br>`buildin/message_translation/src/main.ts:4` | 消息菜单「翻译」`translate_message`，限 `user` 和 `ai`，弹窗见 `dist/ui/translate_dialog.ui.js` | `registerChatMessageMenuItem` |
| **计划模式** · 2.0.0<br>`com.operit.plan_mode_bundle`<br>`buildin/plan_mode/src/plugin/plan_mode_plugin.ts:487` | 开关 `plan_mode_menu` → 计划模式 `plan_mode`<br>`/plan` 命令 `plan_mode_command`<br>XML 标签 `plantodo`、`planask` | `registerInputMenuTogglePlugin`<br>`registerCoreCommand`<br>`registerXmlRenderPlugin`<br>`registerChatViewHook`<br>`registerPromptEstimateFinalizeHook`<br>`registerPromptFinalizeHook`<br>`registerSystemPromptComposeHook`<br>`registerToolPromptComposeHook` |
| **超级管理员** · 2.0.1<br>`com.operit.super_admin`<br>`buildin/super_admin/src/main.ts:9` | 无导航。环境提示 `terminal-environment`、定时检查 `super_admin_idle_sessions` | `registerHostEventHook`<br>`registerSystemPromptComposeHook` |
| **工作流** · 2.0.1<br>`com.operit.workflow`<br>`buildin/workflow/src/main.ts:16` | `main_sidebar_plugins` · 工作流<br>`workflow_sidebar` → `workflow`<br>`toolbox` · 工作流<br>`workflow_toolbox` → `workflow`<br>模板扩展键 `workflow_templates` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerApi`<br>`registerAppLifecycleHook`<br>`registerHostEventHook`<br>`registerManifestExtension` |

## 官方扩展 · 32 个

| 包名、包 id 和注册文件 | 导航、页面及其他入口 | 注册函数 |
| --- | --- | --- |
| **AI 分段对话** · 2.0.0<br>`com.operit.ai_chat_presentation`<br>`external/ai_chat_presentation/src/main.ts:79` | `toolbox` · AI 分段对话<br>`toolbox_ai_chat_presentation_settings` → `ai_chat_presentation_settings`<br>开关 `ai_reply_menu` → AI 分段对话 `ai_chat_presentation.enabled` | `registerToolboxUiModule`<br>`registerInputMenuTogglePlugin`<br>`registerChatInputHook`<br>`registerSystemPromptComposeHook` |
| **外部连接器** · 2.0.0<br>`com.operit.connector_hub`<br>`external/connector_hub/src/main.ts:13` | `main_sidebar_plugins` · 外部连接器<br>`connector_console_main_sidebar_plugins` → `connector_console`<br>`toolbox` · 外部连接器<br>`connector_console_toolbox` → `connector_console` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerApi` |
| **楼层限制器** · 2.0.0<br>`com.operit.context_limiter`<br>`external/context_limiter/src/main.ts:55` | 开关 `ctx_limiter_menu` → 楼层限制器 `ctx_limiter_toggle`、调节楼层数 `ctx_limiter_adjust` | `registerInputMenuTogglePlugin`<br>`registerPromptEstimateFinalizeHook`<br>`registerPromptFinalizeHook` |
| **消息调试转储** · 2.0.0<br>`com.operit.debug_msg_dump`<br>`external/debug_msg_dump/src/main.ts:77` | 无导航。历史 `debug_dump_history`、最终提示 `debug_dump_finalize` | `registerPromptFinalizeHook`<br>`registerPromptHistoryHook` |
| **DeepSeek 账号登录** · 2.0.1<br>`com.operit.deepseek_account`<br>`external/deepseek_account/src/main.ts:23` | 供应商「DeepSeek 账号登录」`deepseek_account` | `registerAiProvider` |
| **大肥鱼桌宠** · 2.0.0<br>`com.operit.deepseek_dafeiyu`<br>`external/deepseek_dafeiyu/src/main.ts:252` | `toolbox` · 大肥鱼桌宠<br>`settings` → `settings`<br>另有悬浮页 `pet` | `registerUiRoute`<br>`registerNavigationEntry` |
| **桌面小组件示例** · 2.0.0<br>`com.operit.desktop_widget_demo`<br>`external/desktop_widget_demo/src/main.ts:9` | 小组件「今日面板」`today_hub_home`，渲染页 `today_hub_widget`，点击打开 `today_hub` | `registerUiRoute`<br>`registerDesktopWidget` |
| **小恐龙快跑** · 2.0.1<br>`com.operit.dino_runner`<br>`external/dino_runner/src/main.ts:5` | `main_sidebar_plugins` · 小恐龙快跑<br>`dino_runner_sidebar` → `dino_runner` | `registerUiRoute`<br>`registerNavigationEntry` |
| **ESP32 任务猫** · 2.0.0<br>`com.operit.edge_esp32_pet`<br>`external/edge_esp32_pet/src/main.ts:166` | `main_sidebar_plugins` · ESP32 任务猫<br>`esp32_studio` → `studio` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerAppLifecycleHook`<br>`registerChatRuntimeHook`<br>`registerHostEventHook`<br>`registerToolPermissionHook` |
| **像素桌宠设备配置器** · 2.0.0<br>`com.operit.edge_pixel_pet`<br>`external/edge_pixel_pet/src/main.ts:3` | 无导航。主模块监听 `edge.pet`，子包 `edge_pixel_pet` 见 `manifest.json` | `registerToolPkg()` 直接返回 `true` |
| **手表桌宠** · 2.0.1<br>`com.operit.edge_watch_pet`<br>`external/edge_watch_pet/src/main.ts:164` | `main_sidebar_plugins` · 手表桌宠<br>`watch_studio` → `studio` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerAppLifecycleHook`<br>`registerChatRuntimeHook`<br>`registerToolPermissionHook` |
| **飞书 Bot** · 2.0.0<br>`com.operit.feishu_bot`<br>`external/feishu/src/main.ts:14` | 无导航。对外 API `channel.v1`，应用事件 `feishu_startup`、`feishu_foreground`、`feishu_shutdown` | `registerApi`<br>`registerAppLifecycleHook` |
| **悬浮窗示例** · 2.0.0<br>`com.operit.floating_window_demo`<br>`external/floating_window_demo/src/main.ts:44` | `toolbox` · 悬浮窗示例<br>`control` → `control`<br>另有悬浮页 `pet` | `registerUiRoute`<br>`registerNavigationEntry` |
| **生图工作台** · 2.0.0<br>`com.operit.image_workbench`<br>`external/image_workbench/src/main.ts:24` | `main_sidebar_plugins` · 生图工作台<br>`workbench` → `workbench`<br>`toolbox` · 生图工作台<br>`workbench_toolbox` → `workbench`<br>XML 标签 `image-workbench`，渲染器 `image.result` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerXmlRenderPlugin`<br>`registerAppLifecycleHook`<br>`registerHostEventHook` |
| **额外信息注入** · 2.0.0<br>`com.operit.message_insert_bundle`<br>`external/message_insert/src/main.ts:17` | `toolbox` · 额外信息注入<br>`toolbox_message_insert_settings` → `message_insert_settings`<br>开关 `message_insert_input_menu_toggle` → 额外信息注入 `message_extra_info_injection` | `registerToolboxUiModule`<br>`registerInputMenuTogglePlugin`<br>`registerPromptFinalizeHook`<br>`registerPromptInputHook` |
| **苔庭** · 2.0.0<br>`com.operit.moss_atelier`<br>`external/moss_atelier/manifest.json:26` | 清单 `themes` 声明 `moss` 和 `dune`，没有 `main` 脚本 | 清单声明 |
| **音乐工作台** · 2.0.1<br>`com.operit.music_studio`<br>`external/music_studio/src/main.ts:8` | `main_sidebar_plugins` · 音乐工作台<br>`music_main_sidebar_plugins` → `studio`<br>`toolbox` · 音乐工作台<br>`music_toolbox` → `studio` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerApi` |
| **OpenUI 交互界面** · 2.0.1<br>`com.operit.openui`<br>`external/openui/src/main.ts:30` | XML 标签 `openui`，渲染器 `openui.render` | `registerXmlRenderPlugin`<br>`registerSystemPromptComposeHook` |
| **权限悬浮窗** · 2.0.0<br>`com.operit.permission_overlay`<br>`external/permission_overlay/src/main.ts:7` | `toolbox` · 权限悬浮窗<br>`settings` → `settings`<br>权限回调 `approval-overlay`，另有权限请求页 `approval` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerToolPermissionHook` |
| **AI 主动消息** · 2.0.0<br>`com.operit.proactive_messages`<br>`external/proactive_messages/src/main.ts:5` | `toolbox` · AI 主动消息<br>`toolbox_proactive_messages_settings` → `proactive_messages_settings`<br>定时钩子 `proactive_messages_clock` | `registerToolboxUiModule`<br>`registerAppLifecycleHook`<br>`registerHostEventHook` |
| **维护中控** · 2.0.1<br>`com.operit.project_maintenance`<br>`external/project_maintenance/src/main.ts:25` | `main_sidebar_plugins` · 维护中控<br>`maintenance_sidebar` → `dashboard` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerApi`<br>`registerAppLifecycleHook`<br>`registerChatMessageHook`<br>`registerHostEventHook`<br>`registerPromptFinalizeHook` |
| **QQ Bot** · 2.0.0<br>`com.operit.qqbot_bundle`<br>`external/qqbot/src/main.ts:18` | `toolbox` · QQ Bot 设置<br>`toolbox_qqbot_settings` → `qqbot_settings`<br>对外 API `channel.v1` | `registerToolboxUiModule`<br>`registerApi`<br>`registerAppLifecycleHook` |
| **侧边栏 Bing Action 示例** · 2.0.0<br>`com.operit.sidebar_bing_action`<br>`external/sidebar_bing_action/src/main.ts:3` | `main_sidebar_plugins` · 打开 Bing<br>`open_bing_with_action` → `openBingFromSidebar()` | `registerNavigationEntry` |
| **网站聚合** · 2.0.0<br>`com.operit.sidebar_model_sites`<br>`external/sidebar_model_sites/src/main.ts:8` | `main_sidebar_plugins` · 网站聚合<br>`model_sites_sidebar` → `model_sites_list`<br>另有浏览页 `model_sites_viewer` | `registerUiRoute`<br>`registerNavigationEntry` |
| **流式朗读** · 2.0.1<br>`com.operit.streaming_tts`<br>`external/streaming_tts/src/main.ts:89` | 开关 `streaming_tts` → 流式朗读 `streaming_tts.enabled` | `registerInputMenuTogglePlugin`<br>`registerChatResponseHook` |
| **子代理** · 2.0.0<br>`com.operit.subagents`<br>`external/subagents/src/main.ts:13` | `workspace` · 子代理会话<br>`conversation` → `conversation`<br>`toolbox` · 子代理设置<br>`toolbox_subagents_settings` → `subagents_settings`<br>`above_input` 槽位 `subagents` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerToolboxUiModule`<br>`registerChatComposerSlot`<br>`registerApi` |
| **任务状态猫** · 2.0.0<br>`com.operit.task_status_pet`<br>`external/task_status_pet/src/main.ts:84` | `toolbox` · 任务状态猫<br>`settings` → `settings`<br>另有 `pet`、`details` 两页，设置页标题为「任务状态猫设置」 | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerAppLifecycleHook`<br>`registerChatRuntimeHook`<br>`registerToolPermissionHook` |
| **模板接入演示** · 2.0.0<br>`com.operit.template_try_bundle`<br>`external/template_try/src/main.ts:1` | 无导航。`manifest.json` 里有工作流模板 `quick_chat_workflow` 和工作区模板 `quick_start_workspace` | `registerAppLifecycleHook` |
| **语音通话** · 2.0.0<br>`com.operit.voice_call`<br>`external/voice_call/src/main.ts:7` | `chat_attachments` · 语音/视频通话<br>`input-menu` → `control`<br>`toolbox` · 语音通话<br>`control` → `control` | `registerUiRoute`<br>`registerNavigationEntry` |
| **Waifu 模式** · 2.0.0<br>`com.operit.waifu`<br>`external/waifu/src/main.ts:13` | `toolbox` · Waifu 模式<br>`toolbox_waifu_settings` → `waifu_settings`<br>开关 `waifu_mode` → Waifu 模式 `waifu.mode` | `registerToolboxUiModule`<br>`registerInputMenuTogglePlugin`<br>`registerApi`<br>`registerChatInputHook`<br>`registerChatLifecycleHook`<br>`registerChatResponseHook`<br>`registerSystemPromptComposeHook` |
| **微信 Bot** · 2.0.0<br>`com.operit.wechat_bot`<br>`external/wechat/src/main.ts:18` | `toolbox` · 微信 Bot 设置<br>`toolbox_wechat_settings` → `wechat_settings`<br>对外 API `channel.v1` | `registerToolboxUiModule`<br>`registerApi`<br>`registerAppLifecycleHook` |
| **世界书** · 2.0.0<br>`com.operit.worldbook`<br>`external/worldbook/src/main.ts:405` | `toolbox` · 世界书管理<br>`worldbook_manager_toolbox` → `worldbook_manager` | `registerUiRoute`<br>`registerNavigationEntry`<br>`registerAppLifecycleHook`<br>`registerPromptEstimateFinalizeHook`<br>`registerPromptFinalizeHook`<br>`registerSystemPromptComposeHook` |

## 角色卡怎么单独拎出来了

角色卡跨多个文件注册。修改记忆按钮看 `host.ts`，修改召回逻辑看下表。

以下路径从 `plugins/packages/buildin/character_cards/src/` 开始算。

| 文件 | 里面注册了什么 |
| --- | --- |
| `chat-lifecycle.ts:141` | `registerChatLifecycleHook` |
| `chat-view-theme.ts:13` | `registerChatViewHook` |
| `commands.ts:816` | `registerCoreCommand` · `/character`、`/group`、`/tag`、`/active-prompt`、`/memory` |
| `group-execution/hooks.ts:161` | `registerChatInputHook` |
| `host.ts:13` | `registerUiRoute`、`registerNavigationEntry`、`registerAppLifecycleHook` · 角色卡和记忆的入口 |
| `main.ts:51` | `registerApi` · 从 `registerToolPkg` 顺着找 |
| `memory-jobs/hooks.ts:24` | `registerChatMessageHook`、`registerHostEventHook` |
| `memory-recall.ts:90` | `registerPromptInputHook` |
| `public-api.ts:119` | `registerApi` |
| `runtime-tools/policy.ts:109` | `registerToolLifecycleHook`、`registerToolPromptComposeHook` |
| `ui-contributions.ts:230` | `registerApi` |

## 拆出来怎么跟表里长得不一样？

包里拿到的是编译好的 js。解压后看 `manifest.json` 的 `main`，这批有主脚本的都是 `dist/main.js`。计划模式和目标模式在这里转了一手，接着去 `dist/plugin/` 找。角色卡编译时合并了多个源文件，可以直接在包里搜入口 id。

音乐工作台和外部连接器用循环把同一页放了两次，表里已经把 id 展开。`app_bar` 也能用，只是这 44 个包里没有拿它注册导航的。位置列表查 `plugins/types/v201/toolpkg.d.ts` 里的 `NavigationSurface`，自动生成入口的规则在 `core/crates/plugin/sdk/src/toolpkg/ToolPkgParser.rs`。

这里按发布包里的清单和 js 对照了同版本的源码，列的是注册声明。你当前身份里能看到哪些，还要看装没装、有没有启用、依赖和当前页面。

[上一篇 · 插件怎么注册入口](/#/v2/guide/beginner-tutorial/07-registration) · [目录](/#/v2/guide)
