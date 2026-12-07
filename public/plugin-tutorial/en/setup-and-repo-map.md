# Development environment and warehouse map

The problem this chapter solves is simple: you are now facing not just a sample file, but an entire plug-in development repository.  
If you don't understand the warehouse structure and material responsibilities clearly first, it's easy to be stuck in a state of "knowing how to copy but not judging" when reading the code later.

This chapter describes the layout of materials in the Operit source code repository, which is suitable for source code contributors and plug-in authors using desktop development environments. In-app AI collaborative development does not need to clone this repository first: it should be updated first `SandboxPackage_DEV`, and in `/sdcard/Download/Operit/dev_package/` Create a plug-in project.

## After studying this chapter, you should be able to do

- Knowing which directories are currently in the source code repository is part of the main thread of the tutorial.
- distinguish `docs`、`examples`、`tools`、`examples/types` What are they responsible for?
- know why `examples/types` Not collateral, but the host API contract directory.

## It is recommended to have

- Can look at basic directory trees and TypeScript files.
- know `JavaScript` / `TypeScript` files and `.d.ts` Declaration files are not the same thing.

## The actual document corresponding to this chapter

- `docs/SCRIPT_DEV_GUIDE.md`
- `docs/TOOLPKG_FORMAT_GUIDE.md`
- `examples/quick_start.ts`
- `examples/github/src/index.ts`
- `examples/windows_control/manifest.json`
- `examples/types/index.d.ts`
- `tools/execute_js.bat`
- `tools/debug_toolpkg.bat`

## Let’s first look at a minimal directory diagram

```text
<repo-root>
├── docs/
│   ├── SCRIPT_DEV_GUIDE.md
│   └── TOOLPKG_FORMAT_GUIDE.md
├── examples/
│   ├── quick_start.ts
│   ├── tsconfig.json
│   ├── github/
│   ├── windows_control/
│   └── types/
│       ├── index.d.ts
│       ├── core.d.ts
│       ├── tool-types.d.ts
│       ├── results.d.ts
│       ├── files.d.ts
│       ├── system.d.ts
│       └── ...
└── tools/
    ├── execute_js.bat
    └── debug_toolpkg.bat
```

## Take this catalog diagram apart and understand it

### `docs/` It's a rule description

This is not a "dispensable text version attachment", but the most stable basis for you to judge the development boundaries.

- `SCRIPT_DEV_GUIDE.md`
  Responsible for explaining the development method, compilation method, operation method and basic structure of the script package.
- `TOOLPKG_FORMAT_GUIDE.md`
  Responsible for explaining the package structure of ToolPkg,`manifest`, main entrance, registration process.

If you only look at the sample code, many conventions can only be guessed; and the documentation will tell you the original design intent of these conventions.

### `examples/` is usage example

This is the easiest part for you to "understand" because it directly shows how the file should be written.

- `quick_start.ts`
  It is suitable for getting started at first glance, and you can see what a complete teaching script package looks like.
- `github/src/index.ts`
  It is suitable for looking in the direction of engineering, where you can see the aggregation of multiple file entries and a more realistic package size.
- `windows_control`
  Suitable for viewing when entering ToolPkg, you can see `manifest.json`、`src/main.ts`、`dist/`、`resources/` relationship between.

### `tools/` It is the running and debugging entrance in the source code warehouse.

After writing the code, you finally have to run it. These scripts rely on the native ADB and source code repository environment and are not part of the in-app Skill development process.

- `tools/execute_js.bat`
  For ordinary script packages, used to directly execute a certain `.js` An exported function in the file.
- `tools/debug_toolpkg.bat`
  For ToolPkg, it is used to take the path of "install/reinstall/debug package".

### `examples/types/` Is the host API contract directory

This area is most easily underestimated, but it is actually one of the main points of the entire tutorial.

You can write these things directly in the script:

```ts
/// <reference path="./types/index.d.ts" />

await Tools.System.sleep(300);
complete({ success: true });
exports.main = main;
```

why `Tools`、`complete`、`exports` Can it be recognized by the editor?  
why can you be there `ToolPkg.registerAppLifecycleHook(...)` See event name completion?  
why `toolCall("list_files")` Can the return structure be inferred?

None of the answers `quick_start.ts` itself, but in `examples/types/` inside.

## Back to the source code repository, why is it written like this?

This warehouse deliberately separates "writing" and "contract":

- `examples/*.ts`
  Responsible for telling you "how to write something"
- `examples/types/*.d.ts`
  Responsible for telling the editor and yourself "how the host allows you to write"

This has two practical benefits:

1. You can copy it directly in your own independent project `types/` Directory, retaining type hints for host capabilities.
2. You don't need to work back from the implementation code to infer the API shape, read `.d.ts` You can know the parameters and return value first.

in `SCRIPT_DEV_GUIDE.md` This point is also clearly emphasized here: independent projects often require `examples/types/` Copy it into your own project `types/` directory and pass `tsconfig.json` of `typeRoots` access.

## The easiest pitfall in this chapter

### Pit 1: Put `examples/types` as optional material

The result is usually:

- The code can be written, but there are no type hints
- see `Tools` Can only rely on guessing
- When encountering a return value structure, I don’t know where to check it.

### Pitfall 2: Just watch `docs`, don’t watch `examples`

In this way, you will know the concept, but not how it is usually implemented in real projects.

### Pitfall 3: Just watch `examples`, don’t watch `docs`

In this way, you will know "how to write a certain example", but you will not know which parts are general rules and which are just the writing choices of the example author.

## Self-examination in this chapter

- do i know `docs` and `examples` What are the different responsibilities?
- do i know `tools/execute_js.bat` and `tools/debug_toolpkg.bat` Oriented to different objects?
- have i realized `examples/types` Is it the host contract directory rather than the accompanying example?

## next chapter

It is recommended to continue reading "[Variables, Objects and Arrays](/#/guide/plugin/javascript-basics)》。
