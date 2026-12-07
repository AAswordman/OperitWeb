# System diagnostics, logs and platform services (util-system)

> Cover source code:`app/src/main/java/com/ai/assistance/operit/util/` Under AppLogger/AnrMonitor/CrashRecoveryState/GlobalExceptionHandler/ThrowableTextFormatter/HttpLogSanitizer/PortProcessKiller/NetworkUtils/GithubReleaseUtil/LocaleUtils/LocationUtils/SerializationSetup/IntRangeSerializer/LocalDateTimeSerializer/UriSerializer/exceptions (16 files in total, 2001 OK, commit dbf71916)

## Overview

This page is the "system utility room" of Operit: application-level logs, ANR monitoring, crash recovery, abnormal text formatting, log desensitization, port cleaning, network judgment, GitHub release check, multi-language, regional judgment, serialization configuration, all gathered in `util` Bao Xia. They do not belong to a certain business module, but are infrastructure that is called everywhere.

In human terms: If the App wants to record logs, catch crashes, check for updates, switch languages, and determine whether the user is in the country, it uses these tools.

## A quick look at AI

- Core symbols:`AppLogger`、`AnrMonitor`、`CrashRecoveryState`、`GlobalExceptionHandler`、`ThrowableTextFormatter`、`HttpLogSanitizer`、`PortProcessKiller`、`NetworkUtils`、`GithubReleaseUtil`、`LocaleUtils`、`LocationUtils`、`SerializationSetup`、`IntRangeSerializer`、`LocalDateTimeSerializer`、`UriSerializer`、`UserCancellationException`
- Main entrance:`AppLogger.d/i/w/e(...)`(Full application log bus);`AnrMonitor.start()`(ANR monitoring);`GlobalExceptionHandler`(uncaught exception);`LocaleUtils.setAppLanguage(...)`(language switch)
- Data flow direction in one sentence: each module calls `AppLogger` Write log → Single thread in the background drops disk to `filesDir/logs/operit.log`，`ToolPkg` Related logs are additionally mirrored to `packageLogs/`;crash `GlobalExceptionHandler` Mark the status and pull up the reporting page; ANR monitors the health of the independent sampling main thread and can place a report.

## core mechanism

### 1\. AppLogger: dual-channel log

`AppLogger` Is an object singleton, the API is the same as `android.util.Log` Same name (`v/d/i/w/e/wtf/println/isLoggable/getStackTraceString`, AppLogger.kt:166 onwards). Each log goes through two channels:

1. System Log (can be `enableSystemLog=false` Closed for pure JVM unit tests to avoid "not mocked" exceptions, AppLogger.kt:75);
2. File Log: Named `OperitAppLogger` The daemon single-threaded executor writes asynchronously (AppLogger.kt:85), the path is inside the application `filesDir/logs/operit.log`（AppLogger.kt:33）。

File logs are protected against truncation: up to 12\_000 characters for a single message and 24\_000 characters for a stack (AppLogger.kt:38). The row format is `yyyy-MM-dd HH:mm:ss.SSS 等级/Tag: 消息`（AppLogger.kt:42）。

There is also a set of "plug-in package log mirror": the tag is `ToolPkg`(ignoring case) logs will be copied to `OperitPaths.operitRootDir()/packageLogs/` Download the file named according to the startup time (`yyyyMMdd_HHmmss_SSS.log`, AppLogger.kt:134), a maximum of 20 files are retained. When the number exceeds the limit, the oldest file is deleted in order of file name (AppLogger.kt:147). Mirror lines will be extracted from the message using regular expressions `[PKG:xxx]`、`[SCRIPT:xxx]`、`[PLUGIN:xxx]` Tags to facilitate filtering by package/script/plugin (AppLogger.kt:45).

`enableFileLogging=false` File logging can be turned off completely (AppLogger.kt:68).`getLogFile()` Expose the log file to the export function (AppLogger.kt:269),`resetLogFile()` Delete logs and clear cache references (AppLogger.kt:272).

### 2\. AnrMonitor: main thread watchdog

`AnrMonitor(context, coroutineScope, tag)` Use the "heartbeat" method to detect main thread blocking: every 100ms in the background, post an empty task to the main thread Handler and update it `lastResponseTime`; If the interval between two heartbeats exceeds 500ms, a warning will be recorded, and if it exceeds 1000ms, an ANR will be recorded (AnrMonitor.kt:47). The threshold, sampling interval, and keeping up to 10 stack histories are companion constants (AnrMonitor.kt:47).

The monitoring coroutine runs on `Dispatchers.Default`(AnrMonitor.kt:103); if the coroutine fails to start, it will be downgraded to `ScheduledExecutorService` Single thread (thread name `AnrMonitor-Watchdog`, highest priority, daemon thread, AnrMonitor.kt:122).

Grab a full thread dump when an ANR is detected:`analyzeStackTrace` only keep `com.ai.assistance.operit` The stack line of the package (AnrMonitor.kt:347); if the results of two consecutive analyzes are the same, the output will be deduplicated and skipped (`lastAnrAnalysis`，AnrMonitor.kt:305）。`addCallerInfo(key, info)` Allow business parties to register caller information and assist in locating ANR sources (AnrMonitor.kt:186);`reportSlowResponse(responseTime)` Allow external reporting of slow responses (AnrMonitor.kt:166).

`stop()` If an ANR or warning occurs, the report will be written to an external file. `anr_reports/anr_report_yyyyMMdd_HHmmss.txt`, the content includes the number of ANR/warnings, longest blockage, system information (SDK, manufacturer model, memory) and stack history (AnrMonitor.kt:380).

### 3\. Crash recovery: CrashRecoveryState + GlobalExceptionHandler

`CrashRecoveryState` Use SharedPreferences(name `crash_recovery_state`) stores a Boolean tag `preserve_logs_for_crash_report`: Set when a crash occurs, cleared and returned after reading at next startup (CrashRecoveryState.kt:6), used to tell the startup process to "keep the log for crash reporting".

`GlobalExceptionHandler` realize `Thread.UncaughtExceptionHandler`(GlobalExceptionHandler.kt:8): After catching the unhandled exception, first mark it to be reported, format the stack, and then `FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_CLEAR_TASK` pull up `ui.error.CrashReportActivity` Display crash information and finally `exitProcess(1)` End the process (GlobalExceptionHandler.kt:22). Note that it does not chain calls to the system default handler.

### 4\. Abnormal text and log desensitization

`ThrowableTextFormatter.format(throwable, maxChars)` Convert exceptions into plain text: the default upper limit is 24\_000 characters, the lower limit is 512 (ThrowableTextFormatter.kt:8); each exception can have up to 64 frames, and the cause chain can have up to 8 layers (ThrowableTextFormatter.kt:10); use `IdentityHashMap` Detect loop cause (ThrowableTextFormatter.kt:24); downgrade output class name + message (when formatting itself OOM `buildMinimalText`，ThrowableTextFormatter.kt:44）。

`HttpLogSanitizer` Specifically desensitize HTTP logs:`urlForLog` Keep scheme/host/port, only remember "several segments" in the path but not the content, and only keep the parameter name and unified value in query `[omitted]`, fragment omitted (HttpLogSanitizer.kt:7);`headersForLog` Only the first name is left and the values are unified. `[omitted]`, short return `[empty]`（HttpLogSanitizer.kt:38）。

### 5\. Platform service widgets

- `PortProcessKiller.killListeners(port)`: spell shell script, use `ss`/`netstat`/`lsof` Check the PID of the occupied port and `kill -9`, returns the killed PID list, and returns an empty list on failure (PortProcessKiller.kt:9).
- `NetworkUtils.isNetworkAvailable`: Requires an active network, INTERNET capability, and one of WiFi/Cellular/Ethernet as the transport layer (NetworkUtils.kt:12);`getNetworkType` Returns the localized connection type string (NetworkUtils.kt:26).
- `GithubReleaseUtil`: Built-in 34 GitHub mirror sites (GithubReleaseUtil.kt:40);`getMirroredUrls` Only for `github.com` And the path contains `/releases/download/` The URL generates the mirror address (GithubReleaseUtil.kt:80);`probeMirrorUrls` Concurrently perform a 256KB Range request speed test on each image, and return the delay and bandwidth (GithubReleaseUtil.kt:90);`fetchLatestReleaseInfo` Get the latest release, look for it first `.apk` assets, otherwise it will return to the release page, and the version number will have the tag removed. `v` prefix (GithubReleaseUtil.kt:178).
- `LocaleUtils`: Supports 10 languages (including following system, LocaleUtils.kt:53); Japanese untranslated items fall back to English instead of Chinese (`createCompatLocaleList`，LocaleUtils.kt:97）；`setAppLanguage` Used on Android 13+ `AppCompatDelegate.setApplicationLocales`, go to lower version `updateConfiguration`(LocaleUtils.kt:170); Language preference persists in `UserPreferencesManager`, read failure and fallback to system language (LocaleUtils.kt:146); compatible with old aliases `pt`→`pt-BR`、`in`→`id`（LocaleUtils.kt:50）。
- `LocationUtils.isDeviceInMainlandChina`: Does not depend on Google Play Services (LocationUtils.kt:35). First use the permission-free heuristic: whether the operator's country code and time zone are Asia/Shanghai or Asia/Urumqi (LocationUtils.kt:37); if there is no positioning permission and the heuristic misses, it will directly return false (LocationUtils.kt:42); if there is permission, use the positioning → Geocoder reversely checks the country code → use the longitude and latitude rectangle (latitude 18–54, longitude) 73–135, and exclude Taiwan, Hong Kong and Macao small rectangles) determination (LocationUtils.kt:160).

### 6\. Serialization and exception types

`SerializationSetup.module` Register `IntRangeSerializer` for the contextual serializer (SerializationSetup.kt:13).`IntRangeSerializer` put `IntRange` exist as `{start, endInclusive}`（IntRangeSerializer.kt:10）；`LocalDateTimeSerializer` use `ISO_LOCAL_DATE_TIME` String(LocalDateTimeSerializer.kt:14);`UriSerializer` put `android.net.Uri?` Stored as a string, an empty string is deserialized as null (UriSerializer.kt:19).`exceptions/UserCancellationException` inheritance `CancellationException`, used to distinguish "user active cancellation" from ordinary errors (UserCancellationException.kt:11).

## key symbols

| symbol | location | a word |
|---|---|---|
| `AppLogger` | util/AppLogger.kt:22 | Full application log bus: system Log + file dual channels |
| `AnrMonitor` | util/AnrMonitor.kt:38 | Main thread watchdog, threshold 1000/500ms |
| `CrashRecoveryState` | util/CrashRecoveryState.kt:5 | SharedPreferences stores crash reporting flags |
| `GlobalExceptionHandler` | util/GlobalExceptionHandler.kt:8 | Uncaught exception: mark → pull up the reporting page → kill the process |
| `ThrowableTextFormatter` | util/ThrowableTextFormatter.kt:6 | Exception conversion to text, 64 frames/8 layers upper limit |
| `HttpLogSanitizer` | util/HttpLogSanitizer.kt:6 | URL/request header desensitization |
| `PortProcessKiller` | util/PortProcessKiller.kt:7 | Check PID by port and kill -9 |
| `NetworkUtils` | util/NetworkUtils.kt:9 | Network availability/type judgment |
| `GithubReleaseUtil` | util/GithubReleaseUtil.kt:20 | Release check + 34 mirror speed test |
| `LocaleUtils` | util/LocaleUtils.kt:11 | 10 Language management and switching |
| `LocationUtils` | util/LocationUtils.kt:24 | Whether in mainland China (no GMS dependency) |
| `SerializationSetup` | util/SerializationSetup.kt:9 | Register contextual serializer |
| `UserCancellationException` | util/exceptions/UserCancellationException.kt:11 | The difference between user cancellation and ordinary error |

## Input → Process → Output call chain

1. **input**:Business code call `AppLogger.e(tag, msg, tr)` / `AnrMonitor.start()` / `LocaleUtils.setAppLanguage(ctx, "zh")` Waiting for entrance.
2. **Process**: Diary Sutra `writeToFile` Delivered to `OperitAppLogger` Single thread (AppLogger.kt:289), append file after formatting and truncation;`ToolPkg` Log additional extraction tags are mirrored to `packageLogs/`(AppLogger.kt:405); ANR monitoring loop compares the heartbeat of the main thread, grabs dumps, deduplicates, and counts when exceeding the threshold; when crashing, the handler marks SharedPreferences and starts the reporting activity.
3. **output**：`filesDir/logs/operit.log` with `packageLogs/<启动时间>.log` Place the plate;`getLogFile()` For setting page export; ANR report is placed in `anr_reports/`;The language/region judgment result is returned to the caller.

## Source

- Source code:`~/workspace/Operit` @ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`
- Torrents 16 (util/AppLogger.kt, AnrMonitor.kt, CrashRecoveryState.kt, GlobalExceptionHandler.kt, ThrowableTextFormatter.kt, HttpLogSanitizer.kt, PortProcessKiller.kt, NetworkUtils.kt, GithubRel easeUtil.kt, LocaleUtils.kt, LocationUtils.kt, SerializationSetup.kt, IntRangeSerializer.kt, LocalDateTimeSerializer.kt, UriSerializer.kt, exceptions/UserCancellationException.kt), already Read 100% of the full text and register.
- For machine readable facts see `util-system.facts.json`;Code walkthrough see `util-system.quality.json`。
