# Reactive stream framework (util-stream-core)

## Overview

`util/stream` It is a set of reactive flow frameworks developed by Operit. The API style is aligned with Kotlin's Flow / SharedFlow / StateFlow, but four own designs are added on top of it: cold flow locking and buffering, hot flow multicast, revisable text flow, and KMP graph-based streaming character matching.

It mainly serves the streaming text rendering of chat scenes: the tokens of the large model flow in, are first transformed by operators, then divided into plug-in groups, revised event-driven archive points and rollbacks, and finally handed over to the Markdown component in the form of a character stream for verbatim rendering. The framework itself does not depend on Android, only kotlinx.coroutines.

## A quick look at AI

**Core symbol list**：`Stream<T>`、`StreamCollector<T>`、`AbstractStream<T>`、`FlowAsStream`、`StreamAsFlow`、`SharedStream<T>`、`MutableSharedStream<T>`、`StateStream<T>`、`MutableStateStream<T>`、`MutableSharedStreamImpl`、`MutableStateStreamImpl`、`StreamStart`、`stream()`、`streamOf()`、`emptyStream()`、`intervalStream()`、`rangeStream()`、`streamError()`、`String.stream()`;Operator:`map`、`filter`、`take`、`drop`、`flatMap`、`onEach`、`timeout`、`merge`、`combine`、`concatWith`、`catch`、`finally`、`throttleFirst`、`distinctUntilChanged`、`chunked`、`splitBy`、`delay`、`debounce`、`sample`、`throttleLast`、`fixedRate`、`timeoutTrigger`;Group:`StreamGroup`、`StreamProcessor`、`CompositeStreamProcessor`、`StreamGroupBuilder`、`StreamInterceptor`;Revision:`RevisableTextStream`、`RevisableSharedTextStream`、`RevisableCharStream`、`TextStreamEvent`、`TextStreamEventType`、`TextStreamEventCarrier`、`TextStreamRevisionTracker`；KMP：`StreamKmpGraph`、`StreamKmpGraphBuilder`、`KmpPattern`、`KmpCondition`、`KmpNode`、`StreamKmpMatchResult`。

**main entrance**：`stream { }` builder (cold flow),`Stream.share()` / `Stream.state()`(convert heat flow),`Stream<Char>.splitBy(plugins)`(Plug-in grouping),`StreamKmpGraph.processChar(c)`(match character by character).

**Data flow in one sentence**: The upstream uses the builder to generate cold flow → transformed by the operator → `share`/`state` Transfer hot stream multicast → text flow through `splitBy` Grouped by plugin, revision event driven savepoint/rollback → character stream delivery rendering.

## core mechanism

### 1\. Cold flow: Stream and lock buffer

`Stream<T>` Is the cold flow interface: every time `collect` Just started generating data.`AbstractStream` A locking mechanism is provided for all cold flows:`lock()` Pause sending to the downstream but continue to receive, the received data `ConcurrentLinkedQueue` buffer;`unlock()` Atomizes the lock and reissues the buffer one by one;`clearBuffer()` Discard buffer.`tryBuffer()` is an internal hook that the builder uses every time `emit` Before asking it "whether it is locked", if so, it will be buffered.

`FlowAsStream` / `StreamAsFlow` It is a bidirectional adapter that allows self-developed Stream and Kotlin Flow to convert each other.`FlowAsStream` at the end of collection `finally` mark is closed. If it is still locked when closed, it will try to unlock and empty it to avoid buffered data loss.

### 2\. Hot stream: SharedStream/StateStream

`MutableSharedStreamImpl` It is self-developed SharedFlow: each subscriber is assigned an unbounded `Channel`，`emit` when wrapping the value into `SharedEvent.Value` Sent to all channels;`close(cause)` send `SharedEvent.Completion` and close the channel. The replay buffer is `ArrayDeque`, press `replay` The cap discards old values from the head.`collect` First replay the snapshot and then register subscribers. At the end of `finally` Log out.

`MutableStateStreamImpl` Direct packaging `MutableStateFlow`，`completionCause` Always null,`resetReplayCache` Implemented as empty (StateFlow always holds the current value).

`Stream.share(scope, replay, started, onComplete, propagateCompletionCause)` Turn cold flow into hot flow: EAGERLY mode immediately starts upstream collection in the scope; LAZILY mode monitors the subscription count, starts when someone subscribes, and cancels when no one subscribes.`Stream.state(scope, initialValue, started)` In the same way, it is converted into a state flow. Note `propagateCompletionCause` Parameters: The chat scene requires that the main subscriber can read it `completionCause`, and spectator subscribers should not be interrupted by coroutine exceptions that fail for the same provider.

### 3\. Revisionable text flow: event channel + revision tracker

LLM output often requires "undo overwriting". The frame is solved with a two-piece set:

- **event channel**：`TextStreamEventCarrier` Attach a `SharedStream<TextStreamEvent>`, there are only two types of events:`SAVEPOINT`(hit save point) and `ROLLBACK`(rollback).`withEventChannel` The series of functions is idempotent. Repeatedly appending the same channel directly returns itself.`shareRevisable()` While sharing the text stream, place the event channel as `replay=Int.MAX_VALUE` Sharing ensures that subscribers who join later can also receive historical revision events.
- **Revision tracker**：`TextStreamRevisionTracker` maintenance `SmartString` Content buffering and `savepoint id → 字符长度` mapping.`savepoint(id)` Only the length is remembered (the comment states: rollback only discards the suffix, so a character index is the complete revision status, and there is no need to save a full snapshot);`rollback(id)` Truncate content to save length and delete subsequent save points;`replace(content)` Replace the entire content.

`StreamRollbackPrefix`(internal) Mark the prefix of "rendered before rollback" in the rollback replacement stream for downstream differential processing.

### 4\. KMP graph matching: StreamKmpGraph

`StreamKmpGraph` is a graph-based KMP state machine for streaming character matching.`KmpNode` to `KmpCondition` For side conditions (character equality, range, character set, negation, or, AND, custom predicate, support `+`/`*`/`not()` combination).`KmpPattern` is the DSL builder:`char`、`digit`、`letter`、`greedyStar`、`repeat`、`group(id)` Define capturing groups etc.

`processChar(c)` Advance character by character: If there is a transition, move forward; otherwise, proceed along `failureNode` Chain jumps back and adjusts match length. It will be done once after reaching the final state node.**Regular second confirmation**: The equivalent regular expression converted by pattern is on the full character buffer `find`, press `groupIds` Extract capturing groups sequentially and return `StreamKmpMatchResult.Match(groups, isFullMatch)`. Pay attention to two implementation trade-offs: failover is a simplified version (all failure chains of non-starting nodes point to the starting node);`characterStreamBuffer` Only increase but not decrease (except `reset()`), the memory continues to grow in long flow scenarios.

### 5\. Plug-in grouping: splitBy

`Stream<Char>.splitBy(plugins)` Cut the character stream into multiple pieces according to the plug-in matching status `StreamGroup`: Each plugin is maintained `TRYING` / `PROCESSING` / `WAITFOR` State machine. In the evaluation state, characters are eased in first. `evaluationBuffer`, once a plug-in enters `PROCESSING`, buffer playback to this plug-in, and other plug-ins reset; no plug-in is in `TRYING` The characters fall into `tag` The default text group that is null.`WAITFOR` The status will wait for one more character before deciding whether to leave or leave. When exiting, the character will be returned to `pendingChars` Reassess.`Stream<String>.splitBy` Use first `flatMap` Split the string into characters, and then reuse the character version to implement it.

### 6\. Stream grouping and interception: StreamGroup / StreamInterceptor

`StreamGroup<TAG>` Bind "tag + text stream + optional processor + subgroup" together to support nested and recursive processing.`StreamGroupBuilder` Build with DSL.`StreamInterceptor` Wrap the upstream stream, applying replaceable to each value `onEach` A new downstream flow is formed after the transformation.

## key symbols

| symbol | function |
|---|---|
| `Stream<T>` | cold flow interface,`collect` Data is generated only when |
| `AbstractStream<T>` | Cold flow base class, providing locking/buffering/closing |
| `StreamCollector<T>` | collector interface,`suspend fun emit(value: T)` |
| `SharedStream<T>` / `MutableSharedStream<T>` | Thermal flow interface,`subscriptionCount` / `replayCache` / `completionCause` |
| `StateStream<T>` / `MutableStateStream<T>` | State flow interface, exposing the current `value` |
| `StreamStart` | `EAGERLY` Start now / `LAZILY` Start when there are subscribers |
| `TextStreamEvent` / `TextStreamEventType` | revision event,`SAVEPOINT` / `ROLLBACK` |
| `TextStreamEventCarrier` | Carrying event channels `eventChannel` flow |
| `TextStreamRevisionTracker` | Content tracker for save points/rollbacks |
| `StreamKmpGraph` | Graph-based KMP streaming matcher |
| `KmpPattern` | Match pattern DSL builder |
| `KmpCondition` | Character matching conditions, can be combined |
| `StreamKmpMatchResult` | Matching results:`NoMatch` / `InProgress` / `Match` |
| `StreamGroup<TAG>` | Grouping of labels + text streams + processors |
| `StreamInterceptor<T, R>` | Stream interceptor that replaces transform functions |

## Input → Process → Output call chain

1. **input**:Data source `stream { emit(...) }` builder,`streamOf` / `Collection.asStream` / `String.stream()` or `Flow.asStream()` produce `Stream<T>` Cold flow.
2. **Process**:operator chain(`map` / `filter` / `debounce` / `sample` etc.) transformation;`share(scope)` / `state(scope)` Multicast hot streams to multiple subscribers; text scenarios `splitBy(plugins)` Divided by plug-in `StreamGroup` Stream; revised scene sent via event channel `SAVEPOINT` / `ROLLBACK`，`TextStreamRevisionTracker` Performing archives and rollbacks; pattern matching scenarios `StreamKmpGraph.processChar(c)` Advance character by character and return `Match` results.
3. **output**：`collect(collector)` / `collect { }` / `launchIn(scope)` Consumption; hot stream subscribers receive the replay snapshot first and then the real-time value; the character stream is finally delivered to the Markdown rendering component for verbatim display.

## Source

- `app/src/main/java/com/ai/assistance/operit/util/stream/Stream.kt`(Line 252): Stream interface, AbstractStream lock buffer, Flow two-way adaptation, StreamLogger
- `app/src/main/java/com/ai/assistance/operit/util/stream/HotStream.kt`(Line 450): SharedStream/StateStream, share/state, StreamStart
- `app/src/main/java/com/ai/assistance/operit/util/stream/StreamBuilders.kt`(Line 188): stream builder and common constructors
- `app/src/main/java/com/ai/assistance/operit/util/stream/StreamOperators.kt`(\~640 lines): 23 operators, splitBy plugin grouping
- `app/src/main/java/com/ai/assistance/operit/util/stream/StreamGroup.kt`(Line 221): StreamGroup, StreamProcessor, StreamInterceptor
- `app/src/main/java/com/ai/assistance/operit/util/stream/RevisableTextStream.kt`(Line 177): Revision event channel, shareRevisable
- `app/src/main/java/com/ai/assistance/operit/util/stream/TextStreamRevisionTracker.kt`(line 30): savepoint/rollback tracker
- `app/src/main/java/com/ai/assistance/operit/util/stream/StreamKmpGraph.kt`(about 720 lines): KMP graph, KmpPattern DSL, conditional system
- `app/src/main/java/com/ai/assistance/operit/util/stream/StreamKmpMatchResult.kt`(Line 18): Match result seal class
- `app/src/main/java/com/ai/assistance/operit/util/stream/StringExtensions.kt`(Line 11): String.stream()
