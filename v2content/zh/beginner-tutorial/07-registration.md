# 07. 插件怎么注册入口

点侧栏的「编程套装」，或从包详情点「打开」，进入的是同一个设置页。插件只注册了一个页面，两个入口指向同一条路由。

![编程套装的一个界面和两个入口](/v2content/assets/beginner-tutorial/images/codingdetail-map.png)

## 一个页面，两个入口

从 **包管理 → 扩展 → ＋ → 导入插件** 选择 [hello-entry.toolpkg](/v2content/assets/beginner-tutorial/hello-entry.toolpkg)，启用「入口演示」。分别点侧栏图标和包详情的 **界面 → 打开**，两处应显示同一句话。

[manifest.json](/v2content/assets/beginner-tutorial/hello-entry/manifest.json) 的 `toolpkg_id` 标识这个包，`main` 指定入口文件，`api_version` 指定插件接口版本。

```json
{
  "schema_version": 1,
  "toolpkg_id": "com.example.hello_entry",
  "version": "1.0.0",
  "api_version": "2.0.1",
  "main": "main.js",
  "display_name": { "zh": "入口演示", "en": "Hello Entry" },
  "description": { "zh": "从两个地方打开同一页。", "en": "One page, two entries." },
  "enabled_by_default": false,
  "subpackages": [],
  "resources": []
}
```

Operit 扫描包时会调用 [main.js](/v2content/assets/beginner-tutorial/hello-entry/main.js) 导出的 `registerToolPkg`。先注册页面，再注册入口。

```js
const screen = require("./hello.ui.js").default;
const route = "toolpkg:com.example.hello_entry:ui:hello";
const title = { zh: "入口演示", en: "Hello Entry" };

exports.registerToolPkg = function registerToolPkg() {
  ToolPkg.registerUiRoute({
    id: "hello", route, title, runtime: "compose_dsl", screen
  });
  ToolPkg.registerNavigationEntry({
    id: "hello_sidebar", surface: "main_sidebar_plugins",
    route, title, icon: "Extension", order: 150
  });
  ToolPkg.registerNavigationEntry({
    id: "hello_detail", surface: "toolbox", route, title
  });
  return true;
};
```

两个入口的 `id` 各自唯一，`surface` 决定入口放在哪，`route` 决定点开后显示哪一页。实际绘制页面的函数在 [hello.ui.js](/v2content/assets/beginner-tutorial/hello-entry/hello.ui.js)。

```js
function Screen(ctx) {
  return ctx.UI.Column({ padding: 16 }, [
    ctx.UI.Text({ text: "你猜我从哪个入口进来的（）" })
  ]);
}
exports.default = Screen;
```

试着把 `main_sidebar_plugins` 改成 `chat_attachments`，版本升到 1.0.1。在三个文件所在目录打包，重新导入。原来侧栏的入口会移到输入框的 **＋** 里，包详情的入口不变。

```sh
zip -X hello-entry-1.0.1.toolpkg manifest.json main.js hello.ui.js
```

## 导航入口

![聊天界面里的注册位置](/v2content/assets/beginner-tutorial/images/place-map.png)

| surface | 去哪里找 | 参考 |
| --- | --- | --- |
| `main_sidebar_plugins` | 主侧边栏的插件图标 | 编程套装 |
| `toolbox` | 包详情的 **界面** 里打开页面 | 工作流 |
| `app_bar` | 显示应用顶栏操作的页面，右边的按钮 | 可以把例子的第一个入口改到这里试试 |
| `chat_attachments` | 输入框的 **＋** | 语音/视频通话、记忆附件 |
| `chat_sidebar_tabs` | 聊天列表上方，和「工作区」并列的标签 | 角色卡 |
| `chat_input_menu` | 点输入框的三根滑杆，菜单里的内嵌内容 | 当前角色卡 |
| `chat_input_menu_sections` | 三根滑杆 → **插件**，开关下面的内容 | 记忆 |
| `chat_message_after` | 聊天消息下面 | 文件变更 |
| `workspace` | 侧面工作区里的插件页签 | 变更、子代理会话 |
| `workspace_file` | 在工作区点开指定类型的文件 | Office 文档 |
| `workspace_home` | 工作区首页里的内容 | 代码变更审查 |

只执行动作时，可在主侧栏传 `action: openBingFromSidebar`。传导出的函数本身，加括号会在注册时执行。

从表中 `chat_attachments` 起的 8 项要求 `route`。从 `chat_sidebar_tabs` 起的 7 项要求先注册本包的 `compose_dsl` 页面，路由格式为 `toolpkg:包id:ui:页面id`。

### 工作区示例

在 `registerToolPkg` 中把已实现的 `reportScreen` 注册为独立标签页。

```ts
const route = "toolpkg:com.example.image_check:ui:report";
const title = { zh: "检查配图", en: "Check images" };
ToolPkg.registerUiRoute({
  id: "report", route, title, runtime: "compose_dsl", screen: reportScreen,
});
ToolPkg.registerNavigationEntry({
  id: "report_tab", route, title, surface: "workspace",
});
```

用 `await ctx.navigate(route, { file: "02-interface.md" })` 打开。需要同时打开多个标签时，用不同的 `workspaceTabId` 区分。

文件查看器用 `workspace_file`，附加 `params: { extensions: ["md"], maxBytes: 1048576 }`。扩展名小写、不带点。页面从 `ctx.useState("input", {})` 读取传入的路径等参数。

## 其他注册方式

| 你要加什么 | 用哪个函数 | 去拆哪个包 |
| --- | --- | --- |
| 就给插件加个设置页 | `ToolPkg.registerToolboxUiModule`，自动生成一个页面和一个 `toolbox` 入口 | AI 主动消息 |
| 在「插件」里放开关 | `ToolPkg.registerInputMenuTogglePlugin`，回调里提供开关、处理切换 | 计划模式、目标模式 |
| 在输入框上方放一块内容 | `ToolPkg.registerChatComposerSlot`，这里写 `slot: "above_input"` | 目标模式、子代理 |
| 长按消息多出一项 | `ToolPkg.registerChatMessageMenuItem`，用 `senders` 限定哪类消息显示 | 消息翻译，`["user", "ai"]` |
| 在消息里渲染指定标签 | `ToolPkg.registerXmlRenderPlugin` | HTML 卡片的 `html`、OpenUI 的 `openui` |
| 聊天里能敲的斜杠命令 | `ToolPkg.registerCoreCommand` | 目标模式的 `/goal`、计划模式的 `/plan` |
| 模型供应商 | `ToolPkg.registerAiProvider` | DeepSeek 账号登录，见 `plugins/packages/external/deepseek_account` |
| 桌面小组件 | `ToolPkg.registerDesktopWidget`，配合已经注册的页面 | 桌面小组件示例 |

## 入口没出现时

1. 检查压缩包根目录有没有 `manifest.json`，`main` 指向的 JS 是否已更新。
2. 在包管理重新加载目录，查看 **加载诊断**。检查 `surface` 拼写、路由注册顺序和页面文件是否存在。
3. 检查启用状态、依赖和显示条件。例如 `workspace_file` 需要打开对应扩展名的文件。

接口定义见 `plugins/types/v201/toolpkg.d.ts`。API 2.0.0 对应 `v200` 目录。

[上一篇　包管理](/#/v2/guide/beginner-tutorial/06-packages) · [下一篇　44 个插件的注册位置](/#/v2/guide/beginner-tutorial/08-entry-index)
