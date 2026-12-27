# 06. 包管理与工具调用

点左侧的盒子进入 **包管理**。已安装的包在「扩展」里，找新包去「市场」。

![扩展列表的搜索、导入、开关和异常提示](/v2content/assets/beginner-tutorial/images/extop-map.png)

看到红点，点 **需要处理** 里的包查看原因。比如启用「编程套装」会暂停「角色卡」，依赖它的「语音通话」也会受影响。要用角色卡，先关掉编程套装，再检查角色卡开关。

## 工具是怎么调用的

模型需要知道工具的用法，但每次聊天都带上所有工具的说明，会浪费上下文。所以 Operit 支持按需加载。

以「时间」包为例。启用后，ai 可以通过 `use_package` 在当前会话里激活它，再调用 `time:get_time` 读取时间。直接调用包内工具时，Operit 也会尝试自动激活。

![模型请求调用工具，设备执行并返回结果](/v2content/assets/beginner-tutorial/images/agent-loop.png)

一次提问可能产生多次模型请求。每次拿到工具结果，模型都可以继续调用工具，直到能回答为止。这就是 **Agent 循环**。

## 安装和配置

![在市场查找官方扩展](/v2content/assets/beginner-tutorial/images/market-map.png)

以「AI 主动消息」为例。点 **获取** 安装，回到 **扩展** 启用，点包名进入 **界面 → 打开**，选对话、间隔和发送概率。

![本地文件从扩展右上角的加号导入](/v2content/assets/beginner-tutorial/images/addmenu.jpg)

| 类型 | 有什么用 | 怎么添加 |
| --- | --- | --- |
| 插件 | 可以加页面、按钮、工具，或处理消息 | 导入 .toolpkg |
| 脚本包 | 给 ai 提供一组可调用的工具 | 导入 .js 或 .toolpkg |
| 技能 | 用文档告诉 ai 按什么步骤做事 | 仓库、ZIP 或手写 |
| MCP | 连接提供工具的服务 | 添加配置并启动服务 |
| A2A | 把任务交给其他 Agent | 填服务地址或导入 Agent Card |

插件另需 Key 时，点 **⋮ → 环境变量**。导入后没显示，点 **重新加载目录**，查看 **加载诊断**。

点包名查看 **可用位置**。「仅本机」限在本机执行的对话使用。「设备空间」会同步开关和配置，**配置里的密钥也会共享**。移回本机前，注意其他设备会移除这份扩展和配置。

停用保留包。移除扩展会删除文件和配置。一个插件里还可以有多个子包，可以分别关闭。

## 内置扩展 · 23 个

开关以 RC3 新建身份为例，技能开关决定 ai 能否看到这项技能。

### 插件 · 12 个

| 名称 | id | 开关 | 怎么用 |
| --- | --- | --- | --- |
| HTML 卡片 | `com.operit.html_cards` | 开 | 对话里让ai用 HTML 卡片列出今天的待办和进度，直接在消息里看。 |
| Office 文档 | `com.operit.office` | 关 | 在工作区点开 DOCX、PPTX 或 PDF，离线查看、编辑和保存，也给ai提供文档工具。 |
| UI 自动化 | `com.operit.ui_automation` | 关 | 去侧边栏看模式、模型和设备可用情况。在主对话里描述要操作的界面，具体能做什么看平台和授权。 |
| 变更审阅 | `com.operit.change_review` | 开 | ai改完文件，回复下面看 **文件变更**，可以撤销。工作区的 **变更** 里能逐行对比。 |
| 工作流 | `com.operit.workflow` | 关 | 从侧边栏进 **工作流**，拖节点设条件、调工具、安排定时运行，再看执行记录。 |
| 日常生活工具包 | `com.operit.daily_life` | 开 | 说「帮我查一下杭州现在的天气」。还可以看设备状态、截图、设提醒。提醒由 Operit 运行时检查，系统闹钟里找不到。 |
| 消息翻译 | `com.operit.message_translation` | 开 | 长按自己或ai的消息，选 **翻译**，对照原文看。 |
| 目标模式 | `com.operit.goal_mode_bundle` | 开 | 在输入框的 **插件** 里开，或输入 `/goal 检查这篇教程所有配图是否存在`。看输入框上方的目标和进度。 |
| 编程套装 | `com.operit.coding_suite` | 开 | 从侧边栏的 `<>` 进去改编程提示词、工作区 `AGENTS.md`，查看项目记忆。会暂停角色卡。 |
| 计划模式 | `com.operit.plan_mode_bundle` | 开 | 输入框的 **插件** 里开启，或用 `/plan`。先讨论准备怎么改，确认后再实施。 |
| 角色卡 | `com.operit.character_cards` | 关 | 先处理上面说的暂停原因。侧边栏管理角色和记忆，聊天列表可切到 **角色卡**，还能建群聊。 |
| 超级管理员 | `com.operit.super_admin` | 开 | 让ai在终端查看当前目录，支持一次性命令和持续交互的会话。这个名字不会让你的 Mac 自动获得 root 权限（） |

### 脚本包 · 7 个

指定工具包时，点聊天输入框的 **＋ → 技能与工具包**。

| 名称 | id | 开关 | 可以怎么说 |
| --- | --- | --- | --- |
| AI 相互对话 | `ai_chat` | 关 | 配好这个包的接口地址、key 和模型名，再说「把这段摘要交给另一个模型，看看有没有漏掉结论」。 |
| Browser 自动化操作 | `browser` | 开 | 「打开 Operit 官网，点进一代教程，告诉我快速开始后面是哪篇。」操作的是网页。 |
| Crossref 学术文献查询 | `crossref` | 开 | 「按这个 DOI 查一下论文题目、作者和出版时间。」也能按关键词检索。 |
| 增强文件工具 | `extended_file_tools` | 开 | 「检查教程目录里的 images 在不在，在的话把它压成 zip。」还可以解压、打开和分享。 |
| Operit 平台编辑器 | `operit_editor` | 开 | 「列一下我装了哪些插件，哪些没开。」管理包、模型、偏好、聊天和工作区走这里，别让ai直接改数据库！！！！ |
| 时间 | `time` | 开 | 「取一下设备当前时间，按年月日时分秒显示。」 |
| 系统工具 | `system_tools` | 开 | 「帮我看下蓝牙状态。」还提供应用、通知、位置等工具，受所在设备系统和授权限制。 |

### 技能 · 4 个

![四个技能右边的开关决定 ai 能否看见](/v2content/assets/beginner-tutorial/images/skill-map.png)

让 ai 读 PDF 用「PDF 阅读与解析」。自己打开编辑，启用「Office 文档」。

| 名称 | id | AI 可见 | 用途和触发方式 |
| --- | --- | --- | --- |
| 多端 Agent 协作（界面显示英文 id） | `multi-node-collaboration` | 否 | 装好并启用 **子代理**，准备好多台设备，再让ai把工作拆给不同设备，最后汇总。 |
| Operit 插件开发套件 | `PackageBuilder` | 否 | 让ai参考当前版本的类型定义和已安装插件，制作、打包、测试自己的插件。 |
| PDF 阅读与解析 | `pdf` | 是 | 附上 PDF，问「第3页表格里第二列的单位是什么？请给出原文」。支持按页核对文本、表格和扫描件。 |
| 服务器部署与连接 | `server-connect` | 是 | 想把自己的服务器加入设备空间时，让ai按这个技能部署 Operit CLI、启动 Core 并配对。 |

## 5. 市场里的官方扩展 · 43 个

以下是 RC3 随附、可离线安装的官方扩展。

点包名进详情。「输入菜单」在聊天输入框的 **滑杆 → 插件** 里。

### 对话、角色和模型 · 11 个插件

| 名称 | id | 去哪里用 |
| --- | --- | --- |
| AI 主动消息 | `com.operit.proactive_messages` | 详情里打开设置，按对话选固定或随机间隔、触发概率。iOS 会预先安排系统通知。 |
| AI 分段对话 | `com.operit.ai_chat_presentation` | 详情里配置，输入菜单开启。让ai决定分成几条发，完整执行过程保留在原始子对话。 |
| Waifu 模式 | `com.operit.waifu` | 需要角色卡。详情里绑定角色，输入菜单开启，调分句气泡、打字节奏和表情。 |
| 世界书 | `com.operit.worldbook` | 需要角色卡。打开 **世界书管理**，写一条设定和触发关键词，聊到对应词时让ta带上设定。 |
| 语音通话 | `com.operit.voice_call` | 需要角色卡。聊天输入框 **＋ → 语音/视频通话**，按需开摄像头共享画面。 |
| 流式朗读 | `com.operit.streaming_tts` | 先配好语音合成，再从输入菜单开启。ai一边回复，一边读出来。 |
| 额外信息注入 | `com.operit.message_insert_bundle` | 详情里选择要附带的内容，输入菜单开关。发消息会附上选定的时间、电量等。勾位置、通知、屏幕文本前想一下哪些可以发给模型。 |
| 楼层限制器 | `com.operit.context_limiter` | 在输入菜单开启，让ai用 `ctx_limiter` 调整保留的楼层数。发给模型时保留系统消息和最近若干层对话。 |
| DeepSeek 账号登录 | `com.operit.deepseek_account` | 在 **设置 → 模型与 AI** 添加供应商时选它，按页面授权，获取该账号可用的模型。 |
| OpenUI 交互界面 | `com.operit.openui` | 在聊天里让ai用 OpenUI 做一个带选项的表单，直接在回复里操作。 |
| 网站聚合 | `com.operit.sidebar_model_sites` | 侧边栏选网站聚合，再选模型官网，在内置网页里聊天。这里登录网页和配置主模型是两回事。 |

### 协作、消息和创作 · 8 个插件

| 名称 | id | 去哪里用 |
| --- | --- | --- |
| 子代理 | `com.operit.subagents` | 说「开两个子代理，一个核对图片，一个核对链接」。输入框上方看任务，工作区里打开子会话。 |
| 维护中控 | `com.operit.project_maintenance` | 先启用 **子代理**。从侧边栏进维护中控，在项目工作区看渠道反馈、工单和执行记录。 |
| 外部连接器 | `com.operit.connector_hub` | 从侧边栏进，统一管理下边三个渠道。用哪个渠道就把对应的 Bot 也装上。 |
| QQ Bot | `com.operit.qqbot_bundle` | 打开 **QQ Bot 设置** 或外部连接器，配置自己的 QQ Bot，处理单聊、群聊和媒体消息。 |
| 微信 Bot | `com.operit.wechat_bot` | 打开 **微信 Bot 设置** 或外部连接器，扫码接入，管理收发消息和自动回复。 |
| 飞书 Bot | `com.operit.feishu_bot` | 在 **外部连接器** 里接入飞书，通过长连接接收消息，支持媒体和卡片。 |
| 生图工作台 | `com.operit.image_workbench` | 侧边栏配置生图服务，聊天里让ai画图，点开生成结果圈出要改的位置。 |
| 音乐工作台 | `com.operit.music_studio` | 从侧边栏开工程，编辑音轨、音符和效果，导出 WAV。插件里还有7个供ai调用的子包。 |

### 桌面、设备和外观 · 7 个插件

| 名称 | id | 去哪里用 |
| --- | --- | --- |
| 任务状态猫 | `com.operit.task_status_pet` | 从详情打开设置。用猫的状态看后台任务是执行中、等审批还是已完成。 |
| 大肥鱼桌宠 | `com.operit.deepseek_dafeiyu` | 从详情打开设置，显示可拖动的悬浮桌宠。作者标注素材禁止商用。 |
| 手表桌宠 | `com.operit.edge_watch_pet` | 从侧边栏管理已连接的手表伴侣，同步任务状态，调配色、触感和亮屏。 |
| ESP32 任务猫 | `com.operit.edge_esp32_pet` | 配对支持的 ESP32 Edge 节点，再从侧边栏配置。设备按收到的任务状态播放动画。 |
| 像素桌宠设备配置器 | `com.operit.edge_pixel_pet` | 让ai用 `edge_pixel_pet` 先查目标设备支持什么，再传素材和显示配置。配好后由设备自己运行。 |
| 权限悬浮窗 | `com.operit.permission_overlay` | 详情里配置，工具请求批准时弹出操作和参数，核对完再决定是否允许。 |
| 苔庭 | `com.operit.moss_atelier` | **设置 → 外观与交互** 里新建主题，选苔绿或暖砂模板。侧边栏里找不到它很正常。 |

### 开发和示例 · 6 个插件

| 名称 | id | 去哪里用 |
| --- | --- | --- |
| 消息调试转储 | `com.operit.debug_msg_dump` | 启用后发一条测试消息，插件配置目录的 `dumps/` 下会保存消息记录。里面可能有完整上下文，别把文件直接丢群里。 |
| 模板接入演示 | `com.operit.template_try_bundle` | 先启用工作流。在工作流模板里找 **快速对话工作流**，在工作区模板里找 **快速开始工作区**。 |
| 侧边栏 Bing Action 示例 | `com.operit.sidebar_bing_action` | 点侧边栏 **打开 Bing**，直接执行打开网页的动作。做快捷按钮可以拆这个看。 |
| 桌面小组件示例 | `com.operit.desktop_widget_demo` | 在支持的设备上，从插件详情 **管理桌面小组件** 添加，点小组件打开对应页面。 |
| 悬浮窗示例 | `com.operit.floating_window_demo` | 从详情打开控制页，试试显示、移动和关闭透明悬浮窗，具体看系统支持。 |
| 小恐龙快跑 | `com.operit.dino_runner` | 从侧边栏打开就能玩。想看插件里的网页怎么把分数传给外面，可以拆这个。 |

### 另外11个脚本包

涉及第三方服务的工具需要联网，部分还要单独配置 Key。

| 名称 | id | 可以拿来干嘛 |
| --- | --- | --- |
| 12306 拓展 | `12306_ticket` | 给出日期、出发站和到达站，查余票、中转和经停站。 |
| 百度地图工具 | `baidu_map` | 指定城市和地名查区域边界，或按目的地规划路线。 |
| Google 搜索 | `google_search` | 指定关键词搜网页，找论文时可以让ta搜 Google Scholar。 |
| DuckDuckGo 搜索 | `duckduckgo` | 按关键词找网页，再选其中一个网址提取正文。 |
| Tavily 搜索 | `tavily` | 配好 `TAVILY_API_KEY`，让ta搜索资料、提取指定页面的正文。 |
| 智谱搜索 | `zhipu_search` | 配好搜索用的 `ZHIPU_SEARCH_API_KEY`，指定时间范围和条数搜网页。 |
| Beeimg 图片上传器 V2 | `beeimg_image_uploader_v2` | 配好 `BEEIMG_API_KEY`，把指定图片上传到第三方图床，返回链接。只选准备分享的图。 |
| 抖音下载工具 | `douyin_download` | 给出自己作品的分享链接或口令，取视频信息和下载链接。 |
| 增强对话 | `extended_chat` | 让ta按标题查找对话、读取指定消息、改标题，也能给指定参与者发消息。 |
| 增强 HTTP 工具 | `extended_http_tools` | 让ta向自己的接口提交表单或上传指定文件，取回响应。 |
| 网络测试 | `network_test` | 用自己的测试接口核对请求能否正常返回，查看耗时和超时情况。 |

[上一篇　工作区设置](/#/v2/guide/beginner-tutorial/05-workspace) · [下一篇　插件注册](/#/v2/guide/beginner-tutorial/07-registration)
