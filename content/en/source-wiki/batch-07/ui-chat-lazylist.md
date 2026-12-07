# Chat list lazy loading layout (ui-chat-lazylist)

## Overview

This batch of code is Jetpack Compose Foundation **1.10.4** Here is a local copy of LazyColumn related source code: the package name is from `androidx.compose.foundation.lazy` Change to `com.ai.assistance.operit.ui.features.chat.components.lazy`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:17`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L17)), 50 Kotlin files totaling 10029 lines, all tiled in one directory, without upstream multi-level directory structure.

In human words: it's a list engine that "only renders the few messages that can be seen on the screen." There are often thousands of chat messages, and drawing them all at once will freeze. Therefore, this engine only composes items near the current viewport. Those that slide out of the screen are discarded, and those that slide in are reproduced.

entrance call `RecyclerLazyColumn`——It’s upstream `LazyColumn` Changed name ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:385`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L385)). Note that this batch of files is**A local copy prepared for subsequent magic modifications**, only the LazyColumn/LazyList link is retained, grid and staggeredgrid are not brought in, and there is no compilation verification.

This batch of lazy packages does not have zero calls:`ChatScrollExtensions.kt`（:5）、`ChatScrollNavigator.kt`（:69）、`ScrollToBottomButton.kt`(:26) The three chat component files directly imported this package. `LazyListState`(The latter two aliases are `ChatLazyListState`), the scroll expansion, scroll navigator and "back to bottom" button of the chat page all run on this engine.

The entire set of links is divided into four layers: RecyclerLazyColumn (external combination function) → LazyList (internal combination, assembly modifier chain) → measureLazyList (measurement function, calculate the position of each item) → LazyListState (scrolling state, holding scroll position, prefetch, animator).

## A quick look at AI

- **core symbols**: RecyclerLazyColumn (entry), LazyList (internal combination), LazyListState (scrolling state), measureLazyList (measurement), LazyListMeasureResult (measurement result), LazyListMeasuredItem (measured item), LazyLayout (SubcomposeLayout base), LazyLayoutItemAnimator (item animation), LazyLayoutPrefetchState (prefetch), DefaultLazyListPrefetchStrategy / CacheWindowLogic (prefetch strategy), LazyListScope (content DSL), LazyItemScope (intra-item DSL), StickyItemsPlacement (sticky header), LazyLayoutKeyIndexMap (key-index Mapping), LazySaveableStateHolder (visible item state saving).
- **main entrance**：`RecyclerLazyColumn`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:385`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L385)）。
- **internal modulation**：`LazyList`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L57)）。
- **Data flow in one sentence**: Gesture scroll → `onScroll` Progressive distance `scrollToBeConsumed`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:494`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L494)), and then the measured output results are written back to the state and trigger placement.

## core mechanism

### 1\. Entrance and content DSL: RecyclerLazyColumn / LazyListScope / LazyItemScope

`RecyclerLazyColumn` The parameters are consistent with the upstream LazyColumn:`modifier`、`state`(Default `rememberLazyListState()`）、`contentPadding`、`reverseLayout`、`verticalArrangement`(Forward top, reverse bottom),`horizontalAlignment`、`flingBehavior`、`userScrollEnabled`、`overscrollEffect`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:390`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L390)）。

There are two more `Deprecated`(HIDDEN level) historical reloading, only parameter forwarding ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:415`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L415)）。

Content DSL by `LazyListScope` interface definition ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L31)）。

`item` Add single entry ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:47`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L47)）。

`stickyHeader` Add a sticky header, internally calling another stickyHeader overload ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:116`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L116)）。

`items` Support List collection: key factory takes items\[index\] by index ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:173`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L173)）。

Note: The default implementation of item/items in this interface directly throws an error ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:52`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L52)) - The real implementation is given by the interval content class based on the interval list.

Three size modifiers are provided for scope within an entry:`fillParentMaxSize` / fillParentMaxWidth / fillParentMaxHeight, fraction value is limited to 0\~1 ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScope.kt:44`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScope.kt#L44)）。

`animateItem` The three animation specs (appearance/displacement/disappearance) default to spring whose stiffness is StiffnessMediumLow ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScope.kt:91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScope.kt#L91)）。

DSL scope isolation relies on DslMarker annotations `LazyScopeMarker`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyScopeMarker.kt:20`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyScopeMarker.kt#L20)）。

### 2\. Internal combination: LazyList (assembly of modifier chain)

LazyList is a real internal combination function (internal). The first half of the modifier chain is:`remeasurementModifier`(synchronous remeasure),`awaitLayoutModifier`(Waiting for first layout),`lazyLayoutSemantics`(Accessible)([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:133`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L133)）。

The second half of the chain is:`beyondBoundsModifier`(outside layout for focus search),`itemAnimator` modifier (the drawing of disappearing entries),`scrollableArea`(Gesture scroll)([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:142`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L142)）。

beyond-bounds modifier only applies to `userScrollEnabled` Mount when true ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:115`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L115)）。

The measurement strategy consists of `rememberLazyListMeasurePolicy` Remember ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L156)）。

The strategy is first analyzed based on the combination of vertical/horizontal and whether it is reversed. `beforeContentPadding`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:232`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L232)）。

call again `measureLazyList`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:353`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L353)）。

Finally, the results are `applyMeasureResult` Write back to state([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:386`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L386)）。

### 3\. Measure: measureLazyList (anchor + two-way fill)

`measureLazyList` is a pure measurement function ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L51)）。

When the data set is empty, the result of zero size is returned directly (the comment states that report zero size when the data set is empty) ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:82`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L82)）。

If it is not empty, use the first visible item as the anchor point, and first apply the scroll to be consumed to the anchor point offset; if `currentFirstItemScrollOffset` is negative, measure entries one by one forward until the offset reaches zero ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:174`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L174)）。

reuse `getAndMeasure` Measure items backward one by one until the viewport is filled and at least one item remains ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:218`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L218)）。

If there are not enough items to fill the viewport, use `toScrollBack` Rollback completion ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:245`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L245)）。

Additional combinations of beyondBoundsItemCount items and pinned items before and after the viewport ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:461`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L461)）。

`calculateItemsOffsets` Calculate the main axis offset of each item: Arrangement arrangement is used when there is excess space, otherwise the order is accumulated ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:528`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L528)）。

Item measurement goes through getAndMeasure of measured-item provider, sub-constraint `childConstraints` Release on the spindle as `Constraints.Infinity`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItemProvider.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItemProvider.kt#L33)）。

Each tested item can contain multiple placeables (when multiple layout nodes are emitted in the item lambda),`size` is the sum of the dimensions of each placeable spindle ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt:87`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt#L87)）。

`size` Plus the entry spacing we get `mainAxisSizeWithSpacings`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt:102`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt#L102)）。

### 4\. Scroll: LazyListState.onScroll and remeasure-free shortcut path

scrolling `onScroll` Progressive gesture distance `scrollToBeConsumed`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:494`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L494)）。

When the accumulation exceeds 0.5px, try first `copyWithScrollDeltaWithoutRemeasure`——Add delta directly to the measured items, only re-placement without re-measurement ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasureResult.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasureResult.kt#L89)）。

Triggered only when there is no way to go `remeasurement` of `forceRemeasure`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:544`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L544)）。

The decimal part rolling is retained in `scrollToBeConsumed` Until next time, avoid jitter ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:549`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L549)）。

There are three levels of programmatic scrolling: scrollToItem (suspend, snap directly), requestScrollToItem (request positioning when next remeasure), animateScrollToItem (smooth scrolling) ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:389`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L389)）。

`animateScrollToItem` Use the "teleport" strategy: jump NumberOfItemsToTeleport (= 100) entries each time when traveling over long distances to avoid combining intermediate entries one by one ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:583`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L583)）。

After finding the target, do an exact seek and snap to eliminate rounding errors ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollScope.kt:110`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollScope.kt#L110)）。

Distance threshold:`TargetDistance` = 2500.dp、`BoundDistance` = 1500.dp、`MinimumDistance` = 50.dp（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollScope.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollScope.kt#L35)）。

The scroll position is held by the scroll position class:`index` + `scrollOffset` + `lastKnownFirstItemKey`（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollPosition.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollPosition.kt#L36)）。

When the data set is added or deleted before the first visible item, the first visible item is "pinned" in place by key (updateScrollPositionIfTheFirstItemWasMoved).

Key-index mapping uses NearestRangeKeyIndexMap: only maintains the mapping within the sliding window near the first visible item, window 30, additional 100 items, linear fallback outside the range ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollPosition.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollPosition.kt#L119)）。

### 5\. Prefetch: LazyLayoutPrefetchState and two strategies

Prefetch master control exposed to the outside world `schedulePrecomposition`(Pre-mixed only)([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt:120`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt#L120)）。

and `schedulePrecompositionAndPremeasure`(Pre-combination + Pre-measurement) ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt:159`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt#L159)), returns PrefetchHandle (can cancel / markAsUrgent).

The actual execution of the request is driven by the PrefetchScheduler when the frame is idle; the Android implementation uses `Choreographer.getInstance()` driver frame callback([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/PrefetchScheduler.android.kt:109`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/PrefetchScheduler.android.kt#L109)）。

Note that the PrefetchScheduler interface itself has been opened `Deprecated` Note, the note explains that custom scheduler is no longer supported ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/PrefetchScheduler.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/PrefetchScheduler.kt#L33)）。

execution unit `HandleAndRequestImpl` Advancing requests in stages ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt:522`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt#L522)）。

At each step, first look at the weighted average time consumption by contentType in PrefetchMetrics. If the time is not enough, wait for the next frame; urgent request is in `shouldExecute` Here required is set to 0, ignoring the average time consuming ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt:572`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt#L572)）。

Nested prefetching `traverseDescendants` Traverse the pre-combined slots to find the prefetchState of LazyLayout, and execute it recursively ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt:826`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt#L826)）。

The default strategy is `onScroll` Prefetch the next item in the scroll direction when scrolling,`indexToPrefetch` Record the index to be prefetched ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListPrefetchStrategy.kt:160`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListPrefetchStrategy.kt#L160)）。

Cancel old requests when changing direction; nestedPrefetchItemCount defaults to 2 ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListPrefetchStrategy.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListPrefetchStrategy.kt#L137)）。

The cache window strategy is based on `LazyLayoutCacheWindow` ahead/behind window, the logic is in `CacheWindowLogic`: Forward is the "prefetch window" scheduling item by item, backward is the "retention window" only reuses the cached size, and does not schedule new prefetching ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/CacheWindowLogic.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/CacheWindowLogic.kt#L28)）。

There are two expressions of window size: Dp absolute value and viewport proportion ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutCacheWindow.kt:69`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutCacheWindow.kt#L69)）。

### 6\. Item animation: LazyLayoutItemAnimator

`LazyLayoutItemAnimator.onMeasured` Called after each measurement, the responsibility is to detect position changes and start the animation ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt#L70)）。

Three types of animation: new items appear (animateAppearance, alpha 0→1), removed items disappear (animateDisappearance, alpha→0, drawn on a separate DisplayingDisappearingItemsNode layer), and position-changing displacement animations (`animatePlacementDelta`, the target is always the incremental animation of IntOffset.Zero) ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimation.kt:119`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimation.kt#L119)）。

Key detail: scrolling itself does not trigger displacement animation - onMeasured adds consumedScroll as delta directly to `rawOffset` Deducted from above ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt:162`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt#L162)); only position changes that are not caused by scrolling are animated.

Only records are recorded in the lookahead pass `lookaheadOffset` As an animation target, the real animation is executed in approach pass ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt:201`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt#L201)）。

The interrupted duration animation switches to `InterruptionSpec`(spring of StiffnessMediumLow)([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimation.kt:276`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimation.kt#L276)）。

snapToItem This kind of jump scroll will call `itemAnimator` of `reset`, to avoid displacement being mistaken for animation ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:435`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L435)）。

### 7\. Sticky headers and accessibility

Sticky header consists of `StickToTopPlacement` Implementation: Take "the last header less than or equal to the first visible item" as the adsorption item ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt#L74)）。

Snap item offset clamped at `-beforeContentPadding`, and is pushed up by the next header near the top ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt:98`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt#L98)）。

Snap item tag `nonScrollableItem` = true, rolling delta has no effect on it ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt:172`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt#L172)）。

Accessibility semantics provide collectionInfo, ScrollAxisRange, scrollToIndex, etc. ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutSemantics.kt:190`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutSemantics.kt#L190)）。

Since the lazy list does not know the true size of the items outside the viewport, the scroll offset can only be estimated: estimatedLazyScrollOffset = firstVisibleItemScrollOffset + firstVisibleItemIndex \* 500 ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutSemantics.kt:252`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutSemantics.kt#L252)), the constant 500 is an empirical compromise (note explains the bounds on 24-bit float precision with 16000 entries).

### 8\. State preservation, reuse and miscellaneous matters

`LazySaveableStateHolder` Only save the savable state of currently visible entries to avoid TransactionTooLargeException([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazySaveableStateHolder.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazySaveableStateHolder.kt#L35)）。

`LazyListState` The Saver uses listSaver to save only the first visible index and offset ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:706`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L706)）。

The reuse strategy is based on contentType, and a maximum of 7 slots of the same type are reserved (5 RecyclerView scraps + 2 caches, aligned with DEFAULT\_MAX\_SCRAP / DEFAULT\_CACHE\_SIZE of RecyclerView) ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayout.kt:152`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayout.kt#L152)）。

Ground floor `LazyLayout` Based on `SubcomposeLayout`, both measurement and placement go through the same set of subcompose slots ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayout.kt:135`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayout.kt#L135)）。

`AwaitFirstLayoutModifier` use `CompletableDeferred` Let scroll and other calls wait for the first layout to complete ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/AwaitFirstLayoutModifier.kt:34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/AwaitFirstLayoutModifier.kt#L34)）。

`ObservableScopeInvalidator` Is a MutableState wrapper around neverEqualPolicy for manually triggering remeasurement/replacement ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/ObservableScopeInvalidator.kt:29`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/ObservableScopeInvalidator.kt#L29)）。

The rolling difference tracker processes the rolling difference between the lookahead and approach passes. Differences less than 1.dp are ignored directly (threshold `DeltaThresholdForScrollAnimation`）（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollDeltaBetweenPasses.kt:61`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollDeltaBetweenPasses.kt#L61)）。

beyond-bounds layout can lay out at most "number of viewport entries × 2" (`BeyondBoundsViewportFactor` = 2）（[`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutBeyondBoundsModifierLocal.kt:252`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutBeyondBoundsModifierLocal.kt#L252)）。

## key symbols

| symbol | Role (Human) |
|---|---|
| `RecyclerLazyColumn` | External entrance, formerly known as LazyColumn ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:385`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L385)） |
| `LazyRow` | Landscape version, same file ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:325`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L325)） |
| `LazyList` | Internal composition functions that assemble modifier chains with measurement strategies ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt:57`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt#L57)） |
| `LazyListState` | Scroll state holders: position, gesture, prefetch, animator ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L154)） |
| `measureLazyList` | Pure measurement function, anchor points are filled bidirectionally ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L51)） |
| `LazyListMeasureResult` | Measurement results, including remeasure-free shortcut path ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasureResult.kt:89`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasureResult.kt#L89)） |
| `LazyListMeasuredItem` | Tested items can contain multiple placeables ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt:36`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt#L36)） |
| `LazyLayout` | SubcomposeLayout base([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayout.kt:64`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayout.kt#L64)） |
| `LazyLayoutItemAnimator` | Item appearance/disappearance/displacement animation arrangement ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt:46`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt#L46)） |
| `LazyLayoutPrefetchState` | Prefetch Master Control ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt:50`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt#L50)） |
| `DefaultLazyListPrefetchStrategy` | The default prefetching strategy is to prefetch the next item in the scroll direction ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListPrefetchStrategy.kt:137`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListPrefetchStrategy.kt#L137)） |
| `CacheWindowLogic` | Cache window policy logic ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/CacheWindowLogic.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/CacheWindowLogic.kt#L28)） |
| `LazyListScope` | Content DSL: item/items/stickyHeader ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt:31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt#L31)） |
| `LazyItemScope` | In-item DSL: fillParentMax\* and animateItem([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScope.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScope.kt#L28)） |
| `StickyItemsPlacement` | Sticky header placement strategy ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt:26`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt#L26)） |
| `LazyLayoutKeyIndexMap` | key→index mapping interface ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutKeyIndexMap.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutKeyIndexMap.kt#L28)） |
| `LazySaveableStateHolder` | Save only visible item status ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazySaveableStateHolder.kt:35`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazySaveableStateHolder.kt#L35)） |
| `LazyListScrollPosition` | scroll position triplet holder([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollPosition.kt:32`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollPosition.kt#L32)） |
| `LazyListIntervalContent` | Interval content implementation, including headerIndexes ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListIntervalContent.kt:28`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListIntervalContent.kt#L28)） |
| `LazyLayoutItemContentFactory` | Content Cache Factory ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemContentFactory.kt:33`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemContentFactory.kt#L33)） |
| `LazyLayoutBeyondBoundsInfo` | Registration of out-of-bounds layout area ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutBeyondBoundsInfo.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutBeyondBoundsInfo.kt#L30)） |
| `LazyListLayoutInfo` | External layout information interface ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListLayoutInfo.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListLayoutInfo.kt#L30)） |
| `IntervalList` | Interval list, binary search positioning entry ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/IntervalList.kt:30`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/IntervalList.kt#L30)） |

## Input → Process → Output call chain

1. **input**: Accumulated distance when user gesture enters scrolling state; or programmatically calls three-speed scrolling ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:389`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L389)）。
2. **Process**: Measurement strategy closure analysis padding and constraints → `measureLazyList` Combine the measurement items in two directions with the anchor point as the center → calculate the offset position ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt:51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt#L51)）。

`onMeasured` Detection of displacement start animation ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt:70`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt#L70)）。

Sticky header placement by `StickToTopPlacement` done ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt:74`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt#L74)), and finally produce the measurement results.
3. **output**：`applyMeasureResult` Write back layout information, scroll position and scrollable status, and notify the prefetch strategy ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt:588`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt#L588)）。

Prefetch bypass: Prefetch policy scheduling → Prefetch master control is performed by the scheduler during frame idle time. Combination and measurement ([`app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt:522`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt#L522)）。

## Source

- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/AwaitFirstLayoutModifier.kt`(Line 87)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/CacheWindowLogic.kt`(line 566)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/IntervalList.kt`(line 203)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScope.kt`(line 99)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyItemScopeImpl.kt`(Line 162)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayout.kt`(Line 173)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutBeyondBoundsInfo.kt`(line 109)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutBeyondBoundsModifierLocal.kt`(Line 252)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutBeyondBoundsState.kt`(line 62)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutCacheWindow.kt`(line 118)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutIntervalContent.kt`(line 71)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimation.kt`(Line 280)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemAnimator.kt`(line 579)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemContentFactory.kt`(Line 129)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutItemProvider.kt`(line 120)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutKeyIndexMap.kt`(Line 95)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutMeasurePolicy.kt`(line 35)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutMeasureScope.kt`(line 132)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutMeasuredItem.kt`(line 91)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutNearestRangeState.kt`(line 65)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPinnableItem.kt`(line 160)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPlatform.android.kt`(line 45)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutPrefetchState.kt`(line 972)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollDeltaBetweenPasses.kt`(Line 94)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutScrollScope.kt`(line 296)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutSemanticState.kt`(line 72)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutSemantics.kt`(line 268)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyLayoutStickyItems.kt`(line 217)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyList.kt`(line 421)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListBeyondBoundsModifier.kt`(line 59)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListCacheWindowStrategy.kt`(Line 149)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListIntervalContent.kt`(line 79)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListItemInfo.kt`(line 47)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListItemProvider.kt`(line 107)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListLayoutInfo.kt`(line 112)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasure.kt`(line 614)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasureResult.kt`(Line 179)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItem.kt`(line 267)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListMeasuredItemProvider.kt`(line 78)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListPrefetchStrategy.kt`(line 277)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollPosition.kt`(line 122)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListScrollScope.kt`(line 66)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListSemantics.kt`(line 31)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyListState.kt`(Line 782)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazySaveableStateHolder.kt`(line 96)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/LazyScopeMarker.kt`(line 20)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/ObservableScopeInvalidator.kt`(line 39)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/PrefetchScheduler.android.kt`(line 301)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/PrefetchScheduler.kt`(line 112)
- `app/src/main/java/com/ai/assistance/operit/ui/features/chat/components/lazy/RecyclerLazyColumn.kt`(line 519)

Upstream source: The foundation/lazy related source code of Jetpack Compose Foundation 1.10.4, which has not been compiled and verified after localization and name change.

- Machine-readable facts:`ui-chat-lazylist.facts.json`(131 items, quoted and verified one by one)
- Code walkthrough:`ui-chat-lazylist.quality.json`(7 items: Warning 2 / Recommendation 5)
