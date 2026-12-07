# Getting Started with TypeScript Types

The goal of this chapter is not to teach TypeScript into a complete language, but to let you first know how to read and write the most common types in plug-ins.  
The core understanding you need to establish is: the value of TypeScript is not to "make the code more complex", but to write explicit rules that originally relied on memory to maintain conventions.

## After studying this chapter, you should be able to do

- Understand the most common types of writing in plug-ins.
- The basic types will be added to the parameter object and return value object.
- Understand optional fields,`Promise<T>`, Why is function return type important in plug-in development?

## It is recommended to have

- Have read the chapters related to JavaScript script package.
- Know that parameter objects and result objects are common in plugins.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `examples/github/src/index.ts`
- `examples/types/index.d.ts`

## Let’s look at a minimal example first

```ts
type ReadPreviewParams = {
  path: string;
  maxLength?: number;
};

type ReadPreviewResult = {
  path: string;
  preview: string;
  length: number;
};

async function readPreview(params: ReadPreviewParams): Promise<ReadPreviewResult> {
  const maxLength = params.maxLength ?? 80;

  return {
    path: params.path,
    preview: "demo content".slice(0, maxLength),
    length: maxLength,
  };
}
```

## Take the example apart and understand it

### Parameter object type

```ts
type ReadPreviewParams = {
  path: string;
  maxLength?: number;
};
```

The two most important points here are:

- `path: string`
  express `path` Must be a string.
- `maxLength?: number`
  Indicates that this field can be passed or not, but if it is passed, it must be a number.

This type of object is particularly common in plug-ins because tool parameters are naturally written as an object.

### Return value type

```ts
type ReadPreviewResult = {
  path: string;
  preview: string;
  length: number;
};
```

Giving the return value a separate type name has two direct benefits:

- Business logic becomes easier to maintain as it becomes larger
- The function signature will be very clear

### `Promise<T>` Is the return value of the asynchronous function

```ts
async function readPreview(...): Promise<ReadPreviewResult> { ... }
```

As long as the function is `async`, the return value is essentially a `Promise`。  
Here's `Promise<ReadPreviewResult>` means:

- This does not return the final result immediately
- Instead, you will get one asynchronously in the future `ReadPreviewResult`

### `??` Often appears together with optional fields

```ts
const maxLength = params.maxLength ?? 80;
```

This means:

- If passed `maxLength`, just use it
- If not passed, the default value will be used. `80`

This way of writing is very common in plug-ins because many parameters are not mandatory.

## What exactly does TypeScript help you solve in plug-in development?

The most direct value usually appears in these three types of scenarios:

- More and more parameters  
  Memory alone is no longer stable.
- The return structure is getting more and more complex  
  It's hard to remember what each field is called.
- Maintenance by multiple people  
  When the code is changed, it is easy to change a certain field name or type to the wrong one.

After writing these conventions into types, the editor will be much more reliable than "memorizing them purely in your head".

## Back to the source code repository, why is it written like this?

Go and see `examples/quick_start.ts` and `examples/github/src/index.ts`, you will find that none of them are simply "change JS to TS suffix":

- Parameters will have clear object shapes
- The return value will have a stable structure
- The return value of an asynchronous function is also clearly marked

And you'll soon realize that the type of business you write in your own hand is only the first layer.  
When actually dealing with the host, many key types actually come from:

- `examples/types/index.d.ts`
- `examples/types/results.d.ts`
- and each host module’s `.d.ts` File

The next set of chapters will be devoted to this matter.

## The easiest pitfall in this chapter

### Pitfall 1: Understand TypeScript as "each variable must have a type"

In fact, in many cases, as long as the parameters, return values, and key object shapes are written clearly, the benefits are already huge.

### Pitfall 2: Using types without thinking through the field structure first

This type just rewrites a confusing structure, and the maintenance experience will not be improved.

### Pitfall 3: Thinking that all types must be written by hand

When actually connecting to the host API, many key types are already there `examples/types` It’s defined here.

## Self-examination in this chapter

- can i read `path: string`、`maxLength?: number` This kind of writing?
- do i know `Promise<ReadPreviewResult>` What is being expressed?
- Have I realized that host related types should go back to `examples/types` Going to see it?

## next chapter

It is recommended to continue reading "[index.d.ts and core.d.ts](/#/guide/plugin/host-types-overview)》。
