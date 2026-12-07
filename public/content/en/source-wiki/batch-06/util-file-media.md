# File, media and format conversion tools (util.file.media)

These tool classes are the "file chore room" of the application: all the chores that deal with files but are not worthy of separate chapters are here - text/video file determination, compressed package decompression and packaging, directory definition, document format conversion, multi-threaded download, image and media pool limit, color QR code, OCR, FFmpeg transcoding.

## A quick look at AI

Core symbol list:`FileUtils`、`ArchiveUtil`、`OperitPaths`、`PathMapper`、`AssetCopyUtils`、`AndroidUserPathUtils`、`DocumentConversionUtil`、`HttpMultiPartDownloader`、`SkillRepoZipPoolManager`、`ToolPkgArtifactMinifier`、`ToolPkgJsAstMinifier`、`ToolPkgWasmRuntime`、`ImagePoolManager`、`MediaPoolManager`、`ImageBitmapLimiter`、`MediaBase64Limiter`、`ColorQrCodeUtil`、`OCRUtils`、`FFmpegUtil`。

Main entrance: each `object` Public functions of the singleton (such as `ImagePoolManager.addImage`、`ArchiveUtil.extractArchive`、`HttpMultiPartDownloader.download`), most of which are stateless static style calls.

In one sentence, the data flow direction: user files or network byte streams come in, and after being determined by type, decompressed or transcoded, and current-limited and normalized, they fall into their respective memory + disk double-layer cache pools or output files.

## core mechanism

### File type determination (FileUtils)

There are two ways to determine text files: extension whitelist (`isTextBasedExtension`) and content sniffing (`isTextLike`). By default, sniffing reads the first 512 bytes, classified by bytes: printable ASCII and legal UTF-8 multi-byte sequences are considered text, and the rest are considered non-text; if the proportion of non-text characters is less than 10%, it is considered text. Empty files are treated as text. Check the video first `ContentResolver` Does the MIME type of `video/` Get started, then step back to the list of 8 video extensions.

`copyFileToInternalStorage` Copy the external URI into the application filesDir. The file name is `uniqueName_UUID.扩展名`, with a 4KB buffer in `Dispatchers.IO` Copy block by block.`checkVideoSize` By default, only videos within 30MB are allowed: compare if the size can be read, return if not. `true` Let the user go (it would rather misplace it than block the user by mistake).

### Compressed package (ArchiveUtil)

All four formats zip/tar/7z/rar support decompression, and packaging only supports zip/tar/7z (RAR packaging is directly rejected due to license restrictions). The processing of encrypted packages during decompression is not uniform: ZIP follows standards `ZipInputStream`, does not support passwords at all. When encountering an encrypted package, leave one in the target directory. `EXTRACTION_FAILED.txt` Description file and returns false; 7z and RAR support passing passwords. Format conversion (`convertArchive`) is "decompression + retyping": first unzip to the temporary directory under cacheDir, and then delete the temporary directory in finally after retyping.

### Directories and paths (OperitPaths, PathMapper)

`OperitPaths` Nail all standard directories: the root directory is public `Download/Operit`, below are subdirectories such as plugins, mcp plugin, bridge, exports, workspace, test, websession, etc.; the image pool, media pool, and skills warehouse ZIP pool each have independent pool directories, and these three pool directories plus model and vector index directories will be excluded from the snapshot. The plug-in configuration directory name has disinfected pluginId (replaced `\/:*?"<>|` and control characters), if the name is changed after disinfection, the hash suffix of the original name will be appended to prevent collision.

`PathMapper.mapLinuxPath` Change the Linux path (such as `/home/user/x`) to the Ubuntu root directory of proot, so that the tool code can read and write files using the "real Linux path".

### Document format conversion (DocumentConversionUtil)

Convert text to PDF using PDFBox, typesetting line by line according to Helvetica 12 and fixed line spacing. There are two layers to extracting text from PDF: first, use PDFBox to extract it directly. If the extracted text is less than 20 characters, it will be treated as a scanned document, and then use Android `PdfRenderer` Render the image page by page and then OCR. When converting PDF to image, only the first page is rendered and exported at 2x zoom.

Convert tables to HTML using POI to open, evaluate formulas, output HTML pages with worksheet switching tags, and perform HTML escaping on the content. DOC→DOCX uses POI's HWPF to read the old format and then rewrites it in XWPF; but the two directions of DOCX→DOC and HTML→DOC are actually "changing the plain text. `.doc` "The suffix is saved" is not a real format conversion.

### Multi-threaded download (HttpMultiPartDownloader)

HEAD is sent first to detect the file size and whether it supports breakpoint resumption; if the detection fails, it will fall back. `GET Range: bytes=0-0` detection. The default number of threads is 4. The clamp is between 1–8, and the tasks are evenly divided according to the byte interval; use it before downloading. `RandomAccessFile.setLength` Pre-allocated target file size, each shard falls first `文件名.part.N` The temporary file is then spelled into the corresponding offset. If any fragmentation fails, the target file will be deleted and an exception will be thrown. The request header name and header value have been sanitized with newline characters to prevent CRLF injection.

### Picture and media pool (ImagePoolManager, MediaPoolManager)

Both pools are "memory LRU + disk persistence" two-tier structure. The upper limit of the picture pool is 20, the upper limit of the media pool is 12, and the single file is 20MB.

There is a fixed pipeline for pictures entering the pool: EXIF direction normalization → scaling → long side pressed to within 2048 → format selection (when using AUTO, use PNG for transparent channels, otherwise JPEG; flatten transparency on white background before converting to JPEG) → encoding. Will use it after coding `BitmapFactory` Detect real MIME, and automatically correct any discrepancies between declaration and actual MIME. Save a pair of files for each image on disk:`$id.dat`(base64 data) + `$id.meta`(JSON with width, height and MIME).

If the media in the pool exceeds 20MB, it will be transcoded: the audio is converted to mono 16kHz mp3 (if 64k fails, try 32k), and the video is tried in sequence: 640 wide h264 → 640 wide mpeg4 → 480 wide mpeg4; if the transcoding cannot be suppressed, it will be refused to enter the pool. base64 input is used first `MediaBase64Limiter` Estimate decoding size (`(字符数*3/4 - 填充数)`), if it exceeds the limit, it will be streamed to a temporary file and then transcoded to avoid using up the memory at once.

### Release product compression (ToolPkgArtifactMinifier, ToolPkgJsAstMinifier, ToolPkgWasmRuntime)

ToolPkg does three things when it is released: ① Reachability pruning - starting from the executable entry declared in the manifest, doing BFS along the static require/import, only retaining reachable modules and resources, and discarding the rest; ② JS compression - running Terser in QuickJS (3 passes of compression, no obfuscation of the top layer, pure ASCII output), but the top part of the source code `/* METADATA */` Blocks will be retained as they are; ③ Market source injection - append before main entrance compression `market: "Operit"` Source information, so that sources are compressed along with the code rather than when comments are stripped. After pruning, it will be verified that the manifest and all executable entries are still in the reachable set to prevent the production of empty shell packages.

WASM runs natively `toolpkgwasm` library, press cacheKey to cache the loaded module; with the same key but the bytes have changed (the SHA-256 fingerprint does not match), close the old module first and then reload it; support pressing `packageName:` Prefix batching is closed.

### Color QR code (ColorQrCodeUtil)

Self-developed color QR code protocol: 14-byte header (magic number `CQR1`, protocol version 1, number of colors, 4-byte big-endian payload length, 4-byte CRC32), 2/4/8/16 colors corresponding to 1–4 bits per symbol respectively. Text payloads are gzipped first while being "smaller". When decoding, press 16/8/4/2 to try in sequence. 16 colors will also try 9 kinds of hue shift tolerance; each module uses 5 points to vote to fix the color. For positioning, use zxing’s Detector to find the corner points and then crop.

### OCR（OCRUtils）

The package of ML Kit provides four recognizers and caches for Latin/Chinese/Japanese/Korean. HIGH quality file first enlarges the image 2 times (upper limit: 4096 sides) before identifying it; the default `recognizeText` Run Latin and Chinese recognition and merge results at the same time. Sealed class for results `OCRResult` Differentiate between success and failure.

### FFmpeg（FFmpegUtil）

`executeCommand` Directly throw the command string to FFmpegKit for execution, and determine success based on the return code;`scaleFilterMaxWidth` The commas in the generated scale filter are escaped because FFmpegKit's parameter parsing does not go through the shell.

## key symbols

| symbol | function |
|---|---|
| `FileUtils.isTextLike` | 512 Bytes Content Sniff Decision Text/Binary |
| `FileUtils.checkVideoSize` | Video 30MB limit check (if the size cannot be read, it will be allowed) |
| `ArchiveUtil.extractArchive` | Distribute four formats to decompress by extension |
| `ArchiveUtil.createArchive` | zip/tar/7z packaging (RAR packaging rejected) |
| `OperitPaths` | All standard directory definitions (including Sanchi directory and snapshot exclusion list) |
| `PathMapper.mapLinuxPath` | Linux path mapped to proot Ubuntu root directory |
| `DocumentConversionUtil.extractTextFromPdf` | PDFBox extracts text + OCR for less than 20 characters |
| `DocumentConversionUtil.convertSpreadsheetToHtml` | POI table to HTML with tabs |
| `HttpMultiPartDownloader.download` | HEAD detection + Range segmented multi-threaded download |
| `SkillRepoZipPoolManager.getOrDownloadZip` | 6-slot LRU cache for skill repository ZIP (per-key mutual exclusion) |
| `ImagePoolManager.addImage` | Image input into the pool pipeline (EXIF→Scale→2048 Long Side→Format) |
| `MediaPoolManager.addMedia` | Media is put into the pool (automatically transcoded if it exceeds 20MB, rejected if it cannot be compressed) |
| `ToolPkgArtifactMinifier.processArtifactFile` | Released product: reachable pruning + Terser compression + market source injection |
| `ToolPkgWasmRuntime.call` | WASM module call (SHA-256 fingerprint cache) |
| `ColorQrCodeUtil.generate/decode` | Self-developed color QR code encoding and decoding |
| `OCRUtils.recognizeText` | ML Kit four-language OCR (default Latin + Chinese dual recognition) |
| `FFmpegUtil.executeCommand` | FFmpeg command execution |

## call chain

**1\. Put pictures into the pool**：`ImagePoolManager.addImage(filePath)` → `registerBitmap`(EXIF direction normalization `normalizeBitmapOrientationIfNeeded` → `scaleBitmapIfNeeded` → `limitBitmapLongEdgeIfNeeded`（2048）→ `resolveOutputFormat` → `flattenAlphaForJpeg`(if needed) → `encodeBitmap`）→ `saveToDisk`（`$id.dat`/`$id.meta`) → Return image ID.

**2\. Adding super large media into the pool**：`MediaPoolManager.addMediaFromBase64` → `MediaBase64Limiter.estimateDecodedSizeBytes` Estimate → Exceed limit rule `decodeBase64ToFile` Streaming placement → `transcodeToFit`(FFmpegUtil transcoding, audio 16kHz mono mp3 / video multi-file mp4) → Still exceeding the limit and returning `"error"` → otherwise `saveToDisk`（`$id.meta`/`$id.b64`）。

**3\. Multi-thread download**：`HttpMultiPartDownloader.download` → `probeDownload`(HEAD probe, fallback to Range probe on failure) → `buildSegmentPlan`(Evenly divided interval) → `downloadMulti`(preallocated `RandomAccessFile` → Each shard `downloadSegment` fall `.part.N` → seek spelling) → throw an exception if the target file fails to be deleted.

**4\. Compressed package format conversion**：`ArchiveUtil.convertArchive` → Learned `temp_extract_时间戳` temporary directory (`extractArchive` Distribution)→ `createArchive` Retype target format → finally delete temporary directories recursively.

**5\. ToolPkg release compression**：`ToolPkgArtifactMinifier.processArtifactFile` → `processToolPkgArchive` → `collectReachableToolPkgEntries`(BFS reachable pruning) → Verify that the manifest and entrance are reachable → `injectToolPkgMarketOrigin` → `minifyJavaScriptSourcePreservingMetadata`(Terser, keep METADATA block).

**6\. Color QR code decoding**：`ColorQrCodeUtil.decode` → `cropToQrRegion`(zxing Detector positioning) → Press 16/8/4/2 to test the color number (16 color bands and 9 hue shifts) → Check magic number/version/CRC32 → `decodeToString`(gzip decompresses).

## Source

Source code commit `dbf71916fae9750cfdc9f9a774f5a0fee56633fb`, 19 files in total, all located in `app/src/main/java/com/ai/assistance/operit/util/` Below: FileUtils.kt, ArchiveUtil.kt, OperitPaths.kt, PathMapper.kt, AssetCopyUtils.kt, AndroidUserPathUtils.kt, DocumentConversionUtil.kt, HttpMultiPartDownloader.kt, SkillRepoZipPoolManager.kt, ToolPkgArt ifactMinifier.kt, ToolPkgJsAstMinifier.kt, ToolPkgWasmRuntime.kt, ImagePoolManager.kt, MediaPoolManager.kt, ImageBitmapLimiter.kt, MediaBase64Limiter.kt, ColorQrCodeUtil.kt, OCRUtils.kt, FFmpegUtil.kt.
