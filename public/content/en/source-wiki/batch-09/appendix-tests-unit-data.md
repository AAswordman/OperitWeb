# appendix-tests-unit-data (unit tests·data)

> Seed:`app/src/test/java/com/ai/assistance/operit/data/`(36 files, 35 test classes, 332 `@Test`, about 4,188 lines)@ `dbf71916`
>
> Note: There is no independent one under the test tree `db/`、`repo/` Directory, database and warehouse related tests fall in `data/db/`(Room migration),`data/repository/`(warehouse persistence),`data/recovery/`(Database Health) three subdirectories are covered on this page.

## Overview

This is the complete set of JVM unit tests for the data layer (model, API client, preferences, statistics, database, backup, recovery, MCP configuration import). All 332 tests are run on `app/src/test`(JUnit4 unit test source set), without Android instrumentation.

Android framework classes only appear in two places: one is used `Mockito.mock` forgery `Context`（[`app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt#L48)）。

Another place uses JDK dynamic proxy to fake `SupportSQLiteDatabase`（[`app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt#L27)）。

The testing style is three types of assertions: model package 17 file assertions data class default value and copy;`MessageEntity`、`MessageVariantEntity`、`ChatEntity`、`ChatMessage` Assert that bidirectional conversion does not lose fields; stats package `ProviderUsageNormalizer` Asserts the "unknown → null, confirmed 0 → 0" normalized contract of each manufacturer's usage.

## A quick look at AI

- **Core symbol list**：CodexOAuthTokenResponse、CodexUsageClient、isSupportedSnapshotPackageName、AppDatabase.MIGRATION_20_21、McpConfigImportParser、AITool、ApiKeyFormatValidator、ApiKeyInfo、ChatEntity、ChatHistory、ChatMessage、ChatMessageTimestampAllocator、ChatMessageDisplayMode、FunctionType、MemoryAutoSaveCandidate、MessageEntity、MessageVariantEntity、BillingMode、ModelParameter、PromptTag、ProviderIdentityUtils、remapDeletedConfigReferences、ModelConfigManager、ThemeScopeMigrationPolicy、ThemeTargetOperationCoordinator、RoomDatabaseHealthManager、decodePersistedAvatarConfigs、JvmSupportSQLiteDatabase、ProviderUsageNormalizer、ReleasedProviderModelKeyDecoder、TokenActivityAggregator、TokenCostCalculator、formatTokenCount、tokenStatsPriceScopeForConfigId、TokenStatsTimeRanges。
- **main entrance**: JUnit4 runner scan `app/src/test` down `@Test` Method; used for coroutine testing `runTest` / `runBlocking` drive.
- **Data flow in one sentence**: Construct the object under test (or fake DataStore/database) → call the function under test → `org.junit.Assert` Assert return values, exceptions, or emission sequences.

## core mechanism

### 1\. Test dependencies and stub selection

JUnit 4.13.2 by `testImplementation` introduce ([`app/build.gradle.kts:759`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/build.gradle.kts#L759)）。

JVM testing cannot use the org.json stub that comes with Android (its method throws a Stub exception), so the real `org.json:json:20240303`（[`app/build.gradle.kts:768`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/build.gradle.kts#L768)）。

ProviderUsageNormalizerTest parsing `JSONObject` Just rely on this real dependency ([`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L30)）。

For coroutine testing `kotlinx-coroutines-test`：`transitionsAreSerialized` use `runTest` driver([`app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinatorTest.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinatorTest.kt#L15)）。

`advanceUntilIdle` Advance virtual time ([`app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinatorTest.kt:41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinatorTest.kt#L41)）。

assert two `runTransition` serialize([`app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinatorTest.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeTargetOperationCoordinatorTest.kt#L22)）。

Requires Android `Context` Where to use `Mockito.mock`, does not start Robolectric([`app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt#L48)）。

### 2\. Database migration: only record SQL without running the database

`migration20To21CreatesMessageIndexesExpectedByRoom` Directly drive production migration objects `AppDatabase.MIGRATION_20_21` of `migrate`（[`app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt#L14)）。

Assert that migration executes two `CREATE INDEX`：`index_messages_chatId` with `index_messages_chatId_timestamp`（[`app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt#L19)）。

incoming `SupportSQLiteDatabase` by `recordingDatabase` Forge with JDK dynamic proxy ([`app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt#L27)）。

The agent only records a single parameter `execSQL` call([`app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt#L31)）。

Other method calls throw `UnsupportedOperationException`（[`app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt#L40)）。

`JvmSupportSQLiteDatabase` is another, heavier test double: a pure JVM minimal `SupportSQLiteDatabase` implement ([`app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt#L29)）。

It is based on sqlite-jdbc and is used to directly drive production `Migration` of `migrate` variant ([`app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt#L19)）。

It only implements those used by the migration path `execSQL`（[`app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt#L31)）。

The rest of the methods `unsupported` Throw `UnsupportedOperationException`（[`app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt:182`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt#L182)）。

`open` use `jdbc:sqlite:` The connection string opens the database ([`app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt:188`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/JvmSupportSQLiteDatabase.kt#L188)）。

### 3\. Normalized semantics: the distinction between unknown and zero

Class annotation for ProviderUsageNormalizerTest sets the contract: Unknown (missing field) → `null`; Confirm 0 → 0 ([`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L14)）。

OpenAI chat response carrying `cached_tokens`（[`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L33)）。

After split `uncachedInputTokens`=800、`cachedInputTokens`=200（[`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L39)）。

When details are missing `uncachedInputTokens` with `cachedInputTokens` All are `assertNull`, the total amount will be accepted ([`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L89)）。

Anthropic `input_tokens` Does not contain cache component ([`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L16)）。

Cache creation is billed independently (`cacheWriteSeparateBilling`，[`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L183)）。

Gemini's `candidatesTokenCount` Does not contain `thoughtsTokenCount`, think of tokens billed on a per-output basis ([`app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt:238`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ProviderUsageNormalizerTest.kt#L238)）。

### 4\. Configuration and theme: pure function + fake DataStore

`remapDeletedConfigReferences` is a pure function: functions referencing deleted configurations are remapped to `default`（[`app/src/test/java/com/ai/assistance/operit/data/preferences/FunctionalConfigMappingRepairTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/FunctionalConfigMappingRepairTest.kt#L16)）。

ModelConfigSummariesFlowTest fakes the entire `DataStore`:Private class `TestPreferencesDataStore` use `MutableStateFlow` Undertake reading and writing ([`app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt#L74)）。

After creating/renaming `configSummariesFlow` Launch 3 times in sequence ([`app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ModelConfigSummariesFlowTest.kt#L52)）。

`ThemeScopeMigrationPolicy` of `shouldCopyLegacyThemeToDefaultCharacter` Override the idempotent condition of "it will not run again after migration once" ([`app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicyTest.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/preferences/ThemeScopeMigrationPolicyTest.kt#L65)）。

### 5\. Timeframes and DST

TokenStatsTimeRangeTest Overrides the DST boundaries of calendar buckets.

`granularityFor` Select granularity by duration: within 48 hours `TEN_MINUTES`/`HOURLY`（[`app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt#L42)）。

49 hours and above `DAILY`（[`app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt#L48)）。

There are only 23 hour buckets on the New York spring switching day (`bucketStarts`，[`app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt#L69)), 25 fall calendar days, twice at local 01:00 ([`app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt#L94)）。

Bucket boundaries are half-open semantics: range end `endMs` itself does not belong to any bucket,`bucketIndexOf` Return `assertNull`（[`app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt:147`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsTimeRangeTest.kt#L147)）。

## key symbols

- CodexOAuthTokenResponse `requireComplete`: Returns itself with all four fields ([`app/src/test/java/com/ai/assistance/operit/data/api/CodexOAuthTokenResponseTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/api/CodexOAuthTokenResponseTest.kt#L16)）。
- `refreshToken` Throws when is null `IllegalArgumentException`（[`app/src/test/java/com/ai/assistance/operit/data/api/CodexOAuthTokenResponseTest.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/api/CodexOAuthTokenResponseTest.kt#L20)）。
- `CodexUsageClient` of `parseUsage`: Codex usage JSON parsing ([`app/src/test/java/com/ai/assistance/operit/data/api/CodexUsageClientTest.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/api/CodexUsageClientTest.kt#L18)）。
- Main window 604800s/used 52% of the time `fiveHourWindow` is empty ([`app/src/test/java/com/ai/assistance/operit/data/api/CodexUsageClientTest.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/api/CodexUsageClientTest.kt#L62)）。
- `isSupportedSnapshotPackageName`: Snapshot package name prefix whitelist ([`app/src/test/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManagerTest.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManagerTest.kt#L11)）。
- `McpConfigImportParser` of `parse`: MCP configuration import parsing ([`app/src/test/java/com/ai/assistance/operit/data/mcp/McpConfigImportParserTest.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/mcp/McpConfigImportParserTest.kt#L36)）。
- remote entry `connectionType` for `httpStream`（[`app/src/test/java/com/ai/assistance/operit/data/mcp/McpConfigImportParserTest.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/mcp/McpConfigImportParserTest.kt#L47)）。
- `ApiKeyFormatValidator` of `isValid`: Reject non-ASCII and whitespace characters ([`app/src/test/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidatorTest.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidatorTest.kt#L15)）。
- `hasUsableKey` Determine key pool availability ([`app/src/test/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidatorTest.kt:45`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidatorTest.kt#L45)）。
- chat entity `displayOrder` The default is equal to `-createdAt`（[`app/src/test/java/com/ai/assistance/operit/data/model/ChatEntityTest.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/ChatEntityTest.kt#L64)）。
- `ChatMessageTimestampAllocator` of `next`: global monotonic timestamp ([`app/src/test/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocatorTest.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/ChatMessageTimestampAllocatorTest.kt#L15)）。
- `toChatMessage`:Unknown displayMode fallback `NORMAL`（[`app/src/test/java/com/ai/assistance/operit/data/model/MessageEntityTest.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/MessageEntityTest.kt#L115)）。
- `applyTo` write variant back `ChatMessage`（[`app/src/test/java/com/ai/assistance/operit/data/model/MessageVariantEntityTest.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/MessageVariantEntityTest.kt#L69)）。
- `BillingMode` of `fromString`:Illegal input default `TOKEN`（[`app/src/test/java/com/ai/assistance/operit/data/model/MiscModelTest.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/MiscModelTest.kt#L21)）。
- `ParameterValueType` Exactly 5 values ([`app/src/test/java/com/ai/assistance/operit/data/model/ModelParameterTest.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/ModelParameterTest.kt#L109)）。
- `TagType` Exactly 4 values ([`app/src/test/java/com/ai/assistance/operit/data/model/PromptTagTest.kt:62`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/PromptTagTest.kt#L62)）。
- `hasIndependentCacheWriteBilling`: Cache write independent billing determination ([`app/src/test/java/com/ai/assistance/operit/data/model/ProviderIdentityUtilsTest.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/model/ProviderIdentityUtilsTest.kt#L31)）。
- `RoomDatabaseHealthManager` of `isIndexOnlyQuickCheckFailure`: Index damage can be repaired ([`app/src/test/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManagerTest.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManagerTest.kt#L11)）。
- `decodePersistedAvatarConfigs`: Avatar configuration decoding error tolerance ([`app/src/test/java/com/ai/assistance/operit/data/repository/AvatarConfigPersistenceTest.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/repository/AvatarConfigPersistenceTest.kt#L40)）。
- `TokenCostCalculator` of `currentCost`: Billed based on split price ([`app/src/test/java/com/ai/assistance/operit/data/stats/TokenCostCalculatorTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenCostCalculatorTest.kt#L12)）。
- `saturatedAdd` overflow clamp ([`app/src/test/java/com/ai/assistance/operit/data/stats/TokenCostCalculatorTest.kt:188`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenCostCalculatorTest.kt#L188)）。
- `formatTokenCount`: token number compact format ([`app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsDisplayUnitTest.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsDisplayUnitTest.kt#L12)）。
- `tokenStatsPriceScopeForConfigId`: Pricing scope determination ([`app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsPriceScopeTest.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/TokenStatsPriceScopeTest.kt#L13)）。
- `ReleasedProviderModelKeyDecoder` of `decodeOrNull`:Vendor Model Key Decode([`app/src/test/java/com/ai/assistance/operit/data/stats/ReleasedProviderModelKeyDecoderTest.kt:16`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/test/java/com/ai/assistance/operit/data/stats/ReleasedProviderModelKeyDecoderTest.kt#L16)）。

## call chain

1. **input**:JUnit4 runner discovery `app/src/test` Next 35 test categories, 332 `@Test` Method; coroutine use case `runTest` / `runBlocking` Enter the coroutine scope.
2. **Process**: The object under test is constructed directly (data class/parser/normalizer); when external dependencies are required, three types of avatars are used - JDK dynamic proxy (`AppDatabaseMigrationTest.recordingDatabase`), private `DataStore` implement (`TestPreferencesDataStore`）、`Mockito.mock(Context)`;For database migration testing `JvmSupportSQLiteDatabase` Really run SQLite.
3. **output**：`org.junit.Assert` assert(`assertEquals`/`assertTrue`/`assertNull`/`expected` Exception);`ModelConfigSummariesFlowTest` use `Channel` collect `Flow` Asserted after the emission sequence.

## Source

- `app/src/test/java/com/ai/assistance/operit/data/api/CodexOAuthTokenResponseTest.kt`
- `app/src/test/java/com/ai/assistance/operit/data/api/CodexUsageClientTest.kt`
- `app/src/test/java/com/ai/assistance/operit/data/backup/RawSnapshotBackupManagerTest.kt`
- `app/src/test/java/com/ai/assistance/operit/data/db/AppDatabaseMigrationTest.kt`
- `app/src/test/java/com/ai/assistance/operit/data/mcp/McpConfigImportParserTest.kt`
- `app/src/test/java/com/ai/assistance/operit/data/model/`(17 Files: AIToolTest, ApiKeyFormatValidatorTest, ApiKeyInfoTest, AttachmentInfoTest, ChatEntityTest, ChatHistoryTest, ChatMessageDisplayModeTest, ChatMessageTest, ChatMessageTimestampAll ocatorTest, FunctionTypeTest, MemoryAutoSaveCandidateTest, MessageEntityTest, MessageVariantEntityTest, MiscModelTest, ModelParameterTest, PromptTagTest, ProviderIdentityUtilsTest)
- `app/src/test/java/com/ai/assistance/operit/data/preferences/`(4 files: FunctionalConfigMappingRepairTest, ModelConfigSummariesFlowTest, ThemeScopeMigrationPolicyTest, ThemeTargetOperationCoordinatorTest)
- `app/src/test/java/com/ai/assistance/operit/data/recovery/RoomDatabaseHealthManagerTest.kt`
- `app/src/test/java/com/ai/assistance/operit/data/repository/AvatarConfigPersistenceTest.kt`
- `app/src/test/java/com/ai/assistance/operit/data/stats/`(8 files: JvmSupportSQLiteDatabase, ProviderUsageNormalizerTest, ReleasedProviderModelKeyDecoderTest, TokenActivityAggregatorTest, TokenCostCalculatorTest, TokenStatsDisplayUnitTest, TokenStatsPriceScopeTest, TokenStatsTimeRangeTest)
- `app/build.gradle.kts`(test dependency declaration),`gradle/libs.versions.toml`(JUnit version number)
