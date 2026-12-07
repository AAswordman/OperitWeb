# Functions, Template Strings and Flow Control

What this chapter will solve is: You already know how to put variables, but how does a real tool function turn input into output?

## After studying this chapter, you should be able to do

- Understand that "a plug-in tool is essentially a function".
- Understand parameters, return values, template strings,`if`, the most common way to write loops in scripts.
- Able to write a minimal but clearly structured business function.

## It is recommended to have

- Have read "Variables, Objects and Arrays".
- No stranger to object field access.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `examples/github/src/index.ts`
- `docs/SCRIPT_DEV_GUIDE.md`

## Let’s look at a minimal example first

```js
function buildSummary(params) {
  const lines = params.lines || [];
  const max = params.max || 2;

  let result = "";

  for (let i = 0; i < lines.length && i < max; i += 1) {
    result += `第 ${i + 1} 行：${lines[i]}/n`;
  }

  if (!result) {
    return "没有可展示的内容";
  }

  return result.trim();
}
```

## Take the example apart and understand it

### Functions are the basic units of tools

The first thing to establish is:  
The host does not "directly execute any code in your entire script file", but calls the tools you define through exported functions.

```js
function buildSummary(params) {
  return "...";
}
```

In later chapters, such a function will further become:

- Yes `async`
- There is error handling
- finally passed `complete(...)` Return results

But its essence is still "a function that receives parameters, processes parameters, and returns results."

### The parameter is usually an object

```js
function buildSummary(params) {
  const lines = params.lines || [];
  const max = params.max || 2;
}
```

Why do plug-ins like to write parameters as objects?

- Field names are clearer
- Parameters can be expanded gradually
- and `METADATA.parameters` The description method is naturally consistent

### Template strings make result assembly easier

```js
result += `第 ${i + 1} 行：${lines[i]}/n`;
```

Template strings are great for:

- spell message text
- Pin log
- spell return summary

The way to write it is to add backticks `${...}`。

### `if` Used to make input branch judgments

```js
if (!result) {
  return "没有可展示的内容";
}
```

The most common branch judgments in plug-ins include:

- Parameter missing
- File does not exist
- Search results are empty
- Execution of a certain step failed

### Loops are often used to batch process results

```js
for (let i = 0; i < lines.length && i < max; i += 1) {
  result += `第 ${i + 1} 行：${lines[i]}/n`;
}
```

Common loop objects in plug-ins include:

- file list
- UI node list
- Search result list
- message array

## Back to the source code repository, why is it written like this?

Go and see `examples/github/src/index.ts` When you check it, you will find that no matter how big the package is, it still essentially has the same pattern:

- Every tool is a function
- Tools receive structured parameters
- Branch processing will be done internally in the business logic
- Finally, organize the results into objects or text and return them

However, when the project becomes larger, the functions will be split into different files, and the entry file is responsible for aggregation and export.  
So although this chapter is very basic, it is actually laying the foundation for the engineering chapters that follow.

## The easiest pitfall in this chapter

### Pitfall 1: You want to do everything in the function

If a function parses input, reads files, makes network requests, and splices all output, it will be difficult to maintain later.  
Even for the smallest plug-in, a clear process of "input -\> processing -\> output" should be formed first.

### Pit 2: String splicing depends entirely on `+`

Of course it works in simple scenarios, but once you have variables, line breaks, and multiple fields, the template string will be more readable.

### Pit 3: The parameter is not an object, but a string of loose positional parameters

This can quickly become difficult to maintain in plug-in development because the host side,`METADATA`, documentation pages are more suitable for describing named parameters.

## Self-examination in this chapter

- Do I understand why a tool is essentially a function?
- Do I know why plugin parameters are usually designed as objects?
- Am I already able to read template strings,`if` and the role of loops in utility functions?

## next chapter

It is recommended to continue reading "[Asynchronous, Error Handling, and Hosted Runtimes](/#/guide/plugin/javascript-async-runtime)》。
