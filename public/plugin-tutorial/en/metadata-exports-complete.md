# METADATA, exports and complete

If the previous chapter was about "putting the package together", this chapter is about the communication protocol between the package and the host.  
What you really want to figure out is not a certain line of syntax, but how these three things work together:

- `METADATA`
- `exports`
- `complete(...)`

## After studying this chapter, you should be able to do

- Know how the host is based on `METADATA` Know your tools.
- Know why function names, tool names, and export names must be aligned.
- know `complete(...)` How should the success/failure results be organized.

## It is recommended to have

- Have already seen "The First JavaScript Script Package".
- It is already known that utility functions are not automatically exposed to the host.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `docs/SCRIPT_DEV_GUIDE.md`
- `examples/types/core.d.ts`
- `examples/types/index.d.ts`

## Let’s look at a minimal example first

```js
/*
METADATA
{
  "name": "demo_reader",
  "category": "Utility",
  "tools": [
    {
      "name": "read_preview",
      "description": {
        "zh": "读取文件预览",
        "en": "Read file preview"
      },
      "parameters": [
        {
          "name": "path",
          "description": {
            "zh": "文件路径",
            "en": "File path"
          },
          "type": "string",
          "required": true
        }
      ]
    }
  ]
}
*/

async function read_preview(params) {
  try {
    complete({
      success: true,
      path: params.path,
    });
  } catch (error) {
    complete({
      success: false,
      message: String(error.message || error),
    });
  }
}

exports.read_preview = read_preview;
```

## Declaring supported platforms in Operit 2

Add `"supported_platforms": ["android", "web"]` to the root of `METADATA`. Replace the example with the platforms tested for this release. Valid IDs are `android`, `ios`, `ohos` (OpenHarmony), `windows`, `macos`, `linux` and `web`. Omit the field if support is unknown. The API version and platform list are independent.

Use `Tools.Files` for VFS operations and `Tools.Net` for network requests. Keep the terminal for build and packaging tasks. Document any external commands, permissions and platform limits required at runtime.

Clients that support this field preselect the declared platforms when you choose the plugin. Select **All platforms** to check all seven IDs. Clearing any platform also clears that selection. Confirm support before publishing. Edits apply only to this market version. An empty selection leaves support unspecified. The recommendation boost grows with the platform coverage of the latest approved release.

## Take the example apart and understand it

### `METADATA` describing what

`METADATA` Mainly answer these questions:

- What is this bag called?
- what category does it belong to
- what tools does it expose
- What parameters does each tool have?

The most critical layer is `tools` Array, because what the host really wants to call is the tool declared here.

### Why names must be aligned

You must at least ensure that these three points are consistent:

1. `METADATA.tools[].name`
2. real function name
3. `exports.xxx = xxx`

That is to say:

```js
// 1. METADATA 里写 read_preview
// 2. 函数名叫 read_preview
async function read_preview(params) { ... }

// 3. 导出名也叫 read_preview
exports.read_preview = read_preview;
```

As long as there is one inconsistency, this situation can easily occur:

- The package looks like it loaded successfully
- There seems to be this name in the tool list too
- But the implementation cannot be found when actually calling

### `complete(...)` What role does it play in the contract?

`examples/types/core.d.ts` It is directly defined here:

```ts
export declare function complete<T>(result: T): void;
```

This means that the final result of the host script is not determined by `return` directly to the host, but via `complete(...)` Official return.

The most stable return structure usually contains at least:

- `success`
- of success `data`、`message`, or key result field
- of failure `message`

For example:

```js
complete({
  success: true,
  data: { preview: "..." },
});
```

or:

```js
complete({
  success: false,
  message: "文件不存在",
});
```

## `exports` and `complete` Why can it be used directly

because `examples/types/index.d.ts` Pass `declare global` All objects that can be used directly in the host environment are exposed.  
This is why the common first line in TypeScript scripts is:

```ts
/// <reference path="./types/index.d.ts" />
```

As soon as this quote comes in, the editor knows:

- `complete(...)` exist
- `exports` exist
- `Tools` exist

## Back to the source code repository, why is it written like this?

Go and see `SCRIPT_DEV_GUIDE.md` and `quick_start.ts`, you will find that they have been emphasizing "standard structure".  
This is not for the sake of formal unity, but because the host needs to rely on a unified structure to do three things:

1. Read tool declaration
2. Find the executable entry
3. Receive execution results

Therefore, these three are not details that can be replaced at will, but the core of the entire script protocol.

## The easiest pitfall in this chapter

### Pit 1: Put `complete(...)` Treat as optional

Many times it seems that the function has `return` , but the host will not automatically get the result.

### Pit 2:`METADATA` Description and real implementation are out of sync

There seems to be no problem at the document level, but various "incompatible" failures occur at the operational level.

### Pit 3: The tool function name and the export name use different aliases

It can be done, but it is not recommended in the entry-level stage as it will increase the cost of troubleshooting.

## Self-examination in this chapter

- do i know `METADATA`, function names and export names must be aligned?
- do i know `complete(...)` statement from `core.d.ts`？
- Do I know why triple slash quotes usually come first? `index.d.ts`？

## next chapter

It is recommended to continue reading "[Getting Started with TypeScript Types](/#/guide/plugin/typescript-basics)》。
