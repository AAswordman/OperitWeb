# WebChat local HTTP service (integrations-webchat)

> Source code:`~/workspace/Operit` @ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`（v1.12.2）
\> Scope:`app/src/main/java/com/ai/assistance/operit/integrations/http/` Download all 10 files, a total of 4671 lines, 100% full text reading.

## Overview

The WebChat local HTTP service is one opened by Operit on the mobile phone.**Local web chat portal**: The mobile phone starts an HTTP server based on NanoHTTPD (binding `0.0.0.0`, no TLS), you can see a complete chat webpage by opening the mobile phone IP+ port in the browser (static resources are packaged with the APK in `assets/web-chat/` ri), via `/api/web/*` About 20 REST/SSE interfaces interact with the chat core (ChatServiceCore) on the mobile phone - view the conversation list, send a message to view the streaming output, change the model/role/memory space, transfer files, change the title/group/lock/top/topic.

The same server incidentally also hosts two other channels:**External chat API**（`POST /api/external-chat`, sync/async\_callback/SSE three receipt modes) and **A2A protocol channel**(agent-card + JSON-RPC). Authentication relies entirely on a Bearer token: each request is compared `Authorization: Bearer <token>`, when the token is not configured, all authentication requests will be 401 directly.

## A quick look at AI

- **core symbols**：`ExternalChatHttpServer`(Server/routing total entry, \~570 lines),`WebChatHttpBridge`(Web page channel implementation body, line 2959),`WebChatModels`(\~50 data models),`bridge/WebChatActionBridge`(Manual memory update/session summary),`bridge/WebChatInputSettingsBridge`(14 input settings),`bridge/WebChatManagementBridge`(Session management),`bridge/WebChatMemorySelectorBridge`(memory space switching),`ExternalChatHttpAutoStarter`(Automatically start at boot),`ExternalChatHttpNetworkInfo`(Take the local IPv4),`ExternalChatHttpState`(running status).
- **main entrance**：`ExternalChatHttpServer.serve()` —— NanoHTTPD callback, distributed to A2A processor, health check, external chat, WebChatHttpBridge, static resources by URI prefix.
- **Data flow in one sentence**: Browser request → `serve()` Distributed by path → Bearer token verification (except assets routing and static pages) → `WebChatHttpBridge` Execute business → read and write `ChatServiceCore`/`ChatHistoryManager` → JSON or SSE event stream returned.

## core mechanism

### 1\. Server and routing distribution (`ExternalChatHttpServer`, about 570 lines)

Server class inherits NanoHTTPD, binding `0.0.0.0`（`LISTEN_HOST`), the port comes from user configuration.`startServer()`/`stopServer()` use `AtomicBoolean` Prevent repeated start and stop, and shut down the A2A processor when stopping.

`serve()` The routing order is hardcoded `when`：

1. `OPTIONS` → Return directly to the CORS preflight header;
2. A2A agent-card path, A2A JSON-RPC path → `A2aHttpHandler`；
3. `GET /api/health` → Health check (requires Bearer token);
4. `POST /api/external-chat` → External chat (requires Bearer token);
5. `/api/web/*` → `WebChatHttpBridge.handleApi()`；
6. Not with `/api` path at the beginning → `WebChatHttpBridge.serveStatic()`(Static web page,**No authentication**）；
7. Others `/api/*` → 404 `"API endpoint not found"`。

`useGzipWhenAccepted()` Yes `text/event-stream` Explicitly disable gzip to prevent SSE from being compressed into buffers.

### 2\. Authentication: stateless Bearer token plain text comparison

One in each place `requireBearerToken`(Server:379, Bridge:2623), the logic is the same:

- Expected token to be empty → 401 `"Bearer token not configured"`；
- take `Authorization` Header (case insensitive), peel off `Bearer ` After the prefix, do it with the configuration value `==` Plain text comparison;
- Inconsistent → 401 `"Unauthorized"`。

Note two exceptions:`/api/web/assets/<uuid>` Routing is verified in token**before**Short-circuit return (relying on UUID unguessability instead of authentication), static web page `serveStatic` There is no authentication in the whole process (anyone can see the chat UI interface by opening the IP, but a token is still required to adjust the API).

CORS fully enabled:`Access-Control-Allow-Origin: *`, allows methods GET/POST/PATCH/DELETE/OPTIONS, allows header Authorization/Content-Type/Accept.

### 3\. Three modes of external chat (`/api/external-chat`）

`handleChat` First do five levels of verification: token → request body readable → non-empty → JSON parsable → `response_mode` legal → `message` Not empty;`stream=true` with `async_callback` Mutually exclusive.

- **sync**：`runBlocking` Synchronous execution `ExternalChatRequestExecutor`, 200 returns the result directly;
- **async_callback**：`callback_url` Must http/https,`serviceScope.launch` Execute in the background and return 202 immediately `ExternalChatAcceptedResponse`, OkHttp POST callback after completion (only log if failed);
- **stream=true**:SSE stream. 64KB `PipedInputStream/PipedOutputStream` Act as a producer-consumer bridge; the background coroutine executes and writes `event: start/delta/done/error` event,`writeSseEvent` Ensure that multi-line payloads are split according to SSE specifications; the client is disconnected (`FilterInputStream.close`) → Cancel flow task + `streamingSession.cleanup()` \+ Cancel response session.

Request body reading requirements `Content-Length` The header must exist and ≤ `Int.MAX_VALUE`, press `charset=` Parameter decoding (default UTF-8).

### 4\. WebChat API: about 20 routes (`WebChatHttpBridge.handleApi`）

`handleApi` Each entrance first `cleanupExpiredEntries()` Clean up expired resources, then short-circuit assets routing, Bearer verification, and then proceed `when` Routing table:

| routing | method | Function |
|---|---|---|
| `/api/web/bootstrap` | GET | Start snapshot: version number, current session, topic, ability switch |
| `/api/web/character-selector` | GET/POST | Role card/role group list, setting active prompt |
| `/api/web/model-selector` | GET/POST | Model list, switch model |
| `/api/web/memory-selector` | GET/POST | Memory space list, switching memory spaces |
| `/api/web/input-settings` | GET/PATCH | 14 input settings aggregate query/conditional update |
| `/api/web/manual-memory-update`、`/api/web/manual-conversation-summary` | POST | Manually update memory, manually summarize sessions |
| `/api/web/chats` | GET/POST | Session list, new session |
| `/api/web/chats/reorder`、`/api/web/chat-group/rename`、`/api/web/chat-group/delete` | POST | Rearrange, group rename/delete |
| `/api/web/chats/{id}` | PATCH/DELETE | Change title/group/lock/top/role binding, delete |
| `/api/web/chats/{id}/select` | POST | Switch current session |
| `/api/web/chats/{id}/messages` | GET | Pull messages in pages (default 24, upper limit 120, choose one before/after) |
| `/api/web/chats/{id}/message-locator`、`/messages/reveal`、`/messages/favorite` | GET/POST/PATCH | Message positioning, expansion, and collection |
| `/api/web/chats/{id}/theme` | GET | Conversation topic snapshot |
| `/api/web/chats/{id}/messages/stream` | POST | Send message + SSE streaming packet return |
| `/api/web/uploads` | POST | multipart file upload |
| `/api/web/assets/<uuid>` | GET/HEAD | Direct link to registered resources (no authentication required) |

### 5\. Streaming messaging (`handleStream`）

Process: Analysis `WebSendMessageRequest`(At least one of text and attachment) → Attachment id must all hit the upload table → 64KB pipeline + `serviceScope.launch(Dispatchers.IO)` Background coroutine → `switchAppChatContext` Switch App session context (wait up to 3 seconds, failure will directly cause error event) → `core.clearAttachments()` \+ add attachment + `updateUserMessage` → write first `start` Events and upbeat user news → `core.sendUserMessage(preferActiveRoleCard=true)` → Wait for the response stream to be ready (10 seconds timeout) → Write chunk by chunk `assistant_delta` → final state `awaitFinalState`(10 seconds timeout) → `assistant_done`(error on failure).

Disconnect handling three insurances:`CancellationException`/`IOException`/Ordinary exceptions cancel the messages respectively; respond to the input stream `close()` When canceling the flow task + cancel message.

### 6\. Upload and resource registration

- **upload**（`handleUpload`): required `multipart/form-data`;Single file exceeds 25MB (`MAX_UPLOAD_BYTES`) returns 400; the file name is `sanitizeFilename` Disinfect; put on tray `cacheDir/external_http_uploads/<uuid>_<文件名>`; Attachment is recorded `uploadsById`(UUID does id),**Files will be automatically deleted after 2 hours of uploading.**。
- **Resource registration**（`registerAsset`): Press `source|mime` Deduplication, if it already exists, refresh the timestamp and reuse the URL; the id is UUID, and the URL is in the form `/api/web/assets/<uuid>`；`readRegisteredAsset` Read according to five branches:`file:///android_asset/`、`android_asset/`(APK built-in resources),`content://`/`android.resource://`（ContentProvider）、`file://`(local file URI), ordinary file path;**Attachments expire in 6 hours**。
- Run every API entry `cleanupExpiredEntries()` Do lazy cleaning.

### 7\. Static web page service (`serveStatic`）

Only GET/HEAD is allowed;`normalizeStaticPath` block `..`, backslash, and empty path segment to prevent directory traversal; resources from `assets/web-chat/` Read, missing extension or root path falls back `web-chat/index.html`;MIME mapping by extension (js/css/json/map/wasm, etc.), unknown path `application/octet-stream`。

### 8\. Four bridge sub-modules

- `WebChatActionBridge`：`manuallyUpdateMemory()` / `manuallySummarizeConversation()`, direct message coordination agent.
- `WebChatInputSettingsBridge`：`resolveState()` Aggregates 14 settings (think mode, streaming output, context length, permission level, etc.);`update()` Item by item "toggle only if the target value is different",**Change permission level `ToolPermissionSystem`**；`waitForUpdate` Poll up to 12 times until status converges.
- `WebChatManagementBridge`: Conversation retitle/group/lock/top/role binding (choose one from card or group), rearrange (`displayOrder`\+ group), group rename/delete; after updating the binding, if the current session is active prompt will be synchronized.
- `WebChatMemorySelectorBridge`：`selectProfile()` Empty id reject → `setActiveMemorySpace` → `waitForSelection` Poll 12 times (about 30ms each time), etc. `currentProfileId` Take effect.

### 9\. Self-starting and network information

`ExternalChatHttpAutoStarter.ensureRunningIfEnabled`：`AtomicBoolean` Anti-concurrency → Read configuration (skip if not enabled/illegal port) → Skip if already running on the same port → Call `AIForegroundService.ensureRunningForExternalHttp` Pull up front desk service.`ExternalChatHttpNetworkInfo.getLocalIpv4Addresses()` Enumerate up and non-loopback non-virtual network card IPv4, used to display "browser access address" on the settings page.

## Key symbols (original English name)

- `ExternalChatHttpServer` / `serve()` / `handleChat()` / `sseResponse()` / `requireBearerToken()` / `withCors()` / `LISTEN_HOST` / `SSE_PIPE_BUFFER_SIZE`
- `WebChatHttpBridge` / `handleApi()` / `handleStream()` / `handleUpload()` / `handleRegisteredAsset()` / `serveStatic()` / `registerAsset()` / `cleanupExpiredEntries()` / `switchAppChatContext()`
- `WebChatModels`：`WebBootstrapResponse` / `WebChatSummary` / `WebChatMessage` / `WebSendMessageRequest` / `WebChatStreamEvent` / `WebInputSettingsState` / `WebMemorySelectorState`
- `bridge/WebChatActionBridge` / `bridge/WebChatInputSettingsBridge` / `bridge/WebChatManagementBridge` / `bridge/WebChatMemorySelectorBridge`
- `ExternalChatHttpAutoStarter.ensureRunningIfEnabled()` / `ExternalChatHttpNetworkInfo.getLocalIpv4Addresses()` / `ExternalChatHttpState`

## Input → Process → Output call chain

**Link A: Send a message on the web page to see the streaming output**
1. Input: browser `POST /api/web/chats/{id}/messages/stream`, Header band `Authorization: Bearer <token>`,Body is `WebSendMessageRequest{message, attachment_ids}`。
2. Processing:`serve()` → `handleApi()`(Clear expired items → Bearer verification → Routing) → `handleStream()`: Attachment ID full hit check → 64KB pipeline + background coroutine → `switchAppChatContext`(3 seconds timeout)→ `core.clearAttachments()`/`addAttachments`/`updateUserMessage` → write `start` Event → `core.sendUserMessage(preferActiveRoleCard=true)` → Wait for the response stream within 10 seconds → Write chunk by chunk `assistant_delta` → `awaitFinalState`(10 seconds) → `assistant_done`。
3. Output:`text/event-stream` Chunked response, sequence of events `start → user_message → assistant_delta* → assistant_done/error`;The message is automatically canceled when the client disconnects.

**Link B: External system calls chat API (asynchronous callback mode)**
1. Input:`POST /api/external-chat`, Bearer token, Body is `ExternalChatHttpRequest{message, response_mode="async_callback", callback_url}`。
2. Processing:`serve()` → `handleChat()`：token verification → Content-Length/JSON/`response_mode`/`message` Five layers of verification → `callback_url` Required http/https → `serviceScope.launch` Backstage `executor.execute()`。
3. Output: Immediately 202 `ExternalChatAcceptedResponse{requestId}`;After the execution is completed, the OkHttp POST result arrives `callback_url`(Only log in case of failure).

**Link C: Quote in the message after the file is uploaded**
1. Input:`POST /api/web/uploads`，Bearer token，`multipart/form-data` File (≤25MB).
2. Processing:`handleUpload()`：Content-Type check → NanoHTTPD drop temporary file → Size verification → `sanitizeFilename` → copy to `cacheDir/external_http_uploads/<uuid>_<名>` → Register `uploadsById`(2 hours TTL).
3. Output:`WebUploadedAttachment{attachmentId(uuid), fileName, mimeType, size}`; When sending a message, bring `attachment_ids`，`handleStream` Press the id to get the attachment and get the user message.

**Link D: Start automatically after power on**
1. Input: application startup/configuration changes,`reason` String.
2. Processing:`ensureRunningIfEnabled()`：`AtomicBoolean` Anti-concurrency → Read `ExternalHttpApiPreferences`(Not enabled or port illegally skipped) → `AIForegroundService.externalHttpState` Running on the same port has been skipped → `ensureRunningForExternalHttp()`。
3. Output: The front desk service is started → `startServer()` binding `0.0.0.0:端口`, status writing `externalHttpState`。

## Source

- `app/src/main/java/com/ai/assistance/operit/integrations/http/ExternalChatHttpServer.kt`(line 570)
- `app/src/main/java/com/ai/assistance/operit/integrations/http/WebChatHttpBridge.kt`(line 2959)
- `app/src/main/java/com/ai/assistance/operit/integrations/http/WebChatModels.kt`(line 760)
- `app/src/main/java/com/ai/assistance/operit/integrations/http/bridge/WebChatActionBridge.kt`
- `app/src/main/java/com/ai/assistance/operit/integrations/http/bridge/WebChatInputSettingsBridge.kt`
- `app/src/main/java/com/ai/assistance/operit/integrations/http/bridge/WebChatManagementBridge.kt`
- `app/src/main/java/com/ai/assistance/operit/integrations/http/bridge/WebChatMemorySelectorBridge.kt`
- `app/src/main/java/com/ai/assistance/operit/integrations/http/ExternalChatHttpAutoStarter.kt`
- `app/src/main/java/com/ai/assistance/operit/integrations/http/ExternalChatHttpNetworkInfo.kt`
- `app/src/main/java/com/ai/assistance/operit/integrations/http/ExternalChatHttpState.kt`
- Machine-readable facts:`integrations-webchat.facts.json`(153 items, quoted and verified one by one)
- Code walkthrough:`integrations-webchat.quality.json`
