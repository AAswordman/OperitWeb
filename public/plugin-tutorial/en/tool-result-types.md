# tool-types and results

This chapter is dedicated to explaining something that is easily overlooked, but is actually very critical:  
why do you write `toolCall("list_files", ...)` When, the editor can know that the returned result contains `entries`、`path`、`env` these fields?

## After studying this chapter, you should be able to do

- understand `toolCall(...)` Why the return type of can be inferred from the tool name.
- know `core.d.ts`、`tool-types.d.ts`、`results.d.ts` How they work together.
- Distinguish between "tool name mapping" and "result structure definition" are two different levels of responsibility.

## It is recommended to have

- Have read "index.d.ts and core.d.ts".
- Know the basic meaning of generics and type aliases in TypeScript.

## The actual document corresponding to this chapter

- `examples/types/core.d.ts`
- `examples/types/tool-types.d.ts`
- `examples/types/results.d.ts`

## Let’s look at a minimal example first

```ts
/// <reference path="./types/index.d.ts" />

async function inspectDir() {
  const result = await toolCall("list_files", {
    path: "/sdcard/Download",
  });

  return {
    env: result.env,
    count: result.entries.length,
    firstName: result.entries[0]?.name,
  };
}
```

## Take the example apart and understand it

### Step one:`toolCall(...)` defined in `core.d.ts`

you are `examples/types/core.d.ts` Here you can see:

```ts
export declare function toolCall<T extends string>(
  toolName: T,
  toolParams?: ToolParams
): Promise<ToolReturnType<T>>;
```

That is to say,`toolCall(...)` The return value is not directly hard-coded into `any`, but handed over to `ToolReturnType<T>` to infer.

### Step two:`ToolReturnType<T>` Check the tool name mapping table

You can also see in the same file:

```ts
export type ToolReturnType<T extends string> =
  T extends keyof import('./tool-types').ToolResultMap
    ? import('./tool-types').ToolResultMap[T]
    : any;
```

The core meaning of this sentence is:

- If the tool name can be in `ToolResultMap` found in
- Returns the exact result type corresponding to the tool name.
- Return only when not found `any`

### Step three:`tool-types.d.ts` Responsible for "Tool name -\> Result type"

`examples/types/tool-types.d.ts` The mapping table is stored in it, for example:

- `'list_files': DirectoryListingData`
- `'read_file': FileContentData`
- `'http_request': HttpResponseData`
- `'get_page_info': UIPageResultData`
- `'create_workflow': WorkflowDetailResultData`

In other words, this layer only answers one question:

> Which result type should a tool name correspond to?

It is not responsible for defining what those results look like internally.

### Step 4:`results.d.ts` Responsible for "what does the result type look like inside"

The real structural details are in `examples/types/results.d.ts`, for example:

- `DirectoryListingData`
- `FileContentData`
- `HttpResponseData`
- `UIActionResultData`
- `WorkflowDetailResultData`

take `DirectoryListingData` For example, it will tell you:

- Yes `env`
- Yes `path`
- Yes `entries`
- `entries` What is the structure of each item in

So the complete link is actually:

`toolCall(...)`  
-> `ToolReturnType<T>`  
-> `ToolResultMap[T]`  
-> `results.d.ts` The specific structure of

## `toolCall(...)` and `Tools.Files.list(...)` What is the relationship

Don’t mix these two routes:

- `toolCall("list_files", ...)`
  The generic link of "tool name mapping" is taken.
- `Tools.Files.list(...)`
  Take the corresponding host module `.d.ts` direct method declaration.

But they often converge to the same batch of result structures in the end, such as file lists, file contents, HTTP responses, UI page information, etc.  
That is to say:

- `tool-types.d.ts` Responsible for "inference by tool name"
- Each module `.d.ts` Responsible for "inference by namespace method"
- `results.d.ts` Responsible for uniformly describing the result data itself

## Back to the source code repository, why is it written like this?

The benefits of this splitting method are very practical:

- When adding a new tool name, you only need to fill in the mapping table. `toolCall(...)` The types are strung together
- The resulting structure is centered on `results.d.ts`, not scattered in each call point
- No matter you are from `toolCall(...)` Come in or from `Tools.xxx` Come in, and eventually fall back to a consistent understanding of the result structure.

This is why when you see an unfamiliar tool in the future, you can check it in this order:

1. Go first `tool-types.d.ts` See tool name mapping
2. Go again `results.d.ts` See the specific return structure

## The easiest pitfall in this chapter

### Pitfall 1: Thinking `tool-types.d.ts` All field details defined

In fact, it is just a mapping table, not a field specification.

### Pitfall 2: Thinking that the return value structure can only be guessed from the running results

In this set of host types, many times you can read it first `results.d.ts` Write code again.

### Pit 3: When the tool name does not match the mapping, it is mistakenly thought that the host does not have type support

Sometimes it's just that the calling path doesn't go to the mapping table, or you checked the wrong file level.

## Self-examination in this chapter

- do i know `toolCall(...)` Where does the type inference link start?
- do i know `tool-types.d.ts` and `results.d.ts` What are the different responsibilities?
- Do I already know how to check the return structure based on the tool name?

## next chapter

It is recommended to continue reading "[Host module type](/#/guide/plugin/runtime-module-types)》。
