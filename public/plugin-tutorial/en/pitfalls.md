# Common pitfalls and positioning methods

This chapter is no longer just a scattered reminder, but a troubleshooting page that changes the most common problems into "Symptoms -\> Causes -\> Repairs -\> Prevention".  
When you start actually writing scripts, connecting types, and running ToolPkg, this page will usually be one of the pages you return to most frequently.

## After studying this chapter, you should be able to do

- When encountering common problems, first locate them based on symptoms rather than blindly guessing.
- Separately investigate the pitfalls related to the type system and the pitfalls related to the script structure.
- Decide which chapter, which type of document, and which example you should return to next based on the project stage.

## It is recommended to have

- Have read the previous chapters, especially the host type system,`tsconfig`, ToolPkg, and debugging.

## The actual document corresponding to this chapter

- `examples/types/index.d.ts`
- `examples/types/core.d.ts`
- `examples/types/tool-types.d.ts`
- `examples/types/results.d.ts`
- `examples/tsconfig.json`
- `examples/windows_control/manifest.json`

## Symptom 1: The function is written, but the host cannot find the tool

### Common causes

- Forgot `exports.xxx = xxx`
- `METADATA.tools[].name` Does not match the function name and export name
- The export structure in the final compiled product is different from what you think

### How to fix

- Check first `METADATA` tool name in
- Double check the real function name
- Finally check the export statement

### How to avoid doing it again next time

- In the entry stage, try to keep the tool name, function name, and export name exactly the same.
- Don’t play with complex aliases from the beginning

## Symptom 2:`Tools`、`complete(...)`、`exports` no prompt

### Common causes

- Missing triple slash quote
- `typeRoots` Not connected correctly
- There is no complete copy in the independent project `examples/types`

### How to fix

- Check if the script file is referenced `./types/index.d.ts`
- Check `tsconfig.json` of `typeRoots`
- Confirm the project `types/` really from `examples/types` Completely copied

### How to avoid doing it again next time

- Consider “whether the host type entrance is connected” as the first check item for new project initialization

## Symptom 3:`toolCall(...)` or some result fields don't have precise types

### Common causes

- Don't understand `toolCall` type link
- I checked the wrong file, thinking all the fields were in `tool-types.d.ts`
- A tool name does not match the mapping table

### How to fix

- Go first `core.d.ts` look `ToolReturnType<T>`
- Go again `tool-types.d.ts` See tool name mapping
- Go last `results.d.ts` Look at the specific structure

### How to avoid doing it again next time

- Develop a three-step search method of "Tool name -\> Mapping table -\> Result structure"

## Symptom 4: Treating host scripts as web scripts

### Common causes

- By default, this is the browser environment
- `lib` Configuration and type thinking are biased to the DOM side

### How to fix

- return to `index.d.ts` See global object declaration
- Reconfirm that the key object here is `Tools`、`complete`、`exports`
- Don't default to looking for `window`、`document`

### How to avoid doing it again next time

- Every time before writing a host API, ask yourself: Am I writing a host script or a web page?

## Symptom 5: ToolPkg is compiled successfully, but the installation or registration is unsuccessful.

### Common causes

- `manifest.main` The file pointed to does not exist
- `subpackages[].entry` Not matching the compilation output
- `main` The registered function in the script was written incorrectly or was not exported correctly.

### How to fix

- Compare first `manifest.json`
- Check again `tsconfig.outDir`
- back again `src/main.ts` and `toolpkg.d.ts`

### How to avoid doing it again next time

- When ToolPkg is modified, don’t just look at the source code, but also look at it at the same time `manifest`, output directory and debug installation log

## Symptom 6: ToolPkg’s hooks and UI modules are becoming increasingly blurry.

### Common causes

- Just looking at the sample code and copying it, no reply `toolpkg.d.ts`
- How to use Compose DSL only depends on impressions without looking at it `compose-dsl*.d.ts`

### How to fix

- return to `toolpkg.d.ts` See registered objects and hook constraints
- return to `compose-dsl.d.ts` and `compose-dsl.material3.generated.d.ts` Look at UI type

### How to avoid doing it again next time

- In the ToolPkg project, put `types` Directory as and `manifest` Equally important reference materials

## A more stable learning route

### Route 1: Start from scratch

1. "Development Environment and Warehouse Map"
2. JavaScript Chapter 5
3. "Introduction to TypeScript Types"
4. Host Type System Chapter 4
5. `tsconfig` and structural evolution
6. ToolPkg two chapters
7. Debugging and troubleshooting

### Route 2: Prototype first

1. "Development Environment and Warehouse Map"
2. "Variables, Objects and Arrays"
3. "Asynchronous, Error Handling and the Host Runtime"
4. "The First JavaScript Script Package"
5. "METADATA, exports and complete"
6. "Compiling, Running and Debugging"

### Route 3: The goal is ToolPkg

1. First get through the basics of JavaScript and TypeScript
2. Be sure to read Chapter 4 of the Host Type System
3. re-enter `tsconfig`, project structure, ToolPkg two chapters
4. Finally, go back to debugging and troubleshooting for repeated comparison.

## After reading this, what else can you go to see?

- 《[Sandbox package (Package)](/#/guide/tools-and-features/ai-tools/sandbox-package)》
- 《[Skill](/#/guide/tools-and-features/ai-tools/skill)》
- 《[MCP](/#/guide/tools-and-features/ai-tools/mcp)》

## Self-examination in this chapter

- Do I already know which type system-related questions I usually reply to first? `.d.ts`？
- Do I already know that script package issues and ToolPkg issues need to be troubleshooted separately?
- Do I already have a learning path that works for me instead of starting from scratch every time?

## next chapter

If this is your first time reading this completely, I suggest you go back to "[Overview](/#/guide/plugin)》, re-read the chapters you need most according to the table of contents.  
If you are working on a real project, it is recommended to combine this page with "[Compile, run and debug](/#/guide/plugin/build-and-debug)"Open and use together.
