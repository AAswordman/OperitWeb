# The first JavaScript script package

This chapter begins to really put the previous foundation together.  
The goal is not to teach you the syntax again, but to let you see what a minimum runnable script package consists of.

## After studying this chapter, you should be able to do

- Understand the overall structure of a minimal JavaScript script package.
- know `METADATA`, tool function,`exports` What are the responsibilities of these three parts?
- Able to write a minimal package that can be discovered and called by the host.

## It is recommended to have

- Have read the previous three JavaScript chapters.
- know `async`、`try / catch`, the basic use of object return values.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `examples/README.md`
- `docs/SCRIPT_DEV_GUIDE.md`

## Let’s look at a minimal example first

```js
/*
METADATA
{
  "name": "hello_package",
  "description": {
    "zh": "一个最小的示例脚本包",
    "en": "A minimal demo script package"
  },
  "category": "Utility",
  "tools": [
    {
      "name": "hello_world",
      "description": {
        "zh": "向指定名字问好",
        "en": "Say hello to a given name"
      },
      "parameters": [
        {
          "name": "name",
          "description": {
            "zh": "名字",
            "en": "Name"
          },
          "type": "string",
          "required": true
        }
      ]
    }
  ]
}
*/

async function hello_world(params) {
  try {
    const name = params.name || "世界";
    await Tools.System.sleep(300);

    complete({
      success: true,
      message: `你好，${name}`,
    });
  } catch (error) {
    complete({
      success: false,
      message: `执行失败：${String(error.message || error)}`,
    });
  }
}

exports.hello_world = hello_world;
```

## Take the example apart and understand it

### Part one:`METADATA`

This is the entry point for the host to read "Who is this package, what tools are in it, and what parameters does each tool require?"  
You can think of it as an instruction manual for this script package.

### Part 2: Tool function ontology

Here's `hello_world` It is the real logic called by the host.

It does three things:

1. Receive parameters
2. Execute business logic
3. Pass `complete(...)` Return results

### Part Three:`exports`

```js
exports.hello_world = hello_world;
```

This step is equivalent to hanging the tool function on the public interface.  
If you miss it, the host usually cannot find your tool implementation.

## From the host's perspective, how is this package called?

You can think of the host's actions as the following link:

1. Analyze first `METADATA`
2. I know that this package declares a package called `hello_world` tools
3. When actually calling, go to `exports.hello_world`
4. Pass the parameter object in
5. Wait for the script to pass `complete(...)` Return results

This is why there is a dedicated chapter later on "METADATA, exports and complete".  
Because these three are not loosely put together, but a complete agreement.

## Back to the source code repository, why is it written like this?

`examples/quick_start.ts` Although it is a teaching example, it has already put the most critical real structure into it:

- The top of the file is `METADATA`
- In the middle are business functions and wrapper
- finally passed `exports` exposure tools

You can look at larger packages later, such as `examples/github/src/index.ts`, you will find that the package size has become larger, but the skeleton has not actually changed:

- There are still tool declarations
- There are still function implementations
- Still need to expose the function to the host

## The easiest pitfall in this chapter

### Pitfall 1: The executable function is written, but not written `METADATA`

In this way, the host doesn't know which tool to use it as.

### Pit 2:`METADATA` The tool name is written in, but there is no corresponding export.

It looks like "the tool is declared", but when it is actually called, the implementation cannot be found.

### Pitfall 3: Everything is crammed into one very long function

Minimal examples can do this first, but as soon as the logic becomes slightly more complex, wrappers and clearer structural layering should be considered.

## Self-examination in this chapter

- Do I know what are at least three parts of a minimal script package?
- Do I know that the host is looking first? `METADATA`, and then look for the exported function?
- Have I been able to write a minimal yet structurally complete `hello_world` Package?

## next chapter

It is recommended to continue reading "[METADATA, exports and complete](/#/guide/plugin/metadata-exports-complete)》。
