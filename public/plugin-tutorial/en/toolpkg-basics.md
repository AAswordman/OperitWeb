# ToolPkg basics and manifest

This chapter first breaks down the three things that are most easily confused about ToolPkg:

1. When is it still just a script package, and when should it really be upgraded to ToolPkg.
2. `manifest.json` What are you responsible for and what are you not responsible for?
3. `manifest`、`main`、`subpackages`、`resources` How is the division of labor within a package?

## After studying this chapter, you should be able to do

- Determine whether your project really needs ToolPkg.
- Understand `manifest.json` core fields.
- know `manifest` It is only responsible for describing the package structure and is not responsible for directly writing hook logic.

## It is recommended to have

- Have read "Project Structure and Directory Evolution".
- You already know the basic differences between regular script packages and multi-file TypeScript projects.

## The actual document corresponding to this chapter

- `docs/TOOLPKG_FORMAT_GUIDE.md`
- `examples/windows_control/manifest.json`
- `examples/linux_ssh/manifest.json`
- `examples/deepsearching/manifest.json`

## Let’s look at a minimal example first

```json
{
  "schema_version": 1,
  "toolpkg_id": "com.example.demo_bundle",
  "version": "0.1.0",
  "main": "dist/main.js",
  "display_name": {
    "zh": "演示工具包",
    "en": "Demo Bundle"
  },
  "subpackages": [
    {
      "id": "demo_tools",
      "entry": "dist/packages/demo_tools.js",
      "enabled_by_default": true
    }
  ],
  "resources": [
    {
      "key": "demo_zip",
      "path": "resources/demo/demo.zip",
      "mime": "application/zip"
    }
  ]
}
```

## Declaring supported platforms in Operit 2

Add `"supported_platforms": ["android", "web"]` to the root of `manifest.json`. Replace the example with the platforms tested for this release. Valid IDs are `android`, `ios`, `ohos` (OpenHarmony), `windows`, `macos`, `linux` and `web`. Omit the field if support is unknown. The API version and platform list are independent.

Use `Tools.Files` for VFS operations and `Tools.Net` for network requests. Keep the terminal for build and packaging tasks. Document any external commands, permissions and platform limits required at runtime.

Clients that support this field preselect the declared platforms when you choose the plugin. Select **All platforms** to check all seven IDs. Clearing any platform also clears that selection. Confirm support before publishing. Edits apply only to this market version. An empty selection leaves support unspecified. The recommendation boost grows with the platform coverage of the latest approved release.

## Take the example apart and understand it

### When should you use ToolPkg?

The most practical criterion is not "ToolPkg is more advanced", but whether you have the following real needs:

- A plug-in package should contain multiple tool collections at the same time.
- The UI module must be included together.
- Resource files should be distributed together.
- Extension points such as hooks, message processing plug-ins, and XML rendering plug-ins must be registered in the main entrance.

If you are just writing a utility function that can be run, a normal script package is usually enough.  
If you have entered the stage of "a package has a main entrance, sub-packages, resources, UI, and registration logic", then ToolPkg is home.

### `manifest.json` What are you responsible for?

`manifest` Responsible for "describing what this package looks like", the core are these fields:

| Field | function | What should you care about most? |
|---|---|---|
| `schema_version` | List format version | Currently generally write `1` |
| `toolpkg_id` | Unique ID for the entire ToolPkg | It is recommended to be stable and not change frequently. |
| `version` | package version | It is recommended to use semantic version |
| `main` | ToolPkg main entry script path | This is the entrance to register UI/hook |
| `subpackages` | Subpackage list | This is usually where the tools are really exposed. |
| `resources` | Resource list | give `ToolPkg.readResource(...)` use |
| `display_name` / `description` | User-facing display text | Support multi-language objects |

### `manifest` Not responsible for writing hooks directly

This is the most common thing that ToolPkg beginners get confused about:

- `manifest.json`
  Responsible for telling the host "what parts of this package".
- `main`
  Responsible for calling `ToolPkg.register...(...)` Do the registration.
- `subpackages[].entry`
  Responsible for actually exposing utility functions.

That is to say,`manifest` Won’t write directly:

- `ToolPkg.registerAppLifecycleHook(...)`
- `ToolPkg.registerMessageProcessingPlugin(...)`
- `ToolPkg.registerXmlRenderPlugin(...)`

These should be written in `main.ts` / `main.js` inside.

### What a typical ToolPkg directory looks like

```text
my_toolpkg/
├── manifest.json
├── dist/
│   ├── main.js
│   └── packages/
│       └── demo_tools.js
├── ui/
│   └── demo_panel/
│       └── index.ui.js
└── resources/
    └── demo/
        └── demo.zip
```

You can remember these positions as:

- `manifest.json`
  Package instructions
- `main.js`
  Registration center
- `packages/*.js`
  A real tool kit
- `ui/**`
  Compose DSL UI module
- `resources/**`
  Resource files distributed with the package

### `main` and `subpackages` Don’t mix up your responsibilities

This must be established first, otherwise the subsequent reading of ToolPkg will be confusing:

- `main`
  It is not responsible for providing the tool list directly, it is mainly responsible for registration.
- `subpackages`
  It is the entry set of the actual tool function.

For example `windows_control` and `linux_ssh` In these two examples, the actual tools for users to call are still in the sub-packages;`main` It's more like connecting the UI and hooks to the host.

## Back to the source code repository, why is it written like this?

If you look at a real warehouse, you will find three very stable design habits:

### `windows_control`

- `manifest.json` Statement here `main`, subpackages, resources.
- `src/main.ts` Register the toolbox UI and `application_on_create` Lifecycle hooks.
- `packages/windows_control.js` Here is the actual tool capability.

### `linux_ssh`

- structure and `windows_control` Basically the same.
- The point is not the business content, but that it also adheres to the same set of layers:`manifest` describe the structure,`main` Responsible for registration.

### `deepsearching`

- This example is more suitable to see "to what extent the main entrance can be registered."
- It not only registers `AppLifecycleHook`, also registered:
  - `MessageProcessingPlugin`
  - `XmlRenderPlugin`
  - `InputMenuTogglePlugin`

So if your goal is to "really understand the main entrance of ToolPkg", you can't just read `windows_control`, also want to see `deepsearching`。

## Self-examination in this chapter

- Do I already know when to use ToolPkg and when not?
- do i already know `manifest` Responsible for describing the structure instead of writing hooks directly?
- do i already know `main` and `subpackages` Are their responsibilities different?

## next chapter

It is recommended to continue reading "[main, hooks and registration process](/#/guide/plugin/toolpkg-main-and-hooks)》。
