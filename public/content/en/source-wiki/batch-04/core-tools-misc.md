# Special tools: PhoneAgent / Calculator / MCP / Skill / CLI Mode / Conditions

## Overview

This page talks about six "special tools" in Operit:`PhoneAgent`(AI agent that automatically controls mobile phones),`Calculator`(expression calculator),`MCP`(Tool bridge to external MCP server),`Skill`(skill package),`CliToolModeSupport`(CLI tool mode for weak models),`ConditionEvaluator`(Conditional expression evaluator). they are all there `core/tools/` Below are the various actuators that "allow AI to work".

`PhoneAgent` It is the most complex one: it is a cyclic agent that "looks at the screen → thinks about a step → click", and can open the app, click, enter, and slide by itself. When screen operations are required, use a channel called Shower: the Shower server is an independent jar (`shower-server.jar`), running on `app_process` Here, its service binder is handed over to Operit through broadcast, and then the virtual display (`VirtualDisplayManager`) Screen capture, H.264 decoding and rendering to the interface.

`Calculator` It is a self-developed small parser: `1+2*Math.sqrt(9)` Such a string is parsed into a syntax tree and then evaluated, with unit conversion, date, and statistical functions.`MCP` Tools that allow Operit to call external MCP servers (format `server:tool`), the result is automatically saved as a file if it is too long.`Skill` from `Download/Operit/skills` Catalog to load skill packs (one for each skill `SKILL.md` documentation).`CliToolModeSupport` For weak models (local models such as LMSTUDIO/OLLAMA): only exposed `search` and `proxy` There are two tools. If the model wants to use other tools, it must first search and then call the agent.`ConditionEvaluator` It is a small Boolean expression evaluator, used for permission/condition judgment.

## A quick look at AI

**Core symbol list**

- `PhoneAgent` / `AgentConfig` / `ParsedAgentAction` / `ActionHandler` / `PhoneAgentJobRegistry` ——Agent ontology and configuration, action analysis, job registration form
- `ShowerController` / `ShowerBinderReceiver` / `ShowerBinderRegistry` / `ShowerServerManager` / `ShowerVideoRenderer` / `VirtualDisplayManager` —— Shower screen control chain
- `Calculator` / `JsCalculator` / `ExpressionParser` / `ExpressionContext` / `ExpressionNode` —— Calculator
- `MCPPackage` / `MCPToolExecutor` / `MCPManager` / `McpRuntimeSession` / `MCPToolParameter` ——MCP Bridge
- `SkillManager` / `SkillPackage` ——Skill Pack
- `CliToolModeSupport` / `ToolExposureMode` / `HiddenToolSourceKind` —— CLI tool mode
- `ConditionEvaluator` ——Conditional evaluation

**main entrance**

- Agent task entrance:`PhoneAgent.run(task)`;Single step execution:`PhoneAgent._executeStep`
- Calculation:`JsCalculator.evaluate(expression)`
- MCP tool call:`MCPToolExecutor.invoke(tool, ...)`
- Skill tips:`SkillManager.getSkillSystemPrompt(skillName)`
- CLI tool search/agent:`CliToolModeSupport.searchHiddenToolCatalog` / `proxyToHiddenTool`
- Conditional judgment:`ConditionEvaluator.evaluate(expression, capabilities)`

**Data flow in one sentence**

PhoneAgent sends screen captures to the model at each step, and the model responds `do(action=…)` Instructions are parsed and executed by Shower or system tools; the calculator turns the expression string into a syntax tree and then calculates the number; MCP converts `server:tool` format call into a session call corresponding to the server, resulting in a very long disk placement; Skill changes the skill directory's `SKILL.md` Spell it into a prompt word and feed it to the model; in CLI mode, the model can only search the tool name first and then call it on behalf of the agent; the conditional evaluator calculates the Boolean expression as true/false.

## core mechanism

### PhoneAgent: cycle of looking at the screen → thinking → moving

`PhoneAgent.run(task)` is the most `AgentConfig.maxSteps`(Default 20) Loop of steps. Every step:

1. `ActionHandler.captureScreenshotForAgent()` Capture the current screen;
2. Send the screenshot to `uiService.sendMessage`(Streaming), get the model reply;
3. `parseThinkingAndAction` Break the response into thought process and action parts;
4. `parseAgentAction` Find the last one from the action section `finish(message="...")` or `do(action=...)`, use regular `(\w+)\s*=\s*...` Parse out the action name and parameters;
5. `ActionHandler.executeAgentAction` Execution: Tap, Type, Swipe, Launch, Back/Home/Wait, and `Take_over`(Give control back to the user).

Coordinates are relative to thousandths: the model says `[500,800]`，`parseRelativePoint` Replace with real pixels.`agentId` Default is `"default"`(Operation main screen); non-default agentId will require virtual screen (`requiresVirtualScreen`), when the task ends `cleanupOnFinish` Turn off the virtual screen.`PhoneAgentJobRegistry` Register a coroutine job by agentId, and support cancellation by agent or all.

### Shower chain: the behind-the-scenes channel for screen control

Shower is the underlying channel for Operit to control the screen and is divided into four sections:

- **Server**：`shower-server.jar` Packaged in app assets,`ShowerServerManager` Copy it to the files directory using `app_process` Pull up and run `com.ai.assistance.shower.Main`。
- **Binder handover**: Broadcast after the server is ready `SHOWER_BINDER_READY`，`ShowerBinderReceiver` After receiving it, put it in the binder package `IShowerService` interface deposit `ShowerBinderRegistry`。
- **control**：`ShowerController` Maintain multiple instances by agentId (`ConcurrentHashMap`), provide screenshots, secure virtual screens, open apps, tap/swipe/key injection. The Tap action takes priority over the Shower, and falls back to the standard tool when the Shower is unavailable.
- **picture**：`VirtualDisplayManager` Build one called `OperitVirtualDisplay` The virtual display (ImageReader, RGBA\_8888) can capture the latest frame and convert it to Bitmap or save it as PNG;`ShowerVideoRenderer` Decode and render the H.264 video stream to Surface (the first two frames are codec configurations).

### Calculator: Self-developed expression parser

`Calculator` Just `JsCalculator` Adapter shell. The real work is `ExpressionParser` + `ExpressionContext` + `ExpressionNode`：

- There are 14 kinds of lexical tokens, and the syntax descends step by step according to fixed priority: ternary → assignment → or → equal to → → comparison → addition and subtraction → multiplication and division → exponent → unary → array access → basic expressions;
- Node is a sealed interface `ExpressionNode`, 10 types of nodes, each `evaluate()` return Double;
- Template strings use backticks,`${…}` embedded expression;
- `ExpressionContext` Is a singleton: variable table, PI/E constant, JS style number conversion (null→0, "abc"→NaN),`Math.` function,`stats.mean/median/…`、`now()/today()` date,`factorial`(n\>20 error), unit conversion `convert`；
- Result formatting: integers do not display decimals, otherwise up to 6 digits are rounded with trailing zeros.

### MCP: External Tool Bridge

MCP (Model Context Protocol) allows Operit to call tools provided by external servers:

- `MCPServerConfig` Save server name, address, description;`MCPPackage.loadFromServer` Connect to the server, pull the tool list, generate parameter definitions according to the inputSchema (properties/required) of each tool, and package it into a tool package (category is `"MCP"`, the package name directly uses the server name);
- Call format `server:tool`：`MCPToolExecutor.invoke` First check whether the server has `use_package` Activate, otherwise an error message will be reported to activate first; the parameters are `smartConvert` Automatic conversion by type;
- Result Interpretation MCP Standard `content[]`(text/image/resource), the picture enters `ImagePoolManager` Later `<link type="image">` Quote; text is JSON and will be compressed into a single line; exceeds 5000 words (`ToolExecutionLimits.MAX_TEXT_RESULT_LENGTH`)Write file return path;
- Parameters containing U+FFFD replacement characters will be intercepted (to prevent damaged content from being written to the remote end);
- `MCPManager` Cache Session (Local Go `BridgeMcpRuntimeSession`,Remote go `RemoteMcpRuntimeSession`), automatically reconnects after disconnection.

### Skill: skill package

Skills are "capability packages" placed by users themselves: the root directory is in `Download/Operit/skills`, one skill for each subdirectory, relying on `SKILL.md`(or lowercase `skill.md`) description.`SkillManager` Scan the directory and parse the name/description of frontmatter (if not, scan the first 40 lines), skip if there is an error with the same name.`getSkillSystemPrompt` Spell the skill description into prompt words and feed them to the model. Supports importing from zip: only accepts zip, ZipSlip path verification, target existing rejection, automatic identification of single-layer directories. Deletion means deleting the entire directory.

### CLI tool pattern: minimalist toolset for weak models

Local weak models (LMSTUDIO, OLLAMA, OPENAI\_LOCAL, MNN, LLAMA\_CPP) `ToolExposureMode.CLI`, only see two tools:

- `search(query, limit)`: Search by name in the hidden tool directory, score exact 300 / prefix 140 / include 100 / description 40 / parameter 25, limit clamp 1–20;
- `proxy(tool_name, params)`: The agent calls the hidden tools found;`search`/`proxy`/`package_proxy` It is forbidden to be an agent.

5 types of hidden directory sources (BUILTIN/INTERNAL/PACKAGE/MCP/ACTIVATION): built-in tools, enabled toolkits, AI-visible Skills, MCP server caching tools; empty packages or MCP servers without tools become `use_package` Activate entry. The prompt clearly requires the model to "search first and then proxy. Direct adjustment of hidden tools is not allowed."

### conditional evaluator

`ConditionEvaluator.evaluate(expr, capabilities)` Is a small Boolean expression interpreter: supported `&&` `||` `!`、`==` `!=` `>` `>=` `<` `<=`、`in`(array member). Empty expressions return true; evaluation exceptions warn return false. Truth rules: Bool is by value, number is not 0 and is not NaN, string is not empty, null is constant false, and array is by empty or not.`&&`/`||` short circuit. Strings can only be compared with strings.

## key symbols

| symbol | function |
|---|---|
| `PhoneAgent` | AI agent that automatically controls the phone, run→loop single step |
| `AgentConfig` | agent configuration,`maxSteps` Default 20 |
| `ParsedAgentAction` | Parsed action (name + parameter list) |
| `ActionHandler` | Actual work classes for taking screenshots, parsing, and executing actions |
| `PhoneAgentJobRegistry` | Register/cancel agent coroutine job by agentId |
| `ShowerController` | Shower service controller for multiple instances by agentId |
| `ShowerBinderReceiver` | Receive SHOWER\_BINDER\_READY broadcast and get IShowerService binder |
| `ShowerBinderRegistry` | Register the Shower service interface |
| `ShowerServerManager` | Copy the jar from assets and use app\_process to start the Shower server |
| `ShowerVideoRenderer` | H.264 decoding and rendering to Surface |
| `VirtualDisplayManager` | Create OperitVirtualDisplay virtual screen and capture frames |
| `JsCalculator` | The real entrance to the calculator,`evaluate` Analytical evaluation |
| `ExpressionParser` | Recursive descent parser, 14 tokens |
| `ExpressionContext` | Singleton: variables, constants, function libraries, unit conversion |
| `ExpressionNode` | Sealed interface, 10 types of syntax tree nodes |
| `MCPServerConfig` / `MCPTool` / `MCPToolParameter` | Data classes for MCP servers/tools/parameters |
| `MCPPackage` | Pull tool list from server to generate toolkit |
| `MCPToolExecutor` | `server:tool` Call the executor, including result parsing and truncation |
| `MCPManager` | Session caching, reconnection, registration/logout |
| `McpRuntimeSession` | Runtime session interface (connect/listTools/callTool/close) |
| `SkillManager` / `SkillPackage` | Skill scanning, import, deletion, prompt word assembly |
| `CliToolModeSupport` | CLI mode tools directory, search, proxy |
| `ToolExposureMode` | FULL/CLI two levels |
| `ConditionEvaluator` | Boolean conditional expression evaluation |

## call chain

**A round of tasks for the agent**

1. Input: User task text → `PhoneAgent.run(task)`；
2. Processing: Loop `_executeStep`——Screen capture → `uiService.sendMessage` Streaming → `parseThinkingAndAction` → `parseAgentAction`(Find the last one `finish(`/`do(`）→ `executeAgentAction`(Shower takes precedence, otherwise standard tools);
3. Output:`finish(message)` message, or superstep return `"Max steps reached"`, or `Take_over` Return to user.

**Shower service ready**

1. Input:`shower-server.jar`（assets）；
2. Processing: copy to files → `app_process` start → send `SHOWER_BINDER_READY` broadcast → `ShowerBinderReceiver` take binder → `ShowerBinderRegistry.setService`；
3. Output:`ShowerController` available `IShowerService` interface.

**One calculation**

1. Input: expression string → `JsCalculator.evaluate`；
2. Processing:`ExpressionParser` Lexical + Recursive Descent → `ExpressionNode` syntax tree → `ExpressionContext` Evaluation (variable/function/unit conversion);
3. Output: Double result, exception package `IllegalArgumentException`。

**An MCP tool call**

1. Input:`invoke("server:tool", params)`；
2. Processing: Check `MCPManager` Whether the session is active → parameters `smartConvert` → Conversation `callTool` → Parse content\[\] (text/image/resource) → Write a file with more than 5000 words;
3. Output: text result or file path, the picture starts with `<link type="image">` Quote.

**Skill prompt word assembly**

1. Input: skill name → `SkillManager.getSkillSystemPrompt`；
2. Processing: Refresh scan → Find skill directory → Read `SKILL.md` Full text + directory tree;
3. Output: The assembled system prompt word string.

**Tools for CLI mode**

1. Input: model tuning `search(query)`；
2. Processing:`searchHiddenToolCatalog` Sort by score and take topN → model adjustment `proxy(tool_name, params)` → `proxyToHiddenTool` Forward to hiding tool;
3. Output: The execution results of the hidden tool.

## Source

- Agent:`app/src/main/java/com/ai/assistance/operit/core/tools/agent/PhoneAgent.kt`(Main loop 507, action analysis 669–716, 8 actions 966–1142, coordinate conversion 1220)
- Job registry:`.../agent/PhoneAgentJobRegistry.kt`（14–55）
- Shower control/handover/server/rendering/virtual screen:`.../agent/ShowerController.kt`、`ShowerBinderReceiver.kt`、`ShowerServerManager.kt`、`ShowerVideoRenderer.kt`、`.../agent/VirtualDisplayManager.kt`(137–145); broadcast statement `app/src/main/AndroidManifest.xml`（438–446）
- Calculator:`.../calculator/Calculator.kt`、`JsCalculator.kt`（18–37）、`ExpressionParser.kt`（33–60、280–290、377）、`ExpressionNode.kt`（4–30）、`ExpressionContext.kt`（14–60、104–175、251–318）
- CLI mode:`.../climode/CliToolModeSupport.kt`（19–43、66–125、209、349、636–655）
- Conditions:`.../condition/ConditionEvaluator.kt`（9–23、200–255）
- MCP：`.../mcp/MCPServerConfig.kt`、`MCPTool.kt`、`MCPToolParameter.kt`（18–130）、`MCPJson.kt`（11–16）、`McpRuntimeSession.kt`（6–46）、`MCPPackage.kt`（38–178）、`MCPToolExecutor.kt`（43–60、80–130、236–302、380、422–445、509–602）
- Skill：`.../skill/SkillManager.kt`（30–94、157–224、268–410）、`SkillPackage.kt`
