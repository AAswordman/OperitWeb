# ui-tokenstats (Token usage statistics interface)

> Seed:`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/`(9 Kotlin files, \~4,700 lines) @ `dbf71916`;Additional supplement `app/src/main/java/com/ai/assistance/operit/ui/features/token/` Next 7 files (URL Configuration and DeepSeek Key WebView Automation)

> Covers the Token consumption statistics page: cycle overview, 2×2 core indicators, daily/weekly/cumulative active records, Token composition, model ranking, model filtering, trend charts, configuration-level pricing editing, currency and exchange rate settings. Data aggregation is completed by the statistical query service of the data layer. This page is only responsible for display and interaction.

## Overview

The Token usage statistics interface answers "Where have my Tokens been spent?": Send date range, model filtering, currency, exchange rate and other conditions to the statistical query service for aggregation, and render cards and charts after getting the results.

"Token" refers to the basic unit of pay-as-you-go billing for large models. Input, cache reading, and output are priced separately; "accumulation" refers to the entire history from the first day of recording to today.

All charts are self-drawn using pure Compose Canvas, and no third-party chart libraries are introduced ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L65)）。

There is also a DeepSeek key management function (`token/` package): The user logs in to the DeepSeek open platform in WebView, and the App automatically calls the platform's key management API (check/delete keys) using the injected JS script, and the key list passes `@JavascriptInterface` Call back into the native layer; the target site is configurable (default is DeepSeek, and there are four sets of presets: Claude / ChatGPT / Gemini / Poe). See Core Mechanics §7 for details.

The page has been restructured according to the information architecture, with 10 fixed segments: Time control → Cycle overview → 2×2 core indicators → Active records → Token composition → Model accumulation → Range analysis → Trend analysis → Configuration details → Statistical settings ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt#L68)）。

## A quick look at AI

- **Core symbol list**：
  - `TokenUsageStatisticsScreen`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt#L73)）
  - `TokenUsageStatisticsViewModel`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L72)）
  - `TokenStatsUiState`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L47)）
  - `TokenStatsStackedBarChart`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L79)）
  - `TokenStatsLineChart`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L261)）
  - `TokenStatsAreaChart`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:438`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L438)）
  - `TokenActivitySection`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L79)）
  - `activityRangeForMode`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt#L15)）
  - `validateCustomRange`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt#L13)）
  - `PriceSettingsDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt:192`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt#L192)）
  - `tokenStatsColors`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt#L75)）
  - `UrlConfig`（[`app/src/main/java/com/ai/assistance/operit/ui/features/token/model/UrlConfig.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/model/UrlConfig.kt#L20), the default DeepSeek four-page label configuration)
  - `UrlConfigManager`（[`app/src/main/java/com/ai/assistance/operit/ui/features/token/preferences/UrlConfigManager.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/preferences/UrlConfigManager.kt#L19)，`url_config` DataStore + Claude/ChatGPT/Gemini/Poe default)
  - `UrlConfigDialog`（[`app/src/main/java/com/ai/assistance/operit/ui/features/token/components/UrlConfigDialog.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/components/UrlConfigDialog.kt#L31), URL configuration editing pop-up window)
  - `DeepseekApiConstants`（[`app/src/main/java/com/ai/assistance/operit/ui/features/token/network/DeepseekApiConstants.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/network/DeepseekApiConstants.kt#L5), platform URL and key API endpoint constants)
  - `WebViewConfig`（[`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/WebViewConfig.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/WebViewConfig.kt#L20), preconfigured WebView factory)
  - `DeepseekJsInterface`（[`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/DeepseekJsInterface.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/DeepseekJsInterface.kt#L15), JS → native callback bridge)
  - `JsScripts`（[`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt#L4), key check/delete/capture token injection script)
- **main entrance**: Upon admission `LaunchedEffect` tune `loadForEntry()`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt#L96)）。
- **Data flow in one sentence**: User operation → ViewModel updates state and persists → Concurrent query → `state`（`StateFlow`) by `asStateFlow` launch `TokenStatsUiState` → Compose reorganization ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:86`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L86)）。

## core mechanism

### 1\. ViewModel status and loading

`TokenStatsUiState` is the page’s only source of truth ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L47)）。

`targetCurrency` Default `PricingCurrency.CNY`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L54)）。

`tokenDisplayUnit` Default `TokenStatsDisplayUnit.MILLIONS`, i.e. million units ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L55)）。

`selectedModels` The default is an empty set, which means selecting all ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:58`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L58)）。

`load()` tune `loadInternal` view mode is not restored ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:101`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L101)）。

`loadForEntry()` tune `loadInternal` When restoring the last active view mode from settings ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L103)）。

`loadInternal` Cancel the old one first `loadJob`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L156)）。

`loadGeneration` Increment the version number, and the expired coroutine will return directly. Only the latest load can write state ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:157`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L157)）。

Once loaded in `coroutineScope` Internal concurrent multiplexing `Dispatchers.IO` query([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:179`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L179)）。

Global lifetime query does not include `providerModels` filter([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:190`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L190)）。

When filtering without a model, the "available model" query directly returns null and no request is sent ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:203`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L203)）。

active snapshot `TokenActivityAggregator.rangeData` aggregation([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:238`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L238)）。

The default date range is the last 30 days: today - 29 days from 0:00 to tomorrow at 0:00 ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:429`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L429)）。

Custom range cap `MAX_CUSTOM_RANGE_DAYS` is 3\*366 days, about 3 years ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:416`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L416)）。

`actionMessage` to `StateFlow` External exposure of operation result messages ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L89)）。

### 2\. Three-stage active view and date strategy

`TokenStatsSegmentedControl` Render daily/weekly/accumulated three segments ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt:216`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt#L216)）。

`setActivityViewMode` use `activityRangeAnchorDate` Get anchor date from current range ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:108`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L108)）。

`activityRangeForMode` Calculate the new area range according to the mode: daily = anchor day (same day)[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt#L15)）。

weekly mode press `(dayOfWeek.value % 7)` Fallback to Sunday alignment ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt#L22)）。

When the accumulation mode has no historical starting point, it returns null and does not switch ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt#L25)）。

Cumulative mode query `earliestOccurredDate` as the cumulative starting point ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L113)）。

new model `settings.saveActivityViewMode` persistence ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:124`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L124)）。

The scope of the new area `settings.saveTimeRange` Persistence, restore next time you enter the page ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L125)）。

`TokenStatsDateRangeDialog` It is a date range selection pop-up window with a maximum width of 360.dp ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt#L68)）。

Return when start and end are reversed `INVALID_BOUNDS`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt#L19)）。

Return when the starting and ending days exceed the upper limit `TOO_LONG`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt#L21)）。

A custom range that is extremely long but completely consistent with the current range is considered a legal no-op to avoid being unable to select back ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:317`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L317)）。

### 3\. Chart system: pure Canvas + gesture arbitration

`TokenStatsStackedBarChart` is an internal stacked column chart ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L79)）。

`TokenStatsLineChart` is an internal line chart ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L261)）。

`TokenStatsAreaChart` is an internal area line chart ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:438`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L438)）。

Interactive contract: Click and drag horizontally to select/switch bucket details ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L68)）。

Vertical gestures do not consume,`LazyColumn` Vertical scrolling is not affected ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L70)）。

Bucket details are presented as a tooltip card below the chart, with no floating layer and no obstruction of the content ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L71)）。

In the line chart, the buckets without valid samples do not draw points and the line segments are disconnected ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:259`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L259)）。

`lineSegments` When a null segment is encountered, each segment only connects adjacent valid points ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:859`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L859)）。

Fill the area with the main color 0.26 Transparency to Transparent vertical gradient ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:564`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L564)）。

`bucketTimeLabel` Medium TEN\_MINUTES/HOURLY granularity display HH:mm ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:770`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L770)）。

DAILY granularity bucket label displays MM/dd ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:772`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L772)）。

`niceCeil` Round Y-axis values up to nice ticks ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:804`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L804)）。

`previousBucketIndex` Returns null when the front is reached or there is no bucket, that is, the boundary is disabled ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:841`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L841)）。

`nextBucketIndex` Returns null when the end is reached or there is no bucket ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:845`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L845)）。

### 4\. Active records: heat map / weekly column / cumulative line

press `viewMode` Distribution: daily heat map, weekly bar, cumulative line ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L130)）。

Mode switching takes 150ms `Crossfade` transition([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:104`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L104)）。

The heat map grid and week labels are arranged from Monday to Sunday. The previous offset of the first column of Sunday caused the wrong row to be corrected ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L150)）。

`levelColor` Medium level 0 is taken `heatmapInactive` Gray grid, 1..5 takes the main color transparency level ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:166`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L166)）。

`heatmapLevels` Main color 5 levels of transparency: 0.16/0.34/0.54/0.76/1.0 ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt:102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt#L102)）。

Speed threshold for heatmap viewing/scrolling arbitration `HEATMAP_VIEW_SPEED_DP_PER_S` is 150f ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:683`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L683)）。

The right side of the title bar displays the current/longest consecutive days capsule ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L94)）。

For weekly mode `TokenActivitySeriesStyle.BAR` style ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:497`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L497)）。

For accumulation mode `TokenActivitySeriesStyle.LINE` style ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:524`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L524)）。

### 5\. Model screening, pricing editing and statistical settings

The model filtering options include "Models that have been selected but are filtered out of the current results" to prevent the selected items from disappearing ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt:810`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt#L810)）。

`toggleModel` Reload after switching the selected model ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:339`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L339)）。

`selectAllModels` Clear the selection to select all ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:349`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L349)）。

Configuration details list model configurations in descending order by Token ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt:915`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt#L915)）。

`deletePrice` Adjust the CONFIG scope `resetConfigPrice`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:390`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L390)）。

Non-CONFIG scope tuning `restoreBuiltInPrice` Restore built-in pricing ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:392`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L392)）。

Pricing validation allows empty fields (= use built-in/inherited), and filled fields must be limited and ≥ 0 ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt:245`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt#L245)）。

CONFIG scope requirements `configId` It can be saved only if it is not empty ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt:249`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt#L249)）。

`mergePriceSettings` Mid-configuration level pricing covers model level ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt:1449`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt#L1449)）。

Currency drop-down traversal `PricingCurrency.entries`（[`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt:783`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt#L783)）。

The USD → RMB exchange rate edit line is displayed only when the target currency is CNY ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt:1294`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt#L1294)）。

`setManualRate` Reject rates that are not finite or ≤ 0 ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:363`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L363)）。

### 6\. Color matching: neutral container + main color emphasis

`tokenStatsColors` from `MaterialTheme.colorScheme` Build color matching ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt#L75)）。

`visibleAccent` When the contrast between the main color and the container is less than 3, fall back to the content color to ensure that the numbers are readable ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt#L126)）。

`TokenStatsColorsProvider` use `CompositionLocalProvider` Issue color matching ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt:142`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt#L142)）。

### 7\. DeepSeek Key Management: URL Configuration + WebView Automation

This function solves the problem of "managing DeepSeek API keys in the App": users do not need to go to the browser. The App embeds WebView to open the DeepSeek open platform. After logging in, the App automatically injects JS to adjust the platform's key management interface, captures the key list back to the native layer for display, and deletes it with one click.

Configuration layer:`UrlConfig` It is a serializable data class - configuration name, login URL, 4 tab pages (title + URL). The default is DeepSeek's four pages (API keys/usage/recharge/personal center). The title uses string resources so it follows the system language.
[`app/src/main/java/com/ai/assistance/operit/ui/features/token/model/UrlConfig.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/model/UrlConfig.kt#L20)

`UrlConfigManager` Save the configuration into a file named `url_config` DataStore (single-key JSON storage); it also has four built-in presets of Claude / ChatGPT / Gemini / Poe, and English tab titles will be automatically mapped to localized copywriting.`UrlConfigDialog` It is a pop-up window for editing this configuration: configuration name, login URL, 4 tab titles/URLs, confirm to assemble the new one. `UrlConfig` callback `onSave`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/token/preferences/UrlConfigManager.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/preferences/UrlConfigManager.kt#L19)

`DeepseekApiConstants` Concentrate the URLs of DeepSeek: login page, usage page, key page, and three key management API endpoints (check `/api/v0/users/get_api_keys`, create, delete).
[`app/src/main/java/com/ai/assistance/operit/ui/features/token/network/DeepseekApiConstants.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/network/DeepseekApiConstants.kt#L5)

Automation layer:`WebViewConfig.createWebView` Create a "fully open" WebView - JS, DOM storage, file access are fully open, mixed content is allowed, UA is disguised as Chrome mobile version (anti-Google login interception), ordinary links are forced to open in the current WebView after pop-up hijacking, and payment protocols (alipays:/weixin:, etc.) are used to jump to external applications.
[`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/WebViewConfig.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/WebViewConfig.kt#L20)

`JsScripts` is the injected JS toolbox:`getApiKeysScript` First find the login token from localStorage/sessionStorage and bring it `Authorization: Bearer` Go to the GET key list interface, from `data.api_keys`(or `data.biz_data.api_keys`), only name/sensitive\_id/created\_at/last\_use/tracking\_id is extracted. `Android.onKeysReceived` One-time return;`deleteKeyScript(trackingId)` Send POST to delete the key and press return `code === 0` Judgment successful;`injectTokenExtractorScript` then hijack `window.fetch`, capture the Bearer token issued by the page and store it in localStorage for subsequent reuse.
[`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt#L45)

`DeepseekJsInterface` It is JS→native callback bridge, four `@JavascriptInterface` Methods (received key list/key created/key deleted/error) try/catch respectively, exceptions are handled uniformly `onError`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/DeepseekJsInterface.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/DeepseekJsInterface.kt#L15)

Note: The security cost of this automation is not small - a backup Bearer token is hard-coded in JS, and WebView has global debugging switches and mixed content. For details, see the code walkthrough.

## key symbols

- `TokenUsageStatisticsScreen` — Page @Composable entry ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt#L73)）
- `TokenUsageStatisticsViewModel` — State holding and loading orchestration ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L72)）
- `TokenStatsUiState` — The page’s single source of truth ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L47)）
- `loadForEntry` — Entry loads, restores view mode ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L103)）
- `setActivityViewMode` — Switch daily/weekly/cumulative and recalculate range ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L105)）
- `setCustomRange` — Verify and save custom ranges ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:303`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L303)）
- `MAX_CUSTOM_RANGE_DAYS` — Custom range upper limit ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:416`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L416)）
- `TokenStatsTrendCard` — Trend analysis single card indicator switching ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt:464`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt#L464)）
- `TokenStatsStackedBarChart` — Stacked Column Chart ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L79)）
- `TokenStatsLineChart` — Line Chart ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L261)）
- `TokenStatsAreaChart` — Area Line Chart ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:438`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L438)）
- `TokenActivitySection` — Active Record Card ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt#L79)）
- `activityRangeForMode` — Calculate date range by view mode ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt#L15)）
- `validateCustomRange` — Custom range validation ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt#L13)）
- `TokenStatsDateRangeDialog` —Date range popup ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt#L68)）
- `PriceSettingsDialog` — Pricing editing pop-up window ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt:192`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt#L192)）
- `tokenStatsColors` — color-matching build ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt:75`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt#L75)）
- `niceCeil` — Y-axis beautiful scale ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:804`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L804)）
- `lineSegments` — polyline segment, null segment ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt:859`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt#L859)）
- `UrlConfig` — Site configuration (name/login URL/4 tab), default DeepSeek ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/model/UrlConfig.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/model/UrlConfig.kt#L20)）
- `UrlConfigManager` — Configured DataStore read-write + four presets ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/preferences/UrlConfigManager.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/preferences/UrlConfigManager.kt#L19)）
- `UrlConfigDialog` — URL configuration editing pop-up window ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/components/UrlConfigDialog.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/components/UrlConfigDialog.kt#L31)）
- `DeepseekApiConstants` — DeepSeek URL and Key API endpoint constants ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/network/DeepseekApiConstants.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/network/DeepseekApiConstants.kt#L5)）
- `WebViewConfig.createWebView` — Preconfigured WebView factory ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/WebViewConfig.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/WebViewConfig.kt#L20)）
- `DeepseekJsInterface` — JS→Native callback bridge ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/DeepseekJsInterface.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/DeepseekJsInterface.kt#L15)）
- `JsScripts` — Inject script: check key / delete key / capture token ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt#L4)）

## call chain

**Admission loading**: Input = page entry → processing =`loadForEntry` read set concurrent query → output = emit new state, tristate render([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt:96`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt#L96)）。

**Switch active view**：Input=Point three-stage formula → Process=`setActivityViewMode` Recalculate range and persist → output = chart Crossfade toggle ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L105)）。

**Filter models**: Input = drop-down check → Process =`toggleModel` Update selected and mapped to provider model collection → output = range data with chart refreshed by filter([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:339`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L339)）。

**Change price**: input = edit price save → process =`savePrice` Verify and persist → Output = Cost is recalculated according to new pricing ([`app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt:371`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt#L371)）。

**Pull DeepSeek key**：Input=The user logs in to the DeepSeek platform in WebView → Process=`JsScripts.getApiKeysScript` Tune with Bearer token `DEEPSEEK_GET_API_KEYS_URL`, only extract name/sensitive\_id/created\_at/last\_use/tracking\_id → output =`Android.onKeysReceived` Call back into the native layer for display ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt#L89)）。

**Delete DeepSeek key**: Input=User clicks to delete a key → Process=`JsScripts.deleteKeyScript(trackingId)` POST delete key interface → output = press `data.code === 0` by `Android.onKeyDeleted` Whether the callback is successful or not ([`app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt:167`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt#L167)）。

## Source

- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/ActivityDateRangePolicy.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/CustomRangePolicy.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenActivitySection.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsCharts.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsColors.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsComponents.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenStatsDialogs.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsScreen.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/tokenstats/TokenUsageStatisticsViewModel.kt`
- `app/src/main/java/com/ai/assistance/operit/ui/features/token/components/UrlConfigDialog.kt`(Line 163): URL configuration editing pop-up window
- `app/src/main/java/com/ai/assistance/operit/ui/features/token/model/UrlConfig.kt`(Line 44): Site configuration data class (default DeepSeek)
- `app/src/main/java/com/ai/assistance/operit/ui/features/token/network/DeepseekApiConstants.kt`(Line 14): DeepSeek URL and Key API endpoint constants
- `app/src/main/java/com/ai/assistance/operit/ui/features/token/preferences/UrlConfigManager.kt`(Line 119): DataStore reading, writing and defaulting of URL configuration
- `app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/DeepseekJsInterface.kt`(Line 57): JS→Native callback bridge
- `app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/JsScripts.kt`(Line 324): Inject script (check/delete key, capture token)
- `app/src/main/java/com/ai/assistance/operit/ui/features/token/webview/WebViewConfig.kt`(Line 223): Preconfigure the WebView factory
