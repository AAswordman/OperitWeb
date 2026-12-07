# appendix-plugin-dev-guide (Plug-in Development Guide: Market Top50 Evidence)

> Seed: 48 plug-in packages with readable source code in the top 50 downloaded plug-in market of operit.app (list generated on 2026-09-27, 1452 plug-ins in total). 35 ToolPkg bundles + 11 single-file JS sandbox packages + 1 Skill + 1 MCP. Analysis method: 48 plug-in packages were downloaded and unpacked from the market asset, five-way parallel code walkthrough was performed, and structured analysis reports were output package by package and then synthesized.

> In a word: This is not a specification written out of thin air. After reading all the source codes of the 48 most downloaded plug-ins, I extracted "this is how they are actually written" - copy these patterns, and your plug-in will stand on the shoulders of the Top50.

## Overview

Human Words: The Operit plugin market has 1452 plugins, but downloads are highly concentrated. The number one "Gentle Inspection" has been downloaded 41,000 times, which is more than ten times that of number 50. We unpacked and read all 48 of the top 50 plug-ins whose source code was available, and found that the writing methods of high-download plug-ins are highly similar: the same package structure, the same return format, the same configuration posture, and the same pitfalls. This page organizes these "evidence-based best practices" into development guidelines. Each item is followed by which plugins do this.

Data caliber:

- Rankings and downloads come from the market’s official JSON (`https://static.operit.app/market/v2/lists/all/downloads/page-1.json`, the list was generated on 2026-09-27). Nos. 1–13 have accurate downloads; the ranking order of Nos. 14–50 has been completely verified using the “Sort by Downloads” rendering page. The exact numbers are unreadable, only No. 14 \< 11,982.
- The release packages of the 7th "Active Message Guard - Experimental Version" and the 15th "Moments" have been deleted by the author, and there is no open source code repository.**Not within the scope of analysis**. The "Top50" below actually refers to the 48 read plug-ins.
- When citing plug-in code, use "plug-in name/file in package" to mark it, such as "Gentle Inspection" `packages/gentle_guardian_tools.js`"。

Relationship to other pages:`appendix-js-package-dev`(JS sandbox package development interface) talks about**Official interface contract**(METADATA field, sandbox global object); this page is about**community evidence**(How to actually write the Top plug-in, and what pitfalls should you avoid). Read the interface page first, then this page.

## A quick look at AI

- **Core symbol list**：`registerToolPkg()`(container entrance),`ToolPkg.register*`(UI/hook/rendering registration), METADATA `tools[]` + `exports.工具名`(Tool declarative registration),`complete({success, message, data})`(unified return envelope),`wrap()`(error wrapper),`getEnv()`(configuration reading),`Tools.Net.http`(Internet),`registerXmlRenderPlugin`(Rich UI in chat),`registerUiRoute` + `registerNavigationEntry`(Sidebar mount).
- **main entrance**: A single file package depends on the file header METADATA + `exports` Export; ToolPkg relies on `main.js` of `registerToolPkg()` Do UI/hook registration, and the tool implementation sinks to `packages/*.js`。
- **Data flow in one sentence**:Top plug-in does not have a tune `ToolPkg.registerTool`——All AI tools use the sub-package METADATA Statement + `exports` Export";`register*` Only used for UI routing, navigation portal, XML rendering, and message hooks; the tool returns to unity `{success, message, data}` envelope, error was `wrap()` Convert it into a structured return instead of throwing it to the engine.

## Step 1: Choose a form

The 48 plug-ins are divided into four forms, and the selection boundaries are very clear:

| form | when to use | Top50 Evidence |
|---|---|---|
| Single-file JS sandbox package | Only add tool functions to AI, no UI | 16\_Notification (77 lines), 44\_Change avatar, 47\_Small phone, 26\_Video analysis, 27\_NetEase Cloud |
| ToolPkg bundle | To UI panel / XML rendering / workflow template / prompt injection | 35, including all Top10 |
| Skill | Zero code: command template + parameter list | ApkTool tool (the entire plug-in is a JSON) |
| MCP | Ability to run in external processes/servers, decoupled from the host | OpenWebSearch (TS server, stdio/SSE/HTTP three transmissions) |

Rule of thumb (from batch E common TOP5):**"Add tool function" uses single file METADATA, "requires UI/rendering/template/prompt injection" to use ToolPkg**. 44\_ Changing the avatar proves that 3 tools and 175 lines can become a plug-in; don’t put a bundle shell on a pure tool package just to “appear formal”.

The Skill form deserves to be mentioned separately: the entire plug-in of the ApkTool tool is a JSON——`commands` Write the shell command template in the array (`$变量` placeholder),`args` Declare parameter types (`file` bring `file_filter: ".apk"`, the host automatically renders the file selector).**Lowering the threshold of "AI capability expansion" to writing configuration**, suitable for the scenario of "packaging a certain command line tool".

## Package structure: double layer iron law

The de facto standard structure of the ToolPkg bundle (9/10 of the Top10 plugins, without exception):

```text
manifest.json # 清单：toolpkg_id/version/main/display_name/description
main.js # 容器入口：只做 ToolPkg.register*，不写业务
packages/*.js # 工具实现：每个文件头带 METADATA，尾部 exports 导出
shared/ 或 core/ # 公共逻辑：配置读写、API 封装（多子包复用）
ui/ # Compose DSL 面板
workflow/ 或 resources/ # 工作流模板 / 静态资源
```

Three iron rules:

1. **main.js only does registration**. 25\_The main.js of Cyber Red Packet has only 8 lines (two lines of logs) `return true`); 42\_low battery template package `registerToolPkg()` direct `return true`——**Zero registration is also a legal mode**, the template package does not need to register anything.
2. **Tool implementation sinks to packages/**. 03\_Chat history conversion splits 9 platform converters into `converters/` Directory, "Directory is the plug-in architecture"; 18\_WeChat bridge extracts 870 lines of public libraries `dist/shared/wechat_bridge_core.js` For multiplexing by 3 sub-packets.
3. **Shared layer anti-drift**. 09\_Moodlet use `constants.js` Centralized management ENV\_KEYS/HOOK\_IDS, used by 10\_EchoCoT `shared.js` Centralized management of prefs names and injection tags - multi-file plug-ins do not centralize constants, and changing one place will miss three places.

The single file package uses IIFE partition + comment section to achieve the same effect (34\_Development Agent 989 line: METADATA → IIFE → exports, internal "core implementation + wrapper" double layer).

## Tool registration: No one calls registerTool

This is the most counter-intuitive discovery after reading 48 plug-ins:**Registration of AI callable tools, none left `ToolPkg.registerTool`**. The de facto standard is a declarative two-step:

```js
/* METADATA
{
name: my_pkg
tools: [
{ name: greet, description: { zh: "打招呼"}, parameters: [...]}
]
}*/
const myPkg = (function () {
async function greet(params) { /*... */}
return { greet};
})();
exports.greet = myPkg.greet; // 导出名必须 = METADATA 里 tools[].name
```

`ToolPkg.register*` Appears only in bundle `main.js` , and only used for:`registerUiRoute`(UI routing),`registerNavigationEntry`(Sidebar/Toolbox Entry),`registerXmlRenderPlugin`(Chat XML tag rendering),`registerToolboxUiModule`(toolbox setting module), various hooks (`registerPromptInputHook`、`registerChatInputHook`、`registerSystemPromptComposeHook` etc.).

Just remember this:**"Write tool" = write METADATA + write function + exports export;`registerToolPkg` It is reserved for UI, navigation, and event hooks.**

## Return envelope: {success, message, data} + wrap template

Among the 48 plug-ins, there are tools that return values**All**bring `success` Boolean fields (the only exception is 19\_CoRead with `ok`, unanimously judged as a counterexample by all analysts). Standard envelope:

```js
// 成功
complete({ success: true, message: "已发送", data: {...}});
// 失败
complete({ success: false, message: "API Key 未配置，请到设置页填写"});
```

And everyone has one Top plug-in `wrap` Wrapper (00\_gentle inspection, 01\_conversation lock, 16\_notification, 29\_double life book, 32\_video analysis, 34\_development agent, 40\_voiceprint package, 44\_change avatar, 47\_small mobile phone are all used, the writing methods are similar):

```js
function wrap(fn, params) {
try {
const data = fn(params);
complete({ success: true, message: "执行成功", data});
} catch (e) {
complete({ success: false, message: e.message, error_stack: e.stack});
}
}
exports.my_tool = (p) => wrap(my_tool_impl, p);
```

Three matching rules:

1. **Errors are not thrown to the engine**. 46\_When the emoticon renderer misses, it returns error correction recommendation text ("Is it: a / b / c") instead of throwing an error - the AI ​​side always gets a readable result without parsing the stack.
2. **`message` Write human words**. 05\_When Xiaohongshu lacks a key, it returns "Please open the settings configuration in the package management" instead of "401 Unauthorized".
3. **`complete()` and `return` Choose one of the two and unify them in the package**. It’s okay to mix them but the envelopes are the same (41\_real-time cruise 91 places `complete`), but 40\_voiceprint package `main` entrance bypass `wrap` This results in format inconsistency and is recorded as a counterexample.

## Configuration and keys: env is the standard answer, but no one uses it well

Let’s talk about the conclusion first:**Key class configuration `env` Statement + `getEnv()` Reading is the official mechanism and the common choice of the best among Top plug-ins.**. But only 11 of the 48 plugins declare env - this is the largest collective debt of the Top50, and the guide must promote it.

Standard writing method (05\_Xiaohongshu picture and text reader, textbook level):

```hjson
// METADATA 或 manifest 的 env 数组
env: [
{ name: "XHS_API_KEY", description: { zh: "API 密钥"}, required: false}
{ name: "XHS_VISION_MODE", description: { zh: "识别模式"}, required: false, defaultValue: "hunyuan"}
]
```

```js
// 读取：集中、防御、有回退
function getApiKey(providedKey) {
return providedKey
|| (typeof getEnv === "function"? getEnv("XHS_API_KEY"): undefined)
|| undefined;
}
```

Advanced mode (26\_video analysis):**Key level three fallback**——Call parameters `api_key` → private env `VIDEO_PARSE_API_KEY` → generic env `DEFAULT_API_KEY`. Users can either fill in the package configuration once or overwrite it in a single call.

Three ways to configure persistence (sorted by recommendation):

1. **env**: Key and switch configuration. 43\_WeChat voice bubble saves the TTS switch in env (`writeEnvironmentVariable` write,`getEnv` read), the UI and rendering logic share the same state.
2. **SharedPreferences**: Normal configuration. 24\_Those who are distracted while checking their posts `sanitizeSettings` Whitelist/clamp verification is performed on each field, and dirty data will fall back to the default.
3. **Local JSON file**: Complex structure. 17\_Thinking about it `ToolPkg.getConfigDir()`(Application private directory, cleaner); but 6 packages such as 00\_gentle inspection are hard-coded `/sdcard/Download/Operit/...`——Public directory,**Counterexample**。

**Counterexample number one**(Must be included in the first item on the "Never" list): 30\_The Heartbeat Board is on `dist/ui/dashboard.ui.js` Hardcoding the Bearer token in the header, or `http` Clear text transmission - anyone can get the token by decompiling the package. Correct approach: env declaration (`required: true`）+ `getEnv` Read.

Other blood and tears: 28\_The memory system uses three `getEnv` variable but**zero env declaration**——Users never receive configuration prompts; 27\_NetEase Cloud `NCMAPI_BASE_URL` The description is written as "required" but marked `required: false`——Required If the mark is incorrect, it means there is no mark.

## Networking: Go to Tools.Net.http

The actual choice of third-party plug-ins (batch B statistics: 0 out of 10 used `OkHttp.newClient()`）：

```js
const res = Tools.Net.http({
url: "https://api.example.com/v1/chat",
method: "POST",
headers: { "Authorization": "Bearer " + apiKey},
body: JSON.stringify(payload),
connect_timeout: 10000,
read_timeout: 60000
});
const text = res?.body?? res?.data?? res?.content?? ""; // 多字段兼容取值
```

Three good habits for matching:

1. **Current limiting written into code**(26\_Video Analysis): OCR batch recognition serial + 600ms interval, the comment states "avoiding the 2 QPS limit"; if a single fails, only the error object is recorded and continues to loop - error isolation.
2. **Bring your own `test` Tools**(26\_Video analysis): After the user configures the key, he first adjusts the test to see if it works and how much the delay is, which greatly reduces the troubleshooting cost. Every networking package should have one.
3. **URL defensive normalization**(27\_NetEase Cloud): User filled in `192.168.1.8:3000` It can also be used (remove trailing slashes, auto-complement scheme).

Gateway mode (27\_NetEase Cloud, template for API proxy plug-in): "1 general gateway `ncmapi_call` \+ N thin packages" - there is no need to write 200 functions for 200+ interfaces. Thin packages only give better parameter names and default values to commonly used interfaces.

## Hook development: guard three-piece set + fail-open

event hook(`registerChatInputHook`、`registerPromptInputHook`、`registerPromptFinalizeHook` etc.) is the core of Top plug-in’s implementation of “active capabilities”. All well-written hooks have the same shape:

```js
function onPromptFinalize(event) {
if (event.eventName!== "before_finalize_prompt") return null; // 1. stage 守卫
if (!isEnabled()) return null; // 2. enabled 守卫
const input = event.eventPayload?.input;
if (!input) return null; // 3. 空输入守卫
try {
//... 业务...
return { input: injected};
} catch (e) {
console.warn("hook failed:", e.message);
return null; // 4. fail-open：插件崩了也不阻断正常聊天
}
}
```

02\_The microphone is a template: three-layer guard + abnormality `console.log` + `return null`. 24\_Distracted inspection each `on*` The processors all use try/catch + console.warn, "Hook throwing errors cannot drag down the host message link."

Idempotent tags (22\_Chat beautification, 08\_Application freezing, 29\_Double life book, all written in the same way): Before prompt injection, check whether the mark text already exists——

```js
const INJECT_MARKER = "";
function alreadyInjected(prompt) { return prompt.indexOf(INJECT_MARKER) >= 0;}
```

Double hook redundant injection (08: system prompt is injected once after assembly + before final sending) combined with idempotent marking to prevent intermediate links from being overwritten and not superimposed.

## XML rendering: the standard entry point to rich UI within chat

43\_WeChat speech bubble, 45\_VoiceBar, 46\_emoticon renderer, 21\_virtual red envelope, 07\_questionnaire, 09\_Moodlet, 11\_electronic mouth - the 7 plug-ins are written in exactly the same way. This is the only official channel for "making interactive UI appear in AI replies":

```js
ToolPkg.registerXmlRenderPlugin({ id: "my_render", tag: "mybox", function: onRender});

function onRender(event) {
const xml = event.eventPayload?.xmlContent;
if (!xml) return { handled: false}; // 不认领，标签原文保留
const attrs = parseAttrs(xml); // 解析属性
return {
handled: true,
composeDsl: { screen: require("./ui/mybox.ui.js").default, state: {...attrs}, memo: { hash}},
text: "降级文本版" // 21_虚拟红包的亮点：纯文本客户端不丢消息
};
}
```

Four details:

1. **`text` downgrade field**(21\_Virtual Red Envelope): When compose DSL cannot be rendered, the Markdown text version ensures that the message is not lost.
2. **screen/state separation**: The render function only does "parse XML → spell state", and the UI file only does "read state → render".`ui/*.ui.js` Can be reused.
3. **Fingerprint multiplexing**: 43/45 used `simpleHash(xmlContent)` do `memo.hash`, reuse rendering instances with the same content.
4. **Think clearly about the semantics of claiming**:43 Returns empty content `{handled: true, text: ""}`("claimed but rendered empty" to prevent the original text of the label from leaking); 45 returns empty messages `{handled: false}`(Not claimed, original text retained). Both are correct, but they must be unified within the package.

## UI Panel: Mount Formula

For plug-ins with UI, the mounting formula height is fixed:

```js
ToolPkg.registerUiRoute({
id: "my_home", route: "toolpkg:my_pkg:ui:my_home",
runtime: "compose_dsl", screen: require("./ui/index.ui.js").default, keepAlive: true
});
ToolPkg.registerNavigationEntry({
id: "my_entry", route: "toolpkg:my_pkg:ui:my_home",
surface: "main_sidebar_plugins", icon: "settings", order: 100
});
```

`route` Unified naming `toolpkg:{toolpkg_id}:ui:{name}`. For panel `ctx.UI.*`（LazyColumn/Row/TextField/Button/Switch）+ `ctx.useState` + `ctx.Modifier`, which is a common choice among all 5 UI plugins.

Heavy UI paradigm (19\_CoRead, paradigm): manifest `resources` Declare static resources → `ToolPkg.readResource` Unpack to sandbox directory at runtime → `file://` load into `UI.WebView` → `addJavascriptInterface("CoreadBridge", {...})` Two-way communication → when AI is required `Tools.Chat.sendMessageStreaming` Streaming return. HTML load-bearing, DSL bridge (00\_gentle inspection `ui/guardian_panel/index.ui.js` Note the original words).

## description writing: write to AI

The descriptions of Top plug-ins have something in common:**It’s a call manual for AI, not an advertisement for humans.**。

- 03\_Chat record conversion: tool description hard-coded batch input format ("newline/comma-separated multiple paths") to reduce the error rate of AI parameter transmission.
- 00\_Gentle inspection:`save_patrol_settings` The description contains parameter patch examples.
- 31\_miss pulse:`miss_pulse_check` The description clearly states "AI is called at the beginning of each conversation or during a scheduled task" - write the calling time into the description so that the AI does not have to guess.
- Chinese-English bilingual is a 10/10 Top10 plugin for full attendance (`{zh, en}` object).

`advice: true` Correct usage of the tool (25\_cyber red envelope, 33\_local picture display): only enter prompt to introduce yourself/output specifications, and do not occupy the tool registry. The "About this plug-in" class description and the "How should AI output" class specifications should be written like this - 33\_Local image display 40 lines of zero code. It relies solely on two advice tools to teach AI how to reference local images. It is a model of "zero code plug-in".

## Shell security: shQuote is a must-have function

All Top plug-ins that spell user input into shell commands must have escape functions; those that do not include them become counterexamples. Standard function (37\_home machine lock `escapeShellArg`, 40\_voiceprint package `shQuote`, written in the same way):

```js
function shQuote(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'";}
// 用：`am force-stop ${shQuote(pkg)}`
```

Counter example: 34\_Developing Agent `'pm install -r "' + apkPath + '"'`(double quotes can be escaped), 41\_real-time cruise `"am force-stop " + pkg`(Semicolons can be injected). and 18\_WeChat bridging `echo '...json...' > file` Writing files - quote escaping is fragile and should be removed `Tools.Files.write`。

High-risk operations (`pm install`、`apt-get install`, force-stop system application) requires secondary confirmation or whitelist: 32\_Video analysis `autoInstallFfmpeg` Silent execution `apt-get install -y ffmpeg` is recorded as a counterexample.

## Workflow-as-code

31\_Miss the pulse paradigm: instead of relying on a preset workflow template file, rely on a**Idempotent installation tool**Live generation/update workflow -

```js
async function miss_pulse_setup_workflow(params) {
const existing = await Tools.Workflow.getAll();
const found = existing.find(w => w.name === "想念脉冲");
if (found) return Tools.Workflow.update(found.id, TEMPLATE); // 同步最新模板
return Tools.Workflow.create(TEMPLATE); // 不存在则创建
}
```

"Upload to the market/replace with new equipment/reset and call once to restore" - this is the essence of the "self-storage version" plug-in. Compared with the 04\_Jiuwei reply template package (pure template distribution, users have to change the conversation title after importing it), the workflow-as-code plug-in can be restored by changing the device with one click, and the experience is a higher level.

## Engineering: Copying jobs from 48 packages

1. **Three-tier architecture**(17\_Short thoughts, template):`shared/murmur_service.ts` Pure function data layer (can be unit tested under pure node,`tests/` Use mock to test CRUD/permissions/damage recovery) + thin tool packaging layer (only do params→service→complete) + UI directly reuse service. Business logic is decoupled from the sandbox API.
2. **constant concentration**(09\_Moodlet, 10\_EchoCoT): ENV\_KEYS, HOOK\_IDS, prefs name, injection start and end tags, all converge to one `constants.js`/`shared.js`。
3. **DB bootstrapping + damage self-healing**(31\_miss pulse):`DEFAULT_DB` Constant + load fails to make a deep copy; if it is damaged, it will automatically reset and not crash. First run with zero configuration.
4. **Atomic write file**(17\_broken thoughts, 11\_electronic mouth): write tmp → move atomic replacement + `.bak` Backup to prevent JSON from being corrupted. The favorites write for 11 is the three-piece set of "tmp + stable.bak + move".
5. **Storage layer downgrade chain**(36\_read in total): readback verification after writing (length ≥ 90% + JSON parsable, retry 3 times) + read side `.bak`/`.bak2` Level three downgrade.
6. **capability downgrade chain**(00\_gentle inspection):`execShell` Try 4 shell APIs in sequence, and only return a Chinese error if they all fail. 47\_Small mobile phone port detection (netstat → ss → /dev/tcp) is the same - the ability to detect large differences in environments first and then work.
7. **Bring your own `main` Self-test entrance**(16\_Notification, 44\_Change avatar, 47\_Small phone): The author has left a smoke test that can be executed manually.

## Top 10 pitfall avoidance lists

1. **Never hardcode keys/Tokens**. 30\_Xin Tide Kanban writes the Bearer token plain text into the JS distributed with the package and uses http - decompile it. Go env statement + `getEnv`。
2. **Never put obfuscated code in distributions**. 11/13/19/23/24/30 Wait for it to appear in the dist of the package `ToolPkg._m([...], 90)` The XOR obfuscation section (the attribution blob embedded in the market link, not handwritten by the author but the author should know and clean it up) is not in the src - the built product is inconsistent with the source code, and the audit cost increases sharply.
3. **If src is changed, it must be rebuilt.**. 21\_The src (new version of DSL) of the virtual red envelope does not match the dist (old version of DSL); 40\_The dist of the voiceprint package `install_core` Fixes will be overwritten by the source code. diff before publishing.
4. **Never swallow mistakes silently**. 20\_notified `catch(e){}` Empty block, 39\_Fingertip tone empty catch, 37\_Home machine lock `lock` Blindly report success (return "Locked" even if APK is not installed) - failure must be perceived by the user/AI.
5. **User input into the shell must be escaped**. Use the above `shQuote`, 34/41 is a counterexample.
6. **Never hardcode absolute paths**。`/sdcard/Download/...`（00/01/11/18/19/32/36/39/41）、`/root/...`（13/15）、`/data/user/0/<包名>/...`(44)——Change the device/change the package name/the clone version will become invalid. Go to the configuration directory `ToolPkg.getConfigDir()`。
7. **manifest/METADATA unified caliber**. 01 missing `name`, 10 entry points to source code instead of dist, 07 container/sub-package `enabled_by_default` Fighting, 03 `author` Use strings and 00/09 use arrays, single files METADATA camelback vs manifest snake - check it before publishing.
8. **Don’t mess with the parameter type**. Only valid string/number/boolean; 00/03 marks number/boolean as string, 25 is used `array`, 28 used `integer`——No error is reported during runtime but the AI-side schema mapping behavior is not verified.
9. **When using getEnv, you must declare env**. 28\_The memory system has adjusted three `getEnv` But there is no statement, and the user has no way of knowing what to match.
10. **Destructive operations force confirmation**. 12\_Conversation-enhancing `delete_chat` Empty parameters will delete the first conversation - write operation tools must force positioning parameters;`ignore_ssl: true`(28) Production plugins should not appear.

## Top50 at a glance

| # | plug-in | Downloads | Type | a word |
|---|---|---|---|---|
| 1 | 🌸Gentle inspection | 41,758 | ToolPkg | What are regular inspections doing? Replace warnings with concern |
| 2 | Conversation lock | 32,802 | ToolPkg | AI actively locks the conversation window without consuming tokens |
| 3 | Microphone | 26,506 | ToolPkg | Cross-window chat, inject the conversation of another window |
| 4 | AI chat record conversion tool | 23,101 | ToolPkg | Convert chat records on various platforms to Operit format |
| 5 | Long time no reply proactive contact workflow template | 22,308 | ToolPkg | Check conversations regularly and proactively contact based on probability |
| 6 | Xiaohongshu picture and text reader | 20,661 | ToolPkg | Read the pictures, texts and comments of Xiaohongshu posts |
| 7 | Active Message Guard-Experimental Version | — | — | release has been deleted and the source code is unreadable |
| 8 | Questionnaire (third-party repaired version) | 18,252 | ToolPkg | AI and users send questionnaires in both directions |
| 9 | Apply freeze enhancement | 18,088 | ToolPkg | pm suspend enhancement to prevent AI from freezing accidentally |
| 10 | Moodlet | 15,826 | ToolPkg | Each reply comes with an emotion badge card |
| 11 | 💭 EchoCoT Heart Voice Playback | 13,746 | ToolPkg | Replay and inject AI Thinking |
| 12 | AI electronic mouth | 12,277 | ToolPkg | Text-to-speech bubbles, multiple TTS |
| 13 | Enhanced dialogue (character card isolation version) | 11,982 | single file | Isolate conversation tool permissions by role card |
| 14 | DeepSeek Harness | <11,982 | ToolPkg | Sidebar hosts DeepSeek Harness Web |
| 15 | Moments | — | — | release has been deleted and the source code is unreadable |
| 16 | OpenCode | <11,982 | ToolPkg | Sidebar hosts OpenCode Web |
| 17 | AI pop-up notification reminder | <11,982 | single file | AI automatically pops up system notifications |
| 18 | Thoughts | <11,982 | ToolPkg | Double column broken thoughts sidebar |
| 19 | WeChat iLink Bot Bridge | <11,982 | ToolPkg | WeChat Bot: Scan the QR code to log in/send and receive messages |
| 20 | CoRead | <11,982 | ToolPkg | EPUB/TXT/MD human-computer reading |
| 21 | Notification | <11,982 | single file | Press the foreground application to pop up the corresponding copywriting notification |
| 22 | virtual red envelope | <11,982 | ToolPkg | Imitation WeChat red envelope/transfer interactive bubble |
| 23 | ApkToolTools | <11,982 | Skill | APK decompile/backcompile command template |
| 24 | chat beautification | <11,982 | ToolPkg | LaTeX formula rendering guide injection |
| 25 | 🐳 Listen together | <11,982 | ToolPkg | Open the listening room on your mobile phone |
| 26 | 🍋 Distracted inspection | <11,982 | ToolPkg | Sense App trajectories and inject them |
| 27 | 🧧 Cyber red envelope | <11,982 | ToolPkg | Interactive HTML red envelope card |
| 28 | Analysis of video image and text metadata on popular platforms | <11,982 | single file | Multimodal model analysis graphics and text |
| 29 | NetEase Cloud Music API enhanced version | <11,982 | single file | NCMAPI 200+ interface gateway |
| 30 | memory system | <11,982 | ToolPkg | Extract structured life events and contacts |
| 31 | Double life book | <11,982 | ToolPkg | Dual finance/memo, local storage |
| 32 | Trends board | <11,982 | ToolPkg | Mind Systems Sidebar Dashboard |
| 33 | Actively miss pulse (self-storage version) | <11,982 | single file | The separation duration generates missing pulses |
| 34 | Video Analysis ToolPkg | <11,982 | ToolPkg | Douyin/Xiaohongshu/Bilibili analysis |
| 35 | local image display | <11,982 | single file | advice knowledge package: local image citation specifications |
| 36 | Android fully automatic development agent | <11,982 | single file | Independent development of the entire process from demand to APK |
| 37 | WeChat chat bubble | <11,982 | ToolPkg | WeChat style chat bubble rendering |
| 38 | Read together | <11,982 | ToolPkg | Read by chapter and export Obsidian |
| 39 | home machine lock | <11,982 | single file | Lock the other party’s phone with full screen countdown |
| 40 | Use Douyin | <11,982 | single file | AI helps with Douyin (UI automation) |
| 41 | Fingertips | <11,982 | ToolPkg | Sense input rhythm and inject |
| 42 | Soundprint voiceprint package | <11,982 | ToolPkg | Break music into readable shapes |
| 43 | 📡 Real-time cruise | <11,982 | ToolPkg | Foreground application sentinel, strong shutdown after timeout |
| 44 | Low Battery Care Workflow Template | <11,982 | ToolPkg | Low battery care workflow template |
| 45 | WeChat speech bubble | <11,982 | ToolPkg | WeChat style speech bubble rendering |
| 46 | AI automatically changes avatar | <11,982 | single file | Scan and replace character card avatars |
| 47 | OpenWebSearch | <11,982 | MCP | Multi-engine web search and crawling |
| 48 | Voice Bar VoiceBar | <11,982 | ToolPkg | Chat speech bubbles, adjust system TTS |
| 49 | Emoticon pack renderer v0.7.2 | <11,982 | ToolPkg | Local/external link emoticon package rendering |
| 50 | 📱 My mini phone | <11,982 | single file | Visit the local mini phone page |

## Source

- Ranking and downloads:`https://static.operit.app/market/v2/lists/all/downloads/page-1.json`(The list was generated on 2026-09-27;`sort=downloads`，`pageSize=100`）
- Market data list:`https://static.operit.app/market/v2/manifest.json`
- 48 plug-in source codes: market asset (GitHub release `.toolpkg`/`.js`) Download and unpack (the package-by-package analysis report of 48 plug-ins is archived by the wiki maintainer for future reference)
- For the official interface contract, see this wiki `appendix-js-package-dev`(JS sandbox package development interface)
