# Vector indexing and local retrieval (util-search)

## Overview

This page talks about Operit's two sets of tools for "local search". The first set is**vector index**: Put the embedding vectors of memories and document blocks into HNSW (an approximate nearest neighbor index), and retrieve the most relevant memories based on semantic similarity when searching - this is the core of memory RAG retrieval. The second set is **native ripgrep**: Code/file content search written in Rust, exposed to Kotlin via JNI,`grep_code` It is the underlying tool, which is implemented by calling Rust via JNI.

Both sets of tools are present `util/` Below, the characteristics are all "thin encapsulation": the vector side only wraps the open source hnswlib with one layer (index building, addition and deletion checking, and disk placement), and the retrieval side only bridges the grep implemented in Rust through JNI. The real business logic (indexing by dimension, reconstruction strategy, result grouping) is on the caller side `MemoryRepository` and `StandardFileSystemTools` inside.

## A quick look at AI

- **Core symbol list**：`VectorIndexManager`、`IndexItem`、`NativeRipgrep`、`searchJson`、`SearchResponse`/`SearchBlock`、`RipgrepBlock`、`searchNativeRipgrepBlocks`、`grepCodeWithNativeRipgrep`
- **main entrance**:Vector search `MemoryRepository.getSemanticMemoryCandidatesFromIndex` → `VectorIndexManager.findNearest`;Code search `StandardFileSystemTools.grepCodeWithNativeRipgrep` → `NativeRipgrep.searchJson`
- **Data flow in one sentence**: embedding vector → HNSW index → Top-K candidate id → look back in database → recalculate cosine similarity; search term → Rust traverse file → JSON result block → Kotlin parse into result block list

## core mechanism

### Vector Indexing: Simplified HNSW Encapsulation

- `VectorIndexManager` Is a generic class, the type parameter constraint is the entry of hnswlib and the id type ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L14)）
- The construction parameters are `dimensions`(vector dimension),`maxElements`(capacity cap) and optional `indexFile`（[`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L14)）
- internal `index` is available `HnswIndex` Quote ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L19)）
- During construction `init` Block is called immediately `initIndex()`（[`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:22`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L22)）
- Used when index file exists `ObjectInputStream.readObject` Deserialize Load([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L29)）
- Log the loading failure and `delete()` Delete corrupted files ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L33)）
- The distance function of the new index is fixed to `FLOAT_COSINE_DISTANCE`(cosine distance)([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L35)）
- builder call `withRemoveEnabled()` Enable deletion ability ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L36)）
- `addItem` First `ensureCapacity(size() + 1)` Reserve capacity and then write ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:48`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L48)）
- `removeItem` of `version` Parameter default `Long.MAX_VALUE`（[`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:54`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L54)）
- `findNearest` Only a list of entries is returned, distances calculated by HNSW are discarded ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:59`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L59)）
- `size()` Returns 0 if the index is empty ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:63`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L63)）
- `maxItemCount()` Fallback to constructor parameters when index is empty `maxElements`（[`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:65`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L65)）
- `ensureCapacity` Only adjust when capacity is insufficient `resize` Expansion ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:67`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L67)）
- `save()` First `mkdirs()` Create a parent directory and use it again `ObjectOutputStream.writeObject` Serialize the entire index and write it out ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L80)）
- `save()` swallow `IOException` Only logs and does not throw exceptions to the caller ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L82)）
- `close()` Just leave the index reference blank and not persist it ([`app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt:88`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt#L88)）
- Dependency statement:`implementation("com.github.jelmerk:hnswlib-core:1.2.1")`（[`app/build.gradle.kts:579`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/build.gradle.kts#L579)）

### IndexItem: Index item wrapper

- `IndexItem` Implementation of hnswlib `Item` Interface, which is a generic wrapper for items ([`app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt:11`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt#L11)）
- `version` The field default value is `0L`（[`app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt#L14)）
- `value` Fields can point to `Memory` or `DocumentChunk` Wait for original object ([`app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt:15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt#L15)）
- `dimensions()` Return directly `vector.size`（[`app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt#L20)）
- `equals` Compare only `id`, ignoring differences in vectors and versions ([`app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt:23`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt#L23)）
- `hashCode` Take only `id.hashCode()`（[`app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt#L32)）

### Memory side usage (RAG retrieval)

- On the memory side, the files are divided into files according to the vector dimension and indexed ([`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:375`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L375)）
- Both the id and value of the memory entry are used `memory.id`（[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:335`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L335)）
- memory entry `version` take `updatedAt.time`（[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:337`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L337)）
- No `embedding` Or the memory where the vector is empty returns null and is not indexed ([`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:333`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L333)）
- The version and value of the document block entry take both `chunk.id`（[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:343`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L343)）
- The memory index file name is in the form `memory_hnsw_<profile>_<维度>.idx`（[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:293`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L293)）
- The document block index file name is in the form `doc_index_<profile>_<记忆id>_<维度>.hnsw`（[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:297`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L297)）
- Rebuild first `deleteIndexFileIfExists` Delete old files ([`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:372`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L372)）
- Full amount when rebuilding `addItem` Back tone `save()` Placement ([`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:381`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L381)）
- For search `findNearest` Remove all candidates at once ([`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:590`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L590)）
- Check back after retrieval `memoryBox`, recalculate item by item `cosineSimilarity`（[`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:598`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L598)）
- The callers are then sorted in descending order of similarity ([`app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt:1433`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/data/repository/MemoryRepository.kt#L1433)）

### native ripgrep: Kotlin side declaration

- `NativeRipgrep` Yes `internal` singleton object ([`app/src/main/java/com/ai/assistance/operit/util/ripgrep/NativeRipgrep.kt:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/ripgrep/NativeRipgrep.kt#L3)）
- `init` block tone `System.loadLibrary` Load `operit_ripgrep`（[`app/src/main/java/com/ai/assistance/operit/util/ripgrep/NativeRipgrep.kt:5`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/ripgrep/NativeRipgrep.kt#L5)）
- `searchJson` Yes `@JvmStatic` Modified `external` function([`app/src/main/java/com/ai/assistance/operit/util/ripgrep/NativeRipgrep.kt:9`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/util/ripgrep/NativeRipgrep.kt#L9)）
- Kotlin side `searchNativeRipgrepBlocks` in `Dispatchers.IO` Execute JNI calls on ([`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt:272`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt#L272)）
- Fixed when calling `literal=false`（[`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt:282`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt#L282)）
- `parseNativeRipgrepBlocks` Throws when return fails `IllegalStateException`（[`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt:294`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt#L294)）
- `RipgrepBlock` Yes `protected` The result data class ([`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt:162`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt#L162)）
- `grepCodeWithNativeRipgrep` in `maxResults=0` Returns an empty result directly ([`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt:531`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt#L531)）
- The final execution entry of the code search tool `grepCodeWithNativeRipgrep`（[`app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt:4658`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/core/tools/defaultTool/standard/StandardFileSystemTools.kt#L4658)）

### native ripgrep: Rust implementation

- For JNI entry function `extern "system"` add `#[no_mangle]`（[`tools/native_ripgrep/src/lib.rs:49`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L49)）
- `literal` Arguments are ignored on the Rust side (named `_literal`）（[`tools/native_ripgrep/src/lib.rs:56`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L56)）
- Return on error `success=false` of JSON instead of throwing an exception ([`tools/native_ripgrep/src/lib.rs:66`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L66)）
- A null pointer is returned when JNI string construction fails ([`tools/native_ripgrep/src/lib.rs:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L87)）
- Empty pattern is filtered ([`tools/native_ripgrep/src/lib.rs:121`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L121)）
- Returned when path is empty `path is required` Error([`tools/native_ripgrep/src/lib.rs:126`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L126)）
- `max_results` If it is 0, it will directly return a successful empty result ([`tools/native_ripgrep/src/lib.rs:150`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L150)）
- `hidden(false)` Indicates that hidden files will not be skipped ([`tools/native_ripgrep/src/lib.rs:160`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L160)）
- Traversal enabled `git_ignore` / `git_global` / `git_exclude` / `parents` rules ([`tools/native_ripgrep/src/lib.rs:161`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L161)）
- only handle `is_file()` is true for ordinary files ([`tools/native_ripgrep/src/lib.rs:169`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L169)）
- The number of hits reached `max_results` Stop traversing immediately ([`tools/native_ripgrep/src/lib.rs:174`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L174)）
- For matcher `RegexMatcherBuilder` build, support `case_insensitive` switch([`tools/native_ripgrep/src/lib.rs:198`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L198)）
- Illegal regular return `invalid regex` Error([`tools/native_ripgrep/src/lib.rs:206`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L206)）
- `filePattern` is empty or `*` File types are not filtered when ([`tools/native_ripgrep/src/lib.rs:212`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L212)）
- Patterns without path separators are automatically appended `**/` prefix variant ([`tools/native_ripgrep/src/lib.rs:221`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L221)）
- Fixed exclusion `.backup`、`.operit`、`backup` Three directories (with nested variations) ([`tools/native_ripgrep/src/lib.rs:226`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L226)）
- `is_probably_binary` Check NUL in the first 8192 bytes to determine binary ([`tools/native_ripgrep/src/lib.rs:257`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L257)）
- Use each line `from_utf8_lossy` Decode and remove the carriage return at the end of the line ([`tools/native_ripgrep/src/lib.rs:283`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L283)）
- When a single line matching error occurs, it will be treated as a non-match ([`tools/native_ripgrep/src/lib.rs:287`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L287)）
- Context line number is used `BTreeSet` Remove duplicates and merge ([`tools/native_ripgrep/src/lib.rs:296`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L296)）
- Line content of single-match files is truncated to 300 characters ([`tools/native_ripgrep/src/lib.rs:318`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L318)）
- For multi-match files, only the first 5 matches are used for summary ([`tools/native_ripgrep/src/lib.rs:323`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L323)）
- The total match context length is truncated to 4000 characters ([`tools/native_ripgrep/src/lib.rs:334`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L334)）
- `clip_text` Truncate by number of characters and append ellipsis ([`tools/native_ripgrep/src/lib.rs:339`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L339)）
- The backslash function only handles backslashes and double quotes ([`tools/native_ripgrep/src/lib.rs:348`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L348)）
- Return field name `rename_all` convert to `camelCase`（[`tools/native_ripgrep/src/lib.rs:19`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L19)）
- The result block contains `filePath`、`firstMatchLine`、`lineContent`、`matchContext`、`matchCount` Five fields ([`tools/native_ripgrep/src/lib.rs:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/src/lib.rs#L26)）
- crate named `operit_ripgrep`（[`tools/native_ripgrep/Cargo.toml:2`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/Cargo.toml#L2)）
- The crate version is `0.1.0`（[`tools/native_ripgrep/Cargo.toml:3`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/Cargo.toml#L3)）
- `crate-type` for `cdylib` Dynamic library ([`tools/native_ripgrep/Cargo.toml:8`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/Cargo.toml#L8)）
- Depends on `jni`、`serde`、`ignore`、`grep-regex`（[`tools/native_ripgrep/Cargo.toml:14`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/Cargo.toml#L14)）
- Build script `liboperit_ripgrep.so` copy to `jniLibs` Directory ([`tools/native_ripgrep/build_native_ripgrep.ps1:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/tools/native_ripgrep/build_native_ripgrep.ps1#L69)）

## key symbols

| symbol | Description |
|---|---|
| `VectorIndexManager` | HNSW Index Manager: Initialize/Add/Delete/Check Top-K/Save/Load |
| `IndexItem` | Index entry packaging: id, vector, version, value (original object reference) |
| `HnswIndex` | Index implementation of hnswlib (external dependency 1.2.1) |
| `NativeRipgrep` | JNI bridge singleton, loading `liboperit_ripgrep.so` |
| `searchJson` | JNI search entry, returns JSON string |
| `SearchResponse` / `SearchBlock` | Rust side return structure (camelCase field) |
| `RipgrepBlock` | Result block after parsing on Kotlin side |
| `searchNativeRipgrepBlocks` | Kotlin side JNI call encapsulation (IO thread) |
| `grepCodeWithNativeRipgrep` | `grep_code` Tool search executive |

## Input → Process → Output call chain

### Link 1: Memory Semantic Retrieval

1. **input**: The embedding vector of user query, the dimension determines which index file to use.
2. **Process**: Open the corresponding `VectorIndexManager` → `findNearest(查询向量, 全部候选数)` Retrieve the entry → use the value (memory id) of the entry to check the database → recalculate the cosine similarity one by one.
3. **output**: A pairing list of memories and similarities for RAG retrieval and sorting.

### Link 2: Index rebuild

1. **input**: Memory addition, deletion and modification events, with affected vector dimensions.
2. **Process**: Delete the old index file → Create a new manager (capacity is based on the number of entries) → Add all again → Save the disk → Close.
3. **output**: New index file, loaded during next retrieval.

### Link 3: Code Search

1. **input**：`grep_code` Tool parameters: path, regular expression, file wildcard, case switch, number of context lines, maximum number of results.
2. **Process**: IO thread calls JNI → Rust traverses files, matches regular expressions, and clusters files into JSON → Kotlin parses them into a list of result blocks.
3. **output**: Tool results (match list, total hits, number of files searched).

## Source

- `app/src/main/java/com/ai/assistance/operit/util/vector/VectorIndexManager.kt`(Line 91): A thin wrapper of the HNSW index.
- `app/src/main/java/com/ai/assistance/operit/util/vector/IndexItem.kt`(Line 34): Index entry generic wrapper.
- `app/src/main/java/com/ai/assistance/operit/util/ripgrep/NativeRipgrep.kt`(Line 18): JNI bridge declaration.
- `tools/native_ripgrep/src/lib.rs`(Line 350): Rust implementation of ripgrep search and JNI entry.
- `tools/native_ripgrep/Cargo.toml`:crate definition (`operit_ripgrep` 0.1.0，`cdylib`）。
- `tools/native_ripgrep/build_native_ripgrep.ps1`: put `liboperit_ripgrep.so` copy to `app/src/main/jniLibs/<abi>/`。
- Caller (not seed, just for link evidence):`MemoryRepository.kt`(Creation/search of memory vector index),`StandardFileSystemTools.kt`（`grep_code` tool's search execution).
