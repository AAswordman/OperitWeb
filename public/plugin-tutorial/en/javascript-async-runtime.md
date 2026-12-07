# Asynchronous, Error Handling, and Hosted Runtimes

This chapter is one of the most important pages in the entire introductory phase of JavaScript.  
You have to start to truly understand: in `Operit / Assistance` When writing scripts, you are not writing web pages or ordinary Node.js programs, but writing host scripts.

## After studying this chapter, you should be able to do

- Understand why in the plug-in `async / await` It will be so high frequency.
- understand why `try / catch` It is a standard feature of almost every tool function.
- distinguish `Tools`、`complete(...)`、`exports` and in the browser `window`、`document` Not a set of things.

## It is recommended to have

- Have read "Functions, Template Strings and Flow Control".
- The concepts of "asynchronous function" and "waiting for results" are not excluded.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `examples/types/index.d.ts`
- `examples/types/core.d.ts`
- `examples/types/files.d.ts`
- `examples/types/system.d.ts`

## Let’s look at a minimal example first

```js
async function read_preview(params) {
  try {
    const path = params.path;
    const file = await Tools.Files.read(path);

    complete({
      success: true,
      path: file.path,
      preview: file.content.slice(0, 80),
    });
  } catch (error) {
    complete({
      success: false,
      message: `读取失败：${String(error.message || error)}`,
    });
  }
}
```

## Take the example apart and understand it

### why here `async`

because `Tools.Files.read(...)` What is returned is a `Promise`。  
you can `examples/types/files.d.ts` See this directly here:

```ts
function read(path: string): Promise<FileContentData>;
```

As long as a function needs to be written inside `await`, the outer layer is basically `async function`。

### why here `await`

`await` does not mean "stuck the program", but:

- Initiate an asynchronous action
- Wait for this action to be completed
- After getting the result, continue the execution.

Many host capabilities in the plug-in look like this, such as:

- `Tools.Files.read(...)`
- `Tools.Files.find(...)`
- `Tools.System.sleep(...)`
- Various network requests and UI operations

`examples/types/system.d.ts` You can also see:

```ts
function sleep(milliseconds: string | number): Promise<SleepResultData>;
```

### why here `try / catch`

Once the file does not exist, the parameters are incorrect, or the host call fails, the asynchronous function may throw an error.  
If you don't catch this error, the caller will only see "failed" but not necessarily know why.

```js
try {
  const file = await Tools.Files.read(path);
  ...
} catch (error) {
  complete({
    success: false,
    message: `读取失败：${String(error.message || error)}`,
  });
}
```

### `complete(...)` is the result export

in `examples/types/core.d.ts` Here, you can see:

```ts
export declare function complete<T>(result: T): void;
```

That is to say,`complete(...)` It is the official exit for the host script to return results.  
Regardless of success or failure, you should give a clear, structured result object.

## Why is this runtime not a web script environment?

`examples/types/index.d.ts` of `declare global` I have told you that the most important global objects in this environment are:

- `Tools`
- `complete`
- `sendIntermediateResult`
- `getEnv`
- `getLang`
- `exports`

instead of:

- `window`
- `document`
- DOM event system

So you need to establish a very stable judgment standard:

- This is the host script environment
- Not a browser page script environment
- It is not a front-end programming environment with DOM as the core.

## Back to the source code repository, why is it written like this?

in `examples/quick_start.ts` Here, the tutorial examples will emphasize:

- unified wrapper
- asynchronous function
- `complete(...)`
- `exports`

This is not the author's personal habit, but because the calling method of the host determines the most stable structure.

Likewise,`index.d.ts` inner handle `Tools.Files`、`Tools.System`、`complete`、`exports` They are all declared globally available, which also tells you:  
This runtime has helped you connect the host API to the script layer. All you have to do is call and organize the returned results correctly.

## The easiest pitfall in this chapter

### Pitfall 1: Used `await`, but forgot to write the outer function as `async`

This is one of the most classic grammatical errors.

### Pitfall 2: Thinking that you can operate it directly in the script `window` / `document`

This usually means that you are treating the host script as a web script.

### Pit 3: Something went wrong `console.log`, but did not pass `complete(...)` Return failure result

In this way, it is difficult for the calling side to stably judge whether the execution was successful, failed, or not ended at all.

## Self-examination in this chapter

- do i already know `Tools.Files.read(...)` and `Tools.System.sleep(...)` Are they all asynchronous?
- do i know `complete(...)` Defined on type `core.d.ts`？
- Have I made it clear that this environment is not a browser scripting environment?

## next chapter

It is recommended to continue reading "[The first JavaScript script package](/#/guide/plugin/javascript-package)》。
