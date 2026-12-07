# Token usage statistics and model pricing data

## Overview

- This page talks about the entire link of "how many tokens did this conversation cost and how much was it worth" in the App: normalize the various usage fields of each supplier, make persistent accounting, then use the built-in price list plus user-defined pricing to calculate the cost, and finally aggregate and display by time bucket.
- In one sentence: Supplier usage JSON → Unified into a set of "nullable component snapshot" semantic accounting → "User setting priority, built-in price list to cover the bottom" pricing analysis and cost calculation → Aggregation display by time bucket.
- Cover both seed directories:`data/stats/`(15 .kt: usage collection, cost calculation, pricing analysis, storage, query, setting, display) and `data/collects/`(4 .kt: built-in model price list, supplier default API configuration, inference parameter default rules).

## A quick look at AI

- **core symbols**：`ProviderUsageSnapshot`(normalized usage snapshot),`ProviderUsageNormalizer`(Seven-way supplier parser),`TokenCostCalculator`(cost calculation),`TokenPriceResolver`(Pricing analysis),`DefaultModelPricingCollect` / `ScrapedModelPricingRowsCollect`(Built-in price list),`TokenUsageRepository`(Room accounting),`TokenStatsQueryService`(Aggregation query),`TokenStatsSettingsManager`(User Pricing Settings),`TokenStatsTimeRange` / `TokenStatsTimeRanges`(time bucket),`TokenStatsPreferences`(DataStore scalar setting),`TokenStatsDisplayUnit`(display unit),`ApiProviderConfigCollect`(Vendor default API configuration),`ModelThinkingConfigDefaultsCollect`(Inference parameter default rules).
- **main entrance**: The chat provider of each provider is called at the end of the flow collection `TokenTrackingAIService.finish()` Accounting; statistics page `TokenStatsQueryService.rangeData()` / `overviewData()` Pull aggregated data.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:270`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L270)
- **Data flow in one sentence**:supplier usage JSON → `ProviderUsageNormalizer` Normalize to nullable component snapshot → Room persistence (token\_usage\_records) → Pricing analysis (user settings first, built-in table cover) → Cost conversion → Aggregation display by time bucket.

## core mechanism

### Dosage collection normalization

- `ProviderUsageSnapshot` It is a phase 1 contract: null means "unknown" (not given by the provider), 0 means that the provider confirms that the component is 0; no field is allowed to silently regard "unknown" as 0; the token field is carried by Long to prevent overflow, and negative values ​​are always rejected as unknown.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L8)
- `completeSnapshot` Differentiate reporting semantics: true = complete snapshot (null overwrites the old value, that is, "undo"); false = partial update (null retains the old value). The streaming incremental report (Anthropic message\_start/message\_delta, ToolPkg new protocol attempt internal streaming update) is a partial update; the final response usage (OpenAI, Anthropic non-streaming, local measurement, ToolPkg old protocol request level accumulation) is a complete snapshot.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L12)
- `cacheWriteSeparateBilling` Mark whether cache writes are billed independently, default true Conservative: missing cache write components when not declared are still treated as unknown.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L20)
- `reasoningIncludedInOutput`: true=provider’s output already contains inference tokens (cannot be added during billing); false=inference independent counting; null=provider is not declared, and billing will be treated as "already included" to avoid repeated charges.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L23)
- `totalInputTokens` It is the total input explicitly reported by the provider (a redundant field, used for splitting unknown scenarios); when the split is known, uncached+cached is the total input, and uncached will never be forged.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L26)
- `ProviderUsageNormalizer` Provides 7 source constants and corresponding analytical functions.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L79)
- OpenAI chat/completions system (including DeepSeek, Kimi, Qwen, Mistral and other compatible endpoints): a single report is the complete final usage of the attempt,`completeSnapshot` Default true.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:86`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L86)
- OpenAI compatible system `reasoningIncludedInOutput=true`(completion\_tokens already includes reasoning), the cache writing cost is included in the input unit price, and there is no independent billing concept.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:129`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L129)
- Anthropic: The official documentation clearly states that input\_tokens does not contain cache components (total amount = sum of the three), and the three components are retained independently; cache writes are billed separately.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L64)
- Anthropic streaming message\_start/message\_delta is a partial update (completeSnapshot defaults to false), non-streaming final response is a complete snapshot.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:193`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L193)
- Anthropic cache write independent billing (cacheWriteSeparateBilling=true), if the field is missing, the component is unknown.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:231`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L231)
- Gemini：`thoughtsTokenCount` It is an official API independent field, not included in candidatesTokenCount, and is billed based on output → reasoningIncludedInOutput=false.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:240`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L240)
- Local model (llama.cpp/MNN): There is no provider usage object, the token is the local measured count (tokenizer count + token-by-token generation count), the cache component is clearly 0; a single complete report.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:282`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L282)
- ToolPkg new protocol: Default field = unknown, never inherit global cumulative count; negative values are rejected as unknown.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:306`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L306)
- ToolPkg requires cachedInput \<= input to admit that the split is valid. Otherwise, uncached and cached remain unknown, and only totalInput is retained.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt:318`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/ProviderUsageSnapshot.kt#L318)

### Cost calculation

- `TokenCostCalculator.saturatedAdd` When doing saturated addition, Long overflow is clamped instead of wrapped around.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt#L8)
- COUNT mode (pay-per-view): cost = pricePerRequest × requests.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt#L20)
- TOKEN mode: When the three input unit prices (input/cachedInput/cacheWrite) are equal, they are calculated as totalInput once, otherwise they are calculated separately.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt#L35)
- The output of TOKEN mode is calculated based on the output unit price alone; when all four unit prices are ≤0, the unknown cost contribution count = all requests.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt#L50)
- `TokenCostCurrency.convertTo`: The same currency is returned directly; when the target is USD, it is multiplied by the exchange rate, and for other targets, it is divided by the exchange rate.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt#L87)
- The default USD→CNY exchange rate is 7.0.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenCostCalculator.kt#L79)

### Pricing analysis and built-in price list

- Pricing source three states `PricingSource`: BUILT\_IN (built-in), USER (user settings), UNKNOWN.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatTypes.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatTypes.kt#L4)
- `TokenPriceResolver` Priority: User settings take priority, followed by built-in tables.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt#L63)
- cached unit price fallback chain: user cached → user input → built-in cached.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt#L68)
- cacheWrite unit price fallback chain: user cacheWrite → user input → built-in input.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt#L78)
- source Determination: There is any user setting → USER, otherwise → BUILT\_IN.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt#L79)
- Pricing cache key is given by `tokenPriceConfigKey` Generated, providerModel and configId are separated by \\u001f.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenPriceResolver.kt#L48)
- `PricingCurrency` There are only two types: CNY (¥) and USD ($).
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt#L9)
- `domesticProviders` Lists 16 domestic suppliers for default CNY currency.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt#L23)
- The default price per transaction is: CNY→0.01, USD→0.001.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt#L43)
- `getDefaultPricing` First press "provider:model" to match the built-in table exactly.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt:207`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt#L207)
- When there is an exact match on a miss, fallback by model name (same currency is preferred), provider coverage, and finally zero pricing at home and abroad.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt:232`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt#L232)
- When the model name is rolled back, the candidate with the same currency as the domestic and foreign attributes of the provider will be given priority.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt:218`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelPricingDefaultsCollect.kt#L218)
- `ScrapedModelPricingRowsCollect.rows` Yes `|` Delimited raw pricing rows (provider\|model\|billingMode\|inputPerM\|outputPerM\|cachedOrCount\|currency), merged by multiple triple-quoted string blocks.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ScrapedModelPricingRowsCollect.kt:4`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ScrapedModelPricingRowsCollect.kt#L4)
- The DeepSeek price block is marked "Synced with DeepSeek official pricing on 2026-05-07"; deepseek-chat input 1, output 2, cache 0.02 (CNY/million tokens).
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ScrapedModelPricingRowsCollect.kt:504`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ScrapedModelPricingRowsCollect.kt#L504)
- COUNT billing line example: gpt-4o-mini-tts $0.18 per time.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ScrapedModelPricingRowsCollect.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ScrapedModelPricingRowsCollect.kt#L36)

### Storage, migration and aggregate queries

- `TokenUsageRepository` Is the Room holder (singleton `getInstance`）。
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt#L22)
- `withDatabaseAccess` Protect restore concurrency;`ensureInitialized` To do a one-time migration, it will only be executed if importedAtMs is null.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt#L43)
- importKey= for migration lines `legacy-cumulative:{provider}:{model}`, occurredAtMs=null (the cumulative amount has no occurrence time).
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt:56`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt#L56)
- `record()` It is the persistence entrance.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt#L103)
- `TokenUsageRecordEntity.providerModel` = "$provider:$model"。
  [`app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt#L31)
- token\_usage\_records creates a unique index on importKey.
  [`app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenUsageRecordEntity.kt#L13)
- The joint primary key of token\_stats\_models is (configId, provider, model).
  [`app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt#L7)
- An empty configId indicates model-level pricing (configuration-unscoped).
  [`app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/TokenStatsModelEntity.kt#L10)
- `TokenUsageDao.insertRecord` Conflict policy REPLACE; Aggregation SQL grouped by provider/model/configId, known count = SUM (requestCount if component is non-null).
  [`app/src/main/java/com/ai/assistance/operit/data/dao/TokenUsageDao.kt:100`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/dao/TokenUsageDao.kt#L100)
- `TokenStatsQueryService` Is SQL-backed: only aggregate rows leave Room; rangeData is an independent aggregation query per bucket.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsQueryService.kt:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsQueryService.kt#L66)
- Display models sorted by totals.totalTokens.knownSum in descending order.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsQueryService.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsQueryService.kt#L144)
- `TokenStatsTimeRange` It is a half-open interval \[startMs, endMs), endMs must be greater than startMs.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt#L8)
- Granularity: use 10 minutes for duration ≤12h, 1 hour for duration ≤48h, and 1 natural day for longer duration.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt:53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt#L53)
- The upper limit of the number of buckets is MAX\_BUCKETS=10000. If the limit is exceeded, an error will be thrown to prevent pathological input from overwhelming the memory/UI.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt#L42)
- Bucket boundaries are aligned in local time (10 minutes on the hour, hour on the hour, calendar day 0), advanced with the java.time calendar: hour/day buckets across DST automatically get the correct epoch span of 23/25 hours.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRange.kt#L31)
- Old total migration:`ApiPreferences.readTokenStatsMigrationSnapshot` Collect old keys by token\_input\_/token\_cached\_input\_/token\_output\_/request\_count\_ prefix.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt:493`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt#L493)
- Old keys that failed to decode are skipped and a warning log is logged, allowing the rest of the migration to continue.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt:515`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt#L515)
- Multiple old keys for the same provider:model are merged using ReleasedTokenUsageTotal.plus.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt:538`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt#L538)
- require throws an error when old prices conflict (multiple sets of different settings for the same model).
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt:562`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt#L562)
- The migrated old COUNT price currency is recorded as CNY, otherwise it is recorded as USD.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt:553`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt#L553)

### User pricing settings and display

- `TokenStatsSettingsManager` Support PROVIDER\_MODEL/CONFIG double scope.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt:10`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt#L10)
- `validatePriceValue` Throw an error on non-finite/negative prices.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt#L46)
- TOKEN billing only saves four token unit price fields, and null is stored when it is not TOKEN; COUNT billing only saves pricePerRequest.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt#L72)
- `restoreBuiltInPrice` Remove empty rows after clearing model-level pricing.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt#L125)
- `resetConfigPrice` Remove empty rows after clearing configuration-level pricing.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt:133`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsSettingsManager.kt#L133)
- `TokenStatsPreferences` Stores scalar statistics settings based on DataStore "token\_stats\_preferences".
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt#L15)
- Returns (7.0, true) when no exchange rate is stored, true indicating that the value is an estimate.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt:43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt#L43)
- Default target currency CNY, display unit MILLIONS, active view DAILY.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt#L57)
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt#L67)
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsPreferences.kt#L76)
- `TokenStatsDisplayUnit`: When \<1M, \<1000 will be displayed as is, and if ≥1000, %.1fK will be displayed.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsDisplayUnit.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsDisplayUnit.kt#L19)
- When ≥1M, MILLIONS→%.1fM, BILLIONS→%.3fB, both use Locale.US.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsDisplayUnit.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsDisplayUnit.kt#L25)

### Vendor default API configuration and inference parameter defaults

- `ApiProviderConfigCollect` Use ApiProviderType as key to collect the default API configurations of 38 providers.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L19)
- 6 API Keys are not required: OPENAI\_CODEX, LMSTUDIO, OLLAMA, OPENAI\_LOCAL, MNN, LLAMA\_CPP.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L40)
- `requiresApiKey`: If the configuration does not require it, simply set false, otherwise the loopback endpoint will also be considered unnecessary.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:318`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L318)
- When providerTypeId is unknown, fallback to `!isLoopbackEndpoint(apiEndpoint)`。
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:326`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L326)
- The loopback host contains localhost/127.0.0.1/::1/0.0.0.0/10.0.2.2 (covers the Android emulator).
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:359`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L359)
- DEEPSEEK provides two optional endpoints: Chat Completions and Responses; ZHIPU provides four optional endpoints: domestic standard/domestic coding/international standard/international coding.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt:79`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ApiProviderConfigCollect.kt#L79)
- `ModelThinkingConfigDefaultsCollect.DEFAULT_JSON` is an array of default rules for inference parameters by vendor.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L8)
- The control has three states: levels (multi-level adjustable), toggle\_only (switch only), and unsupported (not supported).
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L15)
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L137)
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L29)
- mnn-llama-template-thinking-toggle provides the default thinking switch for MNN/LLAMA\_CPP - Note: MNN and LLAMA\_CPP end-side inference engines have been**Stop maintenance**, this rule is reserved for historical compatibility only.
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:318`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L318)
- `forProvider(providerTypeId)` Case-insensitive filtering rules, strip providers/providerTypeIds field when returned; empty provider returns "\[\]".
  [`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:406`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L406)

## key symbols

- `ProviderUsageSnapshot`: Normalized usage snapshot, nullable component + reporting semantics (null=unknown, completeSnapshot, cacheWriteSeparateBilling, reasoningIncludedInOutput).
- `ProviderUsageNormalizer`: Seven-way vendor parser (openAiChatCompletions/openAiResponses/anthropic/gemini/local/toolPkg, etc.).
- `TokenCostCalculator`: Cost calculation (TOKEN/COUNT dual mode, saturated addition, currency conversion).
- `TokenPriceResolver`: Pricing analysis (user setting priority, built-in table cover, unit price fallback chain).
- `PricingSource`: Pricing source three states (BUILT\_IN/USER/UNKNOWN).
- `BillingMode`: Billing mode (TOKEN by token / COUNT by time); fromString cannot parse the default TOKEN.
  [`app/src/main/java/com/ai/assistance/operit/data/model/BillingMode.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/BillingMode.kt#L15)
- `DefaultModelPricingCollect`: Built-in pricing query entry (exact matching→model name fallback→provider full disclosure→zeroPricing).
- `ScrapedModelPricingRowsCollect`: Hardcoded to capture the original rows of the price list.
- `TokenUsageRepository`: Room accounting entrance (single case, one-time migration, record).
- `TokenStatsQueryService`: Aggregation query (overviewData/rangeData/activityData), SQL-backed.
- `TokenStatsSettingsManager`: User pricing CRUD (PROVIDER\_MODEL/CONFIG double scope).
- `TokenStatsTimeRange` / `TokenStatsTimeRanges`: Half-open interval and time bucket calculation (local time alignment, DST adaptive).
- `TokenStatsPreferences`:DataStore scalar settings (Exchange/Currency/Display Units/View/Time Range).
- `TokenStatsDisplayUnit`: token quantity display unit (MILLIONS/BILLIONS).
- `ReleasedProviderModelKeyDecoder`:released era provider\_model old key decoded.
- `TokenUsageLegacyNormalizer`:v20→v21 The missing cacheWrite history line is fixed (only the memory shape is changed).
- `ApiProviderConfigCollect`:38 Vendor default API configuration.
- `ModelThinkingConfigDefaultsCollect`: Inference parameter default rule (forProvider).

## call chain

1. **input**: Each supplier chat provider will hand over the supplier's original usage JSON at the end of stream collection. `TokenTrackingAIService.finish()`;finish() merges reasoningTokens into output (saturated addition) when reasoningIncludedInOutput==false, persists cacheWriteTokens to 0L when cacheWriteSeparateBilling=false, and uses markPersisted() to ensure that a single record is only persisted once.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt:287`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/TokenTrackingAIService.kt#L287)
2. **Process**：`ProviderUsageNormalizer` Normalize usage by vendor to `ProviderUsageSnapshot`；`TokenUsageRepository.record()` Write to Room(token\_usage\_records); on first startup `ensureInitialized()` Migrate the old DataStore total key to importKey=`legacy-cumulative:{provider}:{model}` line of history.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt:103`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenUsageRepository.kt#L103)
3. **output**: Statistics page call `TokenStatsQueryService.rangeData()` / `overviewData()`, SQL aggregates by provider/model/configId;`TokenPriceResolver` Analyze pricing according to "User setting priority, built-in table to cover the bottom";`TokenCostCalculator` Calculate costs and convert into target currency;`TokenStatsTimeRanges` Cut time ranges into presentation buckets.
  [`app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsQueryService.kt:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/stats/TokenStatsQueryService.kt#L66)

## Source

- Seed catalog:`app/src/main/java/com/ai/assistance/operit/data/stats/`(15 .kt),`app/src/main/java/com/ai/assistance/operit/data/collects/`(4 .kt), source code commit `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`。
- Association caller/callee:`api/chat/llmprovider/TokenTrackingAIService.kt`(account settled),`data/preferences/ApiPreferences.kt`(Old total migration),`data/model/`(BillingMode/Entity/ProviderIdentityUtils),`data/dao/TokenUsageDao.kt`(Aggregation SQL).
- List of facts:`data-stats-pricing.facts.json`(208 atomic facts); code walkthrough:`data-stats-pricing.quality.json`(9 points: Warning 5 / Recommendation 4).
