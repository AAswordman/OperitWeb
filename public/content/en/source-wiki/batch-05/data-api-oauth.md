# OAuth and external API clients

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about how Operit deals with "other people's accounts and services". There are three lines:

1. **Codex login**: Follow the OAuth authorization code + PKCE process, let users log in to their ChatGPT account, get the token and call the Codex model. The token is stored in an encrypted library and automatically refreshed upon expiration.
2. **GitHub login**: The App does not directly hold GitHub's client\_secret, but completes OAuth through Operit's self-built broker (transit service). After getting the token, it calls the GitHub API: check user information, search warehouses, create Releases, and upload attachments.
3. **App market client**: Use your GitHub identity to exchange for a market session token, and then read the market list, post comments, publish/update/remove market entries.

The three lines are written in the same way:`suspend` function + `Result` Return + `Dispatchers.IO` Thread, OkHttp sends request.

## A quick look at AI

- Core symbols:`CodexAuthManager`(Codex login status and token refresh),`CodexOAuthClient`(Authorization code exchange token/refresh/revocation),`CodexOAuthProtocol`(OAuth constants and protocol functions),`CodexUsageClient`(Codex usage query),`GitHubOAuthBrokerService`(GitHub login broker transfer),`GitHubApiService`（GitHub REST API）、`MarketStatsApiService`(App Market V2 client),`CodexAuthPreferences`(Codex credential encryption library),`GitHubAuthPreferences`(GitHub Credentials Library),`CodexOAuthCoordinator` / `GitHubOAuthCoordinator`(Login process arrangement)
- Main entrance:`CodexAuthManager.getInstance(context).getValidAccessToken()` Take available Codex token;`GitHubOAuthBrokerService.startLogin` / `claimLogin` Complete the two steps of GitHub login;`MarketStatsApiService.getManifest` / `getEntry` / `publish` literacy market
- The data flow direction is as follows: the user completes OAuth authorization in the system browser → the callback brings back the authorization code → changes the token and stores it in the database (Codex enters the encryption library, GitHub enters the DataStore) → subsequent API calls take a valid token from the library, and the Codex token is automatically refreshed when it is about to expire.

## core mechanism

### 1\. Codex OAuth: authorization code + PKCE + native loopback callback

The OAuth authorization code process is divided into two steps: first let the user go to the authorization server (`auth.openai.com`) Log in and click Agree, the server sends the one-time "authorization code" back to the App; the App then exchanges the authorization code for the real access token. PKCE is a line of defense for public clients (mobile apps) that "cannot hide the key": randomly generate it first `verifier`, giving it its SHA-256 digest (`challenge`) is passed to the server; when changing the token, show the original `verifier`, the server will issue the token only after verifying that they are consistent. Even if the authorization code is intercepted, no `verifier` You can't exchange tokens either.

`CodexOAuthProtocol` The constants of this process are concentrated: client\_id, authorization server address, callback port 1455, callback path `/auth/callback`, the login session times out in 5 minutes.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt#L44)

`generatePkce` use `SecureRandom` Generate a 64-byte random number to do `verifier`，`challenge` is its SHA-256 digest;`generateState` Generate a 32-byte random number to prevent CSRF `state`。
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt#L54)

Authorization URL spelled in `{ISSUER}/oauth/authorize` Up,`response_type=code`, scope is fixed to `openid profile email offline_access`，`code_challenge_method` Fixed `S256`, bring separately `id_token_add_organizations=true`、`codex_cli_simplified_flow=true` and `originator=operit` Identifies the caller.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt:76`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt#L76)

`CodexOAuthCoordinator.startLogin` First, start a loopback server on the local machine 127.0.0.1 that only listens to port 1455. The redirect\_uri is `http://localhost:1455/auth/callback`, then generate PKCE and state, spell out the authorization URL and hand it to the browser to open.
[`app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthCoordinator.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthCoordinator.kt#L33)

The loopback server only recognizes `GET` Request or reject absolute URI with scheme or authority, path must be exactly `/auth/callback`;A hit will return a 200 prompt page, a miss will return a 404.
[`app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthLoopbackCallbackServer.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthLoopbackCallbackServer.kt#L47)

`completeLogin` Verify the callback first `state` Consistent with the session (anti-CSRF), check again to see if there is `error` Parameters, take the last `code` Go and exchange tokens and experience `saveLoginTokens` Dropped into the library.
[`app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthCoordinator.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthCoordinator.kt#L51)

Changing token is to `{issuer}/oauth/token` Send POST form:`grant_type=authorization_code` + `code` + `redirect_uri` + `client_id` + `code_verifier`, it is mandatory to complete the three tokens of id/access/refresh after success.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt#L156)

### 2\. Token deposit and withdrawal: Codex is entered into the encryption library, and the advance time is 5 minutes.

`saveLoginTokens` After getting the token, parse the JWT claims of the access token:`accountId` The one with id token will be given priority and the access token will be returned first; the one with expiration time will be given priority with JWT. `exp`, use only if you don’t have it `expires_in` Conversion; one of the three is indispensable. If it is missing, the error will be discarded.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L32)

JWT parsing is "only decoding without signature verification": press `.` Cut into three sections and base64url solve the second section.`accountId` from `chatgpt_account_id` / `https://api.openai.com/auth` namespace / `organizations` Get the first non-empty one from the first id;`residency` take `chatgpt_compute_residency`(The value is `no_constraint` time is set to empty);`email` take `email` Under the field or profile namespace;`exp` Multiply by 1000 to get milliseconds.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt:93`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt#L93)

Codex credentials exist `EncryptedSharedPreferences` Li (library name `codex_oauth_credentials`, MasterKey AES256\_GCM, Key AES256\_SIV, Value AES256\_GCM),`save` Requirement three: token and accountId are non-empty, and the expiration time is greater than 0.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:146`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L146)

App encounters when starting to read encryption library `SecurityException`(For example, the Keystore cannot match after system backup and restoration.) Delete the database and rebuild it and treat it as not logged in to ensure that the settings page can be opened normally.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt#L65)

`getValidAccessToken` It is the unified token acquisition port for all Codex calls: if it is more than 5 minutes before expiration, the current token will be returned directly; if it is about to expire, it will be retrieved. `refreshMutex` Lock, check the lock again (to prevent concurrent repeated refreshes), and confirm the expiration before refreshing.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L57)

Refresh is sent to the token endpoint `grant_type=refresh_token`; If the response does not bring a new refresh\_token, the old one will be used. After the refresh, it will be written back to the encryption library.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt:177`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt#L177)

When logging out, try to revoke the refresh token first (`token_type_hint=refresh_token`), only the log will be recorded if it fails; local credentials will eventually be cleared regardless of success or failure.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:98`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L98)

Model caller for Codex (`CodexProvider.getApiKey`) directly `getValidAccessToken()` The return value is used as API key - that is to say, Codex does not have an independent key, and the OAuth access token is the key.
[`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L20)

Note the asymmetry: GitHub’s access token exists**plain text** DataStore（`github_auth_preferences`, unencrypted), in contrast to the encrypted storage of Codex; see code walkthrough for details.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt#L20)

### 3\. GitHub login: broker transfer, App does not touch client\_secret

The client\_secret of GitHub OAuth cannot be entered into the App, so Operit built a broker (`https://api.operit.app`) in transit: App only deals with the broker, and the real secret remains on the server.
[`app/src/main/java/com/ai/assistance/operit/data/api/GitHubOAuthBrokerService.kt:144`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/GitHubOAuthBrokerService.kt#L144)

`startLogin` towards `{broker}/oauth/github/start` POST `{completionRedirectUri}`, take back `transactionId`、`deliveryCredential`(receive the voucher),`authorizationUrl`(GitHub authorization page opened in the user’s browser),`completionRedirectUri` and `expiresAt`。
[`app/src/main/java/com/ai/assistance/operit/data/api/GitHubOAuthBrokerService.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/GitHubOAuthBrokerService.kt#L60)

`GitHubOAuthCoordinator` put this matter `transactionId` / `deliveryCredential` / `expiresAt` Deposit `GitHubAuthPreferences`; After the user clicks on the browser to agree to jump back to the App,`completeLogin` First check the callback `transactionId` Consistent with the ongoing transaction (to prevent cross-talk), look again `status`：`complete` Then continue,`denied` deemed canceled by the user,`error` Direct failure.
[`app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthCoordinator.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthCoordinator.kt#L35)

then `claimLogin` towards `{broker}/oauth/github/claim` POST `{transactionId, deliveryCredential}` Receive token: requires HTTP 200,`ok=true`、`status="complete"`, both are indispensable; get `accessToken`、`tokenType`、`scope`、`expiresIn`、`refreshToken`、`user` after `saveAuthInfo` Log in and clean things up.
[`app/src/main/java/com/ai/assistance/operit/data/api/GitHubOAuthBrokerService.kt:84`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/GitHubOAuthBrokerService.kt#L84)

The applied scope is `notifications,public_repo,user:email,read:user`;The hard condition for a session to be valid is `authVersion >= 3` And the authorized scope contains all required items, otherwise the token cannot be retrieved.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt:42`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt#L42)

In-progress OAuth transactions have expiration times,`getActiveOAuthTransaction` Automatically clean up and return null if expired.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt:245`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt#L245)

### 4\. GitHub API Client: User, Warehouse, Release

`GitHubApiService` encapsulation `https://api.github.com`, the interceptor adds `User-Agent: Operit-MCP-Client`, missing `Accept` Default complement when header `application/vnd.github.v3+json`。
[`app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt:131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt#L131)

Read operation:`getCurrentUser`（`GET /user`, failed directly without logging in),`getUser(username)`(Public information, authentication quota is attached when logging in),`searchRepositories`(Default is in reverse order by star, 30 per page),`getUserRepositories`(Do not pass the username to check your own `/user/repos`, must log in),`getRepository`、`getRepositoryReleases`。
[`app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt:154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt#L154)

Write operation:`createRepository`(A public library is built by default),`createTextFile`(Check the existing sha first, 404 is regarded as new, then PUT the content, and the content is Base64 encoded),`createRelease` / `updateRelease`（PATCH）/ `deleteRelease` / `deleteReleaseAsset`、`uploadReleaseAsset`(to `uploads.github.com` POST, file name as query parameter).
[`app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt:410`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt#L410)

Two 404 semantics:`getRepositoryContentFile` If 404 is encountered, return null successfully (it is not an error if the file does not exist);`findReleaseByTag` Returns null on 404.
[`app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt:537`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt#L537)

### 5\. Market client: static reading + dynamic writing dual channels

`MarketStatsApiService` It is the client of the application market (Market V2). Read lists, entries, and comments**static channel**（`https://static.operit.app` pre-generated JSON); post comments, publish, and modify entries**dynamic channel**（`https://api.operit.app`），User-Agent `Operit-Market-V2`, timeout 15 seconds.
[`app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt:510`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt#L510)

Authentication of dynamic interfaces does not use GitHub token directly, but first `POST /market/v2/auth/github` Exchange GitHub token for one**marketing session**（`marketSession`，`@Volatile` \+ lock to do double check cache), and then each dynamic request will automatically bring `Authorization: Bearer {marketSession}`。
[`app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt:1106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt#L1106)

Entries are stored in shards:`marketShard` take `fnv1a32Hex(entryId)` The first 2 characters of `getEntry` pull `/market/v2/entries/{shard}.json` Press id again to get it.
[`app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt:1330`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt#L1330)

List page:`getRankPage` / `getAllRankPage` / `getTypeRankPage` / `getCategoryRankPage` / `getTypedCategoryRankPage` / `getArtifactRankPage`, there are only three sorting parameters (likes / downloads / updated), and the total number of pages is at least 1.
[`app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt:558`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt#L558)

Write operation:`postComment` / `editComment` / `deleteComment`（POST / PATCH / DELETE）、`publish`（POST `/market/v2/publish`, when there is no response from the server, a pending entry is created locally),`publishNewVersion`、`withdrawEntry`(DELETE and local mark withdrawn),`getUserPublishedEntries` / `getMyEntryDetail` / `getPublisherEntries` / `getNotifications`。
[`app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt:927`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt#L927)

`trackDownload` Download point: without market session, without following redirects, 3xx is also considered successful.
[`app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt:757`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt#L757)

### 6\. Codex usage query: 5-hour window and 7-day window

`CodexUsageClient.fetch` towards `https://chatgpt.com/backend-api/wham/usage` Send GET, headband `Authorization: Bearer`、`ChatGPT-Account-ID`、`originator=operit`、`Cache-Control: no-cache`, plus residency `x-openai-internal-codex-residency`。
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexUsageClient.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexUsageClient.kt#L33)

returned `rate_limit.primary_window` / `secondary_window` press `windowDurationSeconds` Match: 18000 seconds is a 5 hour window, 604800 seconds is a 7 sun window;`used_percent` If missing or negative, the window is discarded, and if it exceeds 100, it is clamped to 100.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexUsageClient.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexUsageClient.kt#L70)

### 7\. Login dialog UI: Codex / GitHub dual entrance

The above sections talk about "how to change tokens", this section talks about "the login box seen by the user". Codex and GitHub each have one `@Composable` Dialog box, wrap the process of "open browser → wait for callback → end" into a pop-up window, display a circle and two paragraphs of copy (starting/waiting) during login, and the cancel button is automatically disabled in the closing stage.

Codex side:`CodexLoginDialog` in `LaunchedEffect` Li Tiao `coordinator.startLogin()` To generate a session, use `ACTION_VIEW` Intention to open the system browser and then use `withTimeout(剩余有效期)` Wait for the callback from the loopback server; set the callback first when it arrives `isCompleting=true`, again `completeLogin` Change token, successfully play Toast and call back `onLoginSuccess`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexLoginDialog.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexLoginDialog.kt#L61)

GitHub side:`GitHubLoginDialog` Let the user choose the method first——`GitHubLoginMode` Enumeration only `CHOOSER` / `EMBEDDED` / `EXTERNAL` Third gear,`rememberSaveable` Save it and don't lose it when you rotate the screen.
[`app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubLoginDialog.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubLoginDialog.kt#L50)

For embedded login (EMBEDDED) `BrowserCallbackDialog` Complete the authorization in the application's embedded browser. Before the transaction is completed, the loading box will be displayed. Close it. `cancelLogin()`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubLoginDialog.kt:181`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubLoginDialog.kt#L181)

External login (EXTERNAL) on the IO thread `GitHubOAuthLoopbackCallbackServer.open()` Open the loopback server and use the server's `completionRedirectUri` Open a broker transaction, and then use an external browser to open the authorization page;`withTimeout` Wait `awaitCompletion()`, after callback `completeLogin` Take user,`finally` Close the server and `cancelLogin()`。
[`app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubLoginDialog.kt:244`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubLoginDialog.kt#L244)

GitHub's loopback server and Codex's server are two sets of implementations:`GitHubOAuthLoopbackCallbackServer.open()` in `127.0.0.1` Let the kernel allocate a random port (but requires ≥1024), and the callback path is fixed to `/oauth/github/complete`;Only recognizes GET, rejects absolute URIs with scheme/authority, returns 404 if the path is incorrect, and has a 5-second timeout for request line reading.
[`app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthLoopbackCallbackServer.kt:110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthLoopbackCallbackServer.kt#L110)

`clearGitHubOAuthBrowserSession()` It is a top-level suspension function: clear all stored data and all cookies of WebView (including `flush()`), allowing users to erase their last browser session before logging back into GitHub.
[`app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthBrowserSession.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthBrowserSession.kt#L11)

`CodexAuthManager.fetchUsage` The snapshot (including accountId and pull time) will be saved only after the pull is successful. `CodexUsagePreferences`(Clear text DataStore), UI from `usageSnapshotFlow` Read.
[`app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt#L115)

## key symbols

| symbol | role |
|---|---|
| `CodexAuthManager` | Codex login state singleton: save token, automatically refresh 5 minutes in advance, log out and revoke |
| `CodexOAuthClient` | Authorization code exchange token/refresh/revocation HTTP layer |
| `CodexOAuthProtocol` | OAuth constants (client\_id, endpoint, port, timeout) and PKCE/JWT parsing functions |
| `CodexPkceCodes` / `CodexJwtClaims` / `CodexOAuthTokenResponse` | PKCE code pair, JWT claims, token response data class |
| `CodexUsageClient` | Check Codex 5 hour/7 day usage window |
| `CodexOAuthCoordinator` | Codex login arrangement: start the loopback server → spell the authorization URL → verify the callback → drop the database |
| `CodexLoginDialog` | Codex login dialog UI: open browser → wait for callback → end, cancel button is disabled when ending |
| `GitHubLoginDialog` | GitHub login dialog UI: CHOOSER / EMBEDDED / EXTERNAL three-mode menu |
| `GitHubOAuthLoopbackCallbackServer` | GitHub version loopback callback server: 127.0.0.1 random port,`/oauth/github/complete` |
| `clearGitHubOAuthBrowserSession` | Top-level function: clear WebView storage and cookies before logging back into GitHub |
| `CodexOAuthLoopbackCallbackServer` | One-time OAuth callback receiver for 127.0.0.1:1455 |
| `CodexAuthPreferences` | Encrypted storage of Codex credentials (EncryptedSharedPreferences) |
| `CodexUsagePreferences` | Clear text DataStore of usage snapshot |
| `GitHubOAuthBrokerService` | GitHub login broker transfer: start / claim two steps |
| `GitHubOAuthCoordinator` | GitHub login arrangement: save transaction → verify transactionId → claim → drop into the database |
| `GitHubAuthPreferences` | GitHub token and clear text DataStore of OAuth transactions |
| `GitHubAuthBus` | Authorization code bus in memory (`postAuthCode` Delivery) |
| `GitHubApiService` | GitHub REST: User, Repository, File, Release, Attachment |
| `MarketStatsApiService` | Market V2 client: statically read lists/entries, dynamically write comments/publish |

## Input → Process → Output call chain

**Link 1: Codex login (OAuth authorization code + PKCE)**

1. Input: The user clicks "Login to Codex" on the settings page.`CodexOAuthCoordinator.startLogin` Starting from 127.0.0.1, 1455 loopback server generates PKCE and state to spell out the authorization URL.
2. Processing: The system browser opens the authorization URL, the user logs in to ChatGPT and agrees; the authorization server calls back `http://localhost:1455/auth/callback?code=...&state=...`；`completeLogin` Verify state and get code;`CodexOAuthClient.exchangeAuthorizationCode` bring `code_verifier` Change token.
3. Output:`CodexAuthManager.saveLoginTokens` Parse JWT to get accountId and expiration time,`CodexAuthState` Store in encryption library;`authState` Flow notification UI that you are logged in.

**Link 2: Codex token usage and refresh**

1. Input:`CodexProvider.getApiKey`(or dosage inquiry) adjust `getValidAccessToken`。
2. Processing: Return directly if it is more than 5 minutes before expiration; otherwise `refreshMutex` After locking and confirming twice `refreshAccessToken` Use the refresh token to replace the access token with a new one. If the old refresh token is not updated, it will be used.
3. Output: Return the available access token and write it back to the encryption library; when logging out, revoke the refresh token and then clear it.

**Link three: GitHub login (broker transfer)**

1. Input: The user clicks "GitHub Login".`GitHubOAuthCoordinator.startLogin` adjust broker `/oauth/github/start`, put `transactionId` / `deliveryCredential` / `expiresAt` Save preferences and return the ones returned by opening the browser `authorizationUrl`。
2. Processing: The user jumps back to the App after authorization.`completeLogin` Check `transactionId`, look `status`；`claimLogin` Receive the token from the broker based on the transaction voucher.
3. Output:`saveAuthInfo` Save access token, scope, user information and clear transactions; follow-up `GitHubApiService` by `getAuthorizationHeader` take `Bearer` Headload the GitHub API.

**Link Four: Market Release**

1. Input: User posts an entry on the market page.`MarketStatsApiService.publish` POST the request body to `/market/v2/publish`。
2. Processing:`requestDynamic` Xian Jing `ensureMarketSession`(When there is no cache, use GitHub token to exchange for market session), the request will automatically bring `Bearer {marketSession}`。
3. Output: return `MarketV2Entry`;When no entries are returned from the server, the pending entries are created locally;`publishNewVersion` / `withdrawEntry` / The comment interface takes the same dynamic channel.

**Link five: Login dialog UI**

1. Input: The user clicks "Login to Codex" or "Login to GitHub" on the settings page. Codex directly enter `CodexLoginDialog`;GitHub plays first `GitHubLoginDialog` Mode menu (embedded / external browser).
2. Processing: The dialog box is in `LaunchedEffect` Driver coordinator: Open loopback server (Codex fixed port 1455, GitHub random port) → Open the authorization URL → `withTimeout(剩余有效期)` Wait for the callback; the cancel button shuts down the server and the closing phase (`isCompleting=true`) disables cancellation.
3. Output: after the callback arrives `completeLogin` Change the token and drop it into the library (take link one / link three), pop up the Toast successfully, and close the dialog box.

## Source

- `app/src/main/java/com/ai/assistance/operit/data/api/CodexAuthManager.kt`(Line 148): Codex login status, token refresh, logout, usage snapshot scheduling
- `app/src/main/java/com/ai/assistance/operit/data/api/CodexOAuthClient.kt`(Line 254): PKCE generation, authorization URL, JWT parsing, token replacement/refresh/revocation
- `app/src/main/java/com/ai/assistance/operit/data/api/CodexUsageClient.kt`(Line 111): Codex usage window query and analysis
- `app/src/main/java/com/ai/assistance/operit/data/api/GitHubApiService.kt`(Line 830): GitHub User, Repository, File, Release, Attachment API
- `app/src/main/java/com/ai/assistance/operit/data/api/GitHubOAuthBrokerService.kt`(Line 147): GitHub login broker transfer
- `app/src/main/java/com/ai/assistance/operit/data/api/MarketStatsApiService.kt`(Line 1395): Application Market Market V2 client
- `app/src/main/java/com/ai/assistance/operit/data/preferences/CodexAuthPreferences.kt`: Codex credential encrypted storage
- `app/src/main/java/com/ai/assistance/operit/data/preferences/CodexUsagePreferences.kt`: Usage snapshot storage
- `app/src/main/java/com/ai/assistance/operit/data/preferences/GitHubAuthPreferences.kt`: GitHub Credentials and OAuth Transaction Storage
- `app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthCoordinator.kt`: Codex login arrangement
- `app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexOAuthLoopbackCallbackServer.kt`: Loopback callback server
- `app/src/main/java/com/ai/assistance/operit/ui/features/codex/CodexLoginDialog.kt`(Line 154): Codex login dialog UI
- `app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthCoordinator.kt`: GitHub login orchestration
- `app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubLoginDialog.kt`(Line 344): GitHub login dialog UI (three-mode menu)
- `app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthBrowserSession.kt`(Line 24): Clear the WebView session before logging in again
- `app/src/main/java/com/ai/assistance/operit/ui/features/github/GitHubOAuthLoopbackCallbackServer.kt`(Line 122): GitHub version loopback callback server
- [`app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/llmprovider/CodexProvider.kt#L20): OAuth token acts as a usage point for API key
