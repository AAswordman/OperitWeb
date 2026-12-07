# tsconfig basic template

This chapter only does one thing: convert the most commonly used single-file scripts into `tsconfig.json` The template is created.  
More complex scenarios, such as multi-file projects, ToolPkg, and how to troubleshoot when types do not take effect, will be discussed in the next chapter.

## After studying this chapter, you should be able to do

- Understand one of the most commonly used script packages `tsconfig.json`。
- know `target`、`module`、`lib`、`typeRoots` Why are these important?
- know `typeRoots` Why and `examples/types` There is a direct relationship.

## It is recommended to have

- Have read "Introduction to TypeScript Types".
- know `.d.ts` Is a type declaration file.

## The actual document corresponding to this chapter

- `examples/tsconfig.json`
- `examples/types/index.d.ts`
- `docs/SCRIPT_DEV_GUIDE.md`

## Let’s look at a minimal example first

The following configuration and `examples/tsconfig.json` The idea is the same:

```json
{
  "compilerOptions": {
    "target": "es2020",
    "module": "commonjs",
    "lib": ["es2020"],
    "strict": false,
    "moduleResolution": "node",
    "allowSyntheticDefaultImports": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "typeRoots": ["./types"]
  },
  "include": [
    "*.ts",
    "*.d.ts",
    "types/**/*.ts"
  ],
  "exclude": [
    "node_modules"
  ]
}
```

## Take the example apart and understand it

### `target: "es2020"`

This determines the JavaScript syntax target version of the output.  
Choose here `es2020`, in order to be consistent with the warehouse example and to facilitate the use of relatively modern syntax capabilities.

### `module: "commonjs"`

This is very critical in plugin scripts.  
Because the export method of the host script is inherently closer:

```js
exports.main = main;
```

That is `CommonJS` style instead of the common ESM loading method on the browser side.

### `lib: ["es2020"]`

This one may seem inconspicuous, but it is very important.  
Its function is to tell TypeScript to only use the ECMAScript standard library as a base by default.

The benefits of doing this are:

- DOM types will not be brought in by default
- You won’t be fooled into thinking that this is a natural web scripting environment.

### `typeRoots: ["./types"]`

This sum `examples/types` The most direct relationship.  
If you want to get type hints from the host environment in a standalone project, you usually need to:

1. put `examples/types` Copy it into your project `types/`
2. pass again `typeRoots` Plug it into the compiler

Otherwise even if you write:

```ts
/// <reference path="./types/index.d.ts" />
```

The overall type access may also be incomplete, or other files in the project may not be able to obtain corresponding statements.

### `include`

```json
"include": [
  "*.ts",
  "*.d.ts",
  "types/**/*.ts"
]
```

It determines which files go into compilation scope.  
If the file is not included in the compilation at all, many subsequent problems of "why there is no type" and "why there is no product" will not be solved.

## Back to the source code repository, why is it written like this?

`examples/tsconfig.json` The core design goals are very clear:

- Suitable for single file or small-scale script development
- Align host's `commonjs` style
- Do not introduce web page DOM types by default
- for `types/` Leave a clear entrance to the directory

This is why `SCRIPT_DEV_GUIDE.md` Here, the proposal writing method for independent projects will be repeatedly emphasized:

- Copy `examples/types/`
- put it into your own `types/`
- use `typeRoots` Get in

## The easiest pitfall in this chapter

### Pit 1: Put `module` Configure a mode that is inconsistent with the host export style

The result is often:

- Compilation can pass
- Export does not take effect at runtime

### Pitfall 2: Not realizing `typeRoots` Essentially telling the compiler "where is the host type directory?"

The result is that only the sample code is copied, but the host type is not actually integrated into the project.

### Pitfall 3: By default, this environment is regarded as a front-end environment with DOM

If you adapt the type system to the web script mentality from the beginning, you will always be confused later.

## Self-examination in this chapter

- Do I know why it is commonly used here `module: "commonjs"`？
- do i know `lib: ["es2020"]` Why is this more appropriate than the default DOM environment?
- do i know `typeRoots` and `examples/types` direct relationship between?

## next chapter

It is recommended to continue reading "[Scenario-based tsconfig and troubleshooting](/#/guide/plugin/tsconfig-scenarios)》。
