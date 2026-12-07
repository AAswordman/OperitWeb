# Host module type

The first two chapters talk about the entrance and the total link. This chapter starts to look at the host API by module.  
What do you write most often in your scripts? `Tools.Files`、`Tools.System`、`Tools.Net`、`Tools.UI`, essentially all come from `examples/types` different declaration files.

## After studying this chapter, you should be able to do

- know `Tools.xxx` Which copy does each namespace roughly correspond to? `.d.ts`。
- Know the most typical methods and return value types of commonly used host modules.
- When encountering an unfamiliar API, know which type of document to check first.

## It is recommended to have

- Have already seen "tool-types and results".
- Already know `index.d.ts` Will hang multiple modules globally `Tools` on the object.

## The actual document corresponding to this chapter

- `examples/types/index.d.ts`
- `examples/types/files.d.ts`
- `examples/types/system.d.ts`
- `examples/types/network.d.ts`
- `examples/types/ui.d.ts`
- `examples/types/chat.d.ts`
- `examples/types/workflow.d.ts`
- `examples/types/tasker.d.ts`
- `examples/types/memory.d.ts`

## Let’s look at a minimal example first

```ts
/// <reference path="./types/index.d.ts" />

async function inspectWorkspace(path: string) {
  const files = await Tools.Files.list(path, "linux");
  const device = await Tools.System.getDeviceInfo();

  return {
    count: files.entries.length,
    env: files.env,
    brand: device.brand,
  };
}
```

## Take the example apart and understand it

### `Tools` How are they connected in the entry file?

you are `examples/types/index.d.ts` can be seen in `Tools` The object is roughly put together like this:

- `Tools.Files`
- `Tools.Net`
- `Tools.System`
- `Tools.UI`
- `Tools.Tasker`
- `Tools.Workflow`
- `Tools.Chat`
- `Tools.Memory`

This means that later you only need to see `Tools.SomeNamespace`, the first reaction should be:

> go find `examples/types/<对应模块>.d.ts`

## A quick overview of commonly used host modules

| type file | namespace | Common methods | Common return types |
|---|---|---|---|
| `files.d.ts` | `Tools.Files` | `list`、`read`、`apply` | `DirectoryListingData`、`FileContentData`、`FileApplyResultData` |
| `system.d.ts` | `Tools.System` | `sleep`、`getDeviceInfo`、`terminal.exec` | `SleepResultData`、`DeviceInfoResultData`、`TerminalCommandResultData` |
| `network.d.ts` | `Tools.Net` | `httpGet`、`http`、`visit` | `HttpResponseData`、`VisitWebResultData` |
| `ui.d.ts` | `Tools.UI` | `getPageInfo`、`clickElement`、`runSubAgent` | `UIPageResultData`、`UIActionResultData`、`AutomationExecutionResultData` |
| `chat.d.ts` | `Tools.Chat` | `listAll`、`sendMessage`、`getMessages` | `ChatListResultData`、`MessageSendResultData`、`ChatMessagesResultData` |
| `workflow.d.ts` | `Tools.Workflow` | `getAll`、`create`、`patch`、`trigger` | `WorkflowListResultData`、`WorkflowDetailResultData`、`StringResultData` |
| `tasker.d.ts` | `Tools.Tasker` | `triggerEvent` | `Promise<string>` |
| `memory.d.ts` | `Tools.Memory` | `query`、`getByTitle`、`link`、`queryLinks` | `Promise<string>`、`MemoryLinkResultData`、`MemoryLinkQueryResultData` |

## Expand each module a little more

### `files.d.ts` -> `Tools.Files`

This is one of the most commonly used modules in script development.  
You can directly `files.d.ts` See here:

- `list(path, environment?)`
- `read(path)`
- `readPart(path, startLine, endLine, environment?)`
- `find(path, pattern, options?, environment?)`
- `grep(...)`
- `apply(path, type, old, newContent, environment?)`

This is why when you write a file processing script, you can often get something like `FileContentData`、`DirectoryListingData` Such a strongly typed result.

### `system.d.ts` -> `Tools.System`

This is an important entrance for interacting with devices, systems, and terminals.  
Common methods include:

- `sleep(...)`
- `getDeviceInfo()`
- `toast(...)`
- `startApp(...)`
- `terminal.exec(...)`
- `terminal.hiddenExec(...)`
- `terminal.screen(...)`

In other words, system waiting, device information, application management, and terminal control can all be returned to `system.d.ts` Check.

### `network.d.ts` -> `Tools.Net`

If your tool involves HTTP or web access, here are the core types of sources.  
Common methods include:

- `httpGet(...)`
- `httpPost(...)`
- `http(...)`
- `visit(...)`
- `startWeb(...)`
- `webSnapshot(...)`

This shows `Tools.Net` Not just a simple request library, it also covers capabilities related to web page access and persistent web sessions.

### `ui.d.ts` -> `Tools.UI`

What is defined here are UI automation and page information related capabilities.  
Common methods include:

- `getPageInfo()`
- `clickElement(...)`
- `setText(...)`
- `swipe(...)`
- `runSubAgent(...)`

In addition, this file also defines globally available `UINode` Wrapper class used to traverse and process the UI node tree more conveniently.

### `chat.d.ts` -> `Tools.Chat`

If your script manipulates the chat context, this is the authoritative entry point.  
Common methods include:

- `listAll()`
- `createNew(...)`
- `switchTo(...)`
- `sendMessage(...)`
- `sendMessageAdvanced(...)`
- `getMessages(...)`

This type of capability is especially suitable for tools such as session management, auxiliary sending, and context checking.

### `workflow.d.ts` -> `Tools.Workflow`

Not only are there result types, there's a whole set of `Runtime` Method:

- `getAll()`
- `create(...)`
- `get(...)`
- `update(...)`
- `patch(...)`
- `delete(...)`
- `trigger(...)`

If you are going to use scripts to manage workflow, after this chapter you should develop the "check first" `workflow.d.ts` the habit of writing again.

### `tasker.d.ts` -> `Tools.Tasker`

This document focuses on Tasker integration.  
The most critical method is:

- `triggerEvent(params)`

it allows you to carry `task_type` and optional parameters to trigger external Tasker events.

### `memory.d.ts` -> `Tools.Memory`

What is defined here are memory-related capabilities. Commonly used methods include:

- `query(...)`
- `getByTitle(...)`
- `create(...)`
- `update(...)`
- `link(...)`
- `queryLinks(...)`

This type of interface is very suitable for memory query, structured relationship establishment, and knowledge writing back.

## Back to the source code repository, why is it written like this?

Split the module into multiple parts `.d.ts` There are two very direct benefits:

1. You don't have to search through all the APIs in one huge file.
2. Module boundaries will in turn help you build a mental model of the host's capabilities.

For example:

- Go to file operation `files.d.ts`
- Go to the system and terminal `system.d.ts`
- Go to ToolPkg for related information `toolpkg.d.ts`

This will make it much faster when you read more complex examples later.

## The easiest pitfall in this chapter

### Pitfall 1: Just remember `Tools`, but I don’t know which type of file each namespace returns.

The result is that it can only search globally every time, which is very inefficient.

### Pitfall 2: When you see the returned result field, just look for it in the sample code

A more stable approach is usually to go back directly to the corresponding module and `results.d.ts`。

### Pit 3: Put `toolCall(...)` and `Tools.xxx` Treat it as exactly the same entrance

They lead to similar result structures, but the type inference links are different.

## Self-examination in this chapter

- do i know `Tools.Files`、`Tools.System`、`Tools.UI` Which one does each correspond to? `.d.ts`？
- Can I name at least one real method for each commonly used module?
- Did I know that when encountering an unfamiliar API, I should check the module type file first instead of just guessing?

## next chapter

It is recommended to continue reading "[ToolPkg and Compose DSL types](/#/guide/plugin/toolpkg-types-and-compose)》。
