# Migrate from JavaScript to TypeScript

This chapter does not talk about abstract principles, but about the most common real needs:  
You already have a JavaScript script package that can run, and now you want to steadily migrate it to TypeScript. What order should you do it in?

## After studying this chapter, you should be able to do

- Know what the first, second, and third steps are when migrating an existing JS script to TS.
- Know why you need to connect first when migrating `index.d.ts`, then add the parameter/return value type.
- Know how to gradually transform host API calls into typed writing.

## It is recommended to have

- Have read the previous chapters of "ToolPkg and Compose DSL Types".
- There is already a minimal JavaScript script package mental model.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `examples/types/index.d.ts`
- `examples/types/results.d.ts`
- `examples/github/src/index.ts`

## Let’s look at a minimal example first

### JavaScript version

```js
async function read_preview(params) {
  const file = await Tools.Files.read(params.path);

  complete({
    success: true,
    preview: file.content.slice(0, params.maxLength || 80),
  });
}

exports.read_preview = read_preview;
```

### TypeScript version

```ts
/// <reference path="./types/index.d.ts" />

type ReadPreviewParams = {
  path: string;
  maxLength?: number;
};

type ReadPreviewResult = {
  preview: string;
};

async function read_preview(params: ReadPreviewParams): Promise<void> {
  try {
    const file = await Tools.Files.read(params.path);
    const result: ReadPreviewResult = {
      preview: file.content.slice(0, params.maxLength ?? 80),
    };

    complete({
      success: true,
      data: result,
    });
  } catch (error) {
    complete({
      success: false,
      message: String(error?.message || error),
    });
  }
}

exports.read_preview = read_preview;
```

## Take the example apart and understand it

### The first step: first connect the host type entrance

The most stable first step is usually not to drastically change the function first, but to add:

```ts
/// <reference path="./types/index.d.ts" />
```

This way you can get it immediately:

- `Tools`
- `complete(...)`
- `exports`
- Host result structure and various namespace type hints

If you omit this step, it will be easy to supplement the type later to only the business object defined by yourself, and the host API will still be vague.

### Step 2: First name the parameter object and return result

The first thing to benefit when migrating is usually not every local variable, but:

- parameter object
- Return structure

```ts
type ReadPreviewParams = {
  path: string;
  maxLength?: number;
};

type ReadPreviewResult = {
  preview: string;
};
```

After this step is completed, the function boundaries will be much clearer immediately.

### Step 3: Change the host API call to typed writing

For example:

```ts
const file = await Tools.Files.read(params.path);
```

As long as `index.d.ts` Already connected, TypeScript can start from `files.d.ts` It is deduced:

- `file` Yes `FileContentData`
- `file.content`、`file.path`、`file.size` These fields can be completed directly

This is much more stable than "run it first and guess the structure later".

### Step 4: Finally process the wrapper, split files, and engineer

Many people want to do these things at the same time as soon as they migrate:

- Change to TS
- on wrapper
- Split the directory
- Change tsconfig
- Change ToolPkg

It's easy to get problems tangled up in this way.  
A more stable order is usually:

1. First migrate single file JS to single file TS
2. Make up again `tsconfig`
3. Then consider dismantling the catalog and engineering

## Back to the source code repository, why is it written like this?

you see `examples/quick_start.ts` When you do this, you will find that it is not as simple as "moving the JS code as it is", but rather making these improvements:

- Parameter and result structures are clearer
- Error handling is more unified
- wrapper is more stable
- Hosting capabilities enable better editor prompts

And `examples/github/src/index.ts` This further proves one thing:  
Once the project scale becomes larger, the value of TypeScript is not "fancy syntax", but "more stable boundaries and easier maintenance by multiple people".

## The easiest pitfall in this chapter

### Pitfall 1: Only change the suffix, not the host type entry

Although the file becomes `.ts` , but the most important host completion and verification are not really connected.

### Pitfall 2: Pursue "all variables are strongly typed" from the beginning

A more cost-effective approach at the entry stage is to first stabilize the function boundaries and key result structures.

### Pitfall 3: Doing too many structural changes at the same time during migration

In this way, once an error occurs, it is difficult to know whether the problem is caused by the TS itself, the host type, the directory structure, or the compilation configuration.

## Self-examination in this chapter

- Did I know that the first step in migrating to TS is usually to plug in `index.d.ts`？
- Do I know that it is more cost-effective to type the parameters and return values first than to type the local variables first?
- do i know `Tools.Files.read(...)` The result type should return `files.d.ts` / `results.d.ts` To confirm?

## next chapter

It is recommended to continue reading "[tsconfig basic template](/#/guide/plugin/tsconfig)》。
