# main, hooks and registration process

The previous chapter was about `manifest`, this chapter talks about where ToolPkg really starts to "connect to the host":`main`。  
If your biggest confusion now is "what hooks are there, when are they triggered, and how to write registered objects", this chapter is dedicated to solving this problem.

## After studying this chapter, you should be able to do

- know `main` What exactly is responsible for in ToolPkg?
- Know which hooks/plugins can be registered in the current type system.
- can be based on `toolpkg.d.ts` Write the smallest runnable registration code.
- To be able to distinguish which hooks currently have real cases in the sample warehouse, and which ones mainly rely on type definition first.

## It is recommended to have

- Have read "ToolPkg Basics and Manifest".
- Already know `manifest`、`main`、`subpackages` There are three levels of different responsibilities.

## The actual document corresponding to this chapter

- `examples/types/toolpkg.d.ts`
- `docs/TOOLPKG_FORMAT_GUIDE.md`
- `examples/windows_control/src/main.ts`
- `examples/linux_ssh/src/main.ts`
- `examples/deepsearching/src/plugin/deep-search-plugin.ts`

## Let’s look at a minimal example first

```ts
import toolboxUI from "./ui/demo/index.ui.js";

export function registerToolPkg() {
  ToolPkg.registerToolboxUiModule({
    id: "demo_panel",
    runtime: "compose_dsl",
    screen: toolboxUI,
    title: {
      zh: "演示面板",
      en: "Demo Panel",
    },
  });

  ToolPkg.registerAppLifecycleHook({
    id: "demo_app_create",
    event: "application_on_create",
    function: onApplicationCreate,
  });

  ToolPkg.registerMessageProcessingPlugin({
    id: "demo_message_plugin",
    function: onMessageProcessing,
  });

  ToolPkg.registerXmlRenderPlugin({
    id: "demo_xml_plan",
    tag: "plan",
    function: onXmlRender,
  });

  ToolPkg.registerInputMenuTogglePlugin({
    id: "demo_input_toggle",
    function: onInputMenuToggle,
  });

  return true;
}

export function onApplicationCreate(event: ToolPkg.AppLifecycleHookEvent) {
  console.log(event.eventName);
  return { ok: true };
}

export function onMessageProcessing(event: ToolPkg.MessageProcessingHookEvent) {
  const message = event.eventPayload.messageContent ?? "";
  if (!message.includes("/demo")) {
    return { matched: false };
  }
  return { matched: true, text: "命中了 demo 插件" };
}

export function onXmlRender(event: ToolPkg.XmlRenderHookEvent) {
  if (event.eventPayload.tagName !== "plan") {
    return { handled: false };
  }
  return { handled: true, text: "plan 已接管" };
}

export function onInputMenuToggle(event: ToolPkg.InputMenuToggleHookEvent) {
  if (event.eventPayload.action === "create") {
    return [
      {
        id: "demo_mode",
        title: "Demo Mode",
        description: "打开 demo 模式",
        isChecked: false,
      },
    ];
  }
  return [];
}
```

## Take the example apart and understand it

### `registerToolPkg()` Just do one thing: register

The main entrance of ToolPkg should not be written as a normal business entrance.  
Its core responsibility is to call a series of `ToolPkg.register...(...)` Put the extension point in.

you can put `main` The work here is first divided into two categories:

- Register UI module
- Register hook/plugin

### First, identify all the things that are currently available for registration.

The following table directly compares `examples/types/toolpkg.d.ts`。

| Category | Register function | Register object key fields | when triggered | Does the current repository have real examples? |
|---|---|---|---|---|
| Toolbox UI module | `registerToolboxUiModule` | `id`、`screen`、`runtime`、`title` | When opening the corresponding UI module | There are:`windows_control`、`linux_ssh` |
| Application life cycle hook | `registerAppLifecycleHook` | `id`、`event`、`function` | Application/Activity life cycle nodes | There are:`windows_control`、`linux_ssh`、`deepsearching` |
| Message processing plug-in | `registerMessageProcessingPlugin` | `id`、`function` | When a chat message enters the processing chain | There are:`deepsearching` |
| XML rendering plug-in | `registerXmlRenderPlugin` | `id`、`tag`、`function` | When the target XML tag is rendered | There are:`deepsearching` |
| Input menu switch plug-in | `registerInputMenuTogglePlugin` | `id`、`function` | When creating/toggle input menu switch | There are:`deepsearching` |
| Tool lifecycle hooks | `registerToolLifecycleHook` | `id`、`function` | Tool request, permission, execution, and end stages | Types are defined, examples are few |
| Prompt input hook | `registerPromptInputHook` | `id`、`function` | Before and after input enters processing | Types are defined, examples are few |
| Prompt history hook | `registerPromptHistoryHook` | `id`、`function` | Before and after preparing historical messages | Types are defined, examples are few |
| System Prompt assembly hook | `registerSystemPromptComposeHook` | `id`、`function` | Assembly system prompt stages | Types are defined, examples are few |
| Tool Prompt assembly hook | `registerToolPromptComposeHook` | `id`、`function` | Assembly tool prompt stages | Types are defined, examples are few |
| Prompt ending hook | `registerPromptFinalizeHook` | `id`、`function` | Before finally sending the model | Types are defined, examples are few |

The most important conclusion of this paragraph is:

- The ones that really "can be copied directly from the examples" are currently mainly in the first five categories.
- Although the types of the latter categories have been fully defined, there are not many public examples in the warehouse. When reading, you should use `toolpkg.d.ts` shall prevail.

### 1\. How to use AppLifecycleHook

This is the most common and easiest to get started with.

The registered object looks like this:

```ts
ToolPkg.registerAppLifecycleHook({
  id: "demo_app_create",
  event: "application_on_create",
  function: onApplicationCreate,
});
```

`event` Allowed values are `toolpkg.d.ts` It is clearly listed here:

- `application_on_create`
- `application_on_foreground`
- `application_on_background`
- `application_on_low_memory`
- `application_on_trim_memory`
- `application_on_terminate`
- `activity_on_create`
- `activity_on_start`
- `activity_on_resume`
- `activity_on_pause`
- `activity_on_stop`
- `activity_on_destroy`

The callback gets `ToolPkg.AppLifecycleHookEvent`, the most commonly used fields include:

- `event`
- `eventName`
- `eventPayload.extras`
- `toolPkgId`
- `hookId`

`windows_control/src/main.ts` and `linux_ssh/src/main.ts` They are all demonstrating this type of minimal registration writing method.

### 2\. How to use MessageProcessingPlugin

This category is not "life cycle", but "should your plug-in receive the chat message first when it enters the processing chain?"

Registration method:

```ts
ToolPkg.registerMessageProcessingPlugin({
  id: "deepsearching_message_plugin",
  function: onMessageProcessing,
});
```

`deepsearching` It is the most worth-seeing real-life example in the current warehouse.  
Its callback signature is:

```ts
export async function onMessageProcessing(
  event: ToolPkg.MessageProcessingHookEvent
): Promise<ToolPkg.MessageProcessingHookReturnValue> {
  const message = event.eventPayload.messageContent ?? "";
  if (!message) {
    return { matched: false };
  }
  return { matched: true, text: "命中后的输出" };
}
```

The most commonly seen payload fields in this type of callback are:

- `messageContent`
- `chatHistory`
- `workspacePath`
- `maxTokens`
- `tokenUsageThreshold`
- `probeOnly`
- `executionId`

Common ways to write return values:

- `false` / `{ matched: false }`
  Indicates no takeover.
- `string`
  The processed text is given directly.
- `{ matched: true, text: "..." }`
  Explicitly tell the host "I took over and gave the result text".

### 3\. How to use XmlRenderPlugin

This type is used in scenarios where "the model outputs some kind of XML tag and you want to take over the rendering yourself".

Registration method:

```ts
ToolPkg.registerXmlRenderPlugin({
  id: "deepsearching_xml_plan",
  tag: "plan",
  function: onXmlRender,
});
```

The most critical fields in the callback are these two fields:

- `event.eventPayload.xmlContent`
- `event.eventPayload.tagName`

Minimal writing:

```ts
export function onXmlRender(
  event: ToolPkg.XmlRenderHookEvent
): ToolPkg.XmlRenderHookReturn {
  if (event.eventPayload.tagName !== "plan") {
    return { handled: false };
  }
  return {
    handled: true,
    text: "这里是自定义渲染结果",
  };
}
```

If you want to return the Compose DSL, you can also return:

```ts
{
  handled: true,
  composeDsl: {
    screen,
    state: {},
  }
}
```

### 4\. How to use InputMenuTogglePlugin

This category solves the problem of "who defines the switch menu next to the input box and how to deal with it after switching".

Registration method:

```ts
ToolPkg.registerInputMenuTogglePlugin({
  id: "deepsearching_input_menu_toggle",
  function: onInputMenuToggle,
});
```

`event.eventPayload.action` Generally the most critical:

- `create`
  The host wants you to return a set of toggle definitions.
- `toggle`
  The user actually flipped a switch.

Minimal writing:

```ts
export function onInputMenuToggle(
  event: ToolPkg.InputMenuToggleHookEvent
): ToolPkg.InputMenuToggleDefinitionResult[] {
  if (event.eventPayload.action === "create") {
    return [
      {
        id: "demo_mode",
        title: "Demo Mode",
        description: "打开 demo 模式",
        isChecked: false,
      },
    ];
  }
  return [];
}
```

If you are dealing with switching behavior, you usually also look at:

- `event.eventPayload.toggleId`

### 5\. What exactly do Tool lifecycle / Prompt hooks do?

These categories are `toolpkg.d.ts` It has been defined relatively completely, but there are not many public examples in the warehouse.  
So you need to first know which section they want to block:

#### Tool lifecycle

Register function:

```ts
ToolPkg.registerToolLifecycleHook({
  id: "demo_tool_lifecycle",
  function: onToolLifecycle,
});
```

Such event names include:

- `tool_call_requested`
- `tool_permission_checked`
- `tool_execution_started`
- `tool_execution_result`
- `tool_execution_error`
- `tool_execution_finished`

The most commonly seen payload field in callbacks:

- `toolName`
- `parameters`
- `granted`
- `reason`
- `success`
- `errorMessage`
- `resultText`
- `resultJson`

This category is more suitable for:

- Observation tool call chain
- logging
- Do additional actions after tool success/failure

#### Prompt input and history

Register function:

- `registerPromptInputHook`
- `registerPromptHistoryHook`

Corresponding event name:

- Prompt input:
  `before_process`、`after_process`
- Prompt history:
  `before_prepare_history`、`after_prepare_history`

Suitable for:

- Rewrite original user input
- Cut, rearrange and supplement historical messages

#### System Prompt / Tool Prompt / Finalize

Register function:

- `registerSystemPromptComposeHook`
- `registerToolPromptComposeHook`
- `registerPromptFinalizeHook`

Corresponding event name:

- System Prompt：
  `before_compose_system_prompt`、`compose_system_prompt_sections`、`after_compose_system_prompt`
- Tool Prompt：
  `before_compose_tool_prompt`、`filter_tool_prompt_items`、`after_compose_tool_prompt`
- Finalize：
  `before_finalize_prompt`、`before_send_to_model`

Suitable for:

- Inject system prompt fragment
- Filter or enhance tool prompt content
- Make a final round of adjustments before actually sending the model out

The event objects of this entire set of hooks will basically bring `PromptHookEventPayload`, the most common fields in it are:

- `rawInput`
- `processedInput`
- `chatHistory`
- `preparedHistory`
- `systemPrompt`
- `toolPrompt`
- `availableTools`
- `metadata`

## Back to the source code repository, why is it written like this?

### `windows_control` / `linux_ssh`

These two examples are best for building first level understanding:

- `main.ts` It's really just registering the UI module and a lifecycle hook.
- They don't stack business logic into `main`, instead keeping the main entrance very thin.

### `deepsearching`

This example is best used to understand "to what extent a ToolPkg main entrance can be registered":

- `registerAppLifecycleHook`
- `registerMessageProcessingPlugin`
- `registerXmlRenderPlugin`
- `registerInputMenuTogglePlugin`

And this is not an empty registration, it is actually used:

- `messageContent`
- `probeOnly`
- `executionId`
- `xmlContent`
- `tagName`
- `action`
- `toggleId`

So if you just look at `windows_control`, you will think that ToolPkg’s hook is very simple; but `deepsearching` Take a look together and you'll see what a truly complex entrance looks like.

## Self-examination in this chapter

- do i know the current `toolpkg.d.ts` What major categories of hooks/plugins can be registered?
- Do I know which categories already have real examples in the repository, and which categories are currently mainly read through type files?
- do i know `MessageProcessing`、`XmlRender`、`InputMenuToggle` What are the most critical payload fields for each?

## next chapter

It is recommended to continue reading "[Compile, run and debug](/#/guide/plugin/build-and-debug)》。
