# Conversation orchestration runtime

## Overview

- In one sentence:`EnhancedAIService` It is the hub of the chat link - once a user speaks, it assembles prompt words, adjusts the model, collects streaming replies, detects and executes tool calls, and feeds the results back to the model until the final reply is generated;`ChatRuntimeHolder` Manage core and cross-session synchronization of two session slots (main window and floating window);`AIForegroundService` It is the front desk service used for keeping alive.
- Division of labor among three roles:`EnhancedAIService` work,`ChatRuntimeHolder` pipe trough,`AIForegroundService` Keep the gate alive.

## A quick look at AI

- **core symbols**：`EnhancedAIService`(Dialogue arrangement entrance),`SendMessageOptions`(request parameter package),`MessageExecutionContext`(Single request execution context),`ChatRuntimeHolder`(Dual-slot core holders),`ChatRuntimeSlot`（`MAIN` / `FLOATING`）、`AIForegroundService`(Baohuo front desk service),`FOREGROUND_REF_COUNT`(Foreground service reference count).
- **main entrance**：`sendMessage(options)`, pass in `SendMessageOptions`, return `Stream<String>` Text flow.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:903`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L903)
- **Data flow in one sentence**: User message → Assembly prompt words → Rent model services by functional type → Streaming recovery → Tool call execution → Result backfill and then request → Finalize order placement, send notifications, and release front-end services.

## core mechanism

### Dual-slot session core

- `ChatRuntimeHolder` The constructor is private and uses double-checked locks to implement process-level singletons.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:258`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L258)
- `cores` Yes press `ChatRuntimeSlot` key maker `ConcurrentHashMap`, cache two session cores.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:25`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L25)
- `ChatRuntimeSlot` only `MAIN` and `FLOATING` two values.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeSlot.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeSlot.kt#L3)
- `getCore(slot)` Lazy core creation:`MAIN` The slot selection mode is `FOLLOW_GLOBAL`，`FLOATING` slot is `LOCAL_ONLY`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L44)
- All slot cores are pre-created during construction, and cross-session synchronization, statistical observation and hook observation are registered.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L32)
- `activeConversationCount` It is the count after merging the active chat IDs of the two cores and deduplicating them.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:60`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L60)
- `currentSessionToolCount` Count the total number of tool calls in the current round for all active chats in the dual core.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L72)
- `observeRuntimeHooks` Observe the three streams of merged input processing status, active chat, and tool count for each slot.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L94)
- status changes `ChatRuntimeHookRegistry.dispatchAsync` distribute `STATE_CHANGED` event.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L113)
- `__DEFAULT_CHAT__` Default keys and unchanged state are not dispatched.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:106`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L106)
- `registerChatSelectionSync` Monitor source slot `currentChatId`, for the target slot `switchChatLocal` Follow the switch.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:213`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L213)
- `syncMainChatSelectionToFloating(chatId)` It is a public chat selection synchronization entrance, and an empty string is returned directly.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:200`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L200)
- `registerTurnSync` use `setAdditionalOnTurnComplete` Hook round synchronization callback.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:172`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L172)
- The round synchronization callback first compares whether the current chat of the target core is the same. `chatId`, instead of returning directly, it is `reloadChatMessagesSmart` And synchronize the token count.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt:177`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt#L177)

### sendMessage main process

- `EnhancedAIService` Constructor private,`getInstance` Implement global singleton with double-checked locks.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:118`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L118)
- `getChatInstance(context, chatId)` press `chatId` in `CHAT_INSTANCES` One session and one instance are maintained here.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:128`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L128)
- `releaseChatInstance(chatId)` Remove the instance and call `cancelConversation` release.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L137)
- `sendMessage(options)` Return `Stream<String>`, streaming output AI replies.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:903`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L903)
- Each call creates one `MessageExecutionContext`，`executionId` Self-increasing allocation.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:967`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L967)
- Non-subtask requests are scheduled first `startAiService` Start the foreground service.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:979`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L979)
- Non-subtask request `inputProcessingState` set to `Processing`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:985`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L985)
- `SendMessageOptions.functionType` The default value is `CHAT`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:333`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L333)
- `SendMessageOptions.stream` The default value is `true`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:353`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L353)
- `SendMessageOptions.enableMemoryAutoUpdate` The default value is `true`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:339`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L339)
- `getModelExecutionSnapshot` Rent model services by functional type:`CHAT` When the function is covered by the configuration, it is taken according to the configuration. Otherwise, it is taken according to the function. `ServiceLease` Lease held.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:474`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L474)
- `prepareConversationHistory` Assemble prompt word history.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2660`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2660)
- `estimatePreparedRequestWindow` Estimate the number of request window tokens, which can be published to `requestWindowEstimateFlow`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:712`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L712)
- `cancelConversation` Invalidate all execution contexts, cancel flow and tool execution, clear token count, adjust `stopAiService`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2829`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2829)

### Tool call detection and execution

- `enhanceToolDetection` use `StreamXmlPlugin` Do streaming XML parsing of responses and standardize tool tag formats.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1346)
- `detectAndRepairTruncatedToolRound` Detect unclosed tool tags and generate completed repair suffixes.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1443`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1443)
- Pure thinking output (the text is empty after removing thinking) will inject a warning status back to the AI to continue generation.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1805`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1805)
- `disableWarning=true` The pure thinking output directly ends the current round without injecting warnings.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1773`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1773)
- `processStreamCompletion`: Empty content still goes `finalizeAssistantResponse` Finishing.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1752`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1752)
- `processStreamCompletion`: Detect tool call and go away `handleToolInvocation`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1953`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1953)
- `processStreamCompletion`: Directly when no tool is called `finalizeAssistantResponse` Finishing.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1984`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1984)
- `handleToolInvocation` Trigger one by one `onToolInvocation` callback.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2102)
- `handleToolInvocation`: UI status is set to `ExecutingTool`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2107`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2107)
- `handleToolInvocation` by `ToolExecutionManager.executeInvocations` Execution tools.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2116)
- `toolExecutionJobs` use `ConcurrentHashMap` Track tool execution tasks,`join` Remove later.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2181`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2181)
- `processToolResults` Bring the tools to fruition `ConversationMarkupManager.buildToolResultMessage` convert to `TOOL_RESULT` round.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2222`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2222)
- `processToolResults`: Triggered when token usage exceeds the threshold `onTokenLimitExceeded` and end the conversation.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2316`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2316)
- `cancelAllToolExecutions` Cancel `toolProcessingScope` All sub-coroutines.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2874`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2874)

### Tool list assembly

- When the global tool switch is turned off `getAvailableToolsForFunction` Return `null`, does not provide any Tool Call tools.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2905`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2905)
- Returned when Tool Call is not enabled in the model configuration `null`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2914`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2914)
- Used in CLI exposure mode `CliToolModeSupport.buildCliPublicToolPrompts` Build tool list.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2940`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2940)
- Non-CLI mode append `package_proxy` Proxy tool, a tool for forwarding activated toolkits.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2978`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2978)

### Closing and notification

- `finalizeAssistantResponse` put `isConversationActive` Set to false (execution context marks completion).
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2024`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2024)
- `finalizeAssistantResponse`: Memory automatically saved `MemoryAutoSaveCandidateRepository.enqueue` Join the team.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2044`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2044)
- `finalizeAssistantResponse` Subsequently `notifyReplyCompleted` send notice and `stopAiService`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2063`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2063)
- `notifyReplyCompleted` entrust `AIForegroundService.notifyReplyCompleted` Send reply completion notification.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:3063`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L3063)
- Skip sending reply notifications when the app is in the foreground.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:292`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L292)
- The notification content takes the first 100 words of the cleaned text, supported `BigTextStyle` Expand full text.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:346`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L346)
- The notification tag is `ai_reply:` add `chatId`, the tags sent are recorded in the collection for batch cancellation when exiting.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:379`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L379)
- `startAiService` Yes `FOREGROUND_REF_COUNT` Incremental; skip starting the foreground service when the application is not in the foreground and has no resident responsibilities.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:3026`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L3026)
- `stopAiService` Only emitted when the reference count reaches zero `STATE_IDLE` Update without actually stopping the foreground service.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:3080`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L3080)

### Front desk service and wake-up

- Class annotation: The foreground service is used to keep AI applications alive during long-term processing. It does not perform actual work and only relies on persistent notifications to increase process priority.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L102)
- The main notification ID is 1, the reply notification ID is 2001, and the main notification channel ID is `AI_SERVICE_CHANNEL`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:105`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L105)
- `isRunning` is static `AtomicBoolean` Flag for external checking whether the service is running.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:143`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L143)
- `EXTRA_STATE` cooperate `STATE_RUNNING` / `STATE_IDLE` Switch the front-end service status.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:151`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L151)
- `onCreate` put `isRunning` Set to true, create a notification channel and start it in the foreground; initialize `ChatRuntimeHolder` And start five groups of observations.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:924`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L924)
- `onStartCommand` Process `ACTION_EXIT_APP`: Cancel the current AI task, stop the floating window and debugging services, clear all notifications, kill the process and exit.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1083`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1083)
- `ACTION_CANCEL_CURRENT_OPERATION` call `AIMessageManager.cancelCurrentOperation` and refresh the notification.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1232`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1232)
- `ACTION_START_OR_REFRESH_EXTERNAL_HTTP`(or intent is empty) starts an external HTTP service; returns when the service is running `START_STICKY`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1158`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1158)
- If the external HTTP configuration is disabled or the port is illegal, the service will be stopped; if the same port is already running, it will be directly reused and the status will be updated.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:807`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L807)
- `stopSelfIfIdle`: AI busy, wake-up listening, background keepalive, external HTTP will not stop the service when any one has responsibilities.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:903`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L903)
- `onDestroy` Stop the external HTTP service and put `isRunning` Set false and cancel wake listening.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1276`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1276)
- `onBind` Return `null`, the service is a startup service and does not support binding.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1301`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1301)
- `observeChatRuntimeStats` Monitor changes in the number of active sessions in dual slots and the number of tools in the current round, and refresh the foreground notification.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1019`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1019)
- Foreground notification title: The character name is displayed when the AI is busy, otherwise it displays running or paused according to the wake-up listening status.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1860`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1860)
- When the AI is busy and has active sessions, the notification content displays the number of active sessions and the statistics of the number of tools in the current round.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1880`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1880)
- The foreground notification has three operation buttons: voice floating window, wake-up listening switch, and exit application; an additional button to stop the current task is added when the AI is busy.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1947`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1947)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1966`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1966)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1990`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1990)
- Conditions for wake-up listening to be effective: enabled and not suspended by IME, external recording, or floating full screen.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:552`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L552)
- Suspend wake listening when an external application is detected to be recording.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:636`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L636)
- The wake-up word will be deduplicated within 3 seconds after hitting it and will not be triggered repeatedly.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1674`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1674)
- `triggerWakeLaunch` Open a full-screen floating window and automatically enter voice chat.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1810`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1810)
- `matchWakePhrase`: For regular mode `containsMatchIn` Matching; normal mode does lowercase and includes matching after removing punctuation.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt:1829`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt#L1829)

### Other abilities

- `callFunctionModel` Calls a model of the specified function type in a non-streaming manner, collecting the output as plain text.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:667`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L667)
- `estimateRequestWindowFromMemory` It only estimates the token of the request window and does not actually send the request.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:769`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L769)
- `generateSummary` Series methods delegate to `conversationService` Generate conversation summaries.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2571`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2571)
- `saveConversationToMemoryAsync` use `MEMORY` Functional type models are in `toolProcessingScope` Save memory asynchronously.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:3168`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L3168)
- `translateText` entrusted to `conversationService.translateText` Do text translation.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:3145`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L3145)
- `analyzeImageWithIntent` entrusted to `conversationService` Do image analysis with user intent.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:3210`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L3210)
- instance method `applyFileBinding` entrusted to `fileBindingService.processFileBinding` Do file binding.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:3130`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L3130)
- `getProviderAndModelForFunction` put `providerModel` Split into provider and modelName according to the first colon.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:595`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L595)
- `resetTokenCountersForFunction(functionType=null)` Resets the token count for the specified feature type or all feature types.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2562`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2562)
- `_inputProcessingState` Yes `MutableStateFlow`, exposed to the outside world as read-only `StateFlow`。
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:385`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L385)
- `captureCurrentTurnTokenSnapshot` Returns a snapshot of the input, output, and cached tokens of the current round.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2525`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2525)

## key symbols

| symbol | Description |
|---|---|
| `EnhancedAIService` | Dialogue orchestration hub, private structure + global singleton |
| `sendMessage` | Main entry, return text stream |
| `SendMessageOptions` | Request parameter package |
| `MessageExecutionContext` | Execution context for a single request |
| `ChatRuntimeHolder` | Dual-slot session core holder, process singleton |
| `ChatRuntimeSlot` | MAIN / FLOATING slot enumeration |
| `AIForegroundService` | Keep alive front desk service |
| `FOREGROUND_REF_COUNT` | Foreground service reference counting |
| `activeConversationCount` | Number of active sessions in dual slots |
| `inputProcessingState` | Input processing status flow |

## call chain

1. **input**:Construction `SendMessageOptions`(message, chatId, history, function type, etc.), call `sendMessage`。
   [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:903`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L903)
   - Create `MessageExecutionContext`，`executionId` Self-increasing allocation.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:967`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L967)
   - When not a subtask `startAiService` Start the front desk service and set the status `Processing`。
     [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:979`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L979)
2. **Process**：
   - `prepareConversationHistory` Assemble prompt word history.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2660`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2660)
   - `getModelExecutionSnapshot` Rent model services by function type (`ServiceLease` lease).
     [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:474`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L474)
   - Streaming reception of replies;`processStreamCompletion` Detection tool call.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:1953`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L1953)
   - `handleToolInvocation` Execution tool (`ToolExecutionManager.executeInvocations`），`processToolResults` Convert the result to `TOOL_RESULT` Backfill and request again, looping until no tool is called.
     [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2116)
     [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2222`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2222)
3. **output**：`finalizeAssistantResponse` closing (`isConversationActive` Set to false) → Memory enqueue → `notifyReplyCompleted` Send reply notification → `stopAiService` Release the foreground service reference.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2024`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2024)
   [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2044`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2044)
   [`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2063`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2063)

## Source

- Source code:`~/workspace/Operit` @ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`（v1.12.2）
- `app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt`(Line 3221, 100% read)
- `app/src/main/java/com/ai/assistance/operit/api/chat/AIForegroundService.kt`(line 2021, 100% read)
- `app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeHolder.kt`(266 lines, 100% read)
- `app/src/main/java/com/ai/assistance/operit/api/chat/ChatRuntimeSlot.kt`(6 lines, 100% read)
- List of facts:`api-chat-runtime.facts.json`(94 items); Code walkthrough:`api-chat-runtime.quality.json`(10 items)
