# Project structure and directory evolution

The understanding to be established in this chapter is very important:  
The directory structure does not become more complex and advanced, but should gradually evolve as needs escalate.  
You don't need to build a ToolPkg project from the beginning, but you do need to know when to upgrade the structure.

## After studying this chapter, you should be able to do

- There are three directory structures: manifest file script, multi-file TS project, and ToolPkg project.
- know `src/`、`dist/`、`types/`、`resources/`、`packages/` What purpose each serves.
- I know that in independent projects,`types/` How should it be reconciled `examples/types` docking.

## It is recommended to have

- Already seen `tsconfig` Two chapters.
- We already know that ToolPkg is not of the same order of magnitude as ordinary script packages.

## The actual document corresponding to this chapter

- `examples/quick_start.ts`
- `examples/github/src/index.ts`
- `examples/github/tsconfig.json`
- `examples/windows_control`
- `examples/linux_ssh`

## Let’s look at 3 directory structures first

### 1\. Single file script package

```text
my-script-project/
├── types/
├── hello_tool.ts
├── tsconfig.json
└── package.json
```

### 2\. Multi-file TypeScript project

```text
my-ts-package/
├── src/
│   ├── index.ts
│   ├── tools/
│   └── utils/
├── dist/
├── types/
├── tsconfig.json
└── package.json
```

### 3\. ToolPkg project

```text
my-toolpkg/
├── manifest.json
├── src/
│   ├── main.ts
│   ├── packages/
│   └── ui/
├── dist/
├── resources/
├── types/
└── tsconfig.json
```

## Take these structures apart and understand them

### When is a single file script package suitable?

Suitable for you who just want to solve a very specific problem now, such as:

- First write a file reading tool
- First write a network request tool
- First verify whether a certain host API can run through

The most important thing at this time is:

- The host type can be accessed
- Compilation can be successful
- Simple debugging path

### When is multi-file TypeScript project appropriate?

When you start to see these signals, it means that the single file can no longer hold up:

- More than one tool
- Common logic begins to be reused
- Need to be dismantled separately `utils`
- `index.ts` Want to export aggregation

At this time:

- `src/` Responsible for releasing source code
- `dist/` Responsible for releasing compiled products
- `types/` Responsible for placing host declarations

`examples/github/src/index.ts` It is very suitable as a reference for this structure.

### When is the ToolPkg project suitable?

When you start to need these capabilities, it is not recommended to continue to use ordinary script packages:

- `manifest.json`
- Multiple subpackages
- resources
- UI module
- hook/plugin registration

At this time `src/main.ts` It is no longer just an ordinary entry file, but the registration center of the entire ToolPkg.

## `types/` How should directories be placed in independent projects?

This must be made clear.  
If you are developing in your own independent script project, the most common approach is:

1. put `examples/types` Copy the entire thing to your own project
2. named `types/`
3. use `tsconfig.json` of `typeRoots` Get in
4. Referenced by triple slash in script file `./types/index.d.ts`

In other words, in independent projects `types/` Often it is not invented by yourself from scratch, but the mirror entry of the host type directory.

## Back to the source code repository, why is it written like this?

Take a look at two real ToolPkg examples:

- `examples/windows_control`
- `examples/linux_ssh`

They all exhibit the same type of structural signals:

- Yes `manifest.json`
- Yes `src/`
- Yes `dist/`
- Yes `resources/`

This shows that the directory structure of ToolPkg is no longer for "easy to write", but to satisfy both:

- Compile output
- Package structure
- Resource assembly
- Main entrance registration

## The easiest pitfall in this chapter

### Pitfall 1: Build the project according to the ToolPkg structure from the beginning

This makes the learning curve very steep if you haven't run through the minimal script yet.

### Pitfall 2: It is clear that the project has been multi-documented, but it still refuses to introduce it `src/` / `dist/`

This will only make the compilation products, export entries, and debugging paths more and more confusing.

### Pitfall 3: Forgot to include the host in an independent project `types/` Come in

The structure looks complete, but the most critical host contract is not connected, and the development experience will be very poor.

## Self-examination in this chapter

- Do I know which structure is right for my current project?
- do i know `types/` Where do they usually come from in independent projects?
- Do I know when to upgrade from single file to multiple files to ToolPkg?

## next chapter

It is recommended to continue reading "[ToolPkg basics and manifest](/#/guide/plugin/toolpkg-basics)》。
