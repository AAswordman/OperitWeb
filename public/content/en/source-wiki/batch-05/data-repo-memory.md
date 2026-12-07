# memory warehouse

> Source code version: Operit v1.12.2 (`dbf71916fae9750cfdc9f9a774f5a0fee56633fb`）

## Overview

This page talks about: where Operit's "long-term memory" exists, how to save it, and how to search it.

`MemoryRepository` It is the general entrance of memory data. It manages four things: First, the memory body `Memory`(title, content, tags, credibility, importance), and the second is the connection between memories `MemoryLink`(A leads to B, A is a part of B, with weight), the third is split into external documents `DocumentChunk`(a paragraph of the document), and four is the vector index of all this (HNSW, stored in a file in the App's private directory). The underlying storage is an ObjectBox, isolated by user profile.

The search is the most complex part of this code: a `searchMemories` It will run four ways at the same time - keyword title hits, tag hits, reverse inclusion (memory titles are included in the query), semantic vector retrieval - and then weighted fusion according to the RRF formula, plus graph diffusion (neighbors with high-scoring memories also benefit), and finally filtered according to the correlation threshold. There are also matching `searchMemoriesDebug`, I will break down the scores of each candidate for you to see, which will be useful when adjusting the weight.

`MemoryAutoSaveCandidateRepository` It is another small assembly line: after the chat reply is finalized, the "points worth summarizing in this chat" are first put into the candidate queue list, and the timer slowly digests it, instead of summarizing it on the spot in the chat thread - used for peak cutting.

## A quick look at AI

- Core symbols:`MemoryRepository`(Memory main entrance),`Memory`(memory entity),`MemoryLink`(memory association),`MemoryTag`(label),`DocumentChunk`(document block),`MemoryAutoSaveCandidateRepository`(Automatically save candidate queue),`CloudEmbeddingService`(Cloud vector generation),`VectorIndexManager`(HNSW vector index),`MemorySearchDebugInfo`(Search for debugging information)
- Main entrance:`MemoryRepository(context, profileId)` → `searchMemories(query, …)` hybrid search;`saveMemory(memory)` Save and automatically generate vectors;`MemoryAutoSaveCandidateRepository.enqueue(chatId, timestamp)` Automatically save candidates when joining the queue
- Data flow in one sentence: memory writing into ObjectBox (four tables of ontology/tag/association/block) → Text Scripture `CloudEmbeddingService` Generate vector → write to HNSW index file by dimension → four-way scoring (keyword/tag/reverse inclusion/semantic) fusion + graph diffusion during search → filter and return according to threshold.

## core mechanism

### 1\. Storage structure: four Box + profile isolation

`MemoryRepository(context, profileId)` Used when constructing `ObjectBoxManager.get(context, profileId)` Get the storage isolated by profile and open four more boxes:`memoryBox`(memory),`tagBox`(label),`linkBox`(associated),`chunkBox`(document block).
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:90`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L90)

`Memory` Entity fields: title, content, content type, credibility/importance (0\~1), folder path (`@Index` Accelerate folder query), embedding (`EmbeddingConverter` to ByteArray), timestamp. There is a relationship `tags`、`links`(outside),`backlinks`（`@Backlink(to="target")` the entry edge),`documentChunks`（`@Backlink(to="memory")` document block).
[`app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt#L14)

There are three recommended constants for link strength:`STRONG_LINK = 1.0f`(A is B),`MEDIUM_LINK = 0.7f`(A is related to B),`WEAK_LINK = 0.3f`(A is sometimes connected to B).
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L59)

### 2\. Save: automatically generate vectors, attributes are disinfected first

`saveMemory` Do four things: normalize the folder path, clamp the credibility/importance to \[0,1\], generate embedding according to the rule of "document node takes the title, ordinary memory takes the content", and record the old vector dimension to determine the index reconstruction range.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:834`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L834)

Pay attention to a behavior: if cloud embedding is not configured (the default is not configured),`generateEmbedding` Returns null, saving will overwrite the existing vector with null. After switching to the embedding service and saving an old memory, its semantic retrieval capability is lost and can only be restored by full reconstruction.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:843`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L843)

`updateMemory` More restrained: only regenerate the vector when the content/credibility/importance changes (or the document node title changes), otherwise the old vector will be used; the label is "clear and add full".
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2253`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2253)

`linkMemories` Before creating an association, check whether "same source + same target + same type" already exists. If it exists, it will be returned directly without repeated reconstruction; the weight is clamped to \[0,1\]. But the deduplication check uses `source.links` cached snapshot (without first `reset()`), if the caller passes an old entity, cache expiration will cause deduplication checking to be based on expired snapshots, thus creating duplicate links.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1046`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1046)

After updating/deleting the link, it will be re- `put` Source memory - this is intentional: tell ObjectBox "the relationship set of this parent entity is dirty" to prevent subsequent queries from getting the cached old relationships.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:980`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L980)

`deleteMemory` Follow the order of "first delete the document block, then delete the associated links, and finally delete the ontology and clear the vector index"; there is also a 30-second throttling dangling link cleaner, which regularly deletes wild links that no longer exist at both ends.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:892`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L892)

### 3\. Hybrid retrieval: four-way scoring + RRF fusion + map diffusion

`searchMemories(query, folderPath, scoreMode, keywordWeight=10.0f, tagWeight=0.0f, semanticWeight=0.5f, edgeWeight=0.4f, relevanceThreshold=0.025, …)` Is the search main entrance;`searchMemoriesDebug` The same set of calculations is performed, and additional structured debugging information is returned (number of hits for each path, score of each path for each candidate, and whether the threshold is passed).
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1131`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1131)

Query first cut keywords: including `|` Cut according to vertical lines, otherwise cut according to blank; then do "entry expansion" - keep the original word + use Jieba (`TextSegmenter`) word segmentation to supplement segmentation, retaining up to 32 entries in descending order of length. This is prepared for long Chinese sentences: you can also rely on word segmentation to recall without semantic retrieval.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:140`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L140)

Entries must pass two health inspections: length 2\~24, containing alphanumeric or CJK characters (`0x4E00..0x9FFF`). The side effect is that single Chinese words (such as "cat") cannot enter the keyword branch, and can only rely on reverse inclusion or semantic retrieval.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:659`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L659)

Query support `*` Wildcard:`a*b` will be converted to `a.*b` Regular (ignoring case,`.` Matching newlines); shards containing wildcards do not go through the database query, but directly perform regular filtering on the titles stored in the range in the memory.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:664`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L664)

Four-way scoring:

1. **keywords**: Entry segmentation is performed on the title `contains` Query, score = RRF base score × importance × keyword weight × coverage multiplier. Among them, RRF base score = 1/(60+rank), coverage multiplier = 1 + 0.6×(number of hit entries/total number of entries).
   [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1360`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1360)
2. **label**: The same set of formulas, with the weight replaced by label weight (default 0, equal to off).
   [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1391`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1391)
3. **reverse include**: If the query text contains the memory title, it will be a hit (searching "Chang'an University in Xi'an" can recall the memory with the title "Chang'an University").
   [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1418`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1418)
4. **Semantics**: Each keyword generates a vector, and all candidates are retrieved from the HNSW index and sorted by cosine similarity; score = (RRF base score × √importance + similarity × semantic weight) × keyword number normalization factor (1/√number of keywords). Semantic retrieval requires cloud embedding configuration to be in place.
   [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1421`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1421)

Scoring mode `MemoryScoreMode` Will scale the weights as a whole:`KEYWORD_FIRST` is (1.3, 0.8, 0.9),`SEMANTIC_FIRST` is (0.8, 1.3, 1.1),`BALANCED` All 1.0.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:229`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L229)

The last step of graph diffusion: take the top 10 memories with total scores as seeds, and spread the scores to neighbors along the outgoing and incoming edges according to "source score × edge weight × edge weight coefficient + 0.03 × edge weight coefficient". Even related memories can benefit from it.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1467`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1467)

The total score is lower than `relevanceThreshold`(default 0.025) is directly discarded and not returned.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1530`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1530)

Two special queries:`"*"` and empty string both return all filtered memories (folder placeholder memories will be filtered out first).
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1274`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1274)

### 4\. Vector index: HNSW of files divided by dimensions

The index file is divided into files according to "cleaned profileKey + vector dimension": the memory index is `memory_hnsw_<key>_<维度>.idx`, the document block index is `doc_index_<key>_<记忆id>_<维度>.hnsw`, put them all in `OperitPaths.vectorIndexDir` Down. Illegal characters in profileId will be replaced by underscores by regular expressions to prevent file name injection.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:293`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L293)

Ground floor `VectorIndexManager` Construct HNSW using cosine distance. The addition and deletion of memory is not incrementally updated, but reconstructed in the entire dimension - the reason is written in the comments: HNSW deletion leaves a tombstone, and incremental add is easy to hit the capacity limit. The cost is that every time you save, you have to read the entire memory of that dimension and rebuild the index, which will be slow when the database is large.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:353`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L353)

`ensureMemoryVectorIndex` When the index file is missing, rebuild it in full and then open it to ensure that the search is not in vain.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:557`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L557)

The document block index selects the target dimension based on the "mode of each block's vector dimension". Blocks whose dimensions do not match will not be indexed; when changing dimensions, the old index file will be deleted.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:461`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L461)

There are also supporting operation and maintenance interfaces:`getEmbeddingDimensionUsage` Number and dimension distribution of statistical memory/block missing vectors;`rebuildVectorIndices` Use a piece of probe text to first determine the target dimension, then fill in vectors in batches and rebuild all indexes. Use the progress `EmbeddingRebuildProgress` Callback reporting (preparing → memory\_embedding → chunk\_embedding → memory\_index → chunk\_index → done). If the configuration is not ready, an exception will be thrown directly.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1856`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1856)

### 5\. Document node: external documents enter the memory library

`createMemoryFromDocument(documentName, originalPath, text, folderPath)` Turn the external document into a "document node" memory: the document name generates the entire vector, press "more than two line breaks" to cut into pieces and delete `***`/`---` Such delimiter lines, one per block `DocumentChunk`(content + sequence number + independent vector), and then build the block index.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:769`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L769)

Search within documents `searchChunksInDocument` Run "keyword + semantic" two-way scoring on the block (not counting tags and maps), and blank queries directly return the first N blocks.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1647`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1647)

`updateChunk` After changing the content of a single block, the vector is regenerated and the block index of the document is reconstructed according to the new dimension.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1797`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1797)

### 6\. Folder: The path is a string, not an entity

The folder does not have an independent table, that is `Memory.folderPath` a string on (`work/项目A` This kind).`normalizeFolderPath` Unify trim, slash, and remove empty segments; the memory of empty paths is considered "unclassified".
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:72`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L72)

`getMemoriesByFolderPath` Use prefix matching to naturally include subfolders;`renameFolder` Subpaths are prefixed when renaming;`moveMemoriesToFolder` If the target is "Uncategorized", the path will be set to null.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2084`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2084)

`createFolder` It's a cover-up: actually create a placeholder memory titled a specific resource string, and this type of placeholder will be filtered out first when searching. But `deleteFolder` Only the current level folder is accurately matched. After the memory of the subfolder is deleted, it will remain in the original path and become an orphan - which is inconsistent with the prefix semantics of the query.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2170`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2170)

### 7\. Graph: Node colors have semantics

`getMemoryGraph`(Full database),`getGraphForFolder`(single folder),`getGraphForMemories`(Search results + one-hop neighbors) `buildGraphFromMemories` Composition. Node color: document node purple `0xFF9575CD`;First tag `Person` green,`Concept` Blue, the rest is light gray. Edges are only retained when both ends are in the current node set, and edges across folders are `isCrossFolderLink` mark.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2495`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2495)

### 8\. Import, export and merge

`exportMemoriesToJson` Export all**non-document node**Memories and the links between them (deduplication), memories in JSON use UUID to reference each other, format version `"1.0"`. Note that document nodes are not exported.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2589`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2589)

`importMemoriesFromJson(json, strategy)` Default `SKIP`: Skip if UUID already exists;`UPDATE` Overwrite the content and refresh the label;`CREATE_NEW` Force generation of a new UUID even if the UUID is the same New. When the link is imported, the mapping table of the old UUID → new object is used to rebuild the relationship. Existing links of the same type will not be re-established.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2662`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2662)

`mergeMemories` Combine multiple source memories into one: first `store.runInTx` Create a new memory in the transaction, redirect all incoming/outgoing edges of the source memory to the new memory, delete the source memory (including document blocks), and then generate vectors and rebuild the index for the new memory after the transaction. If the source memory is less than 2, null will be returned directly.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2313`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2313)

`deleteMemoriesByUuids` Batch deletion by UUID: delete links, blocks, and entities within transactions, and clear vector indexes and block index files outside transactions.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:2413`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L2413)

### 9\. Automatically save the candidate queue: chat → peak clipping zone of memory

`MemoryAutoSaveCandidateRepository` is a queue list `MemoryAutoSaveCandidate`(chatId, trigger message timestamp, status, number of retries, last error, source type). After finalizing the reply `enqueue` Enqueue (default source `reply_finalized_auto`, status pending), when the user manually selects a message `enqueueSelectedUserMessages` Batch enqueue (source `selected_user_message`, do timestamp \>0 filtering, deduplication, and sorting).
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryAutoSaveCandidateRepository.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryAutoSaveCandidateRepository.kt#L18)

timer(`MemoryAutoSaveScheduler`) pull `getPendingAndFailedCandidates`(pending or failed, in ascending order of creation time), hit during processing `processing`, failure to hit `failed`(Number of retries +1, error message truncated to 500 characters), candidate will be deleted if successful.`markPending` You can put failed items back to be processed and try again.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryAutoSaveCandidateRepository.kt:55`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryAutoSaveCandidateRepository.kt#L55)

There are two places to join the team:`EnhancedAIService`(Reply to final draft),`MessageCoordinationDelegate`(Message coordination process);`MemoryAutoSaveScheduler` Only pending/failed candidates are pulled and are not responsible for joining the queue; the chat input field component reads `countPendingAndFailedCandidates()` Shows the quantity to be processed.
[`app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt:2048`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/api/chat/EnhancedAIService.kt#L2048)

### 10\. Memory space portrait document: one user.md for each space

`MemorySpaceProfileDocumentRepository`(Single case, double check lock, taken during construction `applicationContext` To prevent leakage, store a Markdown image in each memory space:`filesDir/memory-space-profiles/<memorySpaceId>/user.md`, with a content limit of 12\_000 characters (`MAX_CONTENT_CHARS`），`save` If the limit is exceeded, an error will be thrown directly.
[`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt:34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt#L34)
[`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt#L20)

- Read and write:`load` When the file does not exist, first create an empty file in the write lock, and then read the full text in UTF-8; all writes are `writeAtomically`（Android `AtomicFile`: startWrite→write bytes→finishWrite, failWrite and rethrow);`reset` = write empty string;`delete` Delete user.md and the entire space directory.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt:73`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt#L73)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt:299`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt#L299)
- Automatic update gatekeeping:`saveAutomatic` Read the space configuration first,`profileAutoUpdateEnabled` Not opened or `profileAutoUpdateLocked` Returns false if locked and does not write, otherwise writes and returns true.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt:94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt#L94)
- One-time migration:`initialize` Use Mutex to run only once,`schema_version` < 2（`CURRENT_SCHEMA_VERSION`) when running migrations and using SharedPreferences `commit()` Synchronously write back the version number. Three branches of migration: old structured portrait metadata →`migrateLegacyStructuredProfiles`(old `LegacyUserProfile` turn `# About me` + `## Basic information` / `## Personality` / `## Preferred assistant style` Three sections of Markdown, birthday button `yyyy-MM-dd`); with memory space metadata→`migratePublishedGlobalDocuments`(root `user.md` The ownership is uniquely determined by "the archive name is a subsequence of the list of other space names". If there are more than 1 candidates, only a warning will be recorded and the source file will be retained and not migrated); otherwise, the old image migration will also be performed.
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt#L54)
  [`app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt:114`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt#L114)

## key symbols

| symbol | Description |
|---|---|
| `MemoryRepository` | General entrance of memory data: CRUD, hybrid search, vector index, folder, map, import and export |
| `Memory` | Memory entities: title/content/tag/credibility/importance/folder/vector |
| `MemoryLink` | Memory association: source/target/type/weight/description |
| `MemoryTag` | Tag entity, supports parent-child hierarchy |
| `DocumentChunk` | Document block: content + sequence number + independent vector |
| `MemoryAutoSaveCandidateRepository` | Automatically save additions, deletions, and modifications to candidate queues |
| `MemorySpaceProfileDocumentRepository` | One Markdown image per memory space (`memory-space-profiles/<id>/user.md`, AtomicFile atomic write, 12\_000 character limit, one-time schema migration) |
| `MemoryAutoSaveCandidate` | Candidate entities: pending/processing/failed three states |
| `CloudEmbeddingService` | Cloud vector generation service (`generateEmbedding`/`generateEmbeddingOrThrow`） |
| `CloudEmbeddingConfig` | Vector service configuration: enabled/endpoint/apiKey/model,`isReady()` Judgment available |
| `VectorIndexManager` | HNSW vector index manager (cosine distance) |
| `MemorySearchSettingsPreferences` | Retrieve weights and persistence of vector configurations |
| `MemorySearchDebugInfo` | Structured debugging information for a single search (each score/threshold/candidate) |
| `MemoryScoreMode` | Scoring mode: BALANCED / KEYWORD\_FIRST / SEMANTIC\_FIRST |
| `ImportStrategy` | Import strategy: SKIP/UPDATE/CREATE\_NEW |
| `MemoryExportData` | Export container: memory list + linked list + version |
| `EmbeddingDimensionUsage` | Missing number of vectors and dimension distribution statistics |
| `EmbeddingRebuildProgress` | Vector reconstruction progress callback vector |

## call chain

1. **input**:User query `query` \+ Optional folder/time range/weight parameter entry `searchMemories`; First do folder and time filtering, placeholder memory elimination, then cut the query into keywords and expand Jieba terms (up to 32).
   [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1183`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1183)
2. **Process**: Four-way parallel scoring - title keyword RRF, label RRF, reverse inclusion, semantic vector (HNSW candidate selection + cosine complex calculation) - scale the weights according to the scoring mode and then sum; take the top 10 high-scoring memories and do graph score diffusion along the outgoing/incoming edges.
   [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1421`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1421)
3. **output**:Filter out those whose total score is lower than `relevanceThreshold` memory, returned in descending order of scores;`searchMemoriesDebug` Additionally, the score details of each candidate are returned.
   [`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1530`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1530)

Write chain:`saveMemory`/`createMemory` Sanitize Properties → Generate Vector → ObjectBox Drop → Rebuild HNSW Index by Dimension.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:834`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L834)

Document chain:`createMemoryFromDocument` Cut into pieces and build `DocumentChunk` → Generate vectors block by block → Build document-level HNSW index;`searchChunksInDocument` Do keyword + semantic search within the block.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:769`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L769)

Auto save chain:`EnhancedAIService` Final reply → `enqueue` Enqueue pending → `MemoryAutoSaveScheduler` Pull pending/failed → hit processing → generate memory → successfully delete the candidate / fail and hit failed and count.
[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryAutoSaveCandidateRepository.kt:18`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryAutoSaveCandidateRepository.kt#L18)

## Source

- `app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt`(Line 2814): Memory main entrance
- `app/src/main/java/com/ai/assistance/operit/data/repository/MemoryAutoSaveCandidateRepository.kt`(Line 125): Automatically save candidate queue
- `app/src/main/java/com/ai/assistance/operit/data/model/Memory.kt`(Line 112): memory/label/association/attribute entity
- `app/src/main/java/com/ai/assistance/operit/data/model/MemoryAutoSaveCandidate.kt`(Line 32): Candidate entities and state/source constants
- `app/src/main/java/com/ai/assistance/operit/data/model/MemoryExportModel.kt`(Line 107): Import and export data models and strategies
- `app/src/main/java/com/ai/assistance/operit/data/model/DocumentChunk.kt`(Line 27): Document block entity
- `app/src/main/java/com/ai/assistance/operit/data/model/CloudEmbeddingConfig.kt`(Line 24): Vector service configuration
- `app/src/main/java/com/ai/assistance/operit/data/model/MemorySearchDebugInfo.kt`(Line 38): Search for debug information model
- `app/src/main/java/com/ai/assistance/operit/data/preferences/MemorySpaceProfileDocumentRepository.kt`(Line 312): One Markdown image per memory space (atomic write/cap/one-time migration)

List of facts: facts.json (173 items)
Code walkthrough: quality.json (15 items: high risk 2 / warning 2 / suggestion 11)
