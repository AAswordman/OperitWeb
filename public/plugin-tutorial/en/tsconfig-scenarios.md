# Scenario-based tsconfig and troubleshooting

The previous chapter talked about the most basic templates, and this chapter deals specifically with more real problems:  
How to match different project forms?`Tools` What should I do if there is no prompt?`dist` What should I do if the path is wrong? Why does the compilation pass but the runtime export does not take effect?

## After studying this chapter, you should be able to do

- Choose the more appropriate one according to the project form `tsconfig.json`。
- Know the most critical differences between single-file scripts, multi-file TS packages, and ToolPkg.
- When you encounter an invalid host type, incorrect output path, or incorrect module system, you know what to check first.

## It is recommended to have

- Have read "tsconfig basic template".
- Already understood `typeRoots` and `examples/types` relationship.

## The actual document corresponding to this chapter

- `examples/tsconfig.json`
- `examples/github/tsconfig.json`
- `examples/windows_control/tsconfig.json`
- `examples/windows_control/manifest.json`

## Let’s look at a scene table first

| scene | Recommended reference | key configuration points |
|---|---|---|
| Single file script package | `examples/tsconfig.json` | `module: "commonjs"`、`lib: ["es2020"]`、`typeRoots: ["./types"]` |
| Multi-file TypeScript package | `examples/github/tsconfig.json` | `outDir: "./dist"`、`include` Cover `src` and share type |
| ToolPkg project | `examples/windows_control/tsconfig.json` | `outDir` with `manifest.main` / `subpackage.entry` Be consistent |

## Separate and understand the 3 scenarios

### Scenario 1: Single-file script package

The goals of such projects are usually:

- First write a script file
- compiled in place into `.js`
- Give it directly to `tools/execute_js.bat` Debugging

So the key points of configuration are:

- `commonjs`
- `es2020`
- Correct access `types/`

At this time, you are usually not in a hurry to create a complex directory structure, and you may not necessarily need it immediately. `outDir`。

### Scenario 2: Multi-file TypeScript package

Once dismantling begins:

- `src/`
- Multiple business documents
- Entry aggregation file

You should seriously consider:

```json
"outDir": "./dist"
```

and:

```json
"include": [
  "./**/*.ts",
  "./**/*.d.ts",
  "../types/**/*.d.ts"
]
```

`examples/github/tsconfig.json` It is a typical reference for this kind of engineering configuration.

### Scenario 3: ToolPkg project

With ToolPkg, you no longer just "let TS compile and pass", but also ensure that the compilation results are aligned with the package structure.  
For example `examples/windows_control/manifest.json` What is written is:

- `main: "dist/main.js"`
- `subpackages[].entry: "dist/packages/windows_control.js"`

Then yours `tsconfig.json` There must be one that coordinates with this path. `outDir`。  
Otherwise `manifest` The file pointed to may not exist at all.

## Deducing configuration issues from symptoms

### Symptom 1:`Tools` no type hints

Priority checks:

- Are triple slash references connected? `index.d.ts`
- `typeRoots` Did you point to the correct one? `types/`
- Are only parts copied in the independent project? `.d.ts`, rather than the entire set `examples/types`

### Symptom 2: The return value has no exact type

Priority checks:

- Is it really connected? `index.d.ts`
- Whether to go `toolCall(...)` The mapping link is still `Tools.xxx` The direct namespace method of
- The corresponding type file and `results.d.ts` Has it been included in the compilation scope of the project?

### Symptom 3: The compiled product path is not in the expected directory

Priority checks:

- `outDir`
- `include`
- Your actual source code location and `tsconfig` Is the writing consistent?

### Symptom 4: Compilation passes, but export does not take effect at runtime

Priority checks:

- `module` Is it still `commonjs`
- Is your final generated file still exposed as expected by the host? `exports.xxx = xxx`
- ToolPkg `manifest.main` and `subpackages.entry` Is it pointing to the correct compilation output?

## Back to the source code repository, why is it written like this?

If you look at the three real configurations, you will find that they are not "just copy the same template", but evolve with the project shape:

- `examples/tsconfig.json`
  Prioritize single file or small-scale script development.
- `examples/github/tsconfig.json`
  Start thinking about multi-file organization and `dist` Output directory.
- `examples/windows_control/tsconfig.json`
  Already tied to the final package structure of ToolPkg.

This shows `tsconfig.json` The essence of it is not "write once and never move", but a part of the project structure.

## The easiest pitfall in this chapter

### Pit 1: Copy the single-file script configuration directly to the ToolPkg project

This usually results in `dist` products and `manifest` Points to the disconnect.

### Pitfall 2: Thinking `typeRoots` It only affects the editor and does not affect the overall type access of the project.

In fact, it directly determines how the compiler discovers host declarations.

### Pit 3: Only look at the compilation pass, not the final product path

For ToolPkg, passing the compilation is only the first step, what is really important is `manifest` Can the correct output file be found?

## Self-examination in this chapter

- Do I know which scenario my project falls into?
- Do I know why I have to look at both in the ToolPkg scenario? `tsconfig` and `manifest.json`？
- do i know `Tools` What configuration items should be checked first when not prompted?

## next chapter

It is recommended to continue reading "[Project structure and directory evolution](/#/guide/plugin/project-structure)》。
