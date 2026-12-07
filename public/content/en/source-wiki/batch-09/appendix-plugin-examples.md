# appendix-plugin-examples (minimum set of plugin examples)

> Seed:`app/src/main/assets/packages/`(31 built-in package examples:`time.js`、`duckduckgo.js`、`github.js`、`tavily.js`、`minimax_draw.js`、`automatic_ui_subagent.js`）@ `dbf71916`

> Bottom line: Each example only demonstrates**one**Integration point, complete code can be saved directly `.js` Import. Copy first and then change - this is Pi's `examples/` Philosophy: Start with the smallest matching example.

## Overview

Human words: Read the contract manual (`appendix-plugin-contract`) to know "what the machine guarantees", read this page to know "how to write it specifically". Each example is extracted from a real built-in package, with the business logic removed, leaving only the skeleton. The examples are sorted by "run first → then get the configuration → then connect to the Internet → then process long tasks → then play conditions".

## A quick look at AI

- **Core symbol list**：`exports.工具名`(Tool export),`targetFunction(params)`(Single object parameter call),`getEnv`(environment variable reading),`OkHttp.newClient()`(network request),`complete(value)`(explicit return),`states[]`(Conditional toolset),`advice: true`(suggestive tool).
- **main entrance**: save all examples `.js` After that, "import" or put in through the package management interface `Android/data/<应用包名>/files/packages/`（[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2482`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2482)）。
- **Data flow in one sentence**: METADATA declaration tool → `exports.工具名` Export function with the same name → AI as `targetFunction(params)` call → return / `complete()` Passback.

## Example 1: Minimum runnable package

A tool, no parameters, returned synchronously. Extracted from `time.js`（`get_time` skeleton).

```js
/* METADATA
{
  name: hello
  display_name: { zh: "打招呼", en: "Hello" }
  description: { zh: "最小可运行包", en: "Minimal runnable package" }
  category: "Utility"
  enabledByDefault: false
  tools: [
    {
      name: greet
      description: { zh: "向某人打招呼", en: "Greet someone" }
      parameters: [
        { name: "who", description: { zh: "名字", en: "Name" }, type: "string", required: true }
      ]
    }
  ]
}*/
async function greet(params) {
    return "你好，" + params.who + "！";
}
exports.greet = greet;
```

Important: The function name must equal `tools[].name`；`params` is a single object;`async` It can be omitted. Keep it here to remind you that you can write it asynchronously as well.

## Example 2: Environment variable reading

Keys are not hardcoded, use env declaration + `getEnv` Defense read. Extracted from [`app/src/main/assets/packages/github.js:285`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/github.js#L285)。

```js
/* METADATA
{
  name: env_demo
  display_name: { zh: "环境变量演示", en: "Env demo" }
  description: { zh: "演示 env 声明与读取", en: "Demo env declaration and reading" }
  category: "Utility"
  env: [
    { name: "API_TOKEN", description: { zh: "接口令牌", en: "API token" }, required: true }
    { name: "API_BASE_URL", description: { zh: "接口地址", en: "API base URL" }, required: false, defaultValue: "https://api.example.com" }
  ]
  tools: [
    {
      name: whoami
      description: { zh: "回显当前配置", en: "Echo current config" }
      parameters: []
    }
  ]
}*/
async function whoami(params) {
    const get = (typeof getEnv === "function") ? getEnv : () => undefined;
    const token = get("API_TOKEN");
    if (!token) return { ok: false, message: "API_TOKEN 未配置" };
    return { ok: true, baseUrl: get("API_BASE_URL"), tokenSet: true };
}
exports.whoami = whoami;
```

Key points:`required: true` package when env is missing**Unable to activate**(Not an error when called);`getEnv` Do it before `typeof` Defense because some execution paths don't inject it.

## Example 3: Network request

injected `OkHttp` Send a request. Extracted from [`app/src/main/assets/packages/duckduckgo.js:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/assets/packages/duckduckgo.js#L46)（`OkHttp.newClient()`）。

```js
/* METADATA
{
  name: http_demo
  display_name: { zh: "网络请求演示", en: "HTTP demo" }
  description: { zh: "演示 OkHttp 请求", en: "Demo OkHttp request" }
  category: "Utility"
  tools: [
    {
      name: fetch_title
      description: { zh: "抓取网页标题", en: "Fetch page title" }
      parameters: [
        { name: "url", description: { zh: "网址", en: "URL" }, type: "string", required: true }
      ]
    }
  ]
}*/
async function fetch_title(params) {
    const client = OkHttp.newClient();
    const resp = client.newCall({ url: params.url }).execute();
    const html = resp.body().string();
    const m = html.match(/<title>([\s\S]*?)<\/title>/i);
    return { ok: true, title: m ? m[1].trim() : "(无标题)" };
}
exports.fetch_title = fetch_title;
```

Key points:`OkHttp` It is a global object injected by the sandbox and does not need to be imported; if an error is thrown, it will directly become a tool call failure and be passed back to the AI.

## Example 4: Complete unified postback

The long process ends early when the results are obtained, and the success/failure format is unified. Extracted from [`duckduckgo.js:200-204`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/duckduckgo.js#L200-L204)。

```js
/* METADATA
{
  name: complete_demo
  display_name: { zh: "回传演示", en: "Complete demo" }
  description: { zh: "演示 complete 显式回传", en: "Demo explicit complete" }
  category: "Utility"
  tools: [
    {
      name: divide
      description: { zh: "除法", en: "Division" }
      parameters: [
        { name: "a", description: { zh: "被除数", en: "Dividend" }, type: "number", required: true }
        { name: "b", description: { zh: "除数", en: "Divisor" }, type: "number", required: true }
      ]
    }
  ]
}*/
async function divide(params) {
    try {
        if (params.b === 0) throw new Error("除数不能为 0");
        complete({ success: true, data: params.a / params.b });
    } catch (e) {
        complete({ success: false, message: e.message });
    }
}
exports.divide = divide;
```

Key points:`complete(value)` The last function ends, and the subsequent code is not executed; it is suitable for the writing method of "many branches, just get the result". Out of tune `complete` direct `return` Same thing, just missing the ability to end early.

## Example 5: states conditional tool

The same package exposes different tools in different environments. Extracted from `automatic_ui_subagent.js`（`states[]` skeleton).

```js
/* METADATA
{
  name: states_demo
  display_name: { zh: "条件工具演示", en: "States demo" }
  description: { zh: "演示 states 条件工具集", en: "Demo conditional tool sets" }
  category: "Utility"
  tools: [
    {
      name: ping
      description: { zh: "基础连通性检查", en: "Basic connectivity check" }
      parameters: []
    }
  ]
  states: [
    {
      id: "with_shizuku"
      condition: "android.shizuku_available"
      inheritTools: true
      tools: [
        {
          name: shell_adv
          description: { zh: "高级 shell（需 Shizuku）", en: "Advanced shell (needs Shizuku)" }
          parameters: [
            { name: "cmd", description: { zh: "命令", en: "Command" }, type: "string", required: true }
          ]
        }
      ]
    }
  ]
}*/
async function ping(params) { return "pong"; }
async function shell_adv(params) { return { cmd: params.cmd, note: "此处接 Shizuku 调用" }; }
exports.ping = ping;
exports.shell_adv = shell_adv;
```

Key points:`condition` Evaluated in order, the first hit state takes effect;`inheritTools: true` Keep the basic tools and then layer them.`condition` The key can only be used in the capability snapshot (`platform.*`、`android.*`、`ui.*`), writing anything else is always false.

## Example 6: advice tool

I just want the AI to "know", not to "call" - such as the user manual. Extracted from `automatic_ui_base.js` mode.

```js
/* METADATA
{
  name: advice_demo
  display_name: { zh: "建议工具演示", en: "Advice demo" }
  description: { zh: "演示 advice 建议性工具", en: "Demo advice-only tool" }
  category: "Utility"
  tools: [
    {
      name: real_tool
      description: { zh: "真正可调用的工具", en: "A really callable tool" }
      parameters: []
    }
    {
      name: usage_manual
      description: { zh: "使用手册：调用 real_tool 前请先确认用户意图；返回结果为 JSON 字符串，需自行解析。", en: "Manual: confirm user intent before calling real_tool; results are JSON strings." }
      advice: true
    }
  ]
}*/
async function real_tool(params) { return { ok: true }; }
exports.real_tool = real_tool;
// 注意：advice 工具不需要写同名函数，也不会被调用
```

Key points:`advice: true` The tool does not require function existence verification, does not register as an executable tool, and only inserts the description into the prompt. This is standard practice for "instructions to AI".

## Example 7: Long task polling mode

After calling the asynchronous interface, poll and wait for the results, and the timeout will be guaranteed. Extracted from `minimax_draw.js`(Photography task mode).

```js
/* METADATA
{
  name: poll_demo
  display_name: { zh: "轮询演示", en: "Poll demo" }
  description: { zh: "演示长任务轮询", en: "Demo long-task polling" }
  category: "Utility"
  env: [
    { name: "TASK_API_TOKEN", description: { zh: "任务接口令牌", en: "Task API token" }, required: true }
  ]
  tools: [
    {
      name: run_long_task
      description: { zh: "提交长任务并轮询等结果", en: "Submit long task and poll" }
      parameters: [
        { name: "prompt", description: { zh: "任务描述", en: "Task prompt" }, type: "string", required: true }
      ]
    }
  ]
}*/
async function run_long_task(params) {
    const get = (typeof getEnv === "function") ? getEnv : () => undefined;
    const client = OkHttp.newClient();
    const headers = { "Authorization": "Bearer " + get("TASK_API_TOKEN") };
    // 1. 提交任务
    const submit = client.newCall({
        url: "https://api.example.com/tasks",
        method: "POST",
        headers: headers,
        body: JSON.stringify({ prompt: params.prompt })
    }).execute();
    const taskId = JSON.parse(submit.body().string()).id;
    // 2. 轮询等结果（单次调用上限 30 分钟，这里设 5 分钟兜底）
    const deadline = Date.now() + 5 * 60 * 1000;
    while (Date.now() < deadline) {
        await new Promise(r => setTimeout(r, 3000));
        const q = client.newCall({
            url: "https://api.example.com/tasks/" + taskId,
            headers: headers
        }).execute();
        const st = JSON.parse(q.body().string());
        if (st.status === "done") return { ok: true, result: st.result };
        if (st.status === "failed") return { ok: false, message: st.error };
    }
    return { ok: false, message: "任务超时，请稍后用 taskId 查询：" + taskId };
}
exports.run_long_task = run_long_task;
```

Key points: The upper limit for a single tool call is 30 minutes. You must set your own deadline for polling; return the taskId to the AI. After the timeout, the AI can call it again and continue the query.

## Example 8: One file, multiple tools

Put multiple tools in one file without interfering with each other. Extracted from `time.js`（`get_time` + `format_time`）。

```js
/* METADATA
{
  name: multi_demo
  display_name: { zh: "多工具演示", en: "Multi-tool demo" }
  description: { zh: "演示一文件多工具", en: "Demo multiple tools in one file" }
  category: "Utility"
  tools: [
    { name: tool_a, description: { zh: "工具 A", en: "Tool A" }, parameters: [] }
    { name: tool_b, description: { zh: "工具 B", en: "Tool B" }, parameters: [] }
  ]
}*/
const multiPkg = (function () {
    // 内部共享逻辑放闭包里，工具函数保持干净
    function shared() { return "shared"; }
    async function tool_a(params) { return { a: 1, s: shared() }; }
    async function tool_b(params) { return { b: 2, s: shared() }; }
    return { tool_a, tool_b };
})();
exports.tool_a = multiPkg.tool_a;
exports.tool_b = multiPkg.tool_b;
```

Important: The parser**entire file content**Fill in each tool `script`（[`app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt:2296`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt#L2296)), so multi-tool sharing closure is zero-cost; each tool has an independent execution context when called and does not interfere with each other.

## Source

- `app/src/main/assets/packages/time.js`：IIFE + exports writing method, one file, multiple tools
- `app/src/main/assets/packages/duckduckgo.js`：`OkHttp.newClient()`（:46）、`complete()` Unified backhaul (:200-204), current limiter mode
- `app/src/main/assets/packages/github.js`:env declaration + `getEnv` Defense Read (:285)
- `app/src/main/assets/packages/tavily.js`: Search class package writing reference
- `app/src/main/assets/packages/minimax_draw.js`: Long task submission + polling mode
- `app/src/main/assets/packages/automatic_ui_subagent.js`：`states[]` Conditional toolset
- `app/src/main/assets/packages/automatic_ui_base.js`：`advice` Suggestive Tool Pattern
- `app/src/main/java/com/ai/assistance/operit/core/tools/packTool/PackageManager.kt`:Package parsing and registration (:2249, :2296, :2444, :3458)
- `app/src/main/java/com/ai/assistance/operit/core/tools/javascript/JsExecutionScriptBuilder.kt`: Execution entry (:400),`targetFunction(params)`（:1386）
