# index.d.ts and core.d.ts

This chapter begins to enter the most critical thread of the entire tutorial: the host type system.  
If you already know how to write a little TypeScript but don’t know yet `Tools`、`complete(...)`、`exports`、`sendIntermediateResult(...)` Why can it appear directly in the script? This chapter is the answer.

## After studying this chapter, you should be able to do

- Understand why triple slash references usually point first to `examples/types/index.d.ts`。
- know `index.d.ts` and `core.d.ts` Division of labor within the overall host type system.
- understand `declare global` The actual function here, rather than treating it as an abstract grammatical noun.

## It is recommended to have

- Have read "Introduction to TypeScript Types".
- know `.d.ts` It's "declaration" not "implementation".

## The actual document corresponding to this chapter

- `examples/types/index.d.ts`
- `examples/types/core.d.ts`
- `examples/types/toolpkg.d.ts`
- `examples/types/compose-dsl.d.ts`

## Let’s look at a minimal example first

```ts
/// <reference path="./types/index.d.ts" />

async function main() {
  await Tools.System.sleep(200);

  sendIntermediateResult({
    stage: "sleep-finished",
  });

  complete({
    success: true,
    lang: getLang(),
  });
}

exports.main = main;
```

## Take the example apart and understand it

### Why quote first `index.d.ts`

because `examples/types/index.d.ts` Not an ordinary single file declaration, but an entire host type entry.  
It does three categories of things:

1. Re-export the core module  
   For example `core`、`results`、`tool-types`、`toolpkg`、`compose-dsl`。
2. Connect multiple runtime namespaces to global objects  
   For example `Tools.Files`、`Tools.System`、`Tools.UI`、`Tools.Workflow`。
3. Pass `declare global` Expose the host’s global capabilities  
   For example `complete(...)`、`sendIntermediateResult(...)`、`getEnv(...)`、`exports`、`Android`、`ToolPkg` Related types etc.

This is also why in most scripts, you don't write a lot at the beginning `import`, but followed by a three-slash quote first.

### `declare global` what does it mean here

In this set of host types,`declare global` The actual meaning of is not the abstract "declare a global extension", but rather:

- Tell TypeScript that these names already exist when the script is run
- you don't need yourself `import`
- Editors should provide completion and inspection for these global objects

So you can just write:

- `Tools.System.sleep(...)`
- `complete(...)`
- `sendIntermediateResult(...)`
- `getEnv(...)`
- `getLang()`
- `exports.main = main`

Instead of importing them from an npm package first.

### `core.d.ts` Which layer is responsible for

`examples/types/core.d.ts` It is the underlying core declaration file.  
It mainly defines these contents:

- `ToolParams`
- `ToolConfig`
- `BaseResult`
- `ToolReturnType<T>`
- `toolCall(...)`
- `complete(...)`
- `NativeInterface`
- `exports`
- `_`
- `dataUtils`

In other words, if the entire host type system is compared to a building:

- `index.d.ts` More like the main entrance and general assembly floor
- `core.d.ts` More like the lowest public basic interface

### Except `Tools` and `complete`, what else is exposed here?

Many people only notice the first time `Tools`, in fact `index.d.ts` There are many more global objects exposed than this, such as:

- `sendIntermediateResult(...)`
- `getState()`
- `getLang()`
- `getCallerName()`
- `getChatId()`
- `OPERIT_DOWNLOAD_DIR`
- `Android`
- `Intent`
- `UINode`

This means that when you create more complex scripts later, the most stable way to determine "whether this capability is provided by the host built-in" is not to guess, but to go back to `index.d.ts` and `core.d.ts`。

## Why are ToolPkg and Compose DSL mentioned here?

because `index.d.ts` Not just for ordinary script packages.  
It also unified these types of entrances:

- `toolpkg.d.ts`
- `compose-dsl.d.ts`
- `compose-dsl.material3.generated.d.ts`

So when you write ToolPkg, hook, or Compose DSL UI later, you still enter the type system along the same entry line instead of creating a new set of rules.

## Back to the source code repository, why is it written like this?

This kind of organization has obvious engineering benefits:

- The person writing the script does not need to know all the internal implementation files first
- Just quote first `index.d.ts`, you can get the complete host context
- When you really want to dig deeper, drill all the way down to `core.d.ts`、`tool-types.d.ts`、`results.d.ts`、`files.d.ts` These more specific modules

This is actually the same idea as the "public entrance + module segmentation" common in large front-end or SDK projects, except that the object here is not the browser API, but `Operit / Assistance` Host script API.

## The easiest pitfall in this chapter

### Pitfall 1: Triple-slash quotes are only treated as "some kind of fixed opening"

If you don't understand what it is connected to, you will always feel confused when you see completion, generics, and return structures later.

### Pitfall 2: Only use `Tools`, but don’t know `complete(...)`、`exports` Type source

The result is usually that the code can be copied, but it cannot be explained why it is written this way.

### Pit 3: Thinking `declare global` It’s “turn everything into magic”

It's not magic, it just declares the names that already exist in the host runtime in a way that TypeScript can understand.

## Self-examination in this chapter

- Do I know why host scripts usually quote first `index.d.ts`？
- do i know `core.d.ts` Is it responsible for the underlying public statement, rather than a specific business module?
- do i know `complete(...)`、`sendIntermediateResult(...)`、`exports` Can you go back to the type entry to check?

## next chapter

It is recommended to continue reading "[tool-types and results](/#/guide/plugin/tool-result-types)》。
