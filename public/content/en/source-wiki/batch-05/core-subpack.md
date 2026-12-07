# Installation package editing and reverse engineering (APK/EXE)

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about: How Operit turns AI-generated web pages into installable apps.

There is an "Export" button in both the chat page and the HTML packager. Choose Android and get an APK with a changed package name, application name, icon, and a new web page; choose Windows and get a ZIP package with a new web page (with a Windows desktop shell inside).

The implementation is divided into two lines:

1. **APK line**（`ApkEditor` + `ApkReverseEngineer`): Complete implementation. Streaming rewrite of APK's zip entry - throw away old signature, replace `assets/flutter_assets/assets/web_content/` The web page under, change the binary `AndroidManifest.xml` package name/version/app name, replace icons according to screen density, and finally zipalign and re-sign with apksig.
2. **EXE line**（`ExeEditor` + `ExeIconChanger`): Not completed.`changeIcon` Just copy the EXE and use the real PE resource replacement function `simulateResourceReplacement` Returns true directly, and its comment states "EXE file resources cannot actually be modified on Android."

The keystore used for signing is provided by `KeyStoreHelper` Management: Prioritize using pkcs12/jks under filesDir, and use the two built-in copies in assets. The passwords are both `android`。

An important prerequisite: export templates `subpack/android.apk` and `subpack/windows.zip` in the warehouse `app/src/main/assets/subpack/` does not exist (only `.keep` placeholder), it needs to be provided from outside when building; otherwise, the export process will throw an exception when copying the template and fail as a whole.

## A quick look at AI

- Core symbols:`ApkEditor`(chain editor),`ApkReverseEngineer`(Reverse/Repackage/Signature),`KeyStoreHelper`(Keystore),`ExeEditor`(EXE editor),`ExeIconChanger`(EXE icon),`exportAndroidApp` / `exportWindowsApp`(UI export entrance)
- Main entrance:`exportAndroidApp(context, packageName, appName, versionName, versionCode, iconUri, webContentDir, onProgress, onComplete)`；Windows corresponding `exportWindowsApp`
- The data flow direction is in one sentence: template APK (assets) → streaming rewrite zip entries (change web pages/lists/icons, discard old signatures) → zipalign alignment → apksig re-sign → output to Download/Operit/exports; Windows decompresses the template zip → changes web pages → repackages the zip.

## core mechanism

### 1\. ApkEditor: Shell for chained calls

`ApkEditor` The constructor is private and can only be accessed by `fromAsset` / `fromFile` / `fromPath` Three factory methods are created.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt#L13)

`changePackageName` / `changeAppName` / `changeVersionName` / `changeVersionCode` Just store the new value into the member variable,`withSignature` Save four pieces of signature information,`setOutput` Define the output position - return all `this`, the real life is in `repackWithWebContent` and `repackAndSignWithWebContent` Li dry.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt#L87)

`repackWithWebContent(webContentDir)` The web page directory is required to exist and be a directory, otherwise throw `IllegalArgumentException`;Writing to cacheDir without specifying an output file `unsigned_` Add the original file name.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt:200`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt#L200)

`repackAndSignWithWebContent` First call the former to get the unsigned package, verify that the package exists and is not empty, and that the four signature information are complete, and then sign; when the output file is specified, sign in first `to_sign_` The timestamped temporary file is copied to the target location and the temporary file is deleted.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt:237`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt#L237)

### 2\. ApkReverseEngineer: Streaming repackaging

The core is `repackageApkWithWebContent`: use `ZipArchiveOutputStream` Rewrite the original APK item by item, and decompress it without any interruption.

Skip first `META-INF/` entry, discard the old signature (required for re-signing).
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:118`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L118)

Skip again `assets/flutter_assets/assets/web_content/`, throw away the old web page that comes with the template.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:123`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L123)

If a new icon is given, the pair hits `shouldReplaceIconEntry` entries using `buildIconBytes` Rewrite: Scale the directory to the corresponding size according to the density of the entry path (xxxhdpi 192, xxhdpi 144, xhdpi 96, hdpi 72, mdpi 48), and select the compression format according to the extension (WEBP for webp, JPEG for jpg/jpeg, and PNG for the rest).
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L127)

`AndroidManifest.xml` Entries go `modifyManifestBytes` Write back after modifying the binary manifest.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:133`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L133)

At the end `addWebContentToZip` Write all the files in the new web page directory (sorted by path) `assets/flutter_assets/assets/web_content/` prefix.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:151`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L151)

write first `_unaligned.apk` Temporary file, adjust again `zipalign(..., 4)` Do 4-byte alignment and delete temporary files; the underlying zipalign-java library `ZipAlign.alignZip`, among which `.so` Files are aligned on 16KB boundaries.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L156)

`writeBytesEntry` Yes `AndroidManifest.xml`、`resources.arsc`、`.dex` and META-INF signature files use STORED mode (explicitly set size and CRC32), and the rest use DEFLATED;`copyZipEntry` Keep the compression method of the original entry as it is, and recalculate it streamingly when size/crc is missing.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:301`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L301)

### 3\. Binary manifest modification: AXML reading and writing

`modifyManifestBytes` Using the Sable axml library:`AxmlReader` Parse the binary AndroidManifest, after changing the properties `AxmlWriter` Write back a byte array.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:392`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L392)

If the manifest is missing when changing the package name `package` The attribute will create a new one; after getting the old package name, recursively replace the string containing the old package name in all attributes, but the value is `$oldPackageName.MainActivity` or attributes ending with it will be retained.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:401`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L401)

`versionCode` Write as an integer (fill in 1 if parsing fails), the type is marked as `TYPE_INT_HEX`；`versionName` / `versionCode` If it cannot be found, create a new one. The android namespace defaults to `http://schemas.android.com/apk/res/android`; only change the application name `application` Nodal `label` properties.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:451`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L451)

Note: When an exception occurs during the modification process, it returns the original manifest bytes and the packaging process continues - at this time the manifest modification does not actually take effect, but the upper layer still receives success.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:499`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L499)

### 4\. Signature: apksig + dual format keystore

`signApk` First verify that the unsigned package and keystore file exist, and then try to load the signature in PKCS12 format. If it fails, try JKS again; if both fail, the combined error message will be returned. The return value is `Pair<Boolean, String?>`, the second value is null on success.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:537`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L537)

Alias processing: There is no alias in the keystore and it fails directly; when the specified alias does not exist but there are other aliases, the first available alias is used to sign and a warning log is generated.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:629`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L629)

The real signature is `signWithKeyStore`: It requires that the alias corresponds to the private key, the certificate chain is not empty, and all certificates on the chain are `X509Certificate`, then use `com.android.apksig.ApkSigner` signature,`setMinSdkVersion(26)`。
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:660`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L660)

### 5\. KeyStoreHelper: Where does the keystore come from?

`getOrCreateKeystore` Try in order: under filesDir `pkcs12.keystore` → `jks.jks` → assets built-in two copies (`loadKeystoreFromAsset` copied to filesDir), the passwords are `android`；`validateKeystore` Only used after verification (can be loaded and contains at least one alias).
[`app/src/main/java/com/ai/assistance/operit/core/subpack/KeyStoreHelper.kt:165`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/KeyStoreHelper.kt#L165)

Before taking the PKCS12 instance,`registerBouncyCastleProvider` Remove the old one first `BC` provider, and then put the new `BouncyCastleProvider` Insert into security provider No. 1, ensuring priority.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/KeyStoreHelper.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/KeyStoreHelper.kt#L28)

### 6\. EXE line: copy + emulate

`ExeEditor` is with `ApkEditor` Isomorphic chain shell (`fromAsset` / `fromFile` / `fromPath`、`changeIcon` triple load,`setOutput`), but `process()` Just do one thing: call `ExeIconChanger.changeIcon`;Throw if no icon is set `IllegalStateException`。
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ExeEditor.kt:127`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ExeEditor.kt#L127)

`ExeIconChanger.changeIcon` First copy the input EXE to the output location, then generate a temporary ICO file (handwritten ICO format: 6-byte file header + 16-byte directory entry + PNG image data, maximum width and height 256), and finally adjust `simulateResourceReplacement`——The comment of this function indicates that EXE file resources cannot be actually modified on Android and returns true directly.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ExeIconChanger.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ExeIconChanger.kt#L119)

`isPEFile` Responsible for verifying MZ header, PE offset and PE signature, but currently does not have any callers.
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ExeIconChanger.kt:140`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ExeIconChanger.kt#L140)

### 7\. Export entrance: ExportDialogs

`exportAndroidApp` is the suspend function, in `Dispatchers.IO` Execute on:`ApkEditor.fromAsset(context, "subpack/android.apk")` Initialization → Chain setting package name/application name/version → If there is an icon URI, `changeIcon` → `KeyStoreHelper.getOrCreateKeystore` Get keystore → `withSignature`(Library password `android`, alias `androidkey`, key password `android`) → output to `Download/Operit/exports/WebApp_<时间戳>.apk` → `repackAndSignWithWebContent(webContentDir)`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt:782`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt#L782)

`exportWindowsApp`:Copy `subpack/windows.zip` Arrive `cacheDir/windows_export_temp` And decompress → When there is an icon, the decompressed `assistance_subpack.exe` run `ExeEditor`(Note that the input and output are the same file at this time) → Copy the web page content to `data/flutter_assets/assets/web_content` → The entire directory is repackaged as `<应用名>_<时间戳>.zip` Output to `Download/Operit/exports` → finally delete the temporary working directory.
[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt:893`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt#L893)

Default value for export dialog: package name `com.example.webproject`, application name `Web Project`, version name `1.0.0`, version number `1`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt:171`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt#L171)

## key symbols

| symbol | role |
|---|---|
| `ApkEditor` | APK chain editor: save parameters, adjust packaging and signature |
| `ApkReverseEngineer` | APK reverse engineering: streaming repackaging, zipalign, apksig signing |
| `KeyStoreHelper` | Keystore loading/validation/BouncyCastle provider management |
| `ExeEditor` | EXE chain editor: currently only doing icon replacement |
| `ExeIconChanger` | EXE icon: copy file + generate ICO + simulate replacement |
| `exportAndroidApp` | Android export entrance (ExportDialogs) |
| `exportWindowsApp` | Windows export portal (ExportDialogs) |
| `repackWithWebContent` | Only change the web page + repackage of the manifest (unsigned) |
| `repackAndSignWithWebContent` | Repackaging + signature one-stop service |
| `repackageApkWithWebContent` | Concrete implementation of zip entry-by-entry streaming rewriting |
| `signApk` | Dual format keystore loading + apksig signing |
| `modifyManifestBytes` | Binary AndroidManifest modification (AXML) |
| `zipalign` | zipalign-java alignment |
| `simulateResourceReplacement` | Simulation implementation of EXE resource replacement (always returns true) |

## call chain

1. **input**: The user fills in the package name, application name, version, and icon in the export dialog box (default values in the Android dialog box are shown above),`webContentDir` A directory of web content generated for AI;`exportAndroidApp` in `Dispatchers.IO` Started in the coroutine, passed `onProgress` / `onComplete` Callback progress and results.
[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt:759`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt#L759)
2. **Process**：`ApkEditor.fromAsset` Copy template → Chain parameters → `repackAndSignWithWebContent`：`ApkReverseEngineer.repackageApkWithWebContent` Streaming rewriting (lose old META-INF signature, change web\_content web page, change AXML list, change icon according to density, write new web page) → `_unaligned.apk` → `zipalign` 4-byte alignment → `signApk`(PKCS12 priority, JKS cover, apksig, minSdk 26).
[`app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt:92`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt#L92)
3. **output**: The signed APK falls into `Download/Operit/exports/WebApp_<时间戳>.apk`, through `onComplete(true, 路径)` callback;`cleanup()` Recycle icon bitmap.
[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt:822`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt#L822)

Windows chain:`exportWindowsApp` Input template zip and web page directory → Process: Extract to `windows_export_temp`, copy the web page to `data/flutter_assets/assets/web_content`, (when there is an icon)`ExeEditor` Change icon → Output: repackaged `<应用名>_<时间戳>.zip`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt:893`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt#L893)

## Source

- `app/src/main/java/com/ai/assistance/operit/core/subpack/ApkEditor.kt`(line 299): APK chain editor
- `app/src/main/java/com/ai/assistance/operit/core/subpack/ApkReverseEngineer.kt`(Line 721): APK reverse engineering, repackaging, zipalign, signature
- `app/src/main/java/com/ai/assistance/operit/core/subpack/KeyStoreHelper.kt`(line 197): Keystore management
- `app/src/main/java/com/ai/assistance/operit/core/subpack/ExeEditor.kt`(line 152): EXE chain editor
- `app/src/main/java/com/ai/assistance/operit/core/subpack/ExeIconChanger.kt`(Line 171): EXE icon replacement
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/ExportDialogs.kt`(Line 1083): Export dialog box and export entry

List of facts: facts.json (100 items)
Code walkthrough: quality.json (15 items: high risk 3 / warning 7 / suggestion 5)
