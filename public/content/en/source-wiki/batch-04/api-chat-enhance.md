# Conversation Enhancement Pipeline

The conversation enhancement pipeline is a set of processing classes under the Cloud Chat API. It does the work of "before and after model request": organize the chat records inside the APP into a format that the model can eat, split the XML tool tags returned by the model into tool calls, write the file editing requirements into patches and write them into the file, and then manage multiple model services according to functions. 9 files, 3763 lines.

## A quick look at AI

**Core symbol list**：`ConversationService`（`processChatMessageWithTools` / `prepareConversationHistory` / `generateSummaryFromPromptTurns`）、`ToolExecutionManager`（`executeInvocations` / `checkToolPermission`）、`FileBindingService`（`processFileBinding` / `applyFuzzyPatch`）、`MultiServiceManager`（`getServiceForFunction` / `createServiceFromConfig`）、`ConversationMarkupManager`（`formatToolResultForMessage`）、`ConversationRoundManager`（`getDisplayContent`）、`InputProcessor`（`processUserInput`）、`OrderedToolResults`（`complete` / `finish`）、`ReferenceManager`（`extractReferences`）。

**main entrance**: Convert history to model format `ConversationService.prepareConversationHistory`; Tool execution assembly and removal `ToolExecutionManager.executeInvocations`。

**Data flow in one sentence**: APP chat history → History hook → XML tag reorganization → `PromptTurn` List → Model; Tool tags returned by the model → Exposure Mode/Role Card/Permission Interception → Execution → Order-preserving XML results → Next round of model requests.

## core mechanism

### 1\. History preparation and system prompt splicing

`prepareConversationHistory` in `conversationMutex.withLock` The entire process is executed serially. Start distribution `before_prepare_history` hook, end dispatch `after_prepare_history` hook, return `afterContext.preparedHistory`. Hooks can replace the entire prepared result.

When there is no SYSTEM wheel, use `SystemPromptConfig.getSystemPromptWithCustomPrompts` Assemble the system prompts, and then spell it out in a fixed order. `finalSystemPrompt`: Avatar mood rules → System prompts → `assistant_role` Agent role hints wrapped in tag → waifu rules → user\_profile.`replacePromptPlaceholders` put `{{user}}` Replace it with the global user name (User if it cannot be obtained),`{{char}}` Replace with AI name.

### 2\. XML tag reorganization

`splitXmlTag` entrust `NativeXmlSplitter.splitXmlTag` Cut out the XML tags from the message.`processChatMessageWithTools` Dispatched by tag name:`text`、`think`/`thinking` owned by ASSISTANT;`status` Contains `type=complete` or `wait_for_user_need` owned by ASSISTANT, the rest `status` owned by USER;`tool_result` Returns TOOL\_RESULT;`tool` Owned by TOOL\_CALL. After reorganization, consecutive fragments with the same role are merged into one piece, and TOOL\_CALL and TOOL\_RESULT are not involved in the merge.

TOOL\_RESULT The wheel is moved during preparation `normalizeToolResultMarkupForModel`:Rewrite only `apply_file` The result of the tool, put `file-request-content` The actual request content of CDATA is extracted and replaced with the original body.

### 3\. Tool execution

`executeInvocations` It is the general assembly: exposure mode interception → role card interception → Hook interception and permission check → parallel and serial grouping → execution aggregation.

- `extractToolInvocations` use `StreamXmlPlugin` Split the character stream and press `toolCallPattern` with `toolParamPattern` Extract tool name, parameters and original text location;`unescapeXml` Strip CDATA and restore escaping.
- `resolveToolTarget` Handle package agent:`package_proxy` with `CliToolModeSupport.PROXY_TOOL_NAME` press `tool_name` Parameter analysis real target;`isJsPackageTool` Judgment `包名:工具名` Written method and the package name is in the JS package collection.
- `checkToolPermission`: CLI public tools are automatically released; the original text of the call contains `deny_tool` The permission check is skipped and released directly.
- 12 read-only tools available in parallel (`list_files`、`read_file`、`read_file_part`、`read_file_full`、`file_exists`、`find_files`、`file_info`、`grep_code`、`calculate`、`ffmpeg_info`、`visit_web`、`download_file`），`OrderedToolResults` The results are published in order preserving order by the original calling index.
- `executeTool` in `ToolRuntimeContext` Executed in the ThreadLocal context; constructing a "tool unavailable" error when the executor cannot be obtained,`buildToolNotAvailableErrorMessage` Correction tips are given according to the three writing methods of dot/colon/bare package name.
- `aggregateToolResults`: A fixed error is returned for an empty result set; multi-segment results are line-wrapped and spliced, and success takes the last segment.

### 4\. File binding and fuzzy patching

`processFileBinding` Refuse to overwrite the entire file: the original content is not empty and the AI code does not contain `[START-` block, return to the original content and operation instructions. Contains `[START-` block walk `applyFuzzyPatch`, without structural blocks, the entire file is replaced by default (unify newlines and trim).

`applyFuzzyOperations` Called for each OLD block `findBestMatchRange`: Use 3-gram Jaccard similarity to perform parallel sliding window search after removing blanks. The window size tolerance is 20% of the target number of rows plus 2 rows; only results with a similarity greater than 0.9 are accepted. Abort when there are multiple perfect matches for the same OLD block to avoid ambiguous substitutions. Multiple operations are applied from bottom to top in descending order of the starting line to avoid line number drift; in single-line to single-line replacement, if the new line is not indented, the original line will be indented. after success `generateUnifiedDiff` output `Changes: +N -M lines` Statistics and hunks with line numbers.

### 5\. Multi-service management

`MultiServiceManager` Cache by FunctionType `AIService` Example.`acquireServiceForFunction` When picking up service `activeLeases` Add one, lease close time `releaseLease` minus one;`ServiceLease.close()` use `AtomicBoolean.compareAndSet` Guaranteed to be executed only once.

`createServiceFromConfig` use `getValidModelIndex` Calculate the effective index (use the first model for out-of-bounds warnings);`requestLimitPerMinute` with `maxConcurrentRequests` First clamp to not less than 0; when both items are 0, return to the bare service, otherwise register the current limiter and concurrent semaphore according to the configuration id and package them. Instances created by the CHAT function are also recorded as `defaultService`;Clear all custom configuration instances when refreshing CHAT.`cancelAllStreaming` Traverse all instances to cancel streaming one by one, and only log individual failures.`hasImageRecognitionConfigured` Check `enableDirectImageProcessing` Whether to turn on.

### 6\. Session summary

`generateSummaryFromPromptTurns` Is the main entrance: first `stripGeminiThoughtSignatureMetaTurns` Again `stripOpenAiResponsesProtocolMarkupTurns` Two-layer cleaning; system prompts by `FunctionalPrompts.buildSummarySystemPrompt` build;`buildSummaryPreparedHistory` Spell out SYSTEM system prompt + historical message + USER and summarize the question in three paragraphs.

Three-stage hooks are dispatched before and after:`before_prepare_summary_prompt`、`before_send_to_model`、`after_generate_summary`(available `summaryResult` Cover summary content). During the streaming process, progress is advanced according to chapter marks (title writing 0.20 → core tasks 0.40 → interaction 0.55 → progress 0.70 → key information 0.85 → closing 0.95), and the completion report is 1.0. content `ChatUtils.removeThinkingContent` Remove the thinking process; token statistics are taken `inputTokenCount`、`cachedInputTokenCount`、`outputTokenCount`; When the result is blank, the fixed copy is returned; exceptions are logged and rethrowed as they are.

`generateConversationTitle` Use TITLE\_GENERATION to serve non-streaming generation (`stream=false`、`enableRetry=false`），`sanitizeConversationTitle` Take the first non-blank line, remove markdown symbols and control characters, and truncate it to 40 characters.

### 7\. Small items

- `ConversationMarkupManager`: Generate standardized XML status messages and tool result text;`createBoundedToolResultXml` press `ToolExecutionLimits.MAX_SINGLE_TOOL_RESULT_MESSAGE_CHARS` Limited length, keep the front part and splice it for extra long lengths `[工具结果过长，已截断]`; Image links are appended in separate lines, and single lines are skipped if they exceed the budget.
- `ConversationRoundManager`: Save by wheel number `SmartString` content;`getDisplayContent` Splicing in ascending order of rounds,`getRawContent` Add before each round `--- Round N ---` Separate.
- `InputProcessor.processUserInput`:distribute `before_process` / `after_process` Two-stage input hook, the results are rolled back layer by layer.
- `ReferenceManager.extractReferences`: Use Markdown link regularity to extract http(s) links and convert them to `AiReference`。
- `translateText` press `LocaleUtils.getCurrentLanguage` Select the target language. If the mapping cannot be obtained, the default Chinese is Chinese, so use the TRANSLATION service.
- `analyzeImageWithIntent` / `analyzeAudioWithIntent` / `analyzeVideoWithIntent`: picture walk `ImagePoolManager`, audio and video go `MediaPoolManager`, clean up after analysis; tell the truth when mime cannot be obtained `audio/*` / `video/*`。

## key symbols

| symbol | location | a word |
|---|---|---|
| `ConversationService` | ConversationService.kt | General entrance to conversation processing: history preparation, XML reorganization, summary, title, translation, intent analysis |
| `ToolExecutionManager` | ToolExecutionManager.kt | Tool execution: segmentation, interception, permissions, parallel grouping, aggregation |
| `FileBindingService` | FileBindingService.kt | File binding: reject overwrite, blur patch, diff generation |
| `MultiServiceManager` | MultiServiceManager.kt | Caching AIService by function type, lease reference counting, current limiting packaging |
| `ConversationMarkupManager` | ConversationMarkupManager.kt | Tool result XML generation and length truncation |
| `ConversationRoundManager` | ConversationRoundManager.kt | Carousel access to streaming content |
| `InputProcessor` | InputProcessor.kt | User input two-stage hook |
| `OrderedToolResults` | OrderedToolResults.kt | Publish tool results in order of calling subscripts |
| `ReferenceManager` | ReferenceManager.kt | Markdown links extracted as AiReference |
| `prepareConversationHistory` | ConversationService.kt:451 | History to PromptTurn, with hook and mutex lock |
| `processChatMessageWithTools` | ConversationService.kt:718 | Restructured main portal with XML tagged messages |
| `executeInvocations` | ToolExecutionManager.kt:504 | Tools perform final assembly |
| `checkToolPermission` | ToolExecutionManager.kt:429 | Tool permission check (including deny\_tool release branch) |
| `applyFuzzyOperations` | FileBindingService.kt:263 | Blur patch application |
| `createServiceFromConfig` | MultiServiceManager.kt:298 | Create a current-limited packaged service based on configuration |

## call chain

**Link 1: History preparation (input → processing → output)**

1. Input:`ChatMessage` List, FunctionType,`AIToolHandler`, role card and prompt configuration.
2. Processing: Dispatch `before_prepare_history` hook → `conversationMutex` Processing within rounds (ASSISTANT contains XML tags) `processChatMessageWithTools` Recombination; TOOL\_RESULT performs label normalization; if SYSTEM is missing, splice `finalSystemPrompt`)→distribute `after_prepare_history` hook.
3. Output:`List<PromptTurn>`, feed directly to `AIService` Initiate a model request.

**Link 2: Tool execution (input → processing → output)**

1. Input: XML tool label text returned by the model.
2. Processing:`extractToolInvocations` Split out the call → exposed mode/role card/`before_tool_call` Hook intercept → `checkToolPermission` Permission checks → Parallel whitelist group execution,`OrderedToolResults` Release in order.
3. Output:`ToolExecutionBatch`(XML results), both to the saved stream and for use in the next round of model requests.

**Link three: File binding (input → processing → output)**

1. Input: The original content of the target file and the AI-generated editing code.
2. Processing: incl. `[START-` block rules `parseEditOperations` parse → `findBestMatchRange` Fuzzy positioning (\>0.9 accepted, multiple perfect matches aborted) → applied bottom up in descending order.
3. Output: new file content + `generateUnifiedDiff` The generated diff text.

## Source

- Source code: Operat @ `dbf71916`，`app/src/main/java/com/ai/assistance/operit/api/chat/enhance/` The next 9 files (ConversationMarkupManager.kt, ConversationRoundManager.kt, ConversationService.kt, FileBindingService.kt, InputProcessor.kt, MultiServiceManager.kt, OrderedToolResults.kt, ReferenceManager.kt, ToolExecutionManager.kt), a total of 3763 lines, have been read line by line.
- List of facts:`api-chat-enhance.facts.json`(126 atomic facts, quoted down to the line).
- Code walkthrough:`api-chat-enhance.quality.json`(5 items: high 1 / warning 2 / suggestion 2), among which `deny_tool` Permission bypass is high.
