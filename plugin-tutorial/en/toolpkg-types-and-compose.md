# ToolPkg and Compose DSL types

This chapter no longer talks about the "registration process", but specifically answers another question:  
when you already know `main.ts` After what can be registered in the editor, what types of files are supported by the completion, event objects, and return value constraints in the editor?

## After studying this chapter, you should be able to do

- know `toolpkg.d.ts` Mainly defines which registered objects and hook events.
- know `compose-dsl.d.ts` and `compose-dsl.material3.generated.d.ts` Which layer type is being supplemented respectively.
- Know why completions such as UI modules, hook callbacks, and Compose DSL appear.

## It is recommended to have

- Have read "main, hooks and registration process".
- We already know that the most common ones in the main entrance of ToolPkg are UI module registration and various hook registrations.

## The actual document corresponding to this chapter

- `examples/types/toolpkg.d.ts`
- `examples/types/compose-dsl.d.ts`
- `examples/types/compose-dsl.material3.generated.d.ts`
- `examples/windows_control/src/main.ts`
- `examples/deepsearching/src/plugin/deep-search-plugin.ts`

## Let’s look at a minimal example first

```ts
/// <reference path="../types/index.d.ts" />

const screen: ComposeDslScreen = () => ({
  type: "Column",
  props: {
    padding: 16,
  },
  children: [
    {
      type: "Text",
      props: {
        text: "Hello ToolPkg",
      },
    },
  ],
});

export function registerToolPkg() {
  ToolPkg.registerToolboxUiModule({
    id: "demo_panel",
    runtime: "compose_dsl",
    screen,
    title: {
      zh: "演示面板",
      en: "Demo Panel",
    },
  });
}
```

## Take the example apart and understand it

### `toolpkg.d.ts` Responsible for the "registration contract"

The core function of this file is not to list a bunch of function names, but to clearly explain "what you can register and what each registration item looks like."

You can directly find these key interfaces inside:

| interface/type | Responsible for what |
|---|---|
| `ToolboxUiModuleRegistration` | UI module registration object |
| `AppLifecycleHookRegistration` | Application life cycle hook registration object |
| `MessageProcessingPluginRegistration` | Message processing plug-in registration object |
| `XmlRenderPluginRegistration` | XML rendering plug-in registration object |
| `InputMenuTogglePluginRegistration` | Input menu toggle plug-in registration object |
| `ToolLifecycleHookRegistration` | Tool life cycle hook registration object |
| `PromptInputHookRegistration` | Input processing hook registration object |
| `PromptHistoryHookRegistration` | History processing hook registration object |
| `SystemPromptComposeHookRegistration` | system prompt assembles hook registration object |
| `ToolPromptComposeHookRegistration` | tool prompt assembly hook registration object |
| `PromptFinalizeHookRegistration` | prompt final closing hook registration object |

That is, write `main.ts` If you are not sure "which fields should be passed to this registered object", the first thing you should look back on is here.

### `toolpkg.d.ts` The event object and return value are also defined

In addition to registering objects, this file also defines various event parameters and return values:

| event type | Key event object/return type |
|---|---|
| life cycle | `AppLifecycleHookEvent`、`AppLifecycleHookReturn` |
| Message processing | `MessageProcessingHookEvent`、`MessageProcessingHookReturnValue` |
| XML rendering | `XmlRenderHookEvent`、`XmlRenderHookReturn` |
| Input menu toggle | `InputMenuToggleHookEvent`、`InputMenuToggleHookReturn` |
| Tool life cycle | `ToolLifecycleHookEvent`、`ToolLifecycleHookReturn` |
| Prompt related | `PromptInputHookEvent`、`PromptHistoryHookEvent`、`PromptFinalizeHookEvent` Wait |

That's why you write in the IDE:

```ts
event.eventPayload.messageContent
```

Or:

```ts
event.eventPayload.tagName
```

There will be completions.  
It is not "brought out" by the example code; `toolpkg.d.ts` Define it first.

### `compose-dsl.d.ts` Responsible for the basic UI DSL

This file is responsible for the basic type system of Compose DSL, such as:

- `ComposeDslScreen`
- `ComposeNode`
- `ComposeColor`
- `ComposeCanvasCommand`

It tells the editor:

- `screen` What signature should it be?
- What structures does a node object have at least?
- How to constrain basic layout/text/drawing related nodes

So when you write:

```ts
const screen: ComposeDslScreen = () => ({ ... })
```

What really makes this line of code meaningful is that `compose-dsl.d.ts`。

### `compose-dsl.material3.generated.d.ts` Responsible for Material3 component completion

You can understand these two files as:

- `compose-dsl.d.ts`
  Responsible for the basic framework of DSL
- `compose-dsl.material3.generated.d.ts`
  Responsible for the detailed completion of Material3 components and their props

This also means:  
If your ToolPkg UI becomes more complex as you write it, you should not regard Compose DSL as "just putting together an object tree". Instead, you should go back to these two type files to see clearly how the component attributes are constrained.

### Why does the type file have to be followed when ToolPkg is complicated?

In ordinary script packages, what you look back on frequently is usually:

- `Tools`
- `complete(...)`
- `exports`

When it comes to ToolPkg, what you look back on frequently will become:

- `ToolPkg.register...(...)` This set of registered functions
- All kinds `HookEvent`
- All kinds `HookReturn`
- `ComposeDslScreen`
- Various Compose nodes and Material3 props

So if the ToolPkg document only talks about `manifest` and `main`, but don’t talk about `toolpkg.d.ts`, in the end it will definitely become "I know what function name to write, but I don't know how to write the parameters and return value."

## Back to the source code repository, why is it written like this?

### `windows_control`

This example is suitable for looking at:

- `ToolPkg.registerToolboxUiModule(...)`
- `ToolPkg.registerAppLifecycleHook(...)`

That is, it is a true template for the minimal ToolPkg main entry.

### `deepsearching`

This example is good for seeing how more complex types are actually used:

- `MessageProcessingHookEvent`
- `XmlRenderHookEvent`
- `InputMenuToggleHookEvent`

You will find that it is not "guessing the field name by hand", but fetching it according to the structure that has been defined in the type file:

- `eventPayload.messageContent`
- `eventPayload.xmlContent`
- `eventPayload.tagName`
- `eventPayload.action`
- `eventPayload.toggleId`

This is the true value of ToolPkg type files:  
It is not a side note, but the most stable comparison table when you read the main entry code.

## Self-examination in this chapter

- do i know `toolpkg.d.ts` Mainly responsible for registering the contract, rather than the UI DSL itself?
- do i know `compose-dsl.d.ts` and `compose-dsl.material3.generated.d.ts` Are they two different types of sources?
- Do I already know which copy should be returned when the hook parameter or Compose component completion is unclear? `.d.ts`？

## next chapter

It is recommended to continue reading "[Migrate from JavaScript to TypeScript](/#/guide/plugin/migrate-js-to-ts)》。
