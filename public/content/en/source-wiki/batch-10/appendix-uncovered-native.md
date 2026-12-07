# appendix-uncovered-native (uncovered kt sweep·native binding/template/example)

> Seed:`llm/mnn`（10）+ `llm/llama`（3）+ `avator/dragonbones`（2）+ `avator/fbx`（3）+ `avator/mmd`（4）+ `quickjs` Compat（3）+ `showerclient`（6）+ `app/src/main/assets/templates`（7）+ `tools/shower`(6) + third-party vendor (7)@ `dbf71916`

## Overview

This page is the end of Day 7 coverage: all 51 Kotlin files referenced by zero facts have been read and included. Divided into three parts: ① Client-side/JNI binding (llm/mnn, llm/llama, avator/dragonbones, avator/fbx, avator/mmd, quickjs compatibility layer) - these are native binding layers that have not been maintained for a long time. The user decided not to have a separate page earlier, and they are only included here for coverage and completeness; ② Screen casting client `showerclient` Module (6 files); ③ Template project and third-party vendor source code (20 files). Template/sample class files are skeleton or placeholder code, do not contain Operit's own business logic, and are labeled truthfully.

## A quick look at AI

Core symbol list:
- `MNNForwardType — MNN 推理硬件后端枚举（CPU/OpenCL/Auto/OpenGL/Vulkan，带 Int 取值）`
- `MNNLibraryLoader — 双重检查单例，只加载 MNN/MNNWrapper 两个 so 一次`
- `MNNImageProcess — 图像预处理工具（Config 归一化配置 + convertBuffer/convertBitmap 转 tensor）`
- `MNNLlmContextInfo — 最近一次 LLM 推理的快照（token 数/各阶段耗时/生成文本），fromJson 容错解析`
- `MNNLlmNative — MNN LLM 引擎的 JNI 声明集（external 方法 + GenerationCallback 流式回调）`
- `MNNLlmSession — MNN LLM 高级会话封装（三步创建/流式生成/withActiveCall 并发保护/带在途等待的 release）`
- `MNNModule — 动态形状模型的 MNN Module 封装（Config/Variable/forward 前向推理）`
- `MNNModuleNative — MNN Module 的 JNI 声明（创建/前向/变量读写）`
- `MNNNetInstance — MNN 通用网络实例封装（createFromFile/FromBuffer + Session/Tensor）`
- `MNNNetNative — MNN 通用推理的 JNI 声明（Net/Session/Tensor/图像转换）`
- `LlamaLibraryLoader — 双重检查单例加载 LlamaWrapper so（无异常捕获）`
- `LlamaNative — llama.cpp 的 JNI 声明（探活/采样参数/流式生成/工具调用语法）`
- `LlamaSession — llama.cpp 会话封装（Config 默认纯 CPU 2048 上下文，release 不等待在途调用）`
- `DragonBonesController — Compose 侧骨骼动画控制器（命令队列 + fetchAnimationNames）`
- `DragonBonesView — DragonBones 的 GLSurfaceView（单实例约束/GL 线程 JNI 调度/点击 slot 检测）`
- `FbxGlSurfaceView — FBX 模型预览的 GLSurfaceView（每帧向 native 索要动画帧顶点）`
- `FbxInspector — FBX 模型元信息检查器（动画名/时长/缺失外部文件）`
- `FbxLibraryLoader — 双重检查单例加载 FbxWrapper so`
- `MmdGlSurfaceView — MMD 模型的 GLSurfaceView（ES 3.0/native 渲染器句柄/120Hz 请求）`
- `MmdInspector — MMD/VMD 元信息检查器（PMD/PMX 格式识别 + 摘要计数）`
- `MmdLibraryLoader — 双重检查单例加载 MmdWrapper so`
- `MmdNative — MMD 的 JNI 声明（探活/模型动作摘要/native 渲染器句柄管理）`
- `QuickJsNativeCompatScriptBuilder — 生成 JS 兼容层脚本（globalThis 别名/NativeInterface Proxy/console 与定时器补齐）`
- `QuickJsNativeHostDispatcher — JS→宿主调用分流器（console 丢弃/定时器本地调度/其余转发）`
- `QuickJsNativeRuntime — QuickJS native 运行时封装（quickjsjni 句柄/兼容层装入/内存统计/只销毁一次）`
- `ShowerController — 投屏会话入口：维护 Binder 连接，为虚拟屏发建屏/输入注入/截屏命令并分发视频帧`
- `ShowerServerManager — 服务端进程生命周期：五步拉起 shower-server.jar（pkill→清场→拷 jar→app_process 启动→等 Binder）`
- `ShowerBinderRegistry — IShowerService 全局注册表：存活检查与广播交接点`
- `ShowerVideoRenderer — H.264 硬解码器：AVCC→AnnexB 转换、等 SPS/PPS 后初始化 MediaCodec 渲染到 Surface`
- `ShowerSurfaceView — 绑定 ShowerController 的 SurfaceView：等尺寸就绪后把视频帧路由给解码器`
- `ShowerEnvironment — 全局宿主注入点：ShellRunner / ShowerLogSink / emitToSystemLog`
- `MainActivity（templates/android）— 工程模板骨架：Compose Hello World（Greeting/MyApplicationTheme/Scaffold）`
- `ExampleInstrumentedTest（templates/android）— 模板骨架：断言包名 com.java.myapplication 的插桩测试占位`
- `Color.kt（templates/android）— 模板骨架：Purple80/40 等两套 Material3 配色定义`
- `MyApplicationTheme（templates/android Theme.kt）— 模板骨架：默认开 dynamicColor 的 Material3 主题函数`
- `Typography（templates/android Type.kt）— 模板骨架：只覆写 bodyLarge 的排版定义`
- `ExampleUnitTest（templates/android）— 模板骨架：2+2=4 占位本地单测`
- `MainActivity（templates/flutter）— 模板骨架：FlutterActivity 子类，Flutter 工程的 Android 壳入口`
- `checkPrecondition — compose 内部前置条件 vendor 拷贝：失败抛 IllegalStateException`
- `FeatureConfig — sherpa mnn 特征配置：默认 16kHz 采样 / 80 维特征`
- `OnlineRecognizer — sherpa mnn 流式语音识别 JNI 封装：createStream/decode/getResult 全走 sherpa-mnn-jni`
- `OnlineStream — sherpa mnn 识别流：acceptWaveform 喂音频，release()/use{} 释放 native 指针`
- `Vad — sherpa mnn Silero 语音端点检测封装：默认阈值 0.5 / 窗口 512，模型 silero_vad.onnx`
- `SherpaNcnn — sherpa ncnn 后端流式识别 JNI 封装：encoder/decoder/joiner param+bin 六文件配置，useGPU 默认开`
- `Uuid — java.util.UUID 薄包装：ExperimentalUuidApi 实验性 API（包名与文件路径不一致）`
- `MainActivity（tools/shower）— 示例工程壳：onCreate 调 Main.start(this) 拉起投屏服务端`
- `ExampleInstrumentedTest（tools/shower）— 示例代码：断言包名 com.ai.assistance.shower 的插桩测试占位`
- `ShowerTheme（tools/shower Theme.kt）— 示例代码：与模板同构的 Material3 主题函数`
- `Color.kt（tools/shower）— 示例代码：与模板同构的两套配色定义`
- `Type.kt（tools/shower）— 示例代码：与模板同构的排版定义`
- `ExampleUnitTest（tools/shower）— 示例代码：2+2=4 占位本地单测`

Main entrance:
- Cast screen:`ShowerController`(session)/`ShowerServerManager.ensureServerStarted`(Pull up the server)
- End-to-end reasoning:`MNNLlmSession.create()` / `LlamaSession.create()`(Build a session in three steps)
- Voice: sherpa `OnlineRecognizer.createStream()` → `decode()` → `getResult()`
- JS runtime:`QuickJsNativeRuntime.create(hostBridge)` → `installCompatLayerOrThrow()`

Data flow in one sentence:
- Screen casting: Host injection `ShellRunner` → `app_process` Pull up the server → Binder broadcast handover → `ShowerController` Send command to receive H.264 frame → `ShowerVideoRenderer` decoded to `ShowerSurfaceView`。
- End-side JNI:`LibraryLoader.loadLibraries()` → `*Native` object init → `nativeCreate*` get pointer → inference/generate → `release()` Release pointers (zeroed for in-flight calls such as MNN, etc., LLaMA etc.).
- JS compatibility layer: load compat script → JS call manager `Proxy` turn `nativeBridge.__call` → `QuickJsNativeHostDispatcher` Offloading (console discard/timer local/rest to host).

## core mechanism

### Client/JNI binding

> Note: This section contains the JNI/native binding layer in Operit that has not been maintained for a long time. The user has decided not to set up separate wiki pages for these engines (MNN / llama.cpp / DragonBones / FBX / MMD / QuickJS), and only their Kotlin side bindings and session wrappers are included here for complete coverage. The source code is subject to Operit @ dbf71916 (v1.12.2).

#### MNN

MNN is Alibaba’s open source client-side reasoning framework. This module (`llm/mnn`) uses Kotlin to encapsulate its two sets of JNI capabilities: general network reasoning (Net/Session/Tensor) and LLM reasoning engine.

**Inference backend selection**：`MNNForwardType` is a belt `type: Int` Kotlin enumeration of fields, mapping hardware backends to integers -`FORWARD_CPU(0)`、`FORWARD_OPENCL(3)`、`FORWARD_AUTO(4)`、`FORWARD_OPENGL(6)`、`FORWARD_VULKAN(7)`. Note that this set of values is not exactly consistent with the enumeration values commonly used in the upstream MNN official Java binding (for example, the official OpenCL is usually 2), and this warehouse shall prevail when accessing ([`MNNForwardType.kt:7-31`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNForwardType.kt#L7-L31)）。

**library loading**：`MNNLibraryLoader`(internal singleton) uses double-checked locks (`@Volatile loaded` + `synchronized(lock)`) guarantee `MNN` and `MNNWrapper` Both so are only loaded once;`UnsatisfiedLinkError` Will log and rethrow as it is.`isLoaded()` Exposing loading status to the outside world ([`MNNLibraryLoader.kt:16-51`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNLibraryLoader.kt#L16-L51)）。

**general reasoning**：`MNNNetNative` is a pure JNI declared object,`init` Trigger first in block `MNNLibraryLoader.loadLibraries()`. It overrides Net(`nativeCreateNetFromFile/FromBuffer`）、Session（`nativeCreateSession`、`nativeRunSession`、`nativeRunSessionWithCallback` Callback by name to grab the intermediate tensor), Tensor(`nativeTensorGetData(tensorPtr, dest)` in `dest` You can pass null to check the size first) and image preprocessing (`nativeConvertBitmapToTensor`/`nativeConvertBufferToTensor`）（[`MNNNetNative.kt:11-94`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNNetNative.kt#L11-L94)）。`MNNNetInstance` wrapped on it `createFromFile`/`createFromBuffer`(native returns 0, which means failure),`Session`（`reshape()`/`run()`/`runWithCallback()`) and `Tensor`（`getData()` Using the two-stage reading of "pass null first to check the size, and then allocate the array for secondary reading");`release()` Release the native pointer and set it to 0 ([`MNNNetInstance.kt:20-261`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNNetInstance.kt#L20-L261)）。`MNNModule` For dynamic shape models:`load(filePath, Config)` by `nativeCreateModuleFromFile` build module;`Config` Default CPU/4 threads/normal precision/normal memory;`forward()` First verify the number of input variables and `inputNames` consistent; consistent;`DataType` Code by halide `(code shl 8) or bits` definition `FLOAT32` equal constant;`Variable.release()` Free the pointer and set it to 0,`finalize()` Keep in mind ([`MNNModule.kt:33-218`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNModule.kt#L33-L218)）。`MNNImageProcess` is an image preprocessing tool:`Config` Default `mean=0/normal=1/source=RGBA/dest=BGR/filter=NEAREST/wrap=CLAMP_TO_EDGE`, and for `FloatArray` Fields are handwritten `equals/hashCode`；`convertBuffer` put `ByteArray` Image Sutra 3x3 `Matrix` Transform into tensor,`convertBitmap` Accept directly `Bitmap`（[`MNNImageProcess.kt:8-136`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNImageProcess.kt#L8-L136)）。

**LLM session**：`MNNLlmNative` Also in `init` The library is loaded in and about 20 external methods are declared, all ending with `Long` pointer(`llmPtr`) passing the native object. Three steps to create:`nativeCreateLlm(configPath)`(returns 0 on failure) → must first `nativeSetConfig` → again `nativeLoadLlm`. callback `GenerationCallback.onToken` Return Boolean,`false` Indicates to stop generating ([`MNNLlmNative.kt:9-197`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNLlmNative.kt#L9-L197)）。`MNNLlmSession.create()` Put these three steps together and press the official button `llm_bench.cpp` Deliver configurations one by one in the order (`tmp_path`/`async`/`precision`/`memory`/`backend_type`/`thread_num`), if any step fails `nativeReleaseLlm` Release the pointer. Concurrency and safety `withActiveCall`：`synchronized(lock)` + `activeCalls` counting,`checkValid()` Throws an exception when it is released or the pointer is 0;`release()` First `nativeCancel`, then use `wait/notifyAll` Wait until the in-flight call is reset to zero `nativeReleaseLlm`（[`MNNLlmSession.kt:29-406`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNLlmSession.kt#L29-L406)）。`MNNLlmContextInfo` It is a snapshot of the latest inference data class: number of tokens, time spent in each stage (`load_us/vision_us/audio_us/prefill_us/decode_us/sample_us`）、`pixels_mp`、`currentToken`、`status`、`generate_str` text,`history_tokens/output_tokens`；`fromJson` use `JSONObject.opt*` Fault-tolerant parsing, returning an empty array when the array is missing ([`MNNLlmContextInfo.kt:8-53`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MNNLlmContextInfo.kt#L8-L53)）。

#### LLaMA

`llm/llama` It is a lightweight binding of llama.cpp, with only three files.

`LlamaLibraryLoader` Also double checked singleton, but only loads `LlamaWrapper` a so, and**Do not capture** `UnsatisfiedLinkError`——When loading fails, no log is thrown directly, and the diagnostic information is weaker than that of MNN ([`LlamaLibraryLoader.kt:8-15`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/LlamaLibraryLoader.kt#L8-L15)）。

`LlamaNative` in `init` The library is loaded here and about 10 external methods are declared. The feature is to explore the work first:`nativeIsAvailable()` / `nativeGetUnavailableReason()` Let the Java layer confirm that the backend is available before creating a session; the sampling parameters are passed seven at a time (temperature/topP/topK/repetitionPenalty/frequencyPenalty/presencePenalty/penaltyLastN); streaming generation is used `GenerationCallback.onToken` callback([`LlamaNative.kt:5-80`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/LlamaNative.kt#L5-L80)）。

`LlamaSession.Config` Default `nCtx=2048`、`nBatch=512`、`nUBatch=512`、`nGpuLayers=0`(Pure CPU),`useMmap=false`、`kvUnified=true`；`isAvailable()`/`getUnavailableReason()` use `runCatching` Wrap native call to default value;`create()` Explore first and then `nativeCreateSession`, the pointer is 0 and returns null. Note the key differences from MNNLlmSession:`release()` Only take the pointer inside the lock and set it to 0, and adjust it outside the lock. `nativeReleaseSession`，**Not waiting on the way `generateStream` end**（`generateStream` (The pointer is copied out of the lock and then called native). There is a race condition between release and inference concurrency (see walkthrough for details) ([`LlamaSession.kt:7-190`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/LlamaSession.kt#L7-L190)）。

#### DragonBones

`avator/dragonbones` Is a C++ JNI render binding for DragonBones skeletal animation.`JniBridge`(Outside the scope of this section,`com/dragonbones/JniBridge.kt`) in `init` directly `System.loadLibrary("dragonbones_native")`, no try/catch; declared `init/loadDragonBones/onSurfaceCreated/onSurfaceChanged/onDrawFrame/getAnimationNames/fadeInAnimation/containsPoint/setWorldScale/setWorldTranslation/overrideBonePosition/resetBone/stopAnimation/onPause/onResume/onDestroy` etc. external method ([`JniBridge.kt:3-34`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/JniBridge.kt#L3-L34)）。

`DragonBonesView` Yes `GLSurfaceView` Subclasses: Check on construction `activeInstance`（WeakReference），**Only one instance is allowed at a time**, otherwise throw `IllegalStateException`;EGL takes 8/8/8/8/16/0 transparent configuration,`setEGLContextClientVersion(2)`、`RENDERMODE_CONTINUOUSLY` Continuous rendering; all JNI calls go through `queueEvent` Posted to GL thread (`loadModel` Read the three data of bone json/texture json/png into byte array and call it in GL thread `JniBridge.loadDragonBones`；`fadeInAnimation`/`overrideBonePosition`/`resetBone` Same reason); click detection is called in the GL thread `JniBridge.containsPoint(x, y)`, hit the slot name and then `post` Return to UI thread callback;`destroy()` Called in GL thread `onDestroy` and clear `activeInstance`（[`DragonBonesView.kt:42-181`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/DragonBonesView.kt#L42-L181)）。

`DragonBonesController` Yes `@Stable` Compose controller (the structure needs to be passed `coroutineScope`). When playing animation, do not directly adjust JNI, but `FadeInAnimationCommand(name, layer, loop, fadeInTime)` advance `animationCommandQueue`（`mutableStateListOf`), by `DragonBonesViewCompose` of `LaunchedEffect` Loop consumption one by one - command `id` Default `System.currentTimeMillis()`, ensuring that the animation with the same name can be triggered again during reorganization;`fetchAnimationNames()` use `suspendCancellableCoroutine` Convert callbacks into suspending functions;`setView` When changing views, first destroy the old view and clear the animation queue to prevent cross-talk ([`DragonBonesController.kt:27-147`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/DragonBonesController.kt#L27-L147)）。`DragonBonesViewCompose` Bind the view to the controller. When the model changes, first clear the animation name and command queue. `loadModel`, pull the animation name again in the loading completion callback ([`DragonBonesView.kt:249-353`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/DragonBonesView.kt#L249-L353)）。

#### FBX

`avator/fbx` is the native binding for the FBX model preview (`FbxWrapper` so, through `FbxLibraryLoader` Double check the loading, if there is no log, it will be thrown directly;`FbxNative.kt` Declare external methods, outside the scope of this section 25 file).

`FbxGlSurfaceView` Yes `GLSurfaceView`: EGL ES 2.0 transparent suspension,`RENDERMODE_CONTINUOUSLY`。`setModelPath`/`setAnimationState`/`setCameraPose` All classics `queueEvent` Posted to GL thread;`setAnimationState` bring `playbackNonce`, repeated calls with the same name/same loop/same nonce will be deduplicated.`FbxPreviewRenderer.onDrawFrame` Each frame calculates the sampling time according to the "animation duration modulo (loop) or clamp (single)" and adjusts the `FbxNative.nativeBuildPreviewFrame(sessionHandle, animationName, sampleTimeSeconds)` Ask native for the current frame vertices; vertex step size `STRIDE_FLOATS=8`(position3+normal3+uv2), rebuild when the vertex buffer is insufficient `FloatBuffer`;Texture sub-embedding(`nativeReadEmbeddedTextureBytes`) and external links (`BitmapFactory.decodeFile`, missing warning) two kinds of loading;`onDetachedFromWindow` in GL thread `release()` Destroy native preview session (`FbxGlSurfaceView.kt:26-90, 226, 327-406`）。

`FbxInspector.inspectModel(path)` by `FbxNative.nativeInspectModel` Take JSON and convert it to `FbxModelInfo`(animation name, animation duration in milliseconds, list of required/missing external files);`modelName` If it is empty, use the file path basename to get the extension;`defaultAnimation` Get the first one in the animation list ([`FbxInspector.kt:13-43`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/FbxInspector.kt#L13-L43)）。

#### MMD

`avator/mmd` Is the native rendering binding of MMD (PMD/PMX model + VMD action),`MmdWrapper` so by `MmdLibraryLoader` Double check loading.

`MmdNative` in `init` Load the library inside and provide exploration (`nativeIsAvailable`/`nativeGetUnavailableReason`/`nativeGetLastError`), model/action summary reading (`nativeReadModelSummary`/`nativeReadMotionSummary` etc.) and renderer handle management (`nativeCreateRenderer`/`nativeDestroyRenderer`/`nativeRender`/`nativePause`/`nativeResume`）；`nativeOnSurfaceCreated(handle, assetManager)` put `AssetManager` Passed to native to read resources ([`MmdNative.kt:7-41`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MmdNative.kt#L7-L41)）。

`MmdInspector.inspectModel` use `nativeReadModelSummary` returned `LongArray`(Required length ≥ `MODEL_SUMMARY_SIZE=8`, if insufficient, return null directly),`summary[0]` Map when 1/2 `PMD/PMX`, otherwise `UNKNOWN`, the remaining 7 items are vertex/face/material/bone/expression/rigid body/joint count;`inspectMotion` Read VMD summary (motion/morph/camera/light/shadow/ik six-item count, required length ≥ 6) ([`MmdInspector.kt:32-71`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MmdInspector.kt#L32-L71)）。

`MmdGlSurfaceView` use **OpenGL ES 3.0**（`setEGLContextClientVersion(3)`，EGL 8/8/8/8/24/8），`NEXT_INSTANCE_ID`(AtomicInteger) Number each instance for logging;`onSurfaceCreated` Shiruo `rendererHandle==0` will rebuild the native renderer and `syncRequestedState()` Synchronize the model path/animation/rotation/camera status to be applied at one time;`requestHighRefreshRateIfSupported()` Using reflection on Android R+ `Surface.setFrameRate(120f, 0)` Request 120Hz ([`MmdGlSurfaceView.kt:23-121`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/MmdGlSurfaceView.kt#L23-L121)）。

#### QuickJS Compat

`quickjs` The three files of the module are the QuickJS native runtime (`quickjsjni` so), responsible for completing the browser-style environment for JS scripts.

`QuickJsNativeBridge`（`QuickJsNativeRuntime.kt` top internal object) in `init` Load in `quickjsjni`, statement `nativeCreate(hostBridge)`(put `HostBridge` The callback object is passed to native),`nativeDestroy`、`nativeEvaluate`、`nativeCallFunction`、`nativeExecutePendingJobs`、`nativeGetMemoryUsage`、`nativeResetMemoryPeak`、`nativeInterrupt`。`QuickJsNativeRuntime.create(hostBridge)` Requires handle to be non-zero;`installCompatLayerOrThrow()` Load the compatibility layer script into the runtime and execute pending jobs. If it fails, an error will be thrown;`close()`/`interrupt()` use `AtomicBoolean` + `synchronized(lifecycleLock)` Guaranteed to be destroyed only once;`requireHandle()` Throws an error when closed ([`QuickJsNativeRuntime.kt:7-156`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/QuickJsNativeRuntime.kt#L7-L156)）。

`buildQuickJsCompatScript()` The returned JS compatibility layer does four things: ① Complete `globalThis/window/self/global` Alias; ② use `Proxy` package `NativeInterface`——Any method call on the JS side is converted into `nativeBridge.__call(method, JSON.stringify(args))`;③ missing `console.log/info/warn/error/debug`、`queueMicrotask`(implemented using Promise),`localStorage/sessionStorage`(memory implementation),`performance.now` Make up all; ④ `setTimeout/setInterval/clearTimeout/clearInterval` rewritten as scripture `NativeInterface.scheduleTimer/cancelTimer` Bridged to the host, where the string callback passes through `eval(callback)` execute([`QuickJsNativeCompatScriptBuilder.kt:3-154`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/QuickJsNativeCompatScriptBuilder.kt#L3-L154)）。

`QuickJsNativeHostDispatcher` realize `HostBridge.onCall` Do diversion:`console.*` Discard directly (return null),`scheduleTimer`/`cancelTimer` Local processing, other methods are `forwardCall` forwarded to the host. The timer runs in a file called `QuickJsNativeTimer` daemon thread single thread `ScheduledExecutor` Up,`scheduleAtFixedRate` use `max(1L, delayMs)` Guaranteed period is at least 1ms;`close()` Cancel all tasks and `shutdownNow()`（[`QuickJsNativeHostDispatcher.kt:13-91`](https://github.com/AAswordman/Operit/blob/dbf71916fae9750cfdc9f9a774f5a0fee56633fb/QuickJsNativeHostDispatcher.kt#L13-L91)）。

### Screen casting client showerclient

`showerclient` It is an independent screen casting client library module (package name `com.ai.assistance.showerclient`), the host app uses it to communicate with the Shower screen casting server running on the local machine: create a virtual display, receive H.264 video stream, inject touch and button, and take screenshots. The entire module is designed to be host-agnostic: the ability to execute the shell and the log output are injected by the host at startup, and the module itself does not hard-code the host implementation.

#### ShellEnvironment.kt — Global environment and log facade

`ShellIdentity` The enumeration defines three identities for executing shell commands:`DEFAULT`、`SHELL`、`ROOT`, used to distinguish between "normal commands" and "pull up the server" operations that require higher permissions.`ShellRunner` is a `fun interface`(Functional interface), the host must assign its implementation to `ShowerEnvironment.shellRunner`, otherwise the server cannot be pulled up at all.`ShowerLog` Is the log facade: continue writing Android system logcat by default (`emitToSystemLog` The default is true, keeping the old behavior), the host can also inject a `ShowerLogSink` Mirror the logs to your own log pipeline; exceptions thrown by the injected sink will be swallowed, ensuring that host log failures will never affect the screencasting process.

#### ShowerBinderRegistry.kt — Binder global registry

A global singleton that saves the currently available `IShowerService`. After the server process releases a new Binder, the host's broadcast receiver is responsible for adjusting `setService` Update the registry;`hasAliveService()` use `IBinder.isBinderAlive` Determine whether the server is still alive. In other words, the "hand in hand" between the client and the server completely relies on the host to correctly forward the broadcast.

#### ShowerController.kt — Session controller

This is the session entrance of the client: maintain a Binder connection to the Shower service and send commands for a certain virtual screen (`ensureDisplay`、`launchApp`、`tap`、`swipe`、`touch`、`key`、`requestScreenshot` etc.), and track the virtual screen id and video size of the session.

- Video width and height are aligned by 16 bytes (`CODEC_SIZE_ALIGNMENT = 16`), which is the H.264 encoding block size requirement.
- `ensureDisplay` There is reuse logic: the old screen of the same size directly reuses the displayId and rebinds the video sink; when the size changes, the displayId is directly reused. `destroyDisplay` Rebuild again.
- `prepareMainDisplay` Do not create a virtual screen and directly inject input on the physical main screen (displayId=0); it will be sent once before the formal injection. `injectKey(0, 0)`(KEYCODE\_UNKNOWN) explores the input path.
- Binder self-healing after disconnection:`getBinder` When binder is found to be dead, it will be called `ShowerServerManager.ensureServerStarted` Restart the server, wait 200ms and try again;`prepareMainDisplay` with `ensureDisplay` Here is the same "disconnect→restart→retry" path.
- `requestScreenshot` The default timeout is 3000ms, and null is returned after timeout.
- video frame walking `IShowerVideoSink` Callback into binary channel: in `setBinaryHandler` Frames arriving before the callback is registered will first be cached in `earlyBinaryFrames`(The upper limit is 120 frames, if it exceeds the oldest frame, the oldest frame will be lost). After the callback is registered, it will be played back to make up for it to avoid losing key frames when the Surface is not ready.

#### ShowerServerManager.kt — Server process life cycle

`ensureServerStarted` Follow five steps to start the server: ① If there is already an active Binder in the registry, reuse it directly; ② `pkill -f com.ai.assistance.shower.Main` Kill old processes; ③ Clean up `/data/local/tmp` The old jar and log under the `shower-server.jar` Copy first `/sdcard/Download/Operit` Transfer, then use SHELL identity `cp` Arrive `/data/local/tmp/shower-server.jar`(Let the file owner become the shell user); ⑤ Use `CLASSPATH=<jar> app_process / com.ai.assistance.shower.Main <宿主包名> &` Start in the background, and then poll for up to 10 seconds (50 times × 200ms) waiting for the Binder handover broadcast to arrive.`additionalTargetPackages` It is a reserved multi-target package name extension point;`stopServer` Also use pkill to stop the server; the jar transfer directory reuses the screenshot directory `/sdcard/Download/Operit`。

#### ShowerVideoRenderer.kt — H.264 decoded rendering

Each instance is responsible for the video stream of a virtual screen, using `MediaCodec` hard solution `video/avc` and render to Surface.`onFrame` Each H.264 packet received is first converted to AVCC→Annex B (`maybeAvccToAnnexb`); the decoder has to wait for SPS (NAL type 7, as csd-0) and PPS (NAL type 8, as csd-1) to be initialized. The frames arriving before this are temporarily stored `pendingFrames` Here, after successful initialization, they are fed to the decoder in turn; when decoding errors occur, the decoder is released and the buffer is cleared.`captureCurrentFramePng` use `PixelCopy` Grab the current frame from Surface and compress it into PNG (quality 100). If API 26 or below, null will be returned directly.

#### ui/ShowerSurfaceView.kt — render view

`SurfaceView` subclass,`bindController` put someone `ShowerController` Tie to the view.`surfaceCreated` Then wait up to 5 seconds (50 times × 100ms) to get the video size.`setFixedSize` Then attach the renderer to the Surface, and then route the binary frame of the controller to `renderer.onFrame`——This order ensures that SPS/PPS buffer frames can be correctly consumed by the decoder, and fixes the race condition between Surface and size ready.`surfaceDestroyed` clear binaryHandler and `renderer.detach()`. exposed to the outside world `captureCurrentFramePng()` Grab the current frame.

##### AI quick overview (screencasting client)

- `ShowerController` — Session entrance: screen creation/input injection/screen capture/video frame distribution
- `ShowerServerManager.ensureServerStarted` — Five steps to start the server process (pkill→clear the site→copy jar→start app\_process→wait for Binder)
- `ShowerBinderRegistry` — `IShowerService` Global registration and survival check
- `ShowerVideoRenderer` — H.264 hard decode rendering to Surface
- `ShowerSurfaceView` — Bind the controller’s rendering view
- `ShowerEnvironment` / `ShowerLog` — Host injection point (`ShellRunner`/`ShowerLogSink`) with log facade

Data flow in one sentence: host injection `ShellRunner` → `ShowerServerManager` use `app_process` Pull up the server process → Server-side publishing `IShowerService` Binder, entered via broadcast handover `ShowerBinderRegistry` → `ShowerController` Send commands and receive H.264 frames → `ShowerVideoRenderer` decoded to `ShowerSurfaceView`。

### Template engineering and third-party source code

These 20 files are divided into three categories: ① App's built-in "New Project Template" (`app/src/main/assets/templates/` under, allowing users to generate Android/Flutter project skeleton with one click in Operit); ② `tools/shower` Sample project (minimum runnable shell of the screencasting server); ③ Directly vendor the third-party source code into the warehouse (sherpa speech recognition JNI packaging, compose internal preconditions, UUID packaging). Template/sample class files are skeleton or placeholder code and do not contain Operit's own business logic.

#### Project template (app/src/main/assets/templates/, template project skeleton)

- **android templates (6 files)**: Standard Android Studio new project skeleton.`MainActivity.kt` Wrote it using Compose `Greeting("Android")` Hello World (`MyApplicationTheme` + `Scaffold`）；`ui/theme/Color.kt` definition `Purple80`/`PurpleGrey80`/`Pink80` with `Purple40`/`PurpleGrey40`/`Pink40` Two sets of Material3 colors;`ui/theme/Theme.kt` of `MyApplicationTheme` On by default `dynamicColor`(Android 12+ takes the system dynamic color);`ui/theme/Type.kt` Only overwritten `bodyLarge`(16.sp font size / 24.sp line height);`ExampleInstrumentedTest` Assert package name `com.java.myapplication`，`ExampleUnitTest` Yes `2+2=4` Placeholder unit test.
- **flutter template `MainActivity.kt`**: only 5 lines,`class MainActivity : FlutterActivity()`, package name `com.example.operit_flutter_project`, is the Android shell entrance of the Flutter project.

#### Screencast sample project (tools/shower/, sample code)

6 files, a minimal example project isomorphic to the android template, package name `com.ai.assistance.shower`. The key difference is `MainActivity.onCreate` Adjusted inside `Main.start(this)`——Put the screen casting server (`com.ai.assistance.shower.Main`) is pulled up when the Activity starts; the theme function is called `ShowerTheme`. two `Example*Test` The same package name assertion and `2+2` Placeholder. This is a sample/shell project, not production code.

#### Third-party source code vendor

- **`androidx/compose/foundation/internal/Preconditions.kt`**: Internal precondition tool copied from compose-foundation,`internal` visible;`checkPrecondition` Throw on failure `IllegalStateException`，`requirePrecondition`/`requirePreconditionNotNull` Throw `IllegalArgumentException`, and another `throwIndexOutOfBoundsException`. vendor comes in so as not to introduce the entire compose-foundation dependency.
- **`kotlin/uuid/Uuid.kt`**:Yes `java.util.UUID` A thin wrapper that provides a consistent API across platforms; note that the file path is `kotlin/uuid/Uuid.kt`, but the package name is `org.jetbrains.kotlinx.mcp.shared.util.uuid`(Inconsistent with directory structure);`ExperimentalUuidApi` Annotations mark the API as experimental (`RequiresOptIn` Level.ERROR）；`Uuid.random()` Generate a random UUID.
- **`com/k2fsa/sherpa/mnn`(4 files)**：sherpa-onnx MNN backend streaming speech recognition JNI package, the native library is `sherpa-mnn-jni`。`FeatureConfig` Default 16kHz sampling / 80-dimensional features;`OnlineStream` is the recognition stream,`acceptWaveform` Feed audio,`inputFinished` Mark the end of input,`release()` Directly adjust `finalize()` Release the native pointer,`use {}` Blocks are released automatically;`OnlineRecognizer` holds native pointer `ptr`，`createStream`/`decode`/`isEndpoint`/`isReady`/`getResult` All go to JNI,`getResult` Return `OnlineRecognizerResult(text/tokens/timestamps)`;The configuration class covers four model structures of transducer / paraformer / zipformer2-ctc / neMo-ctc, three rules for endpoint detection (rule1 requires 2.4 seconds of tail silence, etc.), and the default decoding method `greedy_search`；`getModelConfig(type)` Built-in pre-training model path No. 0-14 (such as 0=Chinese-English bilingual zipformer, 5=Chinese-English bilingual paraformer);`Vad` Is Silero VAD package, default threshold 0.5, window 512,`getVadModelConfig(0)` point to `silero_vad.onnx`，`SpeechSegment` Carry the starting frame and samples of the speech segment.
- **`com/k2fsa/sherpa/ncnn/SherpaNcnn.kt`**：ncnn back-end streaming recognition package, the native library is `sherpa-ncnn-jni`；`ModelConfig` A total of six files including param+bin of encoder/decoder/joiner plus tokens,`useGPU` Default true;`DecoderConfig` Default `modified_beam_search`；`SherpaNcnn.release()` use `@Synchronized` Ensure thread safety;`getModelConfig(type, useGPU)` Built-in models 0–6 (e.g. 0=Pure Chinese `sherpa-ncnn-2022-09-30`）。

##### AI quick overview (template project and third-party source code)

- `templates/android MainActivity` — The Compose Hello World skeleton of the new project template
- `tools/shower MainActivity` — Example project shell,`onCreate` tune `Main.start(this)` Launch the screencasting server
- sherpa/mnn `OnlineRecognizer` — Streaming speech recognition JNI wrapper (`sherpa-mnn-jni`）
- sherpa/mnn `Vad` — Silero Voice Endpoint Detection Package
- sherpa/ncnn `SherpaNcnn` — ncnn back-end streaming recognition package (`sherpa-ncnn-jni`）
- `Preconditions` — vendor copy of compose’s internal precondition tools
- `Uuid` — `java.util.UUID` Thin packaging (package name is inconsistent with file path)

## key symbols

- `MNNForwardType — MNN 推理硬件后端枚举（CPU/OpenCL/Auto/OpenGL/Vulkan，带 Int 取值）`
- `MNNLibraryLoader — 双重检查单例，只加载 MNN/MNNWrapper 两个 so 一次`
- `MNNImageProcess — 图像预处理工具（Config 归一化配置 + convertBuffer/convertBitmap 转 tensor）`
- `MNNLlmContextInfo — 最近一次 LLM 推理的快照（token 数/各阶段耗时/生成文本），fromJson 容错解析`
- `MNNLlmNative — MNN LLM 引擎的 JNI 声明集（external 方法 + GenerationCallback 流式回调）`
- `MNNLlmSession — MNN LLM 高级会话封装（三步创建/流式生成/withActiveCall 并发保护/带在途等待的 release）`
- `MNNModule — 动态形状模型的 MNN Module 封装（Config/Variable/forward 前向推理）`
- `MNNModuleNative — MNN Module 的 JNI 声明（创建/前向/变量读写）`
- `MNNNetInstance — MNN 通用网络实例封装（createFromFile/FromBuffer + Session/Tensor）`
- `MNNNetNative — MNN 通用推理的 JNI 声明（Net/Session/Tensor/图像转换）`
- `LlamaLibraryLoader — 双重检查单例加载 LlamaWrapper so（无异常捕获）`
- `LlamaNative — llama.cpp 的 JNI 声明（探活/采样参数/流式生成/工具调用语法）`
- `LlamaSession — llama.cpp 会话封装（Config 默认纯 CPU 2048 上下文，release 不等待在途调用）`
- `DragonBonesController — Compose 侧骨骼动画控制器（命令队列 + fetchAnimationNames）`
- `DragonBonesView — DragonBones 的 GLSurfaceView（单实例约束/GL 线程 JNI 调度/点击 slot 检测）`
- `FbxGlSurfaceView — FBX 模型预览的 GLSurfaceView（每帧向 native 索要动画帧顶点）`
- `FbxInspector — FBX 模型元信息检查器（动画名/时长/缺失外部文件）`
- `FbxLibraryLoader — 双重检查单例加载 FbxWrapper so`
- `MmdGlSurfaceView — MMD 模型的 GLSurfaceView（ES 3.0/native 渲染器句柄/120Hz 请求）`
- `MmdInspector — MMD/VMD 元信息检查器（PMD/PMX 格式识别 + 摘要计数）`
- `MmdLibraryLoader — 双重检查单例加载 MmdWrapper so`
- `MmdNative — MMD 的 JNI 声明（探活/模型动作摘要/native 渲染器句柄管理）`
- `QuickJsNativeCompatScriptBuilder — 生成 JS 兼容层脚本（globalThis 别名/NativeInterface Proxy/console 与定时器补齐）`
- `QuickJsNativeHostDispatcher — JS→宿主调用分流器（console 丢弃/定时器本地调度/其余转发）`
- `QuickJsNativeRuntime — QuickJS native 运行时封装（quickjsjni 句柄/兼容层装入/内存统计/只销毁一次）`
- `ShowerController — 投屏会话入口：维护 Binder 连接，为虚拟屏发建屏/输入注入/截屏命令并分发视频帧`
- `ShowerServerManager — 服务端进程生命周期：五步拉起 shower-server.jar（pkill→清场→拷 jar→app_process 启动→等 Binder）`
- `ShowerBinderRegistry — IShowerService 全局注册表：存活检查与广播交接点`
- `ShowerVideoRenderer — H.264 硬解码器：AVCC→AnnexB 转换、等 SPS/PPS 后初始化 MediaCodec 渲染到 Surface`
- `ShowerSurfaceView — 绑定 ShowerController 的 SurfaceView：等尺寸就绪后把视频帧路由给解码器`
- `ShowerEnvironment — 全局宿主注入点：ShellRunner / ShowerLogSink / emitToSystemLog`
- `MainActivity（templates/android）— 工程模板骨架：Compose Hello World（Greeting/MyApplicationTheme/Scaffold）`
- `ExampleInstrumentedTest（templates/android）— 模板骨架：断言包名 com.java.myapplication 的插桩测试占位`
- `Color.kt（templates/android）— 模板骨架：Purple80/40 等两套 Material3 配色定义`
- `MyApplicationTheme（templates/android Theme.kt）— 模板骨架：默认开 dynamicColor 的 Material3 主题函数`
- `Typography（templates/android Type.kt）— 模板骨架：只覆写 bodyLarge 的排版定义`
- `ExampleUnitTest（templates/android）— 模板骨架：2+2=4 占位本地单测`
- `MainActivity（templates/flutter）— 模板骨架：FlutterActivity 子类，Flutter 工程的 Android 壳入口`
- `checkPrecondition — compose 内部前置条件 vendor 拷贝：失败抛 IllegalStateException`
- `FeatureConfig — sherpa mnn 特征配置：默认 16kHz 采样 / 80 维特征`
- `OnlineRecognizer — sherpa mnn 流式语音识别 JNI 封装：createStream/decode/getResult 全走 sherpa-mnn-jni`
- `OnlineStream — sherpa mnn 识别流：acceptWaveform 喂音频，release()/use{} 释放 native 指针`
- `Vad — sherpa mnn Silero 语音端点检测封装：默认阈值 0.5 / 窗口 512，模型 silero_vad.onnx`
- `SherpaNcnn — sherpa ncnn 后端流式识别 JNI 封装：encoder/decoder/joiner param+bin 六文件配置，useGPU 默认开`
- `Uuid — java.util.UUID 薄包装：ExperimentalUuidApi 实验性 API（包名与文件路径不一致）`
- `MainActivity（tools/shower）— 示例工程壳：onCreate 调 Main.start(this) 拉起投屏服务端`
- `ExampleInstrumentedTest（tools/shower）— 示例代码：断言包名 com.ai.assistance.shower 的插桩测试占位`
- `ShowerTheme（tools/shower Theme.kt）— 示例代码：与模板同构的 Material3 主题函数`
- `Color.kt（tools/shower）— 示例代码：与模板同构的两套配色定义`
- `Type.kt（tools/shower）— 示例代码：与模板同构的排版定义`
- `ExampleUnitTest（tools/shower）— 示例代码：2+2=4 占位本地单测`

## call chain

1. **Launch the screencasting server**：`ShowerServerManager.ensureServerStarted`: The registry has active Binder and can be reused directly → `pkill -f com.ai.assistance.shower.Main` Kill old process → clear `/data/local/tmp` old jar → assets jar `/sdcard/Download/Operit` Transfer copy to `/data/local/tmp`(Owner changes to shell) → `CLASSPATH=<jar> app_process / com.ai.assistance.shower.Main` Start in the background → Poll for 10 seconds and wait for Binder handover broadcast.
2. **Cast session**：`ShowerController.ensureDisplay`(Reuse displayId with the same size, otherwise rebuild) → Binary frame `IShowerVideoSink` callback → `ShowerVideoRenderer.onFrame`(AVCC→AnnexB, initialize MediaCodec after gathering SPS/PPS)→Render to `ShowerSurfaceView`。
3. **MNN LLM inference**：`MNNLibraryLoader.loadLibraries()` → `MNNLlmNative` init → `nativeCreateLlm` → `nativeSetConfig`(Deliver tmp\_path/async/precision/memory/backend\_type/thread\_num in the order of llm\_bench.cpp)→ `nativeLoadLlm` → `generate` Streaming callback `onToken`(return false to stop)→ `release()` First `nativeCancel` Wait some more `activeCalls` Return to zero.
4. **New project template**: The user selects a template in Operit → copy `app/src/main/assets/templates/android|flutter` → Get the Compose Hello World skeleton project (including theme/color/placement testing).

## Source

- `llm/mnn/`(10 files),`llm/llama/`(3 files),`avator/dragonbones/`(2 files),`avator/fbx/`(3 files),`avator/mmd/`(4 files),`quickjs/.../javascript/QuickJsNative*`(3 files)
- `showerclient/`(6 files)
- `app/src/main/assets/templates/`(7 files),`tools/shower/`(6 files)
- `app/src/main/java/androidx/compose/foundation/internal/Preconditions.kt`、`app/src/main/java/kotlin/uuid/Uuid.kt`、`app/src/main/java/com/k2fsa/sherpa/`(5 files)
- Source code version: Operit@ `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`（v1.12.2）
