# Model and API Configuration (Preferences)

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about: where Operit stores "which model to connect to, which Key to use, and how to adjust parameters" and how to read and write it.

The core is `ModelConfigManager`: Each set of model configurations (supplier type, Key, endpoint, model name, temperature and other parameters) created by the user on the settings page will be serialized into JSON and stored in a file named `model_configs` Proprietary DataStore.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:38`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L38)

Three key points should be laid out first:

1. **Configure multiple sets to coexist**: Configuration ID list is recorded in `config_list`, each set of configuration has an independent JSON, the key is `config_{id}`. Various functions (chat, summary, etc.) `FunctionalConfigManager` Bind to a certain set of configurations, rather than hard-coding which set to use.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L66)
2. **There are two management methods for Key**:Single Key(`apiKey` field) and Key pool (`apiKeyPool` plus rotation). The key pool supports selecting keys based on availability tags.
   [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L107)
3. **Sensitive storage water levels vary**: The model API Key is a plain text JSON entry; the Codex’s OAuth credentials are gone. `EncryptedSharedPreferences` Encrypted storage; the bearer token of the external HTTP service is also in clear text. See "Core Mechanic 4" for details.

This page only covers model and API configuration related files:`ApiPreferences` The model default constants in `api_settings` storage,`ModelConfigManager` full set,`CodexAuthPreferences`、`ExternalHttpApiPreferences`、`FreeUsagePreferences`、`EnvPreferences`, versioned DataStore base,`FunctionalConfigManager`. Preferences such as character cards, themes, voices, memory searches, etc. are taken care of by the sibling entries.

## A quick look at AI

- Core symbols:`ModelConfigManager`(Configuration manager),`ModelConfigData`(configuration data body),`ApiProviderType`(38 supplier enumerations),`ApiKeyInfo`(Key pool entry),`FunctionalConfigManager`(Function→Configuration Mapping),`CodexAuthPreferences`(Codex encryption credentials),`ExternalHttpApiPreferences`(External HTTP service configuration),`FreeUsagePreferences`(free quota withdrawal),`EnvPreferences`(toolkit environment variables)
- Main entrance: for reading `getModelConfig(configId)` / `getModelConfigFlow(configId)`; for writing `saveModelConfig` with various `update*` Method, the bottom layer is unified `updateConfigInternal` affairs
- Data flow in one sentence: Settings page UI → `ModelConfigManager.update*` → `model_configs` DataStore（`config_{id}` Keyed to JSON)→Business layer manager `getModelConfigFlow` Subscribe to changes → `AIServiceFactory` press `ApiProviderType` Construct the supplier client to send the request.

## core mechanism

### 1\. Storage base: versioned DataStore

`model_configs` by `versionedPreferencesDataStore` Create,preference schema current version is 4.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:39`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L39)

When upgrading the version, it will be executed cyclically from version to version according to the version number. `migrate`, until tied `currentVersion`; The contents of the four migrations are: v0 creates a new default configuration when the configuration list is empty, v1 completes the built-in rules according to the supplier for the configuration with empty thinking rules, v2 replaces the old reasoning rules of OpenAI Chat, and v3 adds responses thinking rules for DeepSeek.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L84)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:97`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L97)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:293`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L293)

The schema version number is stored in `__operit_preferences_schema_version` key; read a version higher than the runtime and throw it directly `PreferencesSchemaVersionTooNewException`, reject downgraded reads.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:13`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L13)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L72)

JSON parser enabled `ignoreUnknownKeys` with `isLenient`, unknown fields are ignored directly to ensure that old version data can be read.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:92`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L92)

### 2\. Add, delete, modify and check configurations

- **Lookup list**：`configListFlow` Expose all configuration IDs with Flow;`configSummariesFlow` Expose summary list, the main interface model selector continuously collects it, and the configuration page is refreshed without re-entering after modification.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:427`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L427)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:436`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L436)
- **Read single item**：`getModelConfigFlow(configId)` Return to Flow version,`getModelConfig(configId)` Return the suspended function version.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:565`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L565)
- **New**：`createConfig` use `UUID.randomUUID` Generate ID, the default supplier for new configuration is `OPENAI_GENERIC`(OpenAI compatible custom endpoint) and append the new ID to `config_list`。
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:594`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L594)
- **Delete**：`deleteConfig` Deletion is prohibited with ID `default` Default configuration; called before deletion `remapDeletedConfigReferences`, point all functions that reference this configuration back to the default configuration; finally `preferences.remove` delete `config_{id}` Log and return a list of affected features.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:622`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L622)
- **update**: All write operations are performed uniformly `updateConfigInternal`——once `edit` The transaction reads the existing configuration, applies the transformation function, and writes back JSON. Atomicity is guaranteed by the DataStore transaction.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L528)

### 3\. API Key: Single Key and Key Pool

`ModelConfigData` There are four sets of Key related fields:`useMultipleApiKeys` Main switch (off by default),`apiKeyPool`（`ApiKeyInfo` list, empty by default),`currentKeyIndex`(default 0),`keyRotationMode`(Default `ROUND_ROBIN`, support `ROUND_ROBIN` / `RANDOM`）。
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L107)
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L110)

`ApiKeyInfo` Each record Key's id, key, name, enable switch, availability status, accumulated usage, last usage time and number of consecutive errors.
[`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt:27`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt#L27)

Availability only `UNTESTED` / `AVAILABLE` / `UNAVAILABLE` Three states.
[`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt#L11)

`updateSingleApiKey` When writing a single Key, the multi-Key mode is forced to turn off.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:582`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L582)

`updateConfigKeyIndex` Advance the current Key index,`updateApiKeyPoolSettings` Whole replacement of multi-key switches and key pools.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:578`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L578)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:794`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L794)

Key format check in `ApiKeyFormatValidator`：`normalize` trim first;`isValid` Only requires non-empty characters and all characters falling within printable ASCII (`0x21..0x7E`), no vendor format verification is performed.
[`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt#L11)
[`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt:6`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt#L6)

`hasUsableKey` Decision logic: Single Key mode only looks at `config.apiKey`;If there is a Key whose availability has been tested in Key pool mode, it will only be marked as `AVAILABLE` , otherwise all enabled Keys will be recognized.
[`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt#L21)
[`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt#L25)

### 4\. Sensitive configuration storage (key points)

**Model API Key plain text download**：`ModelConfigData` Holistic Sutra `json.encodeToString` After serialization, it is written directly to the DataStore without any encryption. Codex OAuth credentials are stored encrypted in the same directory, and the security levels of the two are inconsistent.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:524`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L524)

**Codex OAuth credential encrypted storage**：`CodexAuthPreferences` Use `EncryptedSharedPreferences`, the repository is named `codex_oauth_credentials`；MasterKey use `AES256_GCM`, key encryption `AES256_SIV`, value encryption `AES256_GCM`。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L107)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L150)

`CodexAuthState` contains `accessToken`、`refreshToken`、`expiresAtMillis`、`accountId`, and optional `residency` with `email`；`save` It is required that the three required fields are non-empty and the expiration time is greater than 0.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L15)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L34)

Reading encrypted storage encountered `SecurityException`(For example, the Keystore is lost after backup and restoration),`readState` The entire storage will be deleted and rebuilt to ensure that the settings page can be opened at the expense of the user being logged out.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:68`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L68)

**External HTTP service token plain text**：`ensureBearerToken` Automatically generate when token is empty (UUID without horizontal lines) and store in clear text `external_http_api_preferences`;For port `setPort` Writing, requires 1\~65535.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L55)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L47)

**Import and export also handle plain text Key**：`exportAllConfigs` Export all configurations (including Key plain text) as JSON strings;`importConfigs` Only verify that the id/name is not empty or drop the disk, and the existing ID will be overwritten directly.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:1117`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L1117)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:1139`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L1139)

### 5\. Reasoning effort configuration

`thinkingConfigurations` Save thinking rules JSON,`thinkingOptionId` Save the currently selected gear ID.
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L137)

Built-in rules are provided by `ModelThinkingConfigDefaults.forProvider` Filter by vendor: from built-in `DEFAULT_JSON` Litiao `providers` or `providerTypeIds` Hit the current supplier's rule and return after stripping these two fields. For example `openai-chat-reasoning-effort` Applicable to `OPENAI` / `OPENAI_GENERIC`, use `modelRegex` Match the inference model and provide low / medium / high and other gears.
[`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:400`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L400)
[`app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt#L9)

When the supplier remains unchanged, edit the configuration to retain the existing rules and user-selected gears (DeepSeek and the endpoint is `/responses` Additional responses rules are added when changing the rules); when switching suppliers, they are reset to the built-in rules and first gear of the new supplier. Correspond `nextThinkingRulesForProvider` with `nextThinkingOptionIdForProvider`。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:394`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L394)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:409`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L409)

### 6\. Model parameters: standard parameters and custom parameters

`StandardModelParameters.DEFINITIONS` Define 7 standard parameters:`max_tokens`(default 4096),`temperature`(default 1.0, range 0~2）、`top_p`(default 1.0, range 0~1）、`top_k`(Default 0 is disabled, range 0~100）、`presence_penalty` / `frequency_penalty`(default 0.0, range -2~2）、`repetition_penalty`(Default 1.0, range 0\~2).
[`app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt#L46)

Each standard parameter is in `ModelConfigData` where corresponds to “value + `*Enabled` Switch" two fields, the switch is turned off by default - the parameters are only actually sent to the API when the switch is turned on.
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L116)

`updateParameters` Write the values ​​and switches of the 7 standard parameters back to the configuration according to the parameter id, and the custom parameters are serialized separately. `customParameters`；`getModelParametersForConfig` The complete parameter list is reversely assembled for UI rendering. If the custom parameter parsing fails, only the log will be recorded without throwing an exception.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:818`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L818)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:978`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L978)

### 7\. Supplier exclusive switch

Each has its own unique ability to be hung in the form of a Boolean switch `ModelConfigData` on, all off by default:`updateGoogleSearch`(Gemini’s Google Search Grounding),`updateDeepSeekWebSearch`(DeepSeek Responses server-side search),`updateCodexWebSearch`(Codex login server search),`updateClaude1hPromptCache`(Claude 1 hour prompt cache),`updateToolCall`(Use the model's native Tool Call instead of XML to call the tool, which is enabled by default).
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:898`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L898)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:917`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L917)

In addition, there is a multimedia pass-through switch (direct processing of pictures/audio/videos, off by default), custom request headers `customHeaders`(Default `{}`), request current limit (number of requests per minute and maximum number of concurrency, default 0 means no limit, when writing `coerceAtLeast(0)`）。
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:178`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L178)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:781`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L781)

Context and summary: Default context 64.0, maximum 200.0, summary token threshold 0.70, summary enabled by default (double trigger by token and 16 messages), after `updateContextSettings` / `updateSummarySettings` Adjust.
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L61)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:923`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L923)

### 8\. Local engine parameters (stop maintenance)

`ApiProviderType.MNN`(MNN local inference engine) with `ApiProviderType.LLAMA_CPP`(llama.cpp local inference engine) are**Stop maintenance**The client-side solution still retains its parameter field in the configuration: MNN's `mnnForwardType`(default 0) and `mnnThreadCount`(default 4); number of threads of llama.cpp (default 4),`llamaContextSize`(default 2048),`llamaGpuLayers`(default 0) etc.
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L40)
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:163`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L163)
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:167`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L167)

`updateApiSettingsFull` Write these local engine parameters while updating the main configuration, and do the following for the number of llama threads/context `coerceAtLeast(1)`,GPU layer number to do `coerceAtLeast(0)`。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:716`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L716)

### 9\. Function→Configuration Mapping

`FunctionalConfigManager` put `FunctionType` mapped to `FunctionConfigMapping`(configuration ID + model index), stored in `functional_configs` DataStore。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt#L32)

`modelName` Supports writing multiple models separated by commas.`modelIndex` Decide which number to use (starting from 0);`getModelByIndex` Fallback to first when out of bounds.
[`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L219)

Fallback to when no mapping is found `default` configuration;`setConfigForFunction` Configuration ID and model index can be specified at the same time;`resetAllFunctionConfigs` Return everything to default with one click.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt:165`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt#L165)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt:194`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt#L194)

### 10\. External HTTP API, free quota, and environment variables

`ExternalHttpApiPreferences` The management app comes with its own external HTTP service switch and port (default `8094`) and bearer token;`ExternalChatHttpAutoStarter` This configuration is read during startup. If it is not enabled or the port is illegal, it will skip auto-start.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L109)
[`app/src/main/java/com/ai/assistance/operit/integrations/http/ExternalChatHttpAutoStarter.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/integrations/http/ExternalChatHttpAutoStarter.kt#L29)

`FreeUsagePreferences` Manage free API quota:`recordUsage` Using exponential backoff, wait 2^(n-1) days after the nth use;`canUseFreeTier` Release today no earlier than next available date.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:135`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L135)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:125`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L125)

It also has a verification file written in the public download directory `Downloads/Operit/usage_verification.dat`, the content is `totalUsage|nextDate` For plaintext splicing, if the comparison is inconsistent at startup, the maximum value of the external and local counts will be used to recover.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:93`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L93)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L120)

`EnvPreferences` Provide environment variables for the toolkit:`getEnv` Check application preferences first (`env_preferences`), no fallback found `System.getenv`;Supports entire table replacement and deletion.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/EnvPreferences.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/EnvPreferences.kt#L24)

`ApiPreferences` The ontology is `api_settings` Share DataStore's reader and writer (double-checked singleton) and provide two constants for creating new default configurations:`DEFAULT_API_ENDPOINT`（`https://api.deepseek.com/v1/chat/completions`) and `DEFAULT_MODEL_NAME`（`deepseek-v4-flash`）。
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt#L47)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt:186`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt#L186)

## key symbols

| symbol | role | Define location |
|---|---|---|
| `ModelConfigManager` | Model configuration manager: addition, deletion, modification, key pool, parameters, thinking gear, import and export | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L52) |
| `ModelConfigData` | Single set of configured data body: Key, endpoint, model, parameters, switch all fields | [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:95`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L95) |
| `ApiProviderType` | 38 vendor enumerations, including MNN/llama.cpp (no maintenance) | [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:7`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L7) |
| `ApiKeyInfo` | Key pool entries: Key, availability, usage, error count | [`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt#L33) |
| `ApiKeyFormatValidator` | Key format verification (printable ASCII) and available Key determination | [`app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt#L5) |
| `StandardModelParameters` | Definition warehouse for 7 standard parameters | [`app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt:40`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt#L40) |
| `ModelConfigSummary` | Simplified configuration for list display (including model index fields) | [`app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt#L206) |
| `FunctionalConfigManager` | Feature → Configuration Mapping (Configuration ID + Model Index) | [`app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt#L66) |
| `CodexAuthPreferences` | Encrypted storage of Codex OAuth credentials | [`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L28) |
| `CodexAuthManager` | Codex login status management: token refresh, logout, and snapshot | [`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L17) |
| `ExternalHttpApiPreferences` | External HTTP service switches, ports, and bearer tokens | [`app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt#L28) |
| `FreeUsagePreferences` | Free quota exponential backoff and external verification file | [`app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt#L14) |
| `EnvPreferences` | Toolkit environment variables (preference takes precedence,`System.getenv` full details) | [`app/src/main/java/com/ai/assistance/operit/data/preferences/EnvPreferences.kt:12`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/EnvPreferences.kt#L12) |
| `versionedPreferencesDataStore` | Versioned DataStore constructor, migration base | [`app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt#L30) |

## Input → Process → Output call chain

**Main chain: model configuration reading and writing**

1. **input**: The user fills in the Key, endpoint, model name, parameter adjustment, and selects the thinking gear on the model configuration page; or the business code initiates a chat request that requires the current configuration.
2. **Process**:UI call `ModelConfigManager` of `update*` methods (such as `updateModelConfig`、`updateParameters`、`updateThinkingOptionId`), Unification Scripture `updateConfigInternal` at once `edit` Read-modify-write in transaction `model_configs`；`ApiConfigDelegate` by `flatMapLatest(getModelConfigFlow)` Subscribe to configuration changes, and the downstream automatically refreshes as soon as the configuration is switched.
   [`app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt#L528)
   [`app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt:217`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt#L217)
3. **output**：`ModelConfigData`(Key, endpoint, model, parameters, thinking gear, supplier switch) enter the request pipeline,`AIServiceFactory` press `ApiProviderType` Construct the corresponding supplier client; each function is `FunctionalConfigManager` Find the configuration ID and model index bound to you.

**Codex authentication chain**

1. **input**: The user completes the ChatGPT OAuth login and gets the access/refresh token.
2. **Process**：`CodexAuthManager.saveLoginTokens` Parse JWT claim (accountId, expiration time) → `CodexAuthPreferences.save` Encrypted disk placement;`getValidAccessToken` Only in less than 5 minutes before expiration `Mutex` Refresh, otherwise directly reuse.
   [`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L32)
   [`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L57)
3. **output**: A valid access token for the Codex provider client to call;`fetchUsage` After success, save the usage snapshot `CodexUsagePreferences`。
   [`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L115)

**External HTTP service chain**

1. **input**: The user turns on the external HTTP API switch and sets the port in the settings.
2. **Process**：`ExternalHttpApiPreferences` Persistence switch/port/token;`ExternalChatHttpAutoStarter` Read at startup, skipped if not enabled or illegal port.
3. **output**: The local HTTP service is started on the configured port, and external calls are authenticated by bearer token.

## Source

- `app/src/main/java/com/ai/assistance/operit/data/preferences/ModelConfigManager.kt` —— Model configuration manager (reading and writing, key pool, parameters, thinking gear, import and export, migration)
- `app/src/main/java/com/ai/assistance/operit/data/model/ModelConfigData.kt` —— `ModelConfigData`、`ApiProviderType`、`ModelConfigDefaults`、`ModelConfigSummary`
- `app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyInfo.kt` ——Key pool entry and availability tri-state
- `app/src/main/java/com/ai/assistance/operit/data/model/ApiKeyFormatValidator.kt` ——Key format verification
- `app/src/main/java/com/ai/assistance/operit/data/model/StandardModelParameters.kt` —— 7 standard parameter definitions
- `app/src/main/java/com/ai/assistance/operit/data/preferences/ApiPreferences.kt` —— `api_settings` Storage and model default constants
- `app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt` —— Codex OAuth encrypted credential storage
- `app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt` —— Codex login status management (caller)
- `app/src/main/java/com/ai/assistance/operit/data/preferences/ExternalHttpApiPreferences.kt` ——External HTTP service configuration
- `app/src/main/java/com/ai/assistance/operit/data/preferences/FreeUsagePreferences.kt` ——Free quota withdrawal
- `app/src/main/java/com/ai/assistance/operit/data/preferences/EnvPreferences.kt` ——Toolkit environment variables
- `app/src/main/java/com/ai/assistance/operit/data/preferences/VersionedPreferencesDataStore.kt` —— Versioned DataStore migration base
- `app/src/main/java/com/ai/assistance/operit/data/preferences/FunctionalConfigManager.kt` —— Function → Configuration Mapping
- `app/src/main/java/com/ai/assistance/operit/data/collects/ModelThinkingConfigDefaultsCollect.kt` ——Built-in thinking rules
- `app/src/main/java/com/ai/assistance/operit/services/core/ApiConfigDelegate.kt` ——Configure subscription and placement (caller)
- `app/src/main/java/com/ai/assistance/operit/integrations/http/ExternalChatHttpAutoStarter.kt` —— External HTTP service starts automatically (caller)
