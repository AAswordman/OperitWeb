## Overview

Chat generates a lot of dialogue, and no one can recount the context from the beginning every time.**session memory**It is the "notebook" of the App: it refines the chatted content into structured memory nodes (events, characters, conclusions) and saves it into a**memory map**(Nodes are memories and edges are the relationships between them), which will be automatically translated into context the next time you chat.

This page talks about three entrances to memory:**Manual/auto save**(Refined into map after chatting),**automatic classification**(Categorizing memories that are not in folders),**rebuild**(Re-extract historical chats into memory in batches). Memory space is a collection of multiple isolated memories. Different character cards can be bound to different memory spaces.

## A quick look at AI

List of core symbols (one per line `符号 — 一句话职责`）：

- `MemoryLibrary` — Memory database single instance: the main entrance where AI analyzes the dialogue and writes it into the memory map
- `MemoryLibrary.saveMemoryNow` —Save memories synchronously (analyze the last 10 histories by default)
- `MemoryLibrary.saveMemoryAsync` — Background coroutine saves memory with success/failure callbacks
- `MemoryLibrary.saveMemoryWindowNow` — Save the specified number of historical items (for reconstruction process)
- `MemoryLibrary.autoCategorizeMemoriesAsync` — Automatically organize uncategorized memories into folders in the background
- `MemoryLibrary.ParsedAnalysis` — Analysis result structure returned by AI (main/new/update/merge/links/profile\_markdown)
- `MemoryAutoSaveScheduler` — Timer with ticks every minute, enough candidates can be accumulated to automatically refine the memory
- `ChatMemoryRebuildManager` — A manager that cuts historical chat windows into windows and re-extracts them window by window into memory
- `ChatMemoryWindowPlanner` — Planner that divides chat windows by "question and answer" (windows 8–48, default 32)
- `ChatMemoryRebuildTimeScope` — Reconstruction range: entire chat (EntireChat) or date range (InclusiveLocalRange)
- `MemoryRepository` — Memory addition, deletion, modification and graph edge storage (searchMemories/linkMemories/mergeMemories/updateMemory)

Main entrance:`MemoryLibrary.saveMemoryNow(context, toolHandler, conversationHistory, content, aiService, profileIdOverride)`。

Data flow in one sentence: conversation history → cleaning and denoising → hybrid search to find relevant old memories → AI output structured instructions (create/update/merge/connect edges) → fall into memory map.

## core mechanism

### 1\. "Wash" the dialogue before saving

Tool call output and the AI's thought process are execution traces, not durable facts. Do three layers of cleaning before saving:

- `<tool_result>` The content is replaced with placeholders (token saving)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:923`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L923)
- Remove Gemini’s thinking signature metadata, and then remove the thinking content
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:329`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L329)
- Filter out system messages; user messages `<memory>...</memory>` The label block is deleted (that is a previously injected memory reference, not a new fact)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:338`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L338)

After cleaning, if the history is empty or the user message cannot be found, just skip it without saving. Trivial pleasantries do not pollute the memory bank.
[`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:352`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L352)

### 2\. Hybrid search + LLM ruling

It is very expensive to directly throw the entire conversation to the AI, and it is easy to repeatedly create nodes. Here we use "local rough sorting + LLM final sorting":

1. Start by putting together a compact search query: core problem + solution summary (180 words) + last 12 messages (1200 words)
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:679`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L679)
2. Use six-dimensional weights (keywords/labels/vectors/edges/scoring modes) to retrieve the 15 most relevant candidate old memories from the memory bank
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:591`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L591)
3. If there are duplicates with the same name among the candidates, first generate a prompt to tell LLM to merge them.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:621`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L621)
4. Stuff the candidate memory, existing folder list, and memory space data into the system prompt word, and send it to the memory-specific model (FunctionType.MEMORY) for streaming analysis
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:637`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L637)

### 3\. AI returns "construction instructions", not direct storage.

AI does not directly write to the library, it returns a JSON construction instruction, and the fields are fixed and indispensable:

- `main`: The core issue of this round of dialogue (aliases are not allowed)
- `new`: Newly extracted entity (allows declaration `alias_for`, indicating that it is an alias of an old node)
- `update`: Old memory to be updated (new content/reason/credibility/importance)
- `merge`: Duplicate memories to be merged
- `links`: Edges between nodes (starting point/end point/type/description/weight, weight is required)
- `profile_markdown`: Update of memory space data (portrait-style document)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:834`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L834)

The parser performs strong verification on instructions: an exception is thrown if a required field is missing, and the credibility/importance/weight must be between 0.0–1.0.
[`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:870`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L870)

### 4\. The database is divided into four steps: merge → update → create → connect edges

The order is deliberately arranged, first eliminating duplicates and then creating new ones to avoid edges pointing to non-existent nodes:

1. **merge**：`mergeMemories` Combine repeated memories into one
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:406`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L406)
2. **update**: Find the old memory update content by title; the title itself will not be changed (the code comment clearly states "the title will not be changed for the time being")
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:423`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L423)
3. **New**: Main problem node importance=0.8, credibility=1.0; the alias entity reuses the existing specification node and creates a new one if it cannot be found; the source of the new entity is fixed `memory_analysis`
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:464`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L464)
4. **even side**：`linkMemories(source, target, type, weight, description)`;If the source or target cannot be found, a warning will be skipped to prevent one bad edge from interrupting the entire batch.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:532`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L532)

All empty analysis results (greeting conversations) are skipped directly without writing to the database.
[`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:389`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L389)

whole `saveMemory` Keep an eye on the overall situation `mutex` Serial execution to avoid concurrent bad map writing.
[`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:323`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L323)

### 5\. Automatically save at regular intervals: save candidates and refine them only when you have enough

`MemoryAutoSaveScheduler` Is a poller that ticks every minute:

- Traverse all memory spaces, each space at the configured interval (default `DEFAULT_AUTO_SAVE_INTERVAL_MINUTES` minutes) to decide whether to start work; write memory and persistence at the same time during the next run time
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:177`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L177)
- If there are less than 5 candidates (messages marked "worthy of remembering" in the chat), continue to save them, so as not to waste a single model call.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:101`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L101)
- Candidates are grouped by chat, and each chat can process up to 20 messages per round; messages manually selected by the user and those automatically collected by the system are processed separately.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L131)
- User selected batch: retrieve original messages according to timestamp, leaving only user messages; automatic batch: retrieve 48 messages in reverse order before the trigger time point
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:216`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L216)
- After spelling out the dialogue history `MemoryLibrary.saveMemoryNow` Dropped, successfully deleted candidate, failed mark `markFailed` Save for next round
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:279`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L279)
- If the previous round has not been completed, this round will be skipped (`AtomicBoolean` Anti-reentrancy), no accumulation
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L70)

### 6\. Reconstruction: Re-extract historical chats in batches

`ChatMemoryRebuildManager` Used for "refining old chats after changing memory space/model":

- `start(chatIds, windowMessageCount, timeScope)`: If there is already a task running, return directly; chatId will be empty and duplicated.
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L78)
- Choose one of the two ranges:`EntireChat` chat, or `InclusiveLocalRange` Date range (closed on the left and open on the right, the end date automatically adds one day)
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScope.kt:21`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScope.kt#L21)
- `ChatMemoryWindowPlanner.plan` Press "one question and one answer" to cut the window: 8-48 windows (default 32); the user message is the source, and the ai reply is paired to the current user; when the window is exceeded, the current user is taken as the context of the next window, ensuring that each window is self-contained
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlanner.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlanner.kt#L72)
- tone per window `saveMemoryWindowNow`，`analysisHistoryLimit` It is equal to the number of window messages; if a single window fails, only `failedWindows++`, no interruption
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:173`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L173)
- progress experience `StateFlow<Progress>` Real-time exposure (status/number of completion windows/number of failure windows/percentage), UI can be subscribed
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L73)
- Memory space ownership: if there is a role group in chat, the current space will be used directly; the role card is bound `FIXED_PROFILE` Then use the space bound by the card
  [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:230`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L230)

### 7\. Automatic classification: classify the memories "not in the folder"

`autoCategorizeMemoriesAsync` Running in the background: Find all `folderPath` If the memory is empty, batch every 10 items, let AI classify according to the existing folder list, and adjust `updateMemory` Write back (automatic recalculation of embedding).
[`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:219`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L219)

## key symbols

| symbol | Responsibilities | Quote |
|---|---|---|
| `MemoryLibrary` | Memory database singleton, analyzes the dialogue and writes it into the memory map | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L35) |
| `saveMemoryNow` | Save memories synchronously, history limit defaults to 10 | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:145`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L145) |
| `saveMemoryAsync` | Background saving, onSuccess/onError callback | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:113`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L113) |
| `saveMemoryWindowNow` | Save the specified number of historical records (for reconstruction) | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:165`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L165) |
| `autoCategorizeMemoriesAsync` | The background automatically assigns uncategorized memories to folders | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:101`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L101) |
| `ParsedAnalysis` | AI analysis result structure: main/new/update/merge/links/profile\_markdown | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:77`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L77) |
| `generateAnalysis` | Hybrid search + LLM generates structured analysis | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:556`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L556) |
| `parseAnalysisResult` | Strong verification parsing JSON instructions returned by AI | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:813`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L813) |
| `MemoryAutoSaveScheduler` | Long-term memory auto-save poller ticks every minute | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:24`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L24) |
| `runOnce` | Single-round scanning processing to prevent re-entry | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L70) |
| `ChatMemoryRebuildManager` | Historical chat batch refining manager | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L29) |
| `ChatMemoryWindowPlanner` | Split the reconstruction window by question and answer rounds | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlanner.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlanner.kt#L5) |
| `ChatMemoryRebuildTimeScope` | Reconstruction range: entire chat or date range | [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScope.kt:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScope.kt#L8) |
| `MemoryRepository` | Memory addition, deletion, modification, and graph edge storage | [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L55) |

## call chain

### Link A: Save memory (shared by manual/scheduled)

1. **input**：`conversationHistory`((role, content) versus list) + `content`(AI reply this round) + optional `profileIdOverride`
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:145`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L145)
2. **Process**: Get the global mutex → Define the memory space → Three-layer cleaning dialogue (go to tool output/thinking process/old memory tag) → Take the last user message as a query → Mixed retrieval of 15 related old memories → Send to the memory-specific model for flow analysis → Strong verification parsing JSON instructions → Press "Merge → Update → New → Connect Edge" to drop into the database
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:323`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L323)
3. **output**: Memory graph adds/updates nodes and edges; automatically updates memory space data when profileMarkdown changes
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt:379`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt#L379)

### Link B: scheduled automatic saving

1. **input**: tick every minute; candidate messages for each memory space (`MemoryAutoSaveCandidate`）
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L48)
2. **Process**: Anti-reentry check → Traverse the memory space → Skip if the interval is not reached/there are not enough candidates 5 → Take the top 20 by chat group → The user selects the conversation history with the automatic candidate group → Adjust link A
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L82)
3. **output**: Candidate deleted successfully, failed `markFailed` Leave it for the next round; write it back to persistence at the next run time
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt:287`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt#L287)

### Link C: Reconstructing historical chats

1. **input**：`chatIds` + `windowMessageCount` + `timeScope`(Whole chat/date range)
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:78`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L78)
2. **Process**: Load chat messages → `ChatMemoryWindowPlanner.plan` Cut windows by question and answer round → window by window `saveMemoryWindowNow`(Take the drop-in part of link A) → real-time progress push `StateFlow`
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L115)
3. **output**：`Progress(status=COMPLETED, failedWindows=N)`;Cancellation/exception will be reported as CANCELLED/FAILED respectively.
   [`app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt:197`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt#L197)

## Source

- `app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryLibrary.kt`(Line 927): Memory database single instance, AI analysis and map entry
- `app/src/main/java/com/ai/assistance/operit/api/chat/library/MemoryAutoSaveScheduler.kt`(Line 297): Automatically save the poller regularly
- `app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildManager.kt`(line 245): History chat reconstruction manager
- `app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryWindowPlanner.kt`(Line 82): Rebuild the window planner
- `app/src/main/java/com/ai/assistance/operit/api/chat/library/ChatMemoryRebuildTimeScope.kt`(Line 43): Rebuild time range
