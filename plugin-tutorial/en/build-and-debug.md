# Compile, run and debug

This chapter only focuses on one thing: how to actually start running after writing.  
And we must look at four things separately:

- compile
- run
- Installation and debugging
- read log

The commands in this chapter are intended for developers who have Operit source code repository and ADB locally. In-app AI collaborative development should follow `SandboxPackage_DEV` of local `SKILL.md`, do not regard the main repository commands in this chapter as the default process for ordinary plug-in authors.

## After studying this chapter, you should be able to do

- Distinguish between the debugging paths of ordinary script packages and ToolPkg.
- know `npx tsc`、`tools/execute_js.bat`、`tools/debug_toolpkg.bat` When to use each.
- Know which log tags to look at first when something goes wrong.

## It is recommended to have

- Have read two chapters of ToolPkg.
- Already know the structural differences between ordinary script packages and ToolPkg.

## The actual document corresponding to this chapter

- `tools/execute_js.bat`
- `tools/debug_toolpkg.bat`
- `tools/debug_toolpkg.py`
- `docs/SCRIPT_DEV_GUIDE.md`
- `docs/TOOLPKG_FORMAT_GUIDE.md`

## Let’s look at the two most common processes first.

### Common script package

```bash
cd examples
npx tsc

cd ..
tools/execute_js.bat examples/my_first_script.js hello_world "{/"name/":/"世界/"}"
```

### ToolPkg

```bash
cd <repo-root>
tools/debug_toolpkg.bat examples/windows_control
```

## Take apart the process and understand it

### 1\. Compile

The first step in a TypeScript project is usually compilation.  
Whether it is an ordinary script package or ToolPkg, as long as the source code is `.ts`, you usually need to:

```bash
npx tsc
```

If you want to specify a certain project configuration, you can also:

```bash
npx tsc -p examples/github/tsconfig.json
```

### 2\. Run the common script package

`tools/execute_js.bat` It is an executor for ordinary script packages.  
Things it does include:

- check adb
- Detect connected devices
- Push the script to the device temporary directory
- Let the host execute the specified function through broadcast
- Wait for a short period of time before crawling `ScriptExecutionReceiver` / `JsEngine` Related logs

So it fits this scenario:

- You have one in your hand `.js`
- do you know which exported function to execute
- You want to quickly verify that the function itself is normal

### 3\. Install and debug ToolPkg

ToolPkg should not be adjusted according to the idea of ​​"directly executing an exported function".  
`tools/debug_toolpkg.bat` The essence is to call `debug_toolpkg.py`, and the latter does:

- parse `manifest`
- Verification `toolpkg_id` and `main`
- Put the entire package directory or `.toolpkg` Make temporary archive
- Push to device package directory
- Trigger ToolPkg debug installation broadcast
- crawl `ToolPkg` / `PackageManager` Related logs

This is why ToolPkg's debugging idea is closer to "reinstalling the debugging package" rather than "executing a single function".

## When to use which tool

| scene | Recommended tools | Description |
|---|---|---|
| Single file/common script package function verification | `tools/execute_js.bat` | Directly specify `.js` File and export functions |
| ToolPkg package installation, registration and debugging | `tools/debug_toolpkg.bat` | Know how to package, push, install, and capture logs |
| I just want to confirm whether TS has been edited first | `npx tsc` | Check the compilation level problems first |

## How to read logs

### Common script packages often read

- `ScriptExecutionReceiver:*`
- `JsEngine:*`

### ToolPkg often viewed

- `ToolPkg:*`
- `PackageManager:*`
- `ToolPkgDebugInstallReceiver:*`

This is why the log labels captured by the two batch scripts are different.  
Because they face problems at different stages.

## A more stable workflow

### Common script package

1. write `.ts`
2. `npx tsc`
3. `tools/execute_js.bat ...`
4. read log
5. Return to the type file and modify it together with the source code

### ToolPkg

1. change `src/`、`manifest.json` or related resources
2. `npx tsc`
3. `tools/debug_toolpkg.bat ...`
4. look `ToolPkg` / `PackageManager` Log
5. Check `manifest`, registered function, compilation output path

## Back to the source code repository, why is it written like this?

The design of this tool chain is very consistent:

- Ordinary script packages focus on "executing a certain function"
- ToolPkg focuses on "installing the entire plug-in package and checking the registration process"

In other words, the debugging method is determined by the package shape, and it is not just a matter of choosing a command.

## The easiest pitfall in this chapter

### Pitfall 1: ToolPkg has not been installed on the device, so I want to run it directly like a normal script.

This will keep you going down the wrong debugging path.

### Pit 2: Only check whether the compilation is successful, not the installation/registration logs

For ToolPkg, compilation is only the first half of the process.

### Pitfall 3: Just look at the error text in the log and don’t go back to check it `manifest`, types and derived structures

Many problems appear to be runtime errors, but are actually caused by inconsistent configuration or package structure.

## Self-examination in this chapter

- Do I know why normal scripts and ToolPkg take different debugging paths?
- do i know `execute_js.bat` and `debug_toolpkg.bat` What did each of them do roughly?
- Do I know which set of log tags to look at first when I encounter a problem?

## next chapter

It is recommended to continue reading "[Common pitfalls and positioning methods](/#/guide/plugin/pitfalls)》。
