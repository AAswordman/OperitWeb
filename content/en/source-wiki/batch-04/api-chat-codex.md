# Codex Supplier

## Overview

- This page covers `api/chat/llmprovider/CodexProvider.kt`(Line 303): Supplier implementation of the OpenAI Codex account system. It does not use API Key, but uses OAuth login status (access token) to adjust the Codex-specific Responses endpoint.
- In one sentence:`CodexProvider` Inherited from `OpenAIResponsesProvider`(General implementation of Responses API), only three things are changed - authentication header (Codex account ID, etc.), request body fine-tuning (off store, off parallel tool calling, model name mapping), model whitelist and directory parsing.

## A quick look at AI

- **core symbols**：`CodexProvider`(supplier),`CodexAccessTokenProvider`(OAuth token supply),`CodexModelPolicy`(model whitelist),`CodexModelVariant`（`-fast` suffix mapping),`CodexModelListFetcher`(Model directory pulling/parsing),`CodexOAuthProtocol`(endpoint constant),`CodexAuthManager`(Login state).
- **main entrance**：`customizeFinalRequestObject()`(Customized request body),`applyAuthenticationHeaders()`(Authentication header),`getModelsList()`(model list).
- **Data flow in one sentence**: OAuth access token as API Key → Add Codex account ID, etc. to the request header → Add Codex-specific fields to the request body → Responses endpoint → web\_search result transfer `<search provider="codex">` XML display.

## core mechanism

- **OAuth authentication**：`CodexAccessTokenProvider.getApiKey()` Return directly `authManager.getValidAccessToken()`；`getCandidateKeyCount()` Returns 0 or 1 according to login status (used for key rotation logic).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L17)
- **Codex exclusive request header**: Added based on the parent authentication header `ChatGPT-Account-ID`(Can’t get it and throw it away `IllegalStateException`）、`originator: operit`、`User-Agent: Operit/<版本>`, random `session-id`, and optionally `x-openai-internal-codex-residency`(data residency).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L54)
- **Request body customization**：`store=false`(The server does not archive),`parallel_tool_calls=false`(disable parallel tool calls);`include` array constant addition `reasoning.encrypted_content`, add it when starting an online search `web_search_call.action.sources`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L67)
- **Internet search tool injection**：`enableWebSearch=true` time `appendWebSearchTool()` Append to tools `{"type":"web_search"}` juxtapose `tool_choice=auto`; If it already exists, it will not be added again.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:124`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L124)
- **Search results display**：`formatResponsesWebSearchDisplayXml()` only handle `web_search_call` entry, spell the query word with the source `<search provider="codex" action status>` XML is rendered to the UI; both query and source return null.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L90)
- **Model whitelist**：`CodexModelPolicy.allows()` Explicitly allow gpt-5.5 / gpt-5.3-codex-spark / gpt-5.4 / gpt-5.4-mini, explicitly block gpt-5.5-pro and gpt-5.6, and reject the pro inference mode, and the rest `gpt-x.y` Only versions \> 5.4 are released.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L201)
- **-fast variant mapping**：`CodexModelVariant` put `xxx-fast` mapped to `xxx`, request rewriting when mapping is successful `model` and add `service_tier=priority`(Priority service level).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:223`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L223)
- **Model catalog**：`CodexModelListFetcher.getModelsList()` GET pull `MODEL_CATALOG_ENDPOINT`(OpenCode model directory format),`parseModels()` It is required that there be `openai.models`, after filtering the whitelist, put `experimental.modes` Each mode of expands into `$id-$mode` Variants.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:237`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L237)

## key symbols

| symbol | Description |
|---|---|
| `CodexProvider` | Codex Supplier,`ApiProviderType.OPENAI_CODEX` |
| `CodexAccessTokenProvider` | OAuth access token provider |
| `CodexModelPolicy` | Model whitelist/version gating |
| `CodexModelVariant` | `-fast` Suffix → real model id + priority level |
| `CodexModelListFetcher` | Model directory pulling and parsing |
| `CodexOAuthProtocol` | `CODEX_RESPONSES_ENDPOINT` / `MODEL_CATALOG_ENDPOINT` |
| `appendWebSearchTool()` | Inject the web\_search tool |

## call chain

1. **input**：`customizeFinalRequestObject(requestObject, messagesArray, toolsJson)` Called after the parent class has assembled the Responses request body;`applyAuthenticationHeaders()` Assemble the authentication header before sending the request.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L67)
2. **Process**: The request body is sequentially passed through the whitelist-independent general customization → web\_search injection → `CodexModelVariant` Model name rewritten → `store`/`parallel_tool_calls`/`include` Hard-coded; request header with Codex account ID and random session-id.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L76)
3. **output**:Responses endpoint returns;`web_search_call` Entries are converted to `<search>` XML is used for UI display; the model list is parsed through the directory endpoint.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L90)

## Source

- `CodexProvider.kt` The whole file has 303 lines, the key lines are quoted above.
- parent class `OpenAIResponsesProvider` with `CodexOAuthProtocol`、`CodexAuthManager` in `api/chat/llmprovider/` with `data/api/` Next, this page will not be expanded.
