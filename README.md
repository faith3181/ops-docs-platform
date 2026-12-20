# 文档资料库（@local/dsh-docs-bundle）

Ops-Space 的独立文档资料库插件，以标准 DSH Bundle 形式加载。Host 侧在本地文档库中完成文本解析（TXT/Markdown/CSV/JSON/PDF/DOCX/XLSX/图片 OCR）、按页/工作表分段、哈希解析缓存、知识资料库与 5 个模型工具，并提供同源 HTTP API；Web 侧在侧栏注册“文档资料库”面板（文档中心 / 知识资料库两个标签页）。插件不重复实现账号体系，不修改 DSH 核心源码，不向 DSH 全局系统设置添加配置项；与维保插件通过共享 Host 服务 `maintenancePlatform` 联动，服务缺失或未登录时自动降级，本地文档、解析、OCR 与知识库保持可用。

## 目录结构

```
plugins/ops-docs-platform/dsh-docs-bundle/
├─ package.json          # Bundle / Client 清单、导出与 Host 解析依赖
├─ cordis.patch.yml      # 标准 Bundle patch，插入 dsh-docs-bundle 行
├─ index.js              # Host 插件入口（inject: tools, webServer）
├─ client.js             # Web 客户端运行时模块（__ModuleLoader__ 工厂）
├─ icon.svg              # 侧栏与插件清单图标
├─ locale/zh.json        # 插件清单中文标题与描述
├─ locale/en.json        # 插件清单英文标题与描述
├─ src/parser.js          # Host 侧 DocumentParser：格式识别、PDF/DOCX/XLSX/OCR/纯文本解析
├─ src/extract.js         # 格式/扩展名元数据、原生文本解码、知识分段（含页码/工作表位置）
├─ src/store.js           # 插件数据目录内的 JSON 索引、文件、分段 sidecar 与哈希缓存
├─ src/service.js         # 文档/知识领域服务、哈希缓存/重新解析、可选 maintenancePlatform 接入
├─ src/routes.js          # /ops-docs-platform/api 同源 HTTP 桥
├─ src/tools.js           # docsList / docsSearch / docsGetKnowledge / docsGetDocument / docsImportPlatformFile
├─ test/docs.test.mjs     # node:test 自动化测试（含真实 maintenancePlatform 契约联调）
├─ test/fixtures/         # 真实 txt/md/csv/json/pdf/docx/xlsx/扫描图片/扫描 PDF 测试样本
├─ README.md
```

## Bundle 清单与加载

`package.json` 关键字段：

- `name`: `@local/dsh-docs-bundle`，`version`: `0.1.0`，`private`: `true`，`type`: `module`；
- `main`: `./index.js`，`exports`: `.`、`./client`、`./locale/*.json`、`./icon`；
- `engines.dsh`: `>=0.3.0-rc.2 <0.4.0-0`；
- `dsh.bundle.patch`: `./cordis.patch.yml`；
- `dsh.client`: `platform: "web"`、`immediately: true`，`inject` 与 `devDependencies` 包含 `@deepseek-ai/dsh-client-locale`、`ui-layout`、`ui-renderer`、`ui-sidebar`、`ui-workspace`；
- `dependencies`（Host 解析运行时）：`pdfjs-dist@6.3.289`、`mammoth@1.13.1`、`node-xlsx@0.25.0`、`tesseract.js@7.0.0`、`@tesseract.js-data/eng@1.0.0`、`@tesseract.js-data/chi_sim@1.0.0`；
- `peerDependencies` 与 `devDependencies` 均声明 `@deepseek-ai/cordis`。

`cordis.patch.yml` 使用仓库标准格式：

```yaml
- insert:
    - id: dsh-docs-bundle
      name: '@local/dsh-docs-bundle'
      config: {}
```

`dsh-docs-bundle` 行与包名一致。插件目录已由 `pnpm-workspace.yaml` 的 `plugins/*/*` 覆盖，`pnpm install` 可解析本地 workspace 依赖。安装到 profile 时使用标准方式（例如 `dsh plugin --profile <name> add <bundle-path>` 或把包加入 profile 的 `dsh.profile.bundles` 与依赖），不要把插件手工复制到 `buildPaths.dsh/node_modules`。`pnpm-workspace.yaml` 的 `allowBuilds` 显式将 `tesseract.js: false`，拒绝其 OpenCollective 捐赠提示 postinstall，不下载任何远程数据。

## Host 文本解析（DocumentParser）

解析只发生在 Host 进程，Client 面板只展示结果，不做任何二进制解析。`src/parser.js` 导出 `DocumentParser`、`createDocumentParser(options)` 与 `PARSER_VERSION`，接口为：

```js
const parser = new DocumentParser({ dataDir })
const format = parser.detectFormat(fileName, buffer)
// { kind: 'text'|'pdf'|'docx'|'xlsx'|'image'|'unsupported', extension, mimeType }
const result = await parser.parse(buffer, format)
// 成功：
// {
//   text: string,
//   pages?: [{ page: number, text: string, ocr?: true }],
//   sheets?: [{ index: number, name: string, text: string, rowCount, columnCount }],
//   metadata: { format, extension, pageCount?, sheetCount?, truncated, ocrPages?, ocrLanguages?, ocrConfidence?, ... },
//   warnings: string[]
// }
// 失败（不伪造成功）：
// { text: '', metadata, warnings, error: { code, message } }
```

- `detectFormat(fileName, buffer)` 先按扩展名选择已知格式；文件名无扩展名（如平台 `.bin`）时按魔数识别 `%PDF-`、PNG/JPEG/BMP/WebP/TIFF 与 ZIP 内的 OOXML 特征（`word/document.xml` 或 `xl/workbook.xml`）。未知扩展名返回 `kind: 'unsupported'`。
- `parse(buffer, format)` 对预期失败不抛出未处理异常，返回 `text: ''`、`warnings` 与 `error: { code, message }`。错误码包括 `unsupported_format`、`empty_input`、`pdf_encrypted`、`pdf_parse_failed`、`docx_parse_failed`、`xlsx_encrypted`、`xlsx_parse_failed`、`image_parse_failed`、`ocr_unavailable`、`ocr_failed`、`parse_failed`；错误和警告均做诊断清洗，不包含本机绝对路径。
- **大文档分段**：PDF 逐页提取，结果带 `pages`（`page` 从 1 开始，扫描页带 `ocr: true`）；XLSX 逐工作表提取，结果带 `sheets`（`index` 从 0 开始、`name`、`rowCount`、`columnCount`）；合并 `text` 附 `[第 N 页]` 或 `【工作表：名称】` 标记。总文本最多 2,000,000 字符，超长时截断并在 `metadata.truncated` 与 `warnings` 标记。
- **OCR**：支持 PNG/JPG/JPEG/BMP/WebP/TIFF 图片，以及只有图像对象的扫描版 PDF（用 `pdfjs-dist` 图像对象解码后转 BMP 交给 Tesseract）。中文与英文模型分别识别并选取置信度更高的结果，避免中英混排顺序导致中文被英文模型误识；低于 60% 置信度时写入警告。OCR 在进程内用串行队列执行，避免多个 WASM Worker 同时占用大量内存；解析结束立即终止 Worker。

### 解析库与本地资产选择

| 格式 | 依赖 | 实现与资产 |
| --- | --- | --- |
| TXT / MD / Markdown / CSV / JSON / LOG / YAML / XML / HTML | Node 内置 `TextDecoder` | 原生解码（支持 UTF-8/UTF-16 BOM），不做 CDN 或远程调用 |
| PDF | `pdfjs-dist@6.3.289`（legacy Node 构建） | `pdfjs-dist/legacy/build/pdf.mjs` 逐页 `getTextContent`；`GlobalWorkerOptions.workerSrc` 指向本地解析出的 `legacy/build/pdf.worker.mjs`；`cmaps/`、`standard_fonts/`、`wasm/` 全部使用本地路径；不导入 `@napi-rs/canvas` |
| DOCX | `mammoth@1.13.1` | `mammoth.extractRawText({ buffer })`，`messages` 映射为警告 |
| XLSX | `node-xlsx@0.25.0` | 校验 OOXML ZIP 特征后 `parse(buffer, { type: 'buffer', cellDates: true })`，按工作表生成制表符分隔文本 |
| 图片 / 扫描 PDF OCR | `tesseract.js@7.0.0` + `@tesseract.js-data/eng@1.0.0` + `@tesseract.js-data/chi_sim@1.0.0` | `tesseract.js` 本地 Node Worker + `tesseract.js-core`（WASM，本地传递依赖）；首次 OCR 把两个 npm 包内的 `4.0.0_best_int/*.traineddata.gz` 复制到插件数据目录 `ocr/lang/`，Worker 缓存写入 `ocr/cache/`；`langPath`、`cachePath`、`workerPath` 全部显式本地化，无运行时 CDN 依赖 |

以上全部为纯 JavaScript / WASM 实现，没有新增 node-gyp 原生编译依赖，也没有 `.node` 编译步骤。`pdfjs-dist` 的 optional 依赖 `@napi-rs/canvas` 仅用于渲染画布，本插件的文本提取、扫描页图像对象读取与 OCR 均不导入它，缺少该可选包不影响解析。

### DocumentParser 的解析选项

`new DocumentParser({ dataDir, ocrLanguages = ['eng', 'chi_sim'], maxChars = 2_000_000, ocr = true })`：

- `dataDir`：插件数据目录，OCR 语言数据与缓存放在其 `ocr/` 子目录；
- `ocrLanguages`：默认 `['eng', 'chi_sim']`，Worker 路径/语言文件缺失时返回 `ocr_unavailable`；
- `maxChars`：合并文本上限，方便测试截断；
- `ocr: false`：跳过 OCR 并把图片/扫描 PDF 标记为 `pending-ocr`（用于无 OCR 环境降级与重新解析恢复）。

## 文档模型与解析状态

数据保存在插件自己的可写目录 `$DSH_HOME/storages/ops-docs-platform/`（`DSH_HOME` 未设置时为 `~/.dsh`），不使用仓库路径或硬编码本机绝对路径：

- `index.json`：`{ version: 1, documents: [], knowledge: [] }` 元数据索引（轻量 JSON，无原生编译依赖；临时文件 + 重命名原子写入，串行队列防并发覆盖；损坏索引会改名为 `index.corrupt-<时间戳>.json` 后以空库启动）。
- `files/<文档 id><扩展名>`：文档原始字节（blob），扩展名由服务端校验/推导，路径由随机 id 生成，不接受用户路径。
- `texts/<文档 id>.txt`：合并后的可搜索提取文本，最多保留前 2,000,000 个字符。
- `texts/<文档 id>.parse.json`：PDF 页 / XLSX 工作表分段 sidecar（含每段文本、OCR 标记与行列数），仅在需要分段时写入。
- `cache/parse/<sha256>.json`：按内容 SHA-256 缓存的解析结果（仅缓存成功或空文本结果；失败/待 OCR 不缓存）。
- `ocr/lang/`、`ocr/cache/`：从本地 npm 语言包复制出的 `eng/chi_sim.traineddata.gz` 与 Tesseract 未压缩缓存。

### 文档字段

| 字段 | 说明 |
| --- | --- |
| `id` | `doc_<uuid>` |
| `name` | 显示文件名（去除路径分隔符与控制字符，最长 180 字符） |
| `category` | 分类，默认 `未分类`（平台下载默认 `设备说明书`），最长 64 字符 |
| `tags` | 标签数组，去重，最多 20 个、每个最长 40 字符 |
| `classification` | 密级：`public` / `internal` / `secret` / `confidential`，默认 `internal` |
| `status` | 文件可用状态：`ready`，或等待 OCR 时的 `text-pending` |
| `source` | `upload`（本地上传）或 `platform`（平台下载） |
| `size` | 字节数，本地上传/平台导入上限 10 MB |
| `createdAt` / `updatedAt` | ISO 时间字符串 |
| `blobRef` | 相对引用 `files/<id><扩展名>`（不是绝对路径） |
| `textRef` / `parseRef` | 相对引用 `texts/<id>.txt` / `texts/<id>.parse.json` 或 `null` |
| `textStatus` | `extracted`（解析成功）/ `failed`（解析失败）/ `pending-ocr`（等待 OCR）/ `empty`（空文本）/ `unsupported`（不支持）；旧数据中的 `pending` 按等待 OCR 兼容展示 |
| `textMessage` | 解析状态/错误说明（中文，经清洗不含路径） |
| `textChars` | 已提取字符数 |
| `contentHash` | 原始文件字节的 SHA-256（十六进制），用于重复文件缓存 |
| `parseCached` | 本次是否为哈希缓存命中（重新解析后为 `false`） |
| `warnings` | 解析警告数组（OCR 置信度、扫描页提示、表格空表、库消息等，最多 20 条） |
| `parseMetadata` | 解析元数据 `{ format, extension, truncated, pageCount?, sheetCount?, ocrPages?, ocrLanguages?, ocrConfidence?, info? }` |
| `pageCount` / `sheetCount` | 总页数（PDF/图片）与工作表数（XLSX），其他格式为 0 |
| `device` | 可选关联设备 `{ id: number \| string \| null, name: string }` 或 `null`；ID 支持正整数或平台字符串标识（如 `sHzTJZ9knE`，最长 128 字符），纯数字字符串归一化为正整数 |
| `platformFileId` | 平台下载来源的文件 id（字符串）或 `null` |
| `extractedText` / `segments` | 仅在文档详情 API/工具中按需读取；详情列表 `segments` 提供 `page-<n>` 与 `sheet-<index>` 分段索引，可通过 `segment` 参数只取某一段，避免一次性塞满上下文 |

支持的本地文件类型：`txt`、`md`、`markdown`、`json`、`csv`、`log`、`yaml`、`yml`、`xml`、`html`、`htm`（原生文本）；`pdf`、`docx`、`xlsx`（结构化解析）；`png`、`jpg`、`jpeg`、`bmp`、`webp`、`tif`、`tiff`（OCR）。平台下载文件按返回文件名、`Content-Type` 或魔数推导扩展名；无法识别时以 `.bin` 保存并标记 `textStatus: 'unsupported'`，不影响下载与设备绑定。其他类型本地上传返回 `code=400`。

### 解析缓存与重新解析

- 上传/平台下载先计算 SHA-256，再查 `cache/parse/<sha256>.json`；命中时复用文本、分段、元数据与警告并设置 `parseCached: true`，不重复执行解析或 OCR。
- 同一内容以不同文件名再次导入会生成独立文档记录（各自保留分类、密级、设备绑定与删除生命周期），但解析结果复用缓存。
- `POST /documents/:id/reparse` 与面板“重新解析”绕过缓存重新执行 `DocumentParser.parse`，原子替换 `texts/<id>.txt`、分段 sidecar 与 `index.json` 字段，并刷新缓存（成功/空文本时）；失败或待 OCR 会更新状态与警告，不会伪造成功。
- 手动条目的 `pageNumber`/`sheetName` 为 `null`；重新解析文档不会自动删除已提取知识条目，重新调用“提取知识”会替换该文档此前的 `extracted` 条目并保留原 `sourceDocumentId` 与位置。

## 知识条目模型

| 字段 | 说明 |
| --- | --- |
| `id` | `kn_<uuid>` |
| `title` | 标题（最长 200 字符） |
| `category` | 分类（默认 `未分类`，提取时继承来源文档分类） |
| `tags` | 标签数组（提取时继承来源文档标签） |
| `sourceDocumentId` / `sourceDocumentName` | 来源文档 id/名称，手工创建可为 `null` |
| `pageNumber` / `sheetName` | 提取条目的页码（PDF/图片，从 1 开始）或工作表名（XLSX）；手工/纯文本条目为 `null` |
| `content` | 正文（最长 200,000 字符） |
| `origin` | `manual`（手工录入）或 `extracted`（文档提取） |
| `createdAt` / `updatedAt` | ISO 时间字符串 |

知识提取规则：优先按 Markdown 标题（`#` 到 `######`）分段并保留页/工作表边界；标题前正文作为“概述”；没有 Markdown 标题时按空行分段并按长度合并为最多约 1,200 字符的片段。逐页/逐工作表提取时，每个条目保留来源文档 id/名称以及 `pageNumber` 或 `sheetName`。单次最多 50 条，每条正文最多 20,000 字符。对同一文档重复提取会替换该文档此前的 `extracted` 条目，保留手工条目。删除来源文档不会删除知识条目（`getKnowledge` 返回 `sourceDocumentAvailable: false`，界面标注“来源文档已删除”）。

## 面板功能

侧栏入口“文档资料库”（`sidebar.panellist`，`order: 21`，与维保面板 `order: 20` 一致的后台管理风格），顶部标签页切换：

- **文档中心**：搜索（名称/内容/标签）、分类/密级/来源筛选、分页、统计卡片、导入本地文档、从平台下载说明书、文档卡片操作（查看详情与提取文本、下载、提取知识、重新解析、删除）。文档卡片与标题显示解析状态胶囊：`解析成功` / `解析失败` / `待 OCR 识别` / `无文本` / `不支持提取`，并展示解析提示、页数/工作表数与缓存命中说明；失败/待 OCR 带警告样式。详情弹窗展示元数据、警告、页/工作表分段列表（可切换只查看某一页/某一工作表文本）、完整/分段文本、解析元数据与“重新解析”“应用到对话（文档摘要）”。导入弹窗的“关联设备 ID”支持正整数或平台字符串标识（如 `sHzTJZ9knE`），`accept` 与提示列出 pdf/docx/xlsx/图片等格式。未加载/未登录维保平台时“从平台下载说明书”按钮禁用并显示原因提示，同时隐藏批量能力（本插件没有任何批量下载入口）。
- **从平台下载说明书**：弹窗中刷新平台登录状态，可按设备名称查询维保平台设备并点击关联（`deviceId` / `deviceName` 也可手工填写；`deviceId` 支持数字 ID 或平台字符串标识），输入单个平台文件 ID，选择分类/标签/密级后调用 `maintenancePlatform.downloadFile(id)`，保存到本地文档库、绑定设备并在 Host 解析文本（PDF/DOCX/XLSX/图片 OCR；同一内容命中哈希缓存）。文件 ID 来自维保面板设备记录里的说明书元数据，不自动遍历或批量下载。`20202`/`401` 会提示并在维保面板重新登录后重试；网络错误显示统一错误消息。
- **知识资料库**：搜索（标题/内容/标签/来源文档）、分类筛选、分页；手工新建/编辑/删除条目；从已解析文本/OCR 的文档批量提取（“从文档提取”弹窗或文档卡片“提取知识”），提取条目展示页码或工作表位置；查看条目详情、位置与“查看原文”（打开来源文档详情，来源文档缺失时标注）；“应用到对话”和“复制引用”。
- **应用到对话**：知识引用格式为带标题、分类/标签、来源文档、页码/工作表位置与正文的纯文本块；文档摘要格式为文档名称、分类/标签/设备、解析状态、页数/工作表数与最多 1,200 字文本摘录。面板通过注入的 `addToConversation` 调用 DSH 现有输入框草稿初始化接口 `ctx.uiWorkspace.startSession(undefined, { prompt, whenDraftExists: 'append' })`，把纯文本预填到当前/最近工作区的新会话输入框草稿中，不自动发送、不伪造系统消息、不发送原始文件字节/Base64/blob；若该回调或接口不可用，则退回复制引用到剪贴板并提示用户手动粘贴（`navigator.clipboard` 不可用时使用选区复制回退）。知识引用当前是文本预填，不是 DSH 附件/引用 chip 类型；待 DSH 提供公开的附件引用 API 后再接入。

面板样式复用 `--dsw-alias-*` 主题变量，仅在面板内注入作用域 `dsh-docs-*` 样式，不覆盖 Ops-Space 品牌、静态皮肤或全局设置。

## Host HTTP API

前缀 `/ops-docs-platform/api`，`kind: 'prefix'`，`auth: 'required'`（继承 DSH Web 登录校验）。除下载文件流外均返回 JSON `{ code, msg, data? }`；业务失败沿用 HTTP 200 + 业务 `code`，协议错误返回对应 HTTP 状态（`400`/`403`/`404`/`405`/`413`/`415`/`500`）。修改类请求拒绝 `Sec-Fetch-Site: cross-site`。所有响应不包含绝对文件路径、Token 或密码。

| 方法与路径 | 说明 |
| --- | --- |
| `GET /state` | 文档数、知识数、分类/标签汇总、最近更新时间与 `platform` 状态（同 `/platform/status` 的 `data`） |
| `GET /documents?query=&category=&tag=&classification=&source=&deviceId=&limit=&offset=` | 文档列表/搜索；`data: { items, total, limit, offset, facets }`；包含 `textStatus`、`warnings`、`parseMetadata`、`pageCount`、`sheetCount`、`parseCached`、`contentHash`；搜索命中项带 `snippet` |
| `POST /documents` | 导入本地文档：`{ name, contentBase64, category?, tags?: string[] \| 逗号分隔字符串, classification?, deviceId?, deviceName? }`；请求体上限 16 MiB，文件上限 10 MiB；导入后在 Host 解析并返回文档元数据（不含 bytes/路径） |
| `GET /documents/:id?segment=page-1` | 文档详情，含 `extractedText`、`segments`（`[{ id, kind, page, sheet, index, chars, ocr?, rowCount?, columnCount? }]`）、`selectedSegment`、`extractedTextTruncated`、`extractedTextChars`、`totalTextChars`；`segment` 为 `page-<n>` 或 `sheet-<index>`，未找到返回业务 `404` |
| `PATCH /documents/:id` | 更新 `name?`、`category?`、`tags?`、`classification?`、`device?: { id?, name? } \| null`（或用 `deviceId`/`deviceName`） |
| `POST /documents/:id/reparse` | 绕过哈希缓存重新解析原文件并更新 `textStatus`/`textMessage`/`warnings`/分段/`parseCached: false`；请求体可为空 |
| `DELETE /documents/:id` | 删除文档元数据与 blob/text/分段文件；保留知识条目与哈希缓存 |
| `GET /documents/:id/download` | 成功返回 `200` 文件流（带 `Content-Disposition: attachment`），不存在返回 `404` JSON；不暴露存储路径 |
| `POST /documents/:id/extract-knowledge` | 从已解析文档按页/工作表提取/替换知识条目：`{ category?, tags? }`；无可提取文本/失败/待 OCR 返回 `409` 并说明原因，无结果返回 `422` |
| `GET /knowledge?query=&category=&tag=&sourceDocumentId=&limit=&offset=` | 知识列表/搜索；`data: { items, total, limit, offset, facets }`；列表项含 `pageNumber`、`sheetName`、`contentPreview` 与 `contentChars` |
| `POST /knowledge` | 手工新建：`{ title, content, category?, tags?, sourceDocumentId? }`（`pageNumber`/`sheetName` 为 `null`） |
| `GET /knowledge/:id` | 知识详情（完整 `content`、`pageNumber`、`sheetName`、`sourceDocumentAvailable`） |
| `PATCH /knowledge/:id` | 更新 `title?`、`content?`、`category?`、`tags?`（保留来源位置） |
| `DELETE /knowledge/:id` | 删除知识条目 |
| `GET /platform/status` | `{ available, authenticated, status, account: { accountMasked?, userName?, companyName?, roleName? } \| null, message? }`，无 Token/密码 |
| `GET /platform/devices?pageNo=&pageSize=&deviceName=` | 经 `maintenancePlatform.findDevicePage` 查询并投影为 `{ records: [{ id, name, deviceName, deviceStatus, projectName }], total, pages, current, size }`；未加载返回 `503`，已过期/未登录返回 `20202`/`401` |
| `POST /import-platform-file` | 显式下载单个平台文件：`{ fileId, name?, category?, tags?, classification?, deviceId?, deviceName? }`；经 `maintenancePlatform.downloadFile(fileId)` 下载并保存、提取文本、绑定设备（同内容命中哈希缓存）；返回文档元数据（不含 bytes/Token/绝对路径） |

所有 `deviceId` 参数与文档 `device` 字段均接受正整数或平台字符串标识（去除首尾空白，最长 128 字符，拒绝控制字符、零/负数及纯数字非正值；纯数字字符串归一化为正整数）；`GET /documents?deviceId=sHzTJZ9knE` 同样按字符串筛选。

## 模型工具

通过 `ctx.tools.register` 注册，均返回 `{ code, msg, data? }`；参数错误、未登录、认证失效、网络故障或平台错误以可读 `code`/`msg` 返回，不抛未处理异常。工具结果不包含密码、Token、文件字节、绝对路径或 `blobRef`。

| 工具 | 参数 | 说明 |
| --- | --- | --- |
| `docsList` | `query?`、`category?`、`tag?`、`classification?`、`source?`、`deviceId?`、`limit?`（1–100，默认 50）、`offset?` | 只读列出本地文档元数据（含解析状态/警告/页数/工作表数/缓存标记） |
| `docsSearch` | `query`（必填，空格分词全部匹配）、`scope?: 'documents' \| 'knowledge' \| 'all'`、`category?`、`tag?`、`limit?`（1–50，默认 10） | 只读搜索文档与知识条目，返回带 `snippet` 的摘要 |
| `docsGetKnowledge` | `id?`、`query?`、`category?`、`tag?`、`sourceDocumentId?`、`limit?`、`offset?` | 只读；给 `id` 返回完整条目（正文超过 20,000 字符截断并标记 `contentTruncated`），含 `pageNumber`/`sheetName`；否则返回摘要列表 |
| `docsGetDocument` | `id`（必填）、`includeText?`（默认 `true`）、`maxChars?`（100–50,000，默认 12,000）、`segment?`（如 `page-1` / `sheet-0`） | 只读；返回文档元数据、解析警告、`segments` 分段索引与按上限截断的文本；传 `segment` 时只返回该页/该工作表文本 |
| `docsImportPlatformFile` | `fileId`（正整数或数字字符串，必填）、`name?`、`category?`、`tags?`、`classification?`、`deviceId?`、`deviceName?` | 写操作；仅按用户显式请求下载单个平台文件并保存、Host 解析、绑定设备，不批量、不自动重试；未登录/失效/网络错误分别返回 `503`/`401`/`20202`/`502` |

工具的 `deviceId` 参数与 HTTP/服务一致，接受正整数或平台字符串标识。

## 安全与范围

- 不保存维保平台账号、密码或 Token；不复制维保插件登录逻辑；平台相关能力仅经 `maintenancePlatform` 服务。
- 所有文件名在服务端去除路径与控制字符；blob/text/分段/缓存文件名仅由随机 id、受控扩展名或 SHA-256 十六进制组成；数据目录与绝对路径只在 Host 内部使用，不写入 HTTP JSON、工具结果、UI、警告或日志。
- 解析库与 OCR 资产全部本地化：不访问 CDN、不在 `pnpm install` 下载语言包或 Worker、不在仓库/用户目录写入 Tesseract 缓存（显式指向插件数据目录的 `ocr/cache`）；Worker 与语言数据解析偏好 Electron 的 `app.asar.unpacked` 路径。
- 解析失败/加密文件/损坏文件返回 `textStatus: 'failed'`、非空 `warnings` 与可读 `textMessage`；等待 OCR 返回 `pending-ocr`；空文本返回 `empty`；不支持类型返回 `unsupported`；不会把失败报告为成功。
- 平台下载仅在用户点击或模型按显式单文件请求调用时执行一次；没有批量下载、后台轮询或自动重试。本地上传/平台导入单文件上限 10 MB；知识正文上限 200,000 字符；提取文本上限 2,000,000 字符。
- 未引入 `dsh-brand-studio`、`dsh-myskin`、`dsh-no-login`、`@jingyun-ai/jingyun-dsh` 等已移除插件；未移植 Electron 壳、模型管理/Ollama/通义/Ops Agent、传感器/排班/机器人、内部消息/审批、演示数据、会话统计或整应用自检/清缓存/导出日志/诊断；未在 DSH 全局设置中增加项。
- 所有消息/提示为数据驱动，面板文案经 `locale` 字典（中文/英文）提供；Host 返回的错误/状态 `msg` 为中文。

## 已完成与暂缓

已完成：

- 标准 DSH Bundle 清单、`cordis.patch.yml`、`locale` 与 `icon` 导出，可被 profile 标准加载；
- Host 侧 `DocumentParser`：格式检测、TXT/MD/CSV/JSON 原生解析、PDF 逐页解析、DOCX 原始文本提取（mammoth）、XLSX 逐工作表解析、图片与扫描版 PDF 本地中英文 OCR、分段输出、错误/警告结构化返回；
- 本地安装与按需 OCR：`tesseract.js` Worker/WASM 核心/语言包全部来自本地 npm 依赖，首次 OCR 复制到插件数据目录，无 CDN 请求；`pnpm-workspace.yaml` 拒绝 tesseract 的捐赠 postinstall；
- SHA-256 解析缓存与“重新解析”接口；重复文件复用缓存并保留独立文档记录/设备绑定；失败/待 OCR 不缓存；
- 从分段文本提取知识条目并保留 `sourceDocumentId` 与 `pageNumber`/`sheetName`；知识引用/文档摘要预填输入框（仅文本，不含二进制）；
- `maintenancePlatform` 可选依赖接入与降级：未加载/未登录时本地文档、解析与知识库正常；已加载已登录时设备查询与单文件说明书导入、设备绑定、解析与统一错误码处理；
- 文档列表/搜索/分类/标签/密级/来源/设备筛选、详情/分段查看、下载、元数据更新、删除、重新解析；
- 5 个模型工具与同源认证 HTTP API，结果不含路径/密文/二进制；
- 侧栏“文档资料库”面板（文档中心 / 知识资料库）、解析状态胶囊、警告展示、分段切换、重新解析、响应式与明暗主题变量适配；
- 自动化测试 `test/docs.test.mjs`（解析器、OCR、缓存、重新解析、分段知识位置、HTTP 桥、工具、降级、真实 `maintenancePlatform` 契约、本地资产/清单卫生）。

暂缓 / 已知限制：

- 旧格式 `.doc`/`.xls` 未接入解析（仅支持 `.docx`/`.xlsx`）；加密 PDF/XLSX 返回失败状态，不提供密码输入。
- OCR 扫描版 PDF 只处理由 PDF 图像对象提供的常见嵌入图像（JPEG/Flate 等解码为位图）；CCITT/JBIG2 等特殊二值编码或纯矢量扫描页可能无法识别，会保留待 OCR/失败提示与警告。
- 单次知识提取最多 50 条、每条正文最多 20,000 字符；文本超长按 2,000,000 字符截断并提示；OCR 在单 Host 进程中串行执行，大图片/多页扫描件耗时较长。
- 文档内容搜索为 JSON 索引 + 文本文件线性扫描，未建立全文倒排索引或向量检索，适合中等规模本地资料库。
- “应用到对话”为输入框引用文本预填 + 复制回退，未接入附件/chip 引用（待 DSH 提供公开 API）。
- “从平台下载说明书”需要用户从维保面板设备记录获取平台文件 ID；本插件提供设备查询用于绑定，但不抓取设备记录中的文件列表，也不自动批量导入。
- Ops-Space 桌面打包 profile 尚未自动集成此 Bundle；后续打包集成步骤见下节。

## 验证

在仓库根目录运行：

```sh
node --test plugins/ops-docs-platform/dsh-docs-bundle/test/docs.test.mjs
```

测试覆盖（21 项）：`DocumentParser` 对真实 fixture（txt/md/csv/json/两页 PDF/DOCX/两工作表 XLSX）的格式检测与解析、错误/警告与截断、本地 OCR（中英文 PNG 与扫描版 PDF）与本地资产可达性、上传/平台下载后解析状态、损坏文件失败状态、哈希缓存复用与重新解析绕过、OCR 待处理状态与重新解析恢复、平台未加载/已登出时本地解析/OCR 可用、分段知识提取与页码/工作表位置、重复提取替换与手工条目保留、HTTP 桥（上传、详情、分段、重新解析、下载流、协议错误、跨站拒绝、无绝对路径/密钥泄漏）、工具结构化返回与脱敏、真实 `MaintenanceService` + `createMaintenancePlatformService` 契约联调、`bundle.apply` 注册 5 个工具和认证前缀路由，以及清单/导入/本地路径/静态依赖卫生。

## 后续打包/Electron 集成需要做什么

1. 在 Ops-Space 使用的 profile 的 `package.json` 增加依赖（本地开发使用链接到插件目录，例如 `link:` 到本仓库插件目录，不要在源码中写死本机绝对路径）并把 `@local/dsh-docs-bundle` 加入 `dsh.profile.bundles`（排在 `@deepseek-ai/dsh-web-app`、`@deepseek-ai/dsh-desktop-host` 与 `@local/dsh-ping-bundle` 之后）。
2. 确保 profile/安装包闭包包含插件 `dependencies`：`pdfjs-dist`、`mammoth`、`node-xlsx`、`tesseract.js`、`tesseract.js-core`、`@tesseract.js-data/eng`、`@tesseract.js-data/chi_sim`（`pnpm install` 会按本插件 `package.json` 与更新后的 `pnpm-lock.yaml` 安装；不要只复制插件源码而漏掉 `node_modules` 依赖闭包）。
3. Electron 使用 asar 打包时，把以下 Worker/WASM/数据文件解包到 `app.asar.unpacked`（或确保 asar 内可被 Node Worker 读取）：`node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs`、`node_modules/pdfjs-dist/cmaps`、`node_modules/pdfjs-dist/standard_fonts`、`node_modules/pdfjs-dist/wasm`、`node_modules/tesseract.js/src/worker-script/node/index.js`、`node_modules/tesseract.js-core`、`node_modules/@tesseract.js-data/eng`、`node_modules/@tesseract.js-data/chi_sim`。`src/parser.js` 的本地路径解析会自动优先使用 `app.asar.unpacked` 中存在的对应文件，Worker 路径与 PDF 资产目录均由本地 `require.resolve`/`import.meta` 推导，不写死本机路径；OCR 语言数据首次使用时从本地 npm 包复制到 `$DSH_HOME/storages/ops-docs-platform/ocr/lang/`，不访问 CDN。`pdfjs-dist` 的 optional `@napi-rs/canvas` 不需要且不被导入。
4. 确认 `package.json` `files` 包含 `index.js`、`src`（含 `src/parser.js`）、`client.js`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、`README.md`，且加入桌面 runtime tree 的文件/链接没有额外符号链接或不受支持的文件系统项，避免 `verifyDesktopRuntime` 报 unsupported filesystem entry/integrity 错误。
5. 重新执行 `pnpm install` 更新锁文件（workspace 已包含 `plugins/*/*`；`pnpm-workspace.yaml` 已拒绝 `tesseract.js` 捐赠 postinstall），并在 Ops-Space 启动后确认侧栏出现“文档资料库”且插件管理页显示中文/英文标题、描述与图标。
6. 联调路径：未登录维保平台时验证本地上传 txt/md/pdf/docx/xlsx/扫描图片解析、OCR、分段查看、知识提取与应用到对话、平台按钮禁用提示；在维保平台登录后验证设备查询、单文件说明书下载、设备绑定、Host 解析与 `20202`/`22002`/网络错误提示；确认 UI、日志、工具结果与警告中无密码/Token/本机绝对路径，无 `verifyDesktopRuntime` 错误。
