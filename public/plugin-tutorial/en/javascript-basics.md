# Variables, Objects and Arrays

This chapter only does one thing: explain clearly the most commonly used data organization methods when writing plug-ins.  
This is not a complete JavaScript textbook, but rather "how you most commonly use these syntaxes in script packages."

## After studying this chapter, you should be able to do

- Understand the three most common data forms: parameter objects, result objects, and array lists.
- Know when to prioritize `const`, when to switch to `let`。
- Know what roles strings, numbers, objects, and arrays often play in plug-in development.

## It is recommended to have

- Know what the variables are.
- The use of objects and arrays to organize data is not excluded.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `docs/SCRIPT_DEV_GUIDE.md`
- `examples/types/results.d.ts`

## Let’s look at a minimal example first

```js
const packageName = "demo_reader";
let retryCount = 0;

const params = {
  path: "/sdcard/Download/demo.txt",
  trim: true,
};

const previewLines = ["第一行", "第二行", "第三行"];

const result = {
  success: true,
  packageName,
  retryCount,
  previewLines,
};
```

## Take the example apart and understand it

### string

like `packageName`, file paths, prompt words, error messages, most of these are strings.

```js
const packageName = "demo_reader";
const path = "/sdcard/Download/demo.txt";
```

In plugins, strings are often used for:

- Package name and tool name
- file path
- user input
- return message

### numbers

Numbers are commonly found in:

- Number of retries
- Delay in milliseconds
- Line number
- Paging parameters

```js
let retryCount = 0;
retryCount += 1;
```

### object

Objects are usually the most important data form when writing plug-ins because:

- Parameters are often objects
- The return result is often an object
- Configuration items are often objects

```js
const params = {
  path: "/sdcard/Download/demo.txt",
  trim: true,
};
```

You can think of an object as a "collection of named fields".  
The two most common objects in plug-ins are:

- `params`
- `result`

### array

Arrays are suitable for storing data of the same type and organized in order.

```js
const previewLines = ["第一行", "第二行", "第三行"];
```

Arrays are commonly used in plug-in development:

- Tool list
- Search results
- file list
- multiple messages

## `const` and `let` How to choose

The most stable rule of thumb is:

- Use first by default `const`
- Only this binding really needs to be reassigned later, and then used `let`

```js
const toolName = "hello_world";
let attempts = 0;

attempts += 1;
```

This has two benefits:

- The code is more stable and it is easier for others to determine which values will not change.
- When a problem occurs, it is easier to locate "who changed this variable?"

## Back to the source code repository, why is it written like this?

in `examples/quick_start.ts` Here, you will keep seeing this writing:

- Parameters are included in the object first
- Process the result and return the object
- Some fields are strings and some are arrays or booleans

This is not an accident, but rather because both the host environment and the AI calls are better suited to handling structured data.  
`examples/types/results.d.ts` You can also see this in: Many return value structures are objects, such as:

- `FileContentData`
- `DirectoryListingData`
- `HttpResponseData`
- `UIPageResultData`

In other words, if you learn to use objects and arrays to organize data in your own script, it will be much more natural when you connect to the host API later.

## The easiest pitfall in this chapter

### Pitfall 1: Use all variables `let`

This won't cause an immediate error, but it will make the code harder to read and harder to track state changes.

### Pitfall 2: Splitting the parameters into too many scattered variables

When tool parameters increase, scattered variables quickly get out of hand; objects are easier to transfer, verify, and extend.

### Pit 3: The return value is only a string

If you want to attach more information later, such as `path`、`count`、`items`, you will find that the structure is difficult to expand.  
In many scenarios, returning an object is more appropriate than just returning a string.

## Self-examination in this chapter

- Do I know why parameter objects and result objects are so common?
- Do I know what type of data arrays are usually used to store in plug-ins?
- Have I developed the habit of “use first by default”? `const`"Habit?"

## next chapter

It is recommended to continue reading "[Functions, Template Strings and Flow Control](/#/guide/plugin/javascript-functions-flow)》。
