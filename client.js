window.__ModuleLoader__.load({
  id: '@local/dsh-docs-bundle',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useRef, useState } = React
    const h = React.createElement

    const NS = 'docs-library'
    const PANEL_ID = 'docs-library'
    const API_BASE = '/ops-docs-platform/api'
    const PAGE_SIZE_OPTIONS = [10, 20, 50]
    const CLASSIFICATIONS = ['public', 'internal', 'secret', 'confidential']
    const CLASS_KEYS = {
      public: 'docs.class.public',
      internal: 'docs.class.internal',
      secret: 'docs.class.secret',
      confidential: 'docs.class.confidential',
    }
    const SOURCE_KEYS = {
      upload: 'docs.source.upload',
      platform: 'docs.source.platform',
    }

    const zh = {
      'nav.title': '文档资料库',
      'page.eyebrow': 'OPS-SPACE · 文档资料库',
      'page.title': '文档资料库',
      'page.subtitle': '本地文档资料库与知识条目；平台说明书下载仅在维保平台已登录时按需执行，不自动批量下载。',
      'footer.note': '文档与索引保存在插件自己的 DSH 数据目录；面板与工具不展示账号密码、Token 或本机绝对路径。',
      'tabs.aria': '资料库视图',
      'tabs.documents': '文档中心',
      'tabs.knowledge': '知识资料库',
      'common.loading': '正在加载…',
      'common.search': '搜索',
      'common.dash': '—',
      'common.all': '全部',
      'common.unknown': '未知',
      'common.listSeparator': '、',
      'common.retry': '重试',
      'common.refresh': '刷新',
      'common.close': '关闭',
      'common.cancel': '取消',
      'common.save': '保存',
      'common.saving': '正在保存…',
      'common.delete': '删除',
      'common.edit': '编辑',
      'common.view': '查看',
      'common.download': '下载',
      'common.actions': '操作',
      'error.unknown': '操作失败，请稍后重试',
      'error.localBridge': '无法连接本地 Host 服务，请重试',
      'error.withCode': '{msg}（code {code}）',
      'error.loadFailed': '加载失败',
      'stats.documents': '本地文档',
      'stats.knowledge': '知识条目',
      'stats.platform': '维保平台',
      'platform.unavailable.short': '维保平台未加载',
      'platform.anonymous.short': '维保平台未登录',
      'platform.authenticated.short': '维保平台已登录',
      'platform.expired.short': '维保平台登录失效',
      'platform.checking': '正在检查维保平台状态…',
      'platform.hint.unavailable': '维保平台插件未加载，平台说明书下载已禁用；本地文档与知识库仍可正常使用。',
      'platform.hint.anonymous': '尚未登录维保平台，请先在“维保平台”面板登录后再下载说明书；本地文档与知识库仍可正常使用。',
      'platform.hint.expired': '维保平台登录已失效，请先在“维保平台”面板重新登录后再下载说明书；本地文档与知识库仍可正常使用。',
      'platform.hint.ready': '维保平台已加载并登录，可按需下载单份说明书并绑定设备。',
      'platform.noCredentials': '本插件不读取或保存维保平台账号和 Token，统一使用共享 maintenancePlatform 服务。',
      'platform.modal.title': '从维保平台下载说明书',
      'platform.modal.subtitle': '通过共享 maintenancePlatform.downloadFile 下载单个文件并保存到本地文档库。',
      'platform.modal.blocked': '当前无法从平台下载，请先确认维保平台插件已加载并登录。',
      'platform.modal.invalidFileId': '请输入正整数的平台文件 ID',
      'platform.defaultCategory': '设备说明书',
      'platform.modal.done': '已从维保平台下载到本地文档库',
      'platform.modal.expired': '维保平台登录已失效，请先在维保平台面板重新登录。',
      'platform.modal.relogin': '未登录或登录已失效，请先在维保平台面板登录后再试。',
      'platform.field.fileId': '平台文件 ID',
      'platform.field.fileIdPlaceholder': '请输入设备说明书对应的文件 ID（正整数）',
      'platform.field.fileIdHint': '文件 ID 来自设备记录中的说明书元数据；仅下载这一个文件，不自动批量下载。',
      'platform.field.name': '本地文档名称（可选）',
      'platform.field.namePlaceholder': '留空时使用平台返回的文件名',
      'platform.field.deviceId': '设备 ID（可选）',
      'platform.field.deviceIdPlaceholder': '设备数字 ID 或字符串标识',
      'platform.field.deviceName': '设备名称（可选）',
      'platform.action.download': '下载说明书',
      'platform.action.downloading': '正在下载说明书…',
      'platform.device.title': '关联设备',
      'platform.device.searchPlaceholder': '按设备名称查询平台设备（可选）',
      'platform.device.search': '查询设备',
      'platform.device.empty': '未查询到设备，可直接填写下方设备 ID 与名称。',
      'platform.device.loading': '正在查询设备…',
      'platform.device.selectHint': '点击设备进行关联（可选）',
      'platform.device.selected': '已选设备：{name}（{id}）',
      'platform.device.page': '第 {current} / {pages} 页',
      'platform.device.prev': '上一页',
      'platform.device.next': '下一页',
      'docs.upload.open': '导入本地文档',
      'docs.platform.open': '从平台下载说明书',
      'docs.searchPlaceholder': '按名称、内容、标签搜索文档…',
      'docs.filter.category': '全部分类',
      'docs.filter.classification': '全部密级',
      'docs.filter.source': '全部来源',
      'docs.filter.reset': '重置筛选',
      'docs.source.upload': '本地上传',
      'docs.source.platform': '平台下载',
      'docs.class.public': '公开',
      'docs.class.internal': '内部',
      'docs.class.secret': '秘密',
      'docs.class.confidential': '机密',
      'docs.status.ready': '可用',
      'docs.status.pending': '待解析',
      'docs.parse.extracted': '解析成功',
      'docs.parse.failed': '解析失败',
      'docs.parse.pendingOcr': '待 OCR 识别',
      'docs.parse.empty': '无文本',
      'docs.parse.unsupported': '不支持提取',
      'docs.parse.pending': '待解析',
      'docs.text.extracted': '解析成功，已提取 {count} 字',
      'docs.text.failed': '解析失败，请查看提示或重新解析',
      'docs.text.pendingOcr': '等待 OCR 识别文本，可稍后重新解析',
      'docs.text.pending': '等待文本解析，可稍后重新解析',
      'docs.text.unsupported': '该文件类型暂不支持文本提取',
      'docs.text.empty': '未检测到可提取文本',
      'docs.text.none': '暂无提取文本',
      'docs.warnings.title': '解析提示',
      'docs.meta.pages': '{count} 页',
      'docs.meta.sheets': '{count} 个工作表',
      'docs.meta.cached': '已复用相同内容的解析缓存',
      'docs.meta.ocrPages': '其中 OCR {count} 页',
      'docs.segments.title': '分段（按页 / 工作表）',
      'docs.segment.page': '第 {page} 页',
      'docs.segment.sheet': '工作表：{name}',
      'docs.segment.ocr': 'OCR',
      'docs.segment.selected': '当前仅显示分段：{label}',
      'docs.segment.all': '查看全文',
      'docs.loading': '正在加载文档…',
      'docs.empty': '暂无本地文档',
      'docs.emptyHint': '可导入 txt、md、csv、json、pdf、docx、xlsx 或图片；文档在 Host 侧提取文本，扫描件自动 OCR 并按页/工作表分段。',
      'docs.loadFailed': '文档列表加载失败',
      'docs.field.category': '分类',
      'docs.field.name': '名称',
      'docs.field.size': '大小',
      'docs.field.updated': '更新时间',
      'docs.field.created': '创建时间',
      'docs.field.tags': '标签',
      'docs.field.device': '关联设备',
      'docs.field.pages': '页数',
      'docs.field.sheets': '工作表数',
      'docs.field.platformFile': '平台文件 ID',
      'docs.field.classification': '密级',
      'docs.field.source': '来源',
      'docs.field.status': '状态',
      'docs.field.blobRef': '存储引用',
      'docs.action.view': '查看',
      'docs.action.download': '下载',
      'docs.action.extract': '提取知识',
      'docs.action.reparse': '重新解析',
      'docs.action.apply': '应用到对话',
      'docs.action.delete': '删除',
      'docs.action.extractDisabled': '该文档暂无可提取文本',
      'docs.extracting': '正在提取…',
      'docs.reparsing': '正在重新解析…',
      'docs.reparse.done': '已重新解析文档',
      'docs.reparse.failed': '重新解析失败，请查看解析提示',
      'docs.apply.done': '已将文档摘要预填到当前会话输入框（未自动发送）。',
      'docs.summary.heading': '【文档摘要】{name}',
      'docs.summary.status': '解析状态：{value}',
      'docs.summary.pages': '页数：{count}',
      'docs.summary.sheets': '工作表数：{count}',
      'docs.summary.device': '设备：{value}',
      'docs.summary.excerpt': '文本摘录：',
      'docs.summary.noExcerpt': '（暂无提取文本）',
      'docs.device.none': '未绑定设备',
      'docs.device.label': '{name}（{id}）',
      'docs.device.labelIdOnly': '设备 {id}',
      'docs.upload.title': '导入本地文档',
      'docs.upload.file': '选择文件',
      'docs.upload.fileHint': '支持 txt、md、markdown、json、csv、log、yaml、yml、xml、html、pdf、docx、xlsx、png、jpg、jpeg、bmp、webp、tif、tiff，单文件不超过 10 MB。',
      'docs.upload.noFile': '请选择要导入的文件',
      'docs.upload.tooLarge': '文件大小超过 10 MB 限制',
      'docs.upload.name': '文档名称',
      'docs.upload.category': '分类',
      'docs.upload.categoryPlaceholder': '例如：设备说明书 / 维保手册',
      'docs.upload.tags': '标签',
      'docs.upload.tagsPlaceholder': '多个标签用逗号分隔',
      'docs.upload.classification': '密级',
      'docs.upload.deviceId': '关联设备 ID（可选）',
      'docs.upload.deviceIdPlaceholder': '如 sHzTJZ9knE 或数字 ID',
      'docs.upload.deviceName': '关联设备名称（可选）',
      'docs.upload.submit': '导入',
      'docs.upload.submitting': '正在导入…',
      'docs.upload.done': '文档已导入',
      'docs.upload.pendingNote': '解析在 Host 侧执行：PDF/DOCX/XLSX 按页/工作表分段提取，图片与扫描版 PDF 使用本地中英文 OCR，可能稍慢。',
      'docs.detail.title': '文档详情',
      'docs.detail.text': '提取文本',
      'docs.detail.loading': '正在加载文档详情…',
      'docs.detail.pending': '等待 OCR 文本识别：当前文件已保存，可稍后重新解析、下载或绑定设备。',
      'docs.detail.truncated': '文本已按长度上限截断，可切换分段查看或使用“重新解析”。',
      'docs.detail.noText': '该文档暂无提取文本。',
      'docs.detail.notFound': '未找到文档',
      'docs.delete.title': '删除文档',
      'docs.delete.message': '确认删除文档“{name}”？文档文件将从本地资料库移除，已提取的知识条目会保留。',
      'docs.delete.confirm': '确认删除',
      'docs.delete.done': '文档已删除',
      'docs.extract.done': '已生成 {count} 条知识条目',
      'docs.extract.doneTruncated': '已生成 {count} 条知识条目（超出上限的片段已忽略）',
      'knowledge.searchPlaceholder': '按标题、内容、标签搜索知识条目…',
      'knowledge.filter.category': '全部分类',
      'knowledge.action.create': '新建知识条目',
      'knowledge.action.extract': '从文档提取',
      'knowledge.action.apply': '应用到对话',
      'knowledge.action.copy': '复制引用',
      'knowledge.action.viewSource': '查看原文',
      'knowledge.action.edit': '编辑',
      'knowledge.action.delete': '删除',
      'knowledge.empty': '暂无知识条目',
      'knowledge.emptyHint': '可手工新建，或从已解析文本/OCR 的文档按标题、段落提取，并保留页码或工作表位置。',
      'knowledge.loading': '正在加载知识条目…',
      'knowledge.loadFailed': '知识条目加载失败',
      'knowledge.origin.manual': '手工录入',
      'knowledge.origin.extracted': '文档提取',
      'knowledge.source.none': '无来源文档',
      'knowledge.source.deleted': '来源文档已删除',
      'knowledge.field.updated': '更新时间',
      'knowledge.field.category': '分类',
      'knowledge.field.tags': '标签',
      'knowledge.field.source': '来源文档',
      'knowledge.field.location': '位置',
      'knowledge.field.origin': '来源方式',
      'knowledge.field.content': '内容',
      'knowledge.location.page': '第 {page} 页',
      'knowledge.location.sheet': '工作表：{name}',
      'knowledge.location.none': '无分页/工作表位置',
      'knowledge.detail.title': '知识条目',
      'knowledge.detail.loading': '正在加载知识条目…',
      'knowledge.detail.notFound': '未找到知识条目',
      'knowledge.delete.title': '删除知识条目',
      'knowledge.delete.message': '确认删除知识条目“{title}”？此操作不可恢复。',
      'knowledge.delete.done': '知识条目已删除',
      'knowledge.editor.createTitle': '新建知识条目',
      'knowledge.editor.editTitle': '编辑知识条目',
      'knowledge.editor.loading': '正在加载…',
      'knowledge.editor.title': '标题',
      'knowledge.editor.titlePlaceholder': '输入知识条目标题',
      'knowledge.editor.category': '分类',
      'knowledge.editor.categoryPlaceholder': '例如：设备维护 / 故障排查',
      'knowledge.editor.tags': '标签',
      'knowledge.editor.tagsPlaceholder': '多个标签用逗号分隔',
      'knowledge.editor.content': '内容',
      'knowledge.editor.contentPlaceholder': '输入知识条目正文',
      'knowledge.editor.creating': '正在创建…',
      'knowledge.editor.created': '知识条目已创建',
      'knowledge.editor.updated': '知识条目已更新',
      'knowledge.editor.titleRequired': '标题不能为空',
      'knowledge.editor.contentRequired': '内容不能为空',
      'knowledge.extract.title': '从文档提取知识条目',
      'knowledge.extract.subtitle': '按页/工作表解析内容并按 Markdown 标题或段落分段；重复提取同一文档会替换此前提取的条目，并保留来源文档与页码/工作表位置。',
      'knowledge.extract.eligible': '可提取',
      'knowledge.extract.pending': '等待解析/OCR',
      'knowledge.extract.noEligible': '暂无可提取文本的文档，请先导入 txt、md、pdf、docx、xlsx 或可 OCR 的图片。',
      'knowledge.extract.loading': '正在加载文档列表…',
      'knowledge.extract.action': '提取',
      'knowledge.extract.extracting': '正在提取…',
      'knowledge.extract.done': '已从文档提取知识条目',
      'notice.applied': '已将知识引用预填到当前会话输入框（未自动发送）。',
      'notice.copied': '已复制知识引用。',
      'notice.copyFailed': '复制失败，请手动选择文本复制。',
      'notice.applyUnavailable': '无法预填到会话输入框，已尝试复制引用。',
      'notice.appliedFallback': '当前无法预填会话输入框，已改为复制引用。',
      'notice.dismiss': '关闭提示',
      'notice.sourceMissing': '来源文档不存在或已被删除。',
      'reference.heading': '【知识引用】{title}',
      'reference.category': '分类：{value}',
      'reference.tags': '标签：{value}',
      'reference.location': '位置：{value}',
      'reference.source': '来源文档：{name}{id}',
      'pager.total': '共 {total} 条',
      'pager.page': '第 {current} / {pages} 页',
      'pager.prev': '上一页',
      'pager.next': '下一页',
      'pager.size': '每页',
      'pager.sizeOption': '{size} 条',
    }

    const en = {
      'nav.title': 'Document library',
      'page.eyebrow': 'OPS-SPACE · DOCUMENTS',
      'page.title': 'Document library',
      'page.subtitle': 'Local documents and knowledge entries. Platform manual downloads run only on request while the maintenance platform is signed in and never download in batches.',
      'footer.note': 'Documents and the index stay in the plugin data directory under DSH home; panels and tools never show passwords, tokens, or absolute local paths.',
      'tabs.aria': 'Library views',
      'tabs.documents': 'Documents',
      'tabs.knowledge': 'Knowledge base',
      'common.loading': 'Loading…',
      'common.search': 'Search',
      'common.dash': '—',
      'common.all': 'All',
      'common.unknown': 'Unknown',
      'common.listSeparator': ', ',
      'common.retry': 'Retry',
      'common.refresh': 'Refresh',
      'common.close': 'Close',
      'common.cancel': 'Cancel',
      'common.save': 'Save',
      'common.saving': 'Saving…',
      'common.delete': 'Delete',
      'common.edit': 'Edit',
      'common.view': 'View',
      'common.download': 'Download',
      'common.actions': 'Actions',
      'error.unknown': 'Operation failed, please try again.',
      'error.localBridge': 'Cannot reach the local Host service, please retry.',
      'error.withCode': '{msg} (code {code})',
      'error.loadFailed': 'Failed to load',
      'stats.documents': 'Documents',
      'stats.knowledge': 'Knowledge entries',
      'stats.platform': 'Maintenance platform',
      'platform.unavailable.short': 'Maintenance plugin unavailable',
      'platform.anonymous.short': 'Maintenance platform signed out',
      'platform.authenticated.short': 'Maintenance platform signed in',
      'platform.expired.short': 'Maintenance sign-in expired',
      'platform.checking': 'Checking maintenance platform…',
      'platform.hint.unavailable': 'The maintenance platform plugin is not loaded, so platform manual downloads are disabled; local documents and the knowledge base still work.',
      'platform.hint.anonymous': 'Sign in from the Maintenance platform panel before downloading manuals; local documents and the knowledge base still work.',
      'platform.hint.expired': 'The maintenance platform sign-in expired; sign in again from the Maintenance platform panel before downloading manuals. Local documents and the knowledge base still work.',
      'platform.hint.ready': 'The maintenance platform is loaded and signed in; download one manual on request and bind it to a device.',
      'platform.noCredentials': 'This plugin neither reads nor stores maintenance platform accounts or tokens; it uses the shared maintenancePlatform service.',
      'platform.modal.title': 'Download manual from maintenance platform',
      'platform.modal.subtitle': 'Downloads one file through the shared maintenancePlatform.downloadFile service and stores it in the local document library.',
      'platform.modal.blocked': 'Platform downloads are unavailable; make sure the maintenance platform plugin is loaded and signed in.',
      'platform.modal.invalidFileId': 'Enter a positive integer platform file ID',
      'platform.defaultCategory': 'Equipment manual',
      'platform.modal.done': 'Downloaded from the maintenance platform into the local document library',
      'platform.modal.expired': 'Maintenance platform sign-in expired; sign in again from the Maintenance platform panel.',
      'platform.modal.relogin': 'Not signed in or sign-in expired; sign in from the Maintenance platform panel and try again.',
      'platform.field.fileId': 'Platform file ID',
      'platform.field.fileIdPlaceholder': 'Enter the positive integer file ID for the manual',
      'platform.field.fileIdHint': 'The file ID comes from the manual metadata in the device record; only this one file is downloaded, never in batches.',
      'platform.field.name': 'Local document name (optional)',
      'platform.field.namePlaceholder': 'Leave blank to use the platform filename',
      'platform.field.deviceId': 'Device ID (optional)',
      'platform.field.deviceIdPlaceholder': 'Numeric device ID or string identifier',
      'platform.field.deviceName': 'Device name (optional)',
      'platform.action.download': 'Download manual',
      'platform.action.downloading': 'Downloading manual…',
      'platform.device.title': 'Bind device',
      'platform.device.searchPlaceholder': 'Search platform devices by name (optional)',
      'platform.device.search': 'Search devices',
      'platform.device.empty': 'No devices found; enter the device id and name below instead.',
      'platform.device.loading': 'Loading devices…',
      'platform.device.selectHint': 'Select a device to bind (optional)',
      'platform.device.selected': 'Selected device: {name} ({id})',
      'platform.device.page': 'Page {current} / {pages}',
      'platform.device.prev': 'Previous',
      'platform.device.next': 'Next',
      'docs.upload.open': 'Import local file',
      'docs.platform.open': 'Download platform manual',
      'docs.searchPlaceholder': 'Search documents by name, content, or tag…',
      'docs.filter.category': 'All categories',
      'docs.filter.classification': 'All classifications',
      'docs.filter.source': 'All sources',
      'docs.filter.reset': 'Reset filters',
      'docs.source.upload': 'Local upload',
      'docs.source.platform': 'Platform download',
      'docs.class.public': 'Public',
      'docs.class.internal': 'Internal',
      'docs.class.secret': 'Secret',
      'docs.class.confidential': 'Confidential',
      'docs.status.ready': 'Ready',
      'docs.status.pending': 'Pending parsing',
      'docs.parse.extracted': 'Parsed',
      'docs.parse.failed': 'Parse failed',
      'docs.parse.pendingOcr': 'OCR pending',
      'docs.parse.empty': 'No text',
      'docs.parse.unsupported': 'Unsupported',
      'docs.parse.pending': 'Pending parsing',
      'docs.text.extracted': 'Parsed, extracted {count} characters',
      'docs.text.failed': 'Parsing failed; check the hints or parse again',
      'docs.text.pendingOcr': 'Waiting for OCR text; parse again later',
      'docs.text.pending': 'Waiting for text parsing; parse again later',
      'docs.text.unsupported': 'Text extraction is not supported for this file type',
      'docs.text.empty': 'No extractable text found',
      'docs.text.none': 'No extracted text',
      'docs.warnings.title': 'Parsing notes',
      'docs.meta.pages': '{count} pages',
      'docs.meta.sheets': '{count} worksheets',
      'docs.meta.cached': 'Reused the parse cache for identical content',
      'docs.meta.ocrPages': '{count} pages via OCR',
      'docs.segments.title': 'Segments (by page / worksheet)',
      'docs.segment.page': 'Page {page}',
      'docs.segment.sheet': 'Worksheet: {name}',
      'docs.segment.ocr': 'OCR',
      'docs.segment.selected': 'Showing only segment: {label}',
      'docs.segment.all': 'Show full text',
      'docs.loading': 'Loading documents…',
      'docs.empty': 'No local documents yet',
      'docs.emptyHint': 'Import txt, md, csv, json, pdf, docx, xlsx, or images; text is extracted on the Host, scanned files use OCR, and large files are segmented by page or worksheet.',
      'docs.loadFailed': 'Failed to load documents',
      'docs.field.category': 'Category',
      'docs.field.name': 'Name',
      'docs.field.size': 'Size',
      'docs.field.updated': 'Updated',
      'docs.field.created': 'Created',
      'docs.field.tags': 'Tags',
      'docs.field.device': 'Device',
      'docs.field.pages': 'Pages',
      'docs.field.sheets': 'Worksheets',
      'docs.field.platformFile': 'Platform file ID',
      'docs.field.classification': 'Classification',
      'docs.field.source': 'Source',
      'docs.field.status': 'Status',
      'docs.field.blobRef': 'Storage reference',
      'docs.action.view': 'View',
      'docs.action.download': 'Download',
      'docs.action.extract': 'Extract knowledge',
      'docs.action.reparse': 'Parse again',
      'docs.action.apply': 'Apply to chat',
      'docs.action.delete': 'Delete',
      'docs.action.extractDisabled': 'This document has no extractable text',
      'docs.extracting': 'Extracting…',
      'docs.reparsing': 'Parsing again…',
      'docs.reparse.done': 'Document parsed again',
      'docs.reparse.failed': 'Parsing again failed; check the document parsing notes',
      'docs.apply.done': 'Document summary added to the current composer draft (not sent).',
      'docs.summary.heading': '[Document summary] {name}',
      'docs.summary.status': 'Parse status: {value}',
      'docs.summary.pages': 'Pages: {count}',
      'docs.summary.sheets': 'Worksheets: {count}',
      'docs.summary.device': 'Device: {value}',
      'docs.summary.excerpt': 'Text excerpt:',
      'docs.summary.noExcerpt': '(no extracted text)',
      'docs.device.none': 'Not bound',
      'docs.device.label': '{name} ({id})',
      'docs.device.labelIdOnly': 'Device {id}',
      'docs.upload.title': 'Import local document',
      'docs.upload.file': 'Choose file',
      'docs.upload.fileHint': 'Supports txt, md, markdown, json, csv, log, yaml, yml, xml, html, pdf, docx, xlsx, png, jpg, jpeg, bmp, webp, tif, and tiff, up to 10 MB per file.',
      'docs.upload.noFile': 'Choose a file to import',
      'docs.upload.tooLarge': 'File exceeds the 10 MB limit',
      'docs.upload.name': 'Document name',
      'docs.upload.category': 'Category',
      'docs.upload.categoryPlaceholder': 'e.g. Equipment manual',
      'docs.upload.tags': 'Tags',
      'docs.upload.tagsPlaceholder': 'Separate tags with commas',
      'docs.upload.classification': 'Classification',
      'docs.upload.deviceId': 'Device ID (optional)',
      'docs.upload.deviceIdPlaceholder': 'e.g. sHzTJZ9knE or numeric ID',
      'docs.upload.deviceName': 'Device name (optional)',
      'docs.upload.submit': 'Import',
      'docs.upload.submitting': 'Importing…',
      'docs.upload.done': 'Document imported',
      'docs.upload.pendingNote': 'Parsing runs on the Host: PDF, DOCX, and XLSX text is segmented by page or worksheet; images and scanned PDFs use local Chinese/English OCR, which may take a little time.',
      'docs.detail.title': 'Document details',
      'docs.detail.text': 'Extracted text',
      'docs.detail.loading': 'Loading document details…',
      'docs.detail.pending': 'Waiting for OCR text: the file is stored; parse again later, download it, or bind a device.',
      'docs.detail.truncated': 'Text was truncated at the length limit; use a segment or parse again.',
      'docs.detail.noText': 'This document has no extracted text.',
      'docs.detail.notFound': 'Document not found',
      'docs.delete.title': 'Delete document',
      'docs.delete.message': 'Delete document "{name}"? Its stored file is removed from the local library; extracted knowledge entries remain.',
      'docs.delete.confirm': 'Delete',
      'docs.delete.done': 'Document deleted',
      'docs.extract.done': 'Created {count} knowledge entries',
      'docs.extract.doneTruncated': 'Created {count} knowledge entries (extra chunks were skipped)',
      'knowledge.searchPlaceholder': 'Search knowledge by title, content, or tag…',
      'knowledge.filter.category': 'All categories',
      'knowledge.action.create': 'New knowledge entry',
      'knowledge.action.extract': 'Extract from document',
      'knowledge.action.apply': 'Apply to chat',
      'knowledge.action.copy': 'Copy reference',
      'knowledge.action.viewSource': 'View source',
      'knowledge.action.edit': 'Edit',
      'knowledge.action.delete': 'Delete',
      'knowledge.empty': 'No knowledge entries yet',
      'knowledge.emptyHint': 'Create an entry manually or extract entries by heading and paragraph from parsed or OCR text, keeping page or worksheet locations.',
      'knowledge.loading': 'Loading knowledge entries…',
      'knowledge.loadFailed': 'Failed to load knowledge entries',
      'knowledge.origin.manual': 'Manual',
      'knowledge.origin.extracted': 'Extracted',
      'knowledge.source.none': 'No source document',
      'knowledge.source.deleted': 'Source document deleted',
      'knowledge.field.updated': 'Updated',
      'knowledge.field.category': 'Category',
      'knowledge.field.tags': 'Tags',
      'knowledge.field.source': 'Source document',
      'knowledge.field.location': 'Location',
      'knowledge.field.origin': 'Origin',
      'knowledge.field.content': 'Content',
      'knowledge.location.page': 'Page {page}',
      'knowledge.location.sheet': 'Worksheet: {name}',
      'knowledge.location.none': 'No page/worksheet location',
      'knowledge.detail.title': 'Knowledge entry',
      'knowledge.detail.loading': 'Loading knowledge entry…',
      'knowledge.detail.notFound': 'Knowledge entry not found',
      'knowledge.delete.title': 'Delete knowledge entry',
      'knowledge.delete.message': 'Delete knowledge entry "{title}"? This cannot be undone.',
      'knowledge.delete.done': 'Knowledge entry deleted',
      'knowledge.editor.createTitle': 'New knowledge entry',
      'knowledge.editor.editTitle': 'Edit knowledge entry',
      'knowledge.editor.loading': 'Loading…',
      'knowledge.editor.title': 'Title',
      'knowledge.editor.titlePlaceholder': 'Enter a knowledge entry title',
      'knowledge.editor.category': 'Category',
      'knowledge.editor.categoryPlaceholder': 'e.g. Maintenance / Troubleshooting',
      'knowledge.editor.tags': 'Tags',
      'knowledge.editor.tagsPlaceholder': 'Separate tags with commas',
      'knowledge.editor.content': 'Content',
      'knowledge.editor.contentPlaceholder': 'Enter the knowledge entry content',
      'knowledge.editor.creating': 'Creating…',
      'knowledge.editor.created': 'Knowledge entry created',
      'knowledge.editor.updated': 'Knowledge entry updated',
      'knowledge.editor.titleRequired': 'Title is required',
      'knowledge.editor.contentRequired': 'Content is required',
      'knowledge.extract.title': 'Extract knowledge from a document',
      'knowledge.extract.subtitle': 'Splits parsed page/worksheet content by Markdown headings or paragraphs. Re-extracting a document replaces entries extracted from it earlier and keeps the source document plus page/worksheet location.',
      'knowledge.extract.eligible': 'Ready',
      'knowledge.extract.pending': 'Waiting for parsing/OCR',
      'knowledge.extract.noEligible': 'No document has extractable text yet; import txt, md, pdf, docx, xlsx, or an OCR-able image first.',
      'knowledge.extract.loading': 'Loading documents…',
      'knowledge.extract.action': 'Extract',
      'knowledge.extract.extracting': 'Extracting…',
      'knowledge.extract.done': 'Knowledge entries extracted from the document',
      'notice.applied': 'Knowledge reference added to the current composer draft (not sent).',
      'notice.copied': 'Knowledge reference copied.',
      'notice.copyFailed': 'Copy failed; select the text manually to copy.',
      'notice.applyUnavailable': 'Could not prefill the composer; tried copying the reference instead.',
      'notice.appliedFallback': 'Composer prefill is unavailable; copied the reference instead.',
      'notice.dismiss': 'Dismiss notice',
      'notice.sourceMissing': 'The source document is missing or was deleted.',
      'reference.heading': '[Knowledge reference] {title}',
      'reference.category': 'Category: {value}',
      'reference.tags': 'Tags: {value}',
      'reference.location': 'Location: {value}',
      'reference.source': 'Source document: {name}{id}',
      'pager.total': '{total} total',
      'pager.page': 'Page {current} / {pages}',
      'pager.prev': 'Previous',
      'pager.next': 'Next',
      'pager.size': 'Per page',
      'pager.sizeOption': '{size}',
    }

    const CSS = `
.dsh-docs-page { height: 100%; width: 100%; overflow: hidden; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 1.55; }
.dsh-docs-page * { box-sizing: border-box; }
.dsh-docs-scroll { height: 100%; overflow: auto; scrollbar-gutter: stable; }
.dsh-docs-content { max-width: 1380px; margin: 0 auto; padding: 22px clamp(16px, 3vw, 36px) 40px; display: flex; flex-direction: column; gap: 14px; }
.dsh-docs-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 12px 20px; }
.dsh-docs-kicker { margin: 0 0 2px; color: var(--dsw-alias-brand-primary); font-size: 12px; line-height: 18px; font-weight: 500; letter-spacing: .05em; }
.dsh-docs-header h1 { margin: 0; font-size: 22px; line-height: 30px; font-weight: 600; }
.dsh-docs-subtitle { margin: 4px 0 0; max-width: 860px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-docs-card { padding: 18px 20px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); min-width: 0; box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent); }
.dsh-docs-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); }
.dsh-docs-card h2 { margin: 0; font-size: 15px; line-height: 22px; font-weight: 600; }
.dsh-docs-muted { margin: 3px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dsh-docs-pill { display: inline-flex; align-items: center; gap: 6px; flex: none; padding: 3px 10px; border: 0.5px solid transparent; border-radius: 999px; font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; }
.dsh-docs-pill-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.dsh-docs-pill.tone-success { color: var(--dsw-alias-state-success-primary); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, transparent); }
.dsh-docs-pill.tone-warn { color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 12%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 24%, transparent); }
.dsh-docs-pill.tone-error { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 11%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 24%, transparent); }
.dsh-docs-pill.tone-brand { color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 24%, transparent); }
.dsh-docs-pill.tone-idle { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l1); }
.dsh-docs-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.dsh-docs-stat { display: flex; align-items: center; gap: 13px; min-width: 0; padding: 15px 16px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.dsh-docs-stat-icon { display: grid; place-items: center; flex: none; width: 38px; height: 38px; border-radius: 10px; color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, transparent); }
.dsh-docs-stat-copy { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
.dsh-docs-stat-label { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dsh-docs-stat-value { color: var(--dsw-alias-label-primary); font-size: 22px; line-height: 28px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dsh-docs-stat-value.is-text { font-size: 13px; line-height: 20px; font-weight: 500; }
.dsh-docs-tabs { display: flex; align-items: center; gap: 4px; overflow-x: auto; padding: 0 2px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); scrollbar-width: thin; }
.dsh-docs-tab { position: relative; flex: none; height: 42px; padding: 0 16px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: color .15s, border-color .15s, background .15s; }
.dsh-docs-tab:hover { color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 60%, transparent); }
.dsh-docs-tab.is-active { color: var(--dsw-alias-brand-primary); border-bottom-color: var(--dsw-alias-brand-primary); }
.dsh-docs-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.dsh-docs-tab-count { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 18px; margin-left: 6px; padding: 0 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 18px; font-variant-numeric: tabular-nums; }
.dsh-docs-section { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.dsh-docs-toolbar-card { display: flex; flex-direction: column; gap: 12px; }
.dsh-docs-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dsh-docs-search { position: relative; flex: 1 1 260px; min-width: 190px; }
.dsh-docs-search > svg { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--dsw-alias-label-secondary); pointer-events: none; }
.dsh-docs-search .dsh-docs-input { padding-left: 33px; }
.dsh-docs-filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; align-items: end; }
.dsh-docs-filter-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.dsh-docs-filter-field label { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 16px; font-weight: 500; }
.dsh-docs-input, .dsh-docs-select, .dsh-docs-textarea { width: 100%; min-width: 0; height: 36px; padding: 0 11px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; outline: none; transition: border-color .15s, box-shadow .15s; }
.dsh-docs-input::placeholder, .dsh-docs-textarea::placeholder { color: var(--dsw-alias-label-secondary); opacity: .8; }
.dsh-docs-input:hover:not(:disabled), .dsh-docs-select:hover:not(:disabled), .dsh-docs-textarea:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); }
.dsh-docs-input:focus-visible, .dsh-docs-select:focus-visible, .dsh-docs-textarea:focus-visible { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.dsh-docs-input:disabled, .dsh-docs-select:disabled, .dsh-docs-textarea:disabled { opacity: .55; cursor: not-allowed; }
.dsh-docs-select { padding-right: 6px; cursor: pointer; }
.dsh-docs-textarea { height: auto; min-height: 110px; padding: 9px 11px; resize: vertical; line-height: 20px; }
.dsh-docs-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dsh-docs-actions-end { margin-left: auto; }
.dsh-docs-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; padding: 0 13px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; line-height: 20px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: background .15s, border-color .15s, color .15s; }
.dsh-docs-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-brand-primary); }
.dsh-docs-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dsh-docs-btn:disabled { opacity: .48; cursor: not-allowed; }
.dsh-docs-btn-primary { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 58%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 11%, var(--dsw-alias-bg-layer-1)); }
.dsh-docs-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 17%, var(--dsw-alias-bg-layer-1)); }
.dsh-docs-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 32%, var(--dsw-alias-border-l1)); }
.dsh-docs-btn-danger:hover:not(:disabled) { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.dsh-docs-btn-sm { height: 28px; padding: 0 9px; font-size: 12px; border-radius: 7px; }
.dsh-docs-btn-icon { width: 34px; padding: 0; }
.dsh-docs-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.dsh-docs-hint.is-warn { color: var(--dsw-alias-state-warn-primary); }
.dsh-docs-hint.is-error { color: var(--dsw-alias-state-error-primary); }
.dsh-docs-warnings { display: flex; flex-direction: column; gap: 2px; }
.dsh-docs-alert { display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 9px; font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }
.dsh-docs-alert svg { flex: none; margin-top: 2px; }
.dsh-docs-alert.success { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 24%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.dsh-docs-alert.error { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.dsh-docs-alert.info { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.dsh-docs-alert-content { flex: 1; min-width: 0; }
.dsh-docs-alert .dsh-docs-btn { height: 26px; padding: 0 9px; font-size: 12px; }
.dsh-docs-empty { display: flex; flex-direction: column; align-items: center; padding: 34px 20px; text-align: center; gap: 6px; }
.dsh-docs-empty-mark { display: grid; place-items: center; width: 44px; height: 44px; margin-bottom: 4px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.dsh-docs-empty h3 { margin: 0; font-size: 14px; line-height: 22px; font-weight: 500; }
.dsh-docs-empty p { max-width: 560px; margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 21px; }
.dsh-docs-items { display: flex; flex-direction: column; gap: 10px; }
.dsh-docs-item { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding: 15px 16px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 11px; background: var(--dsw-alias-bg-base); }
.dsh-docs-item-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap; }
.dsh-docs-item-title { margin: 0; font-size: 14px; line-height: 21px; font-weight: 600; overflow-wrap: anywhere; }
.dsh-docs-item-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dsh-docs-kv-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 7px 14px; }
.dsh-docs-kv { display: flex; flex-direction: column; gap: 1px; min-width: 0; font-size: 12.5px; line-height: 19px; }
.dsh-docs-kv span:first-child { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 17px; }
.dsh-docs-kv span:last-child { color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.dsh-docs-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.dsh-docs-tag { display: inline-flex; align-items: center; padding: 1px 7px; border-radius: 999px; border: 0.5px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 17px; white-space: nowrap; }
.dsh-docs-item-text { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; overflow-wrap: anywhere; }
.dsh-docs-item-text.is-warn { color: var(--dsw-alias-state-warn-primary); }
.dsh-docs-snippet { margin: 0; padding: 8px 10px; border-left: 2px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l1)); border-radius: 0 7px 7px 0; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 12.5px; line-height: 19px; overflow-wrap: anywhere; }
.dsh-docs-item-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding-top: 2px; }
.dsh-docs-pager { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 20px; }
.dsh-docs-pager-info { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; }
.dsh-docs-pager-controls { display: flex; align-items: center; gap: 8px; }
.dsh-docs-pager-size { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.dsh-docs-pager-size .dsh-docs-select { width: auto; min-width: 88px; height: 30px; padding: 0 6px; font-size: 12px; }
.dsh-docs-pager .dsh-docs-btn { height: 30px; padding: 0 10px; font-size: 12px; }
.dsh-docs-pre { margin: 0; padding: 12px; max-height: 360px; overflow: auto; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace; font-size: 12px; line-height: 19px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dsh-docs-pre.is-prose { font-family: inherit; font-size: 13px; line-height: 21px; }
.dsh-docs-modal-backdrop { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 24px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 26%, transparent); }
.dsh-docs-modal { width: min(720px, 100%); max-height: calc(100vh - 48px); display: flex; flex-direction: column; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 20px 60px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); overflow: hidden; }
.dsh-docs-modal.wide { width: min(900px, 100%); }
.dsh-docs-modal.compact { width: min(480px, 100%); }
.dsh-docs-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); }
.dsh-docs-modal-head h2 { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
.dsh-docs-modal-body { padding: 16px 18px 20px; overflow: auto; display: flex; flex-direction: column; gap: 14px; }
.dsh-docs-modal-footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding-top: 4px; }
.dsh-docs-form { display: flex; flex-direction: column; gap: 12px; }
.dsh-docs-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.dsh-docs-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.dsh-docs-field label { color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 18px; font-weight: 500; }
.dsh-docs-field .dsh-docs-hint { margin-top: -2px; }
.dsh-docs-file-input { width: 100%; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; }
.dsh-docs-file-input::file-selector-button { margin-right: 10px; height: 28px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: 7px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; }
.dsh-docs-warning { display: flex; gap: 8px; padding: 10px 12px; border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 28%, var(--dsw-alias-border-l1)); border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-state-warn-primary); font-size: 13px; line-height: 20px; }
.dsh-docs-warning svg { flex: none; margin-top: 2px; }
.dsh-docs-device-list { display: flex; flex-direction: column; gap: 6px; max-height: 190px; overflow: auto; padding: 2px; }
.dsh-docs-device-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; line-height: 19px; text-align: left; cursor: pointer; }
.dsh-docs-device-row:hover { border-color: var(--dsw-alias-brand-primary); }
.dsh-docs-device-row.is-selected { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-layer-1)); }
.dsh-docs-device-row-name { font-weight: 500; overflow-wrap: anywhere; }
.dsh-docs-device-row-meta { color: var(--dsw-alias-label-secondary); font-size: 11.5px; white-space: nowrap; }
.dsh-docs-footer { padding: 2px 2px 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; text-align: center; }
@media (max-width: 720px) {
  .dsh-docs-content { padding: 18px 14px 32px; gap: 12px; }
  .dsh-docs-stats { grid-template-columns: minmax(0, 1fr); }
  .dsh-docs-form-grid { grid-template-columns: minmax(0, 1fr); }
  .dsh-docs-card { padding: 15px 14px; }
  .dsh-docs-actions-end { margin-left: 0; }
  .dsh-docs-filter-grid { grid-template-columns: minmax(0, 1fr); }
  .dsh-docs-modal-backdrop { padding: 12px; }
  .dsh-docs-pager { align-items: flex-start; }
  .dsh-docs-pager-controls { width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-docs-page *, .dsh-docs-page *::before, .dsh-docs-page *::after { transition: none !important; }
}
`

    function iconBase(size, children) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      }, ...children)
    }

    function PanelIcon({ size }) {
      return h('svg', {
        xmlns: 'http://www.w3.org/2000/svg',
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.65,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('rect', { x: 5, y: 3.8, width: 14, height: 17, rx: 3 }),
      h('path', { d: 'M8.6 8.2h6.8M8.6 11.7h4.2' }),
      h('path', { d: 'M8.6 15.2h4.8' }),
      h('circle', { cx: 16.6, cy: 16, r: 2.8 }),
      h('path', { d: 'm15.3 16 1 1 1.7-1.8' }))
    }

    function IconSearch({ size }) {
      return iconBase(size, [
        h('circle', { key: 'c', cx: 11, cy: 11, r: 6.5 }),
        h('path', { key: 'p', d: 'm16 16 4.2 4.2' }),
      ])
    }

    function IconRefresh({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'M20 11a8 8 0 0 0-14.6-4.3L4 8.5' }),
        h('path', { key: 'b', d: 'M4 4.5v4h4' }),
        h('path', { key: 'c', d: 'M4 13a8 8 0 0 0 14.6 4.3L20 15.5' }),
        h('path', { key: 'd', d: 'M20 19.5v-4h-4' }),
      ])
    }

    function IconBook({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15.5H7.5A2.5 2.5 0 0 0 5 21V5.5Z' }),
        h('path', { key: 'b', d: 'M5 18.5A2.5 2.5 0 0 1 7.5 16H19' }),
        h('path', { key: 'c', d: 'M9 7.5h6M9 11h4' }),
      ])
    }

    function IconLayers({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'm12 3.5 8.5 4.4L12 12.3 3.5 7.9 12 3.5Z' }),
        h('path', { key: 'b', d: 'm4.2 12 7.8 4.1 7.8-4.1' }),
        h('path', { key: 'c', d: 'm4.2 16.1 7.8 4.1 7.8-4.1' }),
      ])
    }

    function IconUpload({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'M12 16V4.5' }),
        h('path', { key: 'b', d: 'm7.5 8.5 4.5-4.5 4.5 4.5' }),
        h('path', { key: 'c', d: 'M5 15.5v2.8A2.2 2.2 0 0 0 7.2 20.5h9.6a2.2 2.2 0 0 0 2.2-2.2v-2.8' }),
      ])
    }

    function IconDownload({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'M12 4.5V16' }),
        h('path', { key: 'b', d: 'm7.5 11.5 4.5 4.5 4.5-4.5' }),
        h('path', { key: 'c', d: 'M5 16v2.3A2.2 2.2 0 0 0 7.2 20.5h9.6a2.2 2.2 0 0 0 2.2-2.2V16' }),
      ])
    }

    function IconTrash({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'M5 7h14M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7' }),
        h('path', { key: 'b', d: 'M7 7.2 7.8 19a1.8 1.8 0 0 0 1.8 1.6h4.8a1.8 1.8 0 0 0 1.8-1.6L17 7.2' }),
        h('path', { key: 'c', d: 'M10.3 11v5.6M13.7 11v5.6' }),
      ])
    }

    function IconClose({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'm6 6 12 12M18 6 6 18' }),
      ])
    }

    function IconPlus({ size }) {
      return iconBase(size, [
        h('path', { key: 'a', d: 'M12 5v14M5 12h14' }),
      ])
    }

    function IconCheckCircle({ size }) {
      return iconBase(size, [
        h('circle', { key: 'c', cx: 12, cy: 12, r: 8.5 }),
        h('path', { key: 'p', d: 'm8.2 12.2 2.5 2.5 5.1-5.3' }),
      ])
    }

    function IconInfo({ size }) {
      return iconBase(size, [
        h('circle', { key: 'c', cx: 12, cy: 12, r: 8.5 }),
        h('path', { key: 'l', d: 'M12 11v5' }),
        h('circle', { key: 'd', cx: 12, cy: 7.8, r: 0.8, fill: 'currentColor', stroke: 'none' }),
      ])
    }

    function IconAlert({ size }) {
      return iconBase(size, [
        h('path', { key: 't', d: 'M10.3 4.7 2.9 17.2A1.6 1.6 0 0 0 4.3 19.6h15.4a1.6 1.6 0 0 0 1.4-2.4L13.7 4.7a1.95 1.95 0 0 0-3.4 0Z' }),
        h('path', { key: 'l', d: 'M12 9.3v4.4' }),
        h('circle', { key: 'd', cx: 12, cy: 16.4, r: 0.75, fill: 'currentColor', stroke: 'none' }),
      ])
    }

    async function apiRequest(path, options = {}) {
      const headers = { Accept: 'application/json' }
      let body
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json'
        body = JSON.stringify(options.body)
      }
      try {
        const response = await fetch(`${API_BASE}${path}`, {
          method: options.method ?? 'GET',
          headers,
          body,
          credentials: 'same-origin',
          cache: 'no-store',
        })
        let payload
        try {
          payload = await response.json()
        } catch (_parseError) {
          return { code: 502, msg: `HTTP ${response.status}` }
        }
        if (payload !== null && typeof payload === 'object' && Number.isInteger(payload.code)) return payload
        return { code: 502, msg: `HTTP ${response.status}` }
      } catch (_fetchError) {
        return { code: -1, msg: null, local: true }
      }
    }

    function formatError(t, result) {
      if (!result) return t('error.unknown')
      if (result.local) return t('error.localBridge')
      const msg = typeof result.msg === 'string' && result.msg !== '' ? result.msg : t('error.unknown')
      return t('error.withCode', { msg, code: result.code })
    }

    function formatSize(size) {
      if (typeof size !== 'number' || !Number.isFinite(size) || size < 0) return '—'
      if (size < 1024) return `${size} B`
      if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
      return `${(size / (1024 * 1024)).toFixed(2)} MB`
    }

    function formatTime(value) {
      if (typeof value !== 'string' || value === '') return '—'
      const date = new Date(value)
      return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
    }

    function splitTags(text) {
      return String(text ?? '').split(/[,，]/).map(tag => tag.trim()).filter(tag => tag !== '')
    }

    function classificationLabel(t, value) {
      const key = CLASS_KEYS[value]
      return key === undefined ? t('common.unknown') : t(key)
    }

    function sourceLabel(t, value) {
      const key = SOURCE_KEYS[value]
      return key === undefined ? t('common.unknown') : t(key)
    }

    function parseStatusInfo(doc) {
      if (!doc) return { key: 'docs.parse.pending', tone: 'idle' }
      if (doc.textStatus === 'extracted') return { key: 'docs.parse.extracted', tone: 'success' }
      if (doc.textStatus === 'failed') return { key: 'docs.parse.failed', tone: 'error' }
      if (doc.textStatus === 'pending-ocr' || doc.textStatus === 'pending') {
        return { key: 'docs.parse.pendingOcr', tone: 'warn' }
      }
      if (doc.textStatus === 'empty') return { key: 'docs.parse.empty', tone: 'idle' }
      if (doc.textStatus === 'unsupported') return { key: 'docs.parse.unsupported', tone: 'idle' }
      return { key: 'docs.parse.pending', tone: 'idle' }
    }

    function parseStatusPill(t, doc) {
      const info = parseStatusInfo(doc)
      return h('span', { className: `dsh-docs-pill tone-${info.tone}` }, t(info.key))
    }

    function documentTextLabel(t, doc) {
      if (doc.textStatus === 'extracted') return t('docs.text.extracted', { count: doc.textChars ?? 0 })
      if (doc.textStatus === 'failed') return t('docs.text.failed')
      if (doc.textStatus === 'pending-ocr' || doc.textStatus === 'pending') return t('docs.text.pendingOcr')
      if (doc.textStatus === 'unsupported') return t('docs.text.unsupported')
      if (doc.textStatus === 'empty') return t('docs.text.empty')
      return t('docs.text.none')
    }

    function knowledgeLocationLabel(t, entry) {
      if (!entry) return ''
      const parts = []
      if (Number.isInteger(entry.pageNumber) && entry.pageNumber > 0) {
        parts.push(t('knowledge.location.page', { page: entry.pageNumber }))
      }
      if (typeof entry.sheetName === 'string' && entry.sheetName !== '') {
        parts.push(t('knowledge.location.sheet', { name: entry.sheetName }))
      }
      return parts.join(' · ')
    }

    function documentSummaryText(t, doc) {
      const lines = [t('docs.summary.heading', { name: doc?.name ?? '' })]
      const meta = []
      if (doc?.category) meta.push(t('reference.category', { value: doc.category }))
      if (Array.isArray(doc?.tags) && doc.tags.length > 0) {
        meta.push(t('reference.tags', { value: doc.tags.join(t('common.listSeparator')) }))
      }
      if (doc?.device) meta.push(t('docs.summary.device', { value: deviceLabel(t, doc.device) }))
      meta.push(t('docs.summary.status', { value: t(parseStatusInfo(doc).key) }))
      if (Number.isInteger(doc?.pageCount) && doc.pageCount > 0) {
        meta.push(t('docs.summary.pages', { count: doc.pageCount }))
      }
      if (Number.isInteger(doc?.sheetCount) && doc.sheetCount > 0) {
        meta.push(t('docs.summary.sheets', { count: doc.sheetCount }))
      }
      lines.push(meta.join(' · '))
      lines.push('')
      lines.push(t('docs.summary.excerpt'))
      const excerpt = typeof doc?.extractedText === 'string' && doc.extractedText.trim() !== ''
        ? doc.extractedText.trim().slice(0, 1200)
        : ''
      lines.push(excerpt !== '' ? excerpt : t('docs.summary.noExcerpt'))
      return lines.join('\n')
    }

    function deviceLabel(t, device) {
      if (!device) return t('docs.device.none')
      if (device.name && device.id !== null && device.id !== undefined) {
        return t('docs.device.label', { name: device.name, id: device.id })
      }
      if (device.name) return device.name
      if (device.id !== null && device.id !== undefined) return t('docs.device.labelIdOnly', { id: device.id })
      return t('docs.device.none')
    }

    function segmentLabel(t, segment) {
      if (!segment) return ''
      if (segment.kind === 'page') return t('docs.segment.page', { page: segment.page })
      return t('docs.segment.sheet', { name: segment.sheet })
    }

    function knowledgeReferenceText(t, entry) {
      const lines = [t('reference.heading', { title: entry.title ?? '' })]
      const meta = []
      if (entry.category) meta.push(t('reference.category', { value: entry.category }))
      if (Array.isArray(entry.tags) && entry.tags.length > 0) {
        meta.push(t('reference.tags', { value: entry.tags.join(t('common.listSeparator')) }))
      }
      if (entry.sourceDocumentName) {
        meta.push(t('reference.source', {
          name: entry.sourceDocumentName,
          id: entry.sourceDocumentId ? ` (${entry.sourceDocumentId})` : '',
        }))
      } else if (entry.sourceDocumentId) {
        meta.push(t('reference.source', { name: entry.sourceDocumentId, id: '' }))
      }
      const location = knowledgeLocationLabel(t, entry)
      if (location !== '') meta.push(t('reference.location', { value: location }))
      if (meta.length > 0) lines.push(meta.join('；'))
      lines.push('', entry.content ?? '')
      return lines.join('\n')
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch (_clipboardError) {
        // Fall through to the selection-based fallback below.
      }
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const copied = document.execCommand('copy')
        document.body.removeChild(area)
        return copied
      } catch (_fallbackError) {
        return false
      }
    }

    function arrayBufferToBase64(buffer) {
      const bytes = new Uint8Array(buffer)
      const chunkSize = 0x8000
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
      }
      return btoa(binary)
    }

    async function saveDocumentToDisk(doc) {
      try {
        const response = await fetch(`${API_BASE}/documents/${encodeURIComponent(doc.id)}/download`, {
          credentials: 'same-origin',
          cache: 'no-store',
        })
        const contentType = String(response.headers.get('content-type') ?? '').toLowerCase()
        if (!response.ok || contentType.includes('application/json')) {
          let payload = null
          try {
            payload = await response.json()
          } catch (_parseError) {
            payload = null
          }
          return {
            code: payload !== null && Number.isInteger(payload.code) ? payload.code : response.status,
            msg: payload !== null && typeof payload.msg === 'string' ? payload.msg : `HTTP ${response.status}`,
          }
        }
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = doc.name || 'document'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        return { code: 200, msg: 'success' }
      } catch (_downloadError) {
        return { code: -1, msg: null, local: true }
      }
    }

    function pillToneForPlatform(platform) {
      if (!platform || platform.available === false) return 'tone-idle'
      if (platform.authenticated) return 'tone-success'
      if (platform.status === 'expired') return 'tone-warn'
      return 'tone-idle'
    }

    function platformShortLabel(t, platform) {
      if (!platform) return t('platform.checking')
      if (platform.available === false) return t('platform.unavailable.short')
      if (platform.authenticated) return t('platform.authenticated.short')
      if (platform.status === 'expired') return t('platform.expired.short')
      return t('platform.anonymous.short')
    }

    function platformHint(t, platform) {
      if (!platform || platform.available === false) return t('platform.hint.unavailable')
      if (platform.authenticated) return t('platform.hint.ready')
      if (platform.status === 'expired') return t('platform.hint.expired')
      return t('platform.hint.anonymous')
    }

    function Notice({ t, notice, onDismiss }) {
      if (!notice) return null
      const success = notice.kind === 'success'
      const isError = notice.kind === 'error'
      let tone = 'info'
      if (success) tone = 'success'
      else if (isError) tone = 'error'
      let role = 'status'
      if (isError) role = 'alert'
      let icon = h(IconInfo, { size: 17 })
      if (success) icon = h(IconCheckCircle, { size: 17 })
      else if (isError) icon = h(IconAlert, { size: 17 })
      const text = notice.key ? t(notice.key, notice.params) : notice.text
      const dismiss = onDismiss
        ? h('button', {
            type: 'button',
            className: 'dsh-docs-btn dsh-docs-btn-sm',
            onClick: onDismiss,
            'aria-label': t('notice.dismiss'),
          }, h(IconClose, { size: 14 }))
        : null
      return h('div', { className: `dsh-docs-alert ${tone}`, role },
        icon,
        h('div', { className: 'dsh-docs-alert-content' }, text),
        dismiss)
    }

    function Modal({ title, onClose, children, t, size }) {
      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose])
      return h('div', {
        className: 'dsh-docs-modal-backdrop',
        onMouseDown: (event) => { if (event.target === event.currentTarget) onClose() },
      },
      h('div', {
        className: `dsh-docs-modal${size ? ` ${size}` : ''}`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': title,
      },
      h('div', { className: 'dsh-docs-modal-head' },
        h('h2', null, title),
        h('button', {
          type: 'button',
          className: 'dsh-docs-btn dsh-docs-btn-sm dsh-docs-btn-icon',
          onClick: onClose,
          'aria-label': t('common.close'),
        }, h(IconClose, { size: 15 }))),
      h('div', { className: 'dsh-docs-modal-body' }, children)))
    }

    function Pager({ t, total, page, pageSize, pages, onPage, onPageSize }) {
      if (total <= 0) return null
      return h('div', { className: 'dsh-docs-pager' },
        h('div', { className: 'dsh-docs-pager-info' },
          h('span', null, t('pager.total', { total })),
          h('span', null, t('pager.page', { current: page, pages })),
          h('label', { className: 'dsh-docs-pager-size' },
            h('span', null, t('pager.size')),
            h('select', {
              className: 'dsh-docs-select',
              value: String(pageSize),
              onChange: event => onPageSize(Number(event.target.value)),
              'aria-label': t('pager.size'),
            }, ...PAGE_SIZE_OPTIONS.map(size => h('option', { key: size, value: String(size) }, t('pager.sizeOption', { size })))))),
        h('div', { className: 'dsh-docs-pager-controls' },
          h('button', {
            type: 'button',
            className: 'dsh-docs-btn',
            disabled: page <= 1,
            onClick: () => onPage(page - 1),
          }, t('pager.prev')),
          h('button', {
            type: 'button',
            className: 'dsh-docs-btn',
            disabled: page >= pages,
            onClick: () => onPage(page + 1),
          }, t('pager.next'))))
    }

    function UploadModal({ t, categories, onClose, onDone }) {
      const [file, setFile] = useState(null)
      const [name, setName] = useState('')
      const [nameEdited, setNameEdited] = useState(false)
      const [category, setCategory] = useState('')
      const [tagsText, setTagsText] = useState('')
      const [classification, setClassification] = useState('internal')
      const [deviceId, setDeviceId] = useState('')
      const [deviceName, setDeviceName] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)

      function onFileChange(event) {
        const selected = event.target.files && event.target.files[0] ? event.target.files[0] : null
        setFile(selected)
        setError(null)
        if (selected && !nameEdited) setName(selected.name)
      }

      async function submit(event) {
        event.preventDefault()
        if (busy) return
        if (!file) {
          setError(t('docs.upload.noFile'))
          return
        }
        if (file.size > 10 * 1024 * 1024) {
          setError(t('docs.upload.tooLarge'))
          return
        }
        if (name.trim() === '') {
          setError(t('docs.upload.name'))
          return
        }
        setBusy(true)
        setError(null)
        try {
          const buffer = await file.arrayBuffer()
          const body = {
            name: name.trim(),
            contentBase64: arrayBufferToBase64(buffer),
            category: category.trim(),
            tags: splitTags(tagsText),
            classification,
          }
          if (deviceId.trim() !== '') body.deviceId = deviceId.trim()
          if (deviceName.trim() !== '') body.deviceName = deviceName.trim()
          const result = await apiRequest('/documents', { method: 'POST', body })
          if (result.code === 200) {
            onDone(result)
            return
          }
          setError(formatError(t, result))
        } catch (_readError) {
          setError(t('error.unknown'))
        }
        setBusy(false)
      }

      return h(Modal, { title: t('docs.upload.title'), onClose: busy ? () => {} : onClose, t },
        h('form', { className: 'dsh-docs-form', onSubmit: submit, noValidate: true, 'aria-busy': busy },
          h('div', { className: 'dsh-docs-field' },
            h('label', { htmlFor: 'dsh-docs-upload-file' }, t('docs.upload.file')),
            h('input', {
              id: 'dsh-docs-upload-file',
              className: 'dsh-docs-file-input',
              type: 'file',
              accept: '.txt,.md,.markdown,.json,.csv,.log,.yaml,.yml,.xml,.html,.htm,.pdf,.docx,.xlsx,.png,.jpg,.jpeg,.bmp,.webp,.tif,.tiff',
              onChange: onFileChange,
              disabled: busy,
            }),
            h('p', { className: 'dsh-docs-hint' }, t('docs.upload.fileHint')),
            h('p', { className: 'dsh-docs-hint' }, t('docs.upload.pendingNote'))),
          h('div', { className: 'dsh-docs-field' },
            h('label', { htmlFor: 'dsh-docs-upload-name' }, t('docs.upload.name')),
            h('input', {
              id: 'dsh-docs-upload-name',
              className: 'dsh-docs-input',
              type: 'text',
              value: name,
              onChange: (event) => { setName(event.target.value); setNameEdited(true) },
              maxLength: 180,
              disabled: busy,
            })),
          h('div', { className: 'dsh-docs-form-grid' },
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-upload-category' }, t('docs.upload.category')),
              h('input', {
                id: 'dsh-docs-upload-category',
                className: 'dsh-docs-input',
                type: 'text',
                list: 'dsh-docs-upload-category-list',
                value: category,
                placeholder: t('docs.upload.categoryPlaceholder'),
                onChange: event => setCategory(event.target.value),
                maxLength: 64,
                disabled: busy,
              }),
              h('datalist', { id: 'dsh-docs-upload-category-list' },
                ...(categories || []).map(item => h('option', { key: item, value: item })))),
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-upload-classification' }, t('docs.upload.classification')),
              h('select', {
                id: 'dsh-docs-upload-classification',
                className: 'dsh-docs-select',
                value: classification,
                onChange: event => setClassification(event.target.value),
                disabled: busy,
              }, ...CLASSIFICATIONS.map(value => h('option', { key: value, value }, classificationLabel(t, value)))))),
          h('div', { className: 'dsh-docs-field' },
            h('label', { htmlFor: 'dsh-docs-upload-tags' }, t('docs.upload.tags')),
            h('input', {
              id: 'dsh-docs-upload-tags',
              className: 'dsh-docs-input',
              type: 'text',
              value: tagsText,
              placeholder: t('docs.upload.tagsPlaceholder'),
              onChange: event => setTagsText(event.target.value),
              disabled: busy,
            })),
          h('div', { className: 'dsh-docs-form-grid' },
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-upload-device-id' }, t('docs.upload.deviceId')),
              h('input', {
                id: 'dsh-docs-upload-device-id',
                className: 'dsh-docs-input',
                type: 'text',
                value: deviceId,
                placeholder: t('docs.upload.deviceIdPlaceholder'),
                onChange: event => setDeviceId(event.target.value),
                disabled: busy,
              })),
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-upload-device-name' }, t('docs.upload.deviceName')),
              h('input', {
                id: 'dsh-docs-upload-device-name',
                className: 'dsh-docs-input',
                type: 'text',
                value: deviceName,
                onChange: event => setDeviceName(event.target.value),
                disabled: busy,
              }))),
          error ? h('div', { className: 'dsh-docs-alert error', role: 'alert' }, h(IconAlert, { size: 17 }), h('div', { className: 'dsh-docs-alert-content' }, error)) : null,
          h('div', { className: 'dsh-docs-modal-footer' },
            h('button', { type: 'button', className: 'dsh-docs-btn', onClick: onClose, disabled: busy }, t('common.cancel')),
            h('button', { type: 'submit', className: 'dsh-docs-btn dsh-docs-btn-primary', disabled: busy }, busy ? t('docs.upload.submitting') : t('docs.upload.submit')))))
    }

    function PlatformDevicePicker(props) {
      const {
        t, ready, busy, deviceState, devices, deviceQueryInput, setDeviceQueryInput, searchDevices,
        setDeviceReload, deviceId, deviceName, setDeviceId, setDeviceName, devicePage, setDevicePage,
        deviceCurrent, devicePages,
      } = props
      if (!ready) {
        return h('p', { className: 'dsh-docs-hint', style: { marginTop: 8 } }, t('platform.device.empty'))
      }
      const children = [
        h('form', { key: 'search', className: 'dsh-docs-toolbar', style: { marginTop: 8 }, onSubmit: searchDevices },
          h('div', { className: 'dsh-docs-search' },
            h(IconSearch, { size: 15 }),
            h('input', {
              className: 'dsh-docs-input',
              type: 'text',
              value: deviceQueryInput,
              placeholder: t('platform.device.searchPlaceholder'),
              onChange: event => setDeviceQueryInput(event.target.value),
              disabled: busy || deviceState.loading,
            })),
          h('button', { type: 'submit', className: 'dsh-docs-btn', disabled: busy || deviceState.loading }, t('platform.device.search'))),
      ]
      if (deviceState.loading) {
        children.push(h('p', { key: 'loading', className: 'dsh-docs-hint' }, t('platform.device.loading')))
      }
      if (deviceState.error) {
        children.push(h('div', { key: 'error', className: 'dsh-docs-alert error', role: 'alert', style: { marginTop: 8 } },
          h(IconAlert, { size: 17 }),
          h('div', { className: 'dsh-docs-alert-content' }, deviceState.error),
          h('button', { type: 'button', className: 'dsh-docs-btn', onClick: () => setDeviceReload(value => value + 1) }, t('common.retry'))))
      }
      if (!deviceState.loading && !deviceState.error && devices.length === 0) {
        children.push(h('p', { key: 'empty', className: 'dsh-docs-hint', style: { marginTop: 8 } }, t('platform.device.empty')))
      }
      if (devices.length > 0) {
        children.push(h('div', { key: 'list', className: 'dsh-docs-device-list', style: { marginTop: 8 } },
          ...devices.map((device) => {
            const selected = String(device.id) === deviceId.trim()
            const projectSuffix = device.projectName ? ` · ${device.projectName}` : ''
            return h('button', {
              key: String(device.id),
              type: 'button',
              className: `dsh-docs-device-row${selected ? ' is-selected' : ''}`,
              onClick: () => {
                setDeviceId(String(device.id))
                setDeviceName(device.name || '')
              },
              disabled: busy,
            },
            h('span', { className: 'dsh-docs-device-row-name' }, device.name || t('docs.device.labelIdOnly', { id: device.id })),
            h('span', { className: 'dsh-docs-device-row-meta' }, `#${device.id}${projectSuffix}`))
          })))
        children.push(h('div', { key: 'pager', className: 'dsh-docs-pager', style: { marginTop: 6 } },
          h('span', null, t('platform.device.page', { current: deviceCurrent, pages: devicePages })),
          h('div', { className: 'dsh-docs-pager-controls' },
            h('button', {
              type: 'button',
              className: 'dsh-docs-btn dsh-docs-btn-sm',
              disabled: busy || devicePage <= 1 || deviceState.loading,
              onClick: () => setDevicePage(page => Math.max(1, page - 1)),
            }, t('platform.device.prev')),
            h('button', {
              type: 'button',
              className: 'dsh-docs-btn dsh-docs-btn-sm',
              disabled: busy || devicePage >= devicePages || deviceState.loading,
              onClick: () => setDevicePage(page => Math.min(devicePages, page + 1)),
            }, t('platform.device.next')))))
      }
      if (deviceId.trim() !== '' || deviceName.trim() !== '') {
        const selectedName = deviceName.trim() || t('common.dash')
        const selectedId = deviceId.trim() || t('common.dash')
        children.push(h('p', { key: 'selected', className: 'dsh-docs-hint', style: { marginTop: 6 } },
          t('platform.device.selected', { name: selectedName, id: selectedId })))
      }
      return h(React.Fragment, null, ...children)
    }

    function PlatformModal({ t, platform, refreshState, onClose, onDone }) {
      const [fileId, setFileId] = useState('')
      const [name, setName] = useState('')
      const [category, setCategory] = useState(() => t('platform.defaultCategory'))
      const [tagsText, setTagsText] = useState('')
      const [classification, setClassification] = useState('internal')
      const [deviceId, setDeviceId] = useState('')
      const [deviceName, setDeviceName] = useState('')
      const [deviceQueryInput, setDeviceQueryInput] = useState('')
      const [deviceQuery, setDeviceQuery] = useState('')
      const [devicePage, setDevicePage] = useState(1)
      const [deviceReload, setDeviceReload] = useState(0)
      const [deviceState, setDeviceState] = useState({ loading: false, data: null, error: null })
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const tRef = useRef(t)
      tRef.current = t
      const alive = useRef(true)

      useEffect(() => {
        alive.current = true
        void refreshState()
        return () => { alive.current = false }
      }, [refreshState])

      const ready = platform && platform.available !== false && platform.authenticated === true

      useEffect(() => {
        if (!ready) {
          setDeviceState({ loading: false, data: null, error: null })
          return undefined
        }
        let cancelled = false
        setDeviceState(previous => ({ ...previous, loading: true, error: null }))
        const params = new URLSearchParams({ pageNo: String(devicePage), pageSize: '10' })
        if (deviceQuery !== '') params.set('deviceName', deviceQuery)
        void apiRequest(`/platform/devices?${params.toString()}`).then(async (result) => {
          if (cancelled) return
          if (result.code === 200 && result.data) {
            setDeviceState({ loading: false, data: result.data, error: null })
            return
          }
          setDeviceState({ loading: false, data: null, error: formatError(tRef.current, result) })
          if (result.code === 20202 || result.code === 401) {
            await refreshState()
            if (!cancelled) setError(tRef.current(result.code === 20202 ? 'platform.modal.expired' : 'platform.modal.relogin'))
          }
        })
        return () => { cancelled = true }
      }, [ready, devicePage, deviceQuery, deviceReload, refreshState])

      function searchDevices(event) {
        if (event) event.preventDefault()
        setDevicePage(1)
        setDeviceQuery(deviceQueryInput.trim())
        setDeviceReload(value => value + 1)
      }

      async function submit(event) {
        event.preventDefault()
        if (busy) return
        if (!ready) {
          setError(t('platform.modal.blocked'))
          return
        }
        if (!/^\d+$/.test(fileId.trim()) || Number(fileId.trim()) <= 0) {
          setError(t('platform.modal.invalidFileId'))
          return
        }
        setBusy(true)
        setError(null)
        const body = {
          fileId: Number(fileId.trim()),
          category: category.trim(),
          tags: splitTags(tagsText),
          classification,
        }
        if (name.trim() !== '') body.name = name.trim()
        if (deviceId.trim() !== '') body.deviceId = deviceId.trim()
        if (deviceName.trim() !== '') body.deviceName = deviceName.trim()
        const result = await apiRequest('/import-platform-file', { method: 'POST', body })
        if (!alive.current) return
        if (result.code === 200) {
          onDone(result)
          return
        }
        if (result.code === 20202 || result.code === 401) {
          await refreshState()
          if (alive.current) {
            setError(t(result.code === 20202 ? 'platform.modal.expired' : 'platform.modal.relogin'))
          }
        } else {
          setError(formatError(tRef.current, result))
        }
        setBusy(false)
      }

      const devices = Array.isArray(deviceState.data?.records) ? deviceState.data.records : []
      const devicePages = Math.max(1, Number.isInteger(deviceState.data?.pages) ? deviceState.data.pages : 1)
      const deviceCurrent = Number.isInteger(deviceState.data?.current) ? deviceState.data.current : devicePage

      return h(Modal, { title: t('platform.modal.title'), onClose: busy ? () => {} : onClose, t, size: 'wide' },
        h('p', { className: 'dsh-docs-muted', style: { margin: 0 } }, t('platform.modal.subtitle')),
        !ready
          ? h('div', { className: 'dsh-docs-warning', role: 'status' }, h(IconAlert, { size: 17 }), h('span', null, platformHint(t, platform)))
          : null,
        h('p', { className: 'dsh-docs-hint' }, t('platform.noCredentials')),
        h('form', { className: 'dsh-docs-form', onSubmit: submit, noValidate: true, 'aria-busy': busy },
          h('div', { className: 'dsh-docs-form-grid' },
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-platform-file-id' }, t('platform.field.fileId')),
              h('input', {
                id: 'dsh-docs-platform-file-id',
                className: 'dsh-docs-input',
                type: 'text',
                inputMode: 'numeric',
                value: fileId,
                placeholder: t('platform.field.fileIdPlaceholder'),
                onChange: event => setFileId(event.target.value),
                disabled: busy || !ready,
              }),
              h('p', { className: 'dsh-docs-hint' }, t('platform.field.fileIdHint'))),
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-platform-name' }, t('platform.field.name')),
              h('input', {
                id: 'dsh-docs-platform-name',
                className: 'dsh-docs-input',
                type: 'text',
                value: name,
                placeholder: t('platform.field.namePlaceholder'),
                onChange: event => setName(event.target.value),
                maxLength: 180,
                disabled: busy || !ready,
              }))),
          h('div', { className: 'dsh-docs-form-grid' },
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-platform-category' }, t('docs.upload.category')),
              h('input', {
                id: 'dsh-docs-platform-category',
                className: 'dsh-docs-input',
                type: 'text',
                value: category,
                placeholder: t('docs.upload.categoryPlaceholder'),
                onChange: event => setCategory(event.target.value),
                maxLength: 64,
                disabled: busy || !ready,
              })),
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-platform-classification' }, t('docs.upload.classification')),
              h('select', {
                id: 'dsh-docs-platform-classification',
                className: 'dsh-docs-select',
                value: classification,
                onChange: event => setClassification(event.target.value),
                disabled: busy || !ready,
              }, ...CLASSIFICATIONS.map(value => h('option', { key: value, value }, classificationLabel(t, value)))))),
          h('div', { className: 'dsh-docs-field' },
            h('label', { htmlFor: 'dsh-docs-platform-tags' }, t('docs.upload.tags')),
            h('input', {
              id: 'dsh-docs-platform-tags',
              className: 'dsh-docs-input',
              type: 'text',
              value: tagsText,
              placeholder: t('docs.upload.tagsPlaceholder'),
              onChange: event => setTagsText(event.target.value),
              disabled: busy || !ready,
            })),
          h('div', { className: 'dsh-docs-card', style: { padding: '12px 14px' } },
            h('div', { className: 'dsh-docs-field' },
              h('label', null, t('platform.device.title')),
              h('p', { className: 'dsh-docs-hint' }, t('platform.device.selectHint'))),
            h(PlatformDevicePicker, {
              t,
              ready,
              busy,
              deviceState,
              devices,
              deviceQueryInput,
              setDeviceQueryInput,
              searchDevices,
              setDeviceReload,
              deviceId,
              deviceName,
              setDeviceId,
              setDeviceName,
              devicePage,
              setDevicePage,
              deviceCurrent,
              devicePages,
            })),
          h('div', { className: 'dsh-docs-form-grid' },
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-platform-device-id' }, t('platform.field.deviceId')),
              h('input', {
                id: 'dsh-docs-platform-device-id',
                className: 'dsh-docs-input',
                type: 'text',
                value: deviceId,
                placeholder: t('platform.field.deviceIdPlaceholder'),
                onChange: event => setDeviceId(event.target.value),
                disabled: busy || !ready,
              })),
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-platform-device-name' }, t('platform.field.deviceName')),
              h('input', {
                id: 'dsh-docs-platform-device-name',
                className: 'dsh-docs-input',
                type: 'text',
                value: deviceName,
                onChange: event => setDeviceName(event.target.value),
                disabled: busy || !ready,
              }))),
          error ? h('div', { className: 'dsh-docs-alert error', role: 'alert' }, h(IconAlert, { size: 17 }), h('div', { className: 'dsh-docs-alert-content' }, error)) : null,
          h('div', { className: 'dsh-docs-modal-footer' },
            h('button', { type: 'button', className: 'dsh-docs-btn', onClick: onClose, disabled: busy }, t('common.cancel')),
            h('button', { type: 'submit', className: 'dsh-docs-btn dsh-docs-btn-primary', disabled: busy || !ready }, busy ? t('platform.action.downloading') : t('platform.action.download')))))
    }

    function DocumentDetailModal({ t, id, onClose, onApplySummary, onChanged }) {
      const [state, setState] = useState({ loading: true, data: null, error: null })
      const [segment, setSegment] = useState('')
      const [reload, setReload] = useState(0)
      const [reparsing, setReparsing] = useState(false)
      const [downloadError, setDownloadError] = useState(null)
      const [actionError, setActionError] = useState(null)
      const tRef = useRef(t)
      tRef.current = t

      useEffect(() => {
        let cancelled = false
        setState(previous => ({ loading: previous.data === null, data: previous.data, error: null }))
        const query = segment === '' ? '' : `?segment=${encodeURIComponent(segment)}`
        void apiRequest(`/documents/${encodeURIComponent(id)}${query}`).then((result) => {
          if (cancelled) return
          if (result.code === 200 && result.data) {
            setState({ loading: false, data: result.data, error: null })
          } else {
            const message = result.code === 404 ? tRef.current('docs.detail.notFound') : formatError(tRef.current, result)
            setState({ loading: false, data: null, error: message })
          }
        })
        return () => { cancelled = true }
      }, [id, segment, reload])

      async function download() {
        if (!state.data) return
        setDownloadError(null)
        const result = await saveDocumentToDisk(state.data)
        if (result.code !== 200) setDownloadError(formatError(tRef.current, result))
      }

      async function reparse() {
        if (reparsing) return
        setReparsing(true)
        setActionError(null)
        const result = await apiRequest(`/documents/${encodeURIComponent(id)}/reparse`, { method: 'POST' })
        setReparsing(false)
        if (result.code !== 200) {
          setActionError(formatError(tRef.current, result))
          return
        }
        if (result.data?.textStatus === 'failed') {
          setActionError(result.data.textMessage || tRef.current('docs.reparse.failed'))
        }
        setSegment('')
        setReload(value => value + 1)
        if (typeof onChanged === 'function') onChanged()
      }

      const children = []
      if (state.loading) {
        children.push(h('p', { key: 'loading', className: 'dsh-docs-hint' }, t('docs.detail.loading')))
      }
      if (state.error) {
        children.push(h('div', { key: 'error', className: 'dsh-docs-alert error', role: 'alert' },
          h(IconAlert, { size: 17 }),
          h('div', { className: 'dsh-docs-alert-content' }, state.error)))
      }
      const doc = state.data
      if (doc) {
        const extractedText = typeof doc.extractedText === 'string' ? doc.extractedText : null
        const statusPill = parseStatusPill(t, doc)
        const kvItems = [
          h('div', { key: 'name', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.name')), h('span', null, doc.name)),
          h('div', { key: 'category', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.category')), h('span', null, doc.category || t('common.dash'))),
          h('div', { key: 'size', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.size')), h('span', null, formatSize(doc.size))),
          h('div', { key: 'device', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.device')), h('span', null, deviceLabel(t, doc.device))),
        ]
        if (doc.platformFileId) {
          kvItems.push(h('div', { key: 'platform-file', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.platformFile')), h('span', null, doc.platformFileId)))
        }
        if (Number.isInteger(doc.pageCount) && doc.pageCount > 0) {
          kvItems.push(h('div', { key: 'pages', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.pages')), h('span', null, t('docs.meta.pages', { count: doc.pageCount }))))
        }
        if (Number.isInteger(doc.sheetCount) && doc.sheetCount > 0) {
          kvItems.push(h('div', { key: 'sheets', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.sheets')), h('span', null, t('docs.meta.sheets', { count: doc.sheetCount }))))
        }
        kvItems.push(
          h('div', { key: 'created', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.created')), h('span', null, formatTime(doc.createdAt))),
          h('div', { key: 'updated', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.updated')), h('span', null, formatTime(doc.updatedAt))),
          h('div', { key: 'blob', className: 'dsh-docs-kv' }, h('span', null, t('docs.field.blobRef')), h('span', null, doc.blobRef || t('common.dash'))))
        const warnings = Array.isArray(doc.warnings)
          ? doc.warnings.filter(warning => typeof warning === 'string' && warning !== '')
          : []
        const warningList = warnings.length > 0
          ? h('div', { className: 'dsh-docs-warnings' },
              h('p', { className: 'dsh-docs-hint is-warn' }, t('docs.warnings.title')),
              ...warnings.map((warning, index) => h('p', { key: index, className: 'dsh-docs-hint is-warn' }, warning)))
          : null
        let textBlock
        if (extractedText && extractedText.trim() !== '') textBlock = h('pre', { className: 'dsh-docs-pre' }, extractedText)
        else if (doc.textStatus === 'pending-ocr' || doc.textStatus === 'pending') textBlock = h('p', { className: 'dsh-docs-hint' }, t('docs.detail.pending'))
        else if (doc.textStatus === 'failed') textBlock = h('p', { className: 'dsh-docs-hint is-error' }, doc.textMessage || t('docs.text.failed'))
        else textBlock = h('p', { className: 'dsh-docs-hint' }, t('docs.detail.noText'))
        const parts = [
          h('div', { key: 'pills', className: 'dsh-docs-item-pills' },
            h('span', { className: 'dsh-docs-pill tone-brand' }, sourceLabel(t, doc.source)),
            h('span', { className: 'dsh-docs-pill tone-idle' }, t('docs.field.classification') + ' · ' + classificationLabel(t, doc.classification)),
            statusPill),
          h('div', { key: 'kv', className: 'dsh-docs-kv-grid' }, ...kvItems),
        ]
        if (Array.isArray(doc.tags) && doc.tags.length > 0) {
          parts.push(h('div', { key: 'tags', className: 'dsh-docs-tags' }, ...doc.tags.map(tag => h('span', { key: tag, className: 'dsh-docs-tag' }, tag))))
        }
        const segments = Array.isArray(doc.segments) ? doc.segments : []
        if (segments.length > 0) {
          const selected = segments.find(item => item.id === segment)
          parts.push(h('div', { key: 'segments', className: 'dsh-docs-field' },
            h('label', null, t('docs.segments.title')),
            h('div', { className: 'dsh-docs-tags' },
              ...segments.map((item) => {
                const label = segmentLabel(t, item)
                return h('button', {
                  key: item.id,
                  type: 'button',
                  className: `dsh-docs-btn dsh-docs-btn-sm${segment === item.id ? ' dsh-docs-btn-primary' : ''}`,
                  'data-testid': 'docs-segment',
                  'data-segment-id': item.id,
                  disabled: state.loading,
                  onClick: () => setSegment(previous => previous === item.id ? '' : item.id),
                }, `${label}${item.ocr === true ? ' · ' + t('docs.segment.ocr') : ''}`)
              })),
            selected
              ? h('p', { className: 'dsh-docs-hint' }, t('docs.segment.selected', { label: segmentLabel(t, selected) }))
              : null))
        }
        if (warningList) parts.push(h('div', { key: 'warnings' }, warningList))
        parts.push(h('div', { key: 'text', className: 'dsh-docs-field' },
          h('label', null, t('docs.detail.text')),
          h('p', { className: 'dsh-docs-hint' }, documentTextLabel(t, doc)),
          doc.parseCached === true ? h('p', { className: 'dsh-docs-hint' }, t('docs.meta.cached')) : null,
          doc.extractedTextTruncated === true ? h('p', { className: 'dsh-docs-hint is-warn' }, t('docs.detail.truncated')) : null,
          textBlock))
        if (actionError) {
          parts.push(h('div', { key: 'action-error', className: 'dsh-docs-alert error', role: 'alert' },
            h(IconAlert, { size: 17 }),
            h('div', { className: 'dsh-docs-alert-content' }, actionError)))
        }
        if (downloadError) {
          parts.push(h('div', { key: 'download-error', className: 'dsh-docs-alert error', role: 'alert' },
            h(IconAlert, { size: 17 }),
            h('div', { className: 'dsh-docs-alert-content' }, downloadError)))
        }
        parts.push(h('div', { key: 'footer', className: 'dsh-docs-modal-footer' },
          onApplySummary ? h('button', {
            type: 'button',
            className: 'dsh-docs-btn',
            disabled: reparsing,
            onClick: () => onApplySummary(doc),
          }, t('docs.action.apply')) : null,
          h('button', {
            type: 'button',
            className: 'dsh-docs-btn',
            'data-testid': 'docs-detail-reparse',
            disabled: reparsing,
            onClick: () => { void reparse() },
          }, reparsing ? t('docs.reparsing') : t('docs.action.reparse')),
          h('button', { type: 'button', className: 'dsh-docs-btn', onClick: download, disabled: reparsing },
            h(IconDownload, { size: 15 }), t('common.download')),
          h('button', { type: 'button', className: 'dsh-docs-btn', onClick: onClose, disabled: reparsing }, t('common.close'))))
        children.push(h(React.Fragment, { key: 'detail' }, ...parts))
      }
      return h(Modal, { title: t('docs.detail.title'), onClose: reparsing ? () => {} : onClose, t, size: 'wide' }, ...children)
    }

    function ExtractKnowledgeModal({ t, onClose, onCompleted }) {
      const [state, setState] = useState({ loading: true, items: [], error: null })
      const [busyId, setBusyId] = useState(null)
      const [error, setError] = useState(null)
      const tRef = useRef(t)
      tRef.current = t

      useEffect(() => {
        let cancelled = false
        void apiRequest('/documents?limit=100&offset=0').then((result) => {
          if (cancelled) return
          if (result.code === 200 && result.data) {
            setState({ loading: false, items: Array.isArray(result.data.items) ? result.data.items : [], error: null })
          } else {
            setState({ loading: false, items: [], error: formatError(tRef.current, result) })
          }
        })
        return () => { cancelled = true }
      }, [])

      async function extract(doc) {
        if (busyId !== null) return
        setBusyId(doc.id)
        setError(null)
        const result = await apiRequest(`/documents/${encodeURIComponent(doc.id)}/extract-knowledge`, { method: 'POST', body: {} })
        if (result.code === 200) {
          onCompleted(result)
          return
        }
        setError(formatError(tRef.current, result))
        setBusyId(null)
      }

      const eligible = state.items.filter(doc => doc.hasText === true || doc.textStatus === 'extracted')
      return h(Modal, { title: t('knowledge.extract.title'), onClose: busyId ? () => {} : onClose, t, size: 'wide' },
        h('p', { className: 'dsh-docs-muted', style: { margin: 0 } }, t('knowledge.extract.subtitle')),
        state.loading ? h('p', { className: 'dsh-docs-hint' }, t('knowledge.extract.loading')) : null,
        state.error ? h('div', { className: 'dsh-docs-alert error', role: 'alert' }, h(IconAlert, { size: 17 }), h('div', { className: 'dsh-docs-alert-content' }, state.error)) : null,
        !state.loading && state.error === null && eligible.length === 0
          ? h('div', { className: 'dsh-docs-empty' },
              h('div', { className: 'dsh-docs-empty-mark' }, h(IconBook, { size: 21 })),
              h('h3', null, t('docs.empty')),
              h('p', null, t('knowledge.extract.noEligible')))
          : null,
        eligible.length > 0
          ? h('div', { className: 'dsh-docs-items' },
              ...eligible.map(doc => h('article', { key: doc.id, className: 'dsh-docs-item' },
                h('div', { className: 'dsh-docs-item-head' },
                  h('h3', { className: 'dsh-docs-item-title' }, doc.name),
                  h('div', { className: 'dsh-docs-item-pills' },
                    h('span', { className: 'dsh-docs-pill tone-success' }, t('knowledge.extract.eligible')),
                    h('span', { className: 'dsh-docs-pill tone-idle' }, documentTextLabel(t, doc)))),
                h('div', { className: 'dsh-docs-item-pills' },
                  h('span', { className: 'dsh-docs-tag' }, doc.category || t('common.dash')),
                  h('span', { className: 'dsh-docs-hint' }, formatSize(doc.size))),
                h('div', { className: 'dsh-docs-item-actions' },
                  h('button', {
                    type: 'button',
                    className: 'dsh-docs-btn dsh-docs-btn-primary dsh-docs-btn-sm',
                    disabled: busyId !== null,
                    onClick: () => extract(doc),
                  }, busyId === doc.id ? t('knowledge.extract.extracting') : t('knowledge.extract.action'))))))
          : null,
        error ? h('div', { className: 'dsh-docs-alert error', role: 'alert' }, h(IconAlert, { size: 17 }), h('div', { className: 'dsh-docs-alert-content' }, error)) : null,
        h('div', { className: 'dsh-docs-modal-footer' },
          h('button', { type: 'button', className: 'dsh-docs-btn', onClick: onClose, disabled: busyId !== null }, t('common.close'))))
    }

    function KnowledgeDetailModal({ t, id, onClose, onApply, onCopy, onEdit, onOpenDocument }) {
      const [state, setState] = useState({ loading: true, data: null, error: null })
      const [reload, setReload] = useState(0)
      const tRef = useRef(t)
      tRef.current = t

      useEffect(() => {
        let cancelled = false
        setState({ loading: true, data: null, error: null })
        void apiRequest(`/knowledge/${encodeURIComponent(id)}`).then((result) => {
          if (cancelled) return
          if (result.code === 200 && result.data) setState({ loading: false, data: result.data, error: null })
          else {
            const message = result.code === 404 ? tRef.current('knowledge.detail.notFound') : formatError(tRef.current, result)
            setState({ loading: false, data: null, error: message })
          }
        })
        return () => { cancelled = true }
      }, [id, reload])

      const children = []
      if (state.loading) {
        children.push(h('p', { key: 'loading', className: 'dsh-docs-hint' }, t('knowledge.detail.loading')))
      }
      if (state.error) {
        children.push(h('div', { key: 'error', className: 'dsh-docs-alert error', role: 'alert' },
          h(IconAlert, { size: 17 }),
          h('div', { className: 'dsh-docs-alert-content' }, state.error),
          h('button', { type: 'button', className: 'dsh-docs-btn', onClick: () => setReload(value => value + 1) }, t('common.retry'))))
      }
      const entry = state.data
      if (entry) {
        const originKey = entry.origin === 'extracted' ? 'knowledge.origin.extracted' : 'knowledge.origin.manual'
        let sourceText = entry.sourceDocumentName || entry.sourceDocumentId || t('knowledge.source.none')
        if (entry.sourceDocumentAvailable === false) sourceText = `${sourceText} · ${t('knowledge.source.deleted')}`
        const parts = [
          h('h3', { key: 'title', style: { margin: 0, fontSize: 15, lineHeight: '22px', fontWeight: 600, overflowWrap: 'anywhere' } }, entry.title),
          h('div', { key: 'pills', className: 'dsh-docs-item-pills' },
            h('span', { className: 'dsh-docs-pill tone-brand' }, entry.category || t('common.dash')),
            h('span', { className: 'dsh-docs-pill tone-idle' }, t(originKey))),
        ]
        if (Array.isArray(entry.tags) && entry.tags.length > 0) {
          parts.push(h('div', { key: 'tags', className: 'dsh-docs-tags' }, ...entry.tags.map(tag => h('span', { key: tag, className: 'dsh-docs-tag' }, tag))))
        }
        const locationText = knowledgeLocationLabel(t, entry)
        const metaItems = [
          h('div', { key: 'source', className: 'dsh-docs-kv' }, h('span', null, t('knowledge.field.source')), h('span', null, sourceText)),
          h('div', { key: 'location', className: 'dsh-docs-kv' }, h('span', null, t('knowledge.field.location')), h('span', null, locationText || t('knowledge.location.none'))),
          h('div', { key: 'updated', className: 'dsh-docs-kv' }, h('span', null, t('knowledge.field.updated')), h('span', null, formatTime(entry.updatedAt))),
        ]
        parts.push(h('div', { key: 'meta', className: 'dsh-docs-kv-grid' }, ...metaItems))
        parts.push(h('div', { key: 'content', className: 'dsh-docs-field' },
          h('label', null, t('knowledge.field.content')),
          h('pre', { className: 'dsh-docs-pre is-prose' }, entry.content || '')))
        const footer = []
        if (entry.sourceDocumentId) {
          footer.push(h('button', {
            key: 'source',
            type: 'button',
            className: 'dsh-docs-btn',
            disabled: entry.sourceDocumentAvailable === false,
            onClick: () => onOpenDocument(entry.sourceDocumentId),
          }, t('knowledge.action.viewSource')))
        }
        footer.push(
          h('button', { key: 'copy', type: 'button', className: 'dsh-docs-btn', onClick: () => onCopy(entry) }, t('knowledge.action.copy')),
          h('button', { key: 'edit', type: 'button', className: 'dsh-docs-btn', onClick: () => onEdit(entry) }, t('common.edit')),
          h('button', { key: 'apply', type: 'button', className: 'dsh-docs-btn dsh-docs-btn-primary', onClick: () => onApply(entry) }, t('knowledge.action.apply')),
          h('button', { key: 'close', type: 'button', className: 'dsh-docs-btn', onClick: onClose }, t('common.close')))
        parts.push(h('div', { key: 'footer', className: 'dsh-docs-modal-footer' }, ...footer))
        children.push(h(React.Fragment, { key: 'detail' }, ...parts))
      }
      return h(Modal, { title: t('knowledge.detail.title'), onClose, t, size: 'wide' }, ...children)
    }

    function KnowledgeEditorModal({ t, mode, id, initial, categories, onClose, onDone }) {
      const [loading, setLoading] = useState(mode === 'edit' && !initial)
      const [title, setTitle] = useState(initial?.title ?? '')
      const [category, setCategory] = useState(initial?.category ?? '')
      const [tagsText, setTagsText] = useState(Array.isArray(initial?.tags) ? initial.tags.join(', ') : '')
      const [content, setContent] = useState(initial?.content ?? '')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const tRef = useRef(t)
      tRef.current = t

      useEffect(() => {
        if (mode !== 'edit' || initial || !id) return undefined
        let cancelled = false
        void apiRequest(`/knowledge/${encodeURIComponent(id)}`).then((result) => {
          if (cancelled) return
          if (result.code === 200 && result.data) {
            setTitle(result.data.title ?? '')
            setCategory(result.data.category ?? '')
            setTagsText(Array.isArray(result.data.tags) ? result.data.tags.join(', ') : '')
            setContent(result.data.content ?? '')
            setLoading(false)
            return
          }
          setError(formatError(tRef.current, result))
          setLoading(false)
        })
        return () => { cancelled = true }
      }, [mode, id, initial])

      async function submit(event) {
        event.preventDefault()
        if (busy) return
        if (title.trim() === '') {
          setError(t('knowledge.editor.titleRequired'))
          return
        }
        if (content.trim() === '') {
          setError(t('knowledge.editor.contentRequired'))
          return
        }
        setBusy(true)
        setError(null)
        const body = {
          title: title.trim(),
          category: category.trim(),
          tags: splitTags(tagsText),
          content,
        }
        const result = mode === 'edit'
          ? await apiRequest(`/knowledge/${encodeURIComponent(id)}`, { method: 'PATCH', body })
          : await apiRequest('/knowledge', { method: 'POST', body })
        if (result.code === 200) {
          onDone(result, mode)
          return
        }
        setError(formatError(tRef.current, result))
        setBusy(false)
      }

      let body = h('p', { className: 'dsh-docs-hint' }, t('knowledge.editor.loading'))
      if (!loading) {
        let submitLabel = t('common.save')
        if (busy) submitLabel = mode === 'edit' ? t('common.saving') : t('knowledge.editor.creating')
        const errorAlert = error
          ? h('div', { className: 'dsh-docs-alert error', role: 'alert' }, h(IconAlert, { size: 17 }), h('div', { className: 'dsh-docs-alert-content' }, error))
          : null
        body = h('form', { className: 'dsh-docs-form', onSubmit: submit, noValidate: true, 'aria-busy': busy },
          h('div', { className: 'dsh-docs-field' },
            h('label', { htmlFor: 'dsh-docs-knowledge-title' }, t('knowledge.editor.title')),
            h('input', {
              id: 'dsh-docs-knowledge-title',
              className: 'dsh-docs-input',
              type: 'text',
              value: title,
              placeholder: t('knowledge.editor.titlePlaceholder'),
              onChange: event => setTitle(event.target.value),
              maxLength: 200,
              disabled: busy,
            })),
          h('div', { className: 'dsh-docs-form-grid' },
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-knowledge-category' }, t('knowledge.editor.category')),
              h('input', {
                id: 'dsh-docs-knowledge-category',
                className: 'dsh-docs-input',
                type: 'text',
                list: 'dsh-docs-knowledge-category-list',
                value: category,
                placeholder: t('knowledge.editor.categoryPlaceholder'),
                onChange: event => setCategory(event.target.value),
                maxLength: 64,
                disabled: busy,
              }),
              h('datalist', { id: 'dsh-docs-knowledge-category-list' },
                ...(categories || []).map(item => h('option', { key: item, value: item })))),
            h('div', { className: 'dsh-docs-field' },
              h('label', { htmlFor: 'dsh-docs-knowledge-tags' }, t('knowledge.editor.tags')),
              h('input', {
                id: 'dsh-docs-knowledge-tags',
                className: 'dsh-docs-input',
                type: 'text',
                value: tagsText,
                placeholder: t('knowledge.editor.tagsPlaceholder'),
                onChange: event => setTagsText(event.target.value),
                disabled: busy,
              }))),
          h('div', { className: 'dsh-docs-field' },
            h('label', { htmlFor: 'dsh-docs-knowledge-content' }, t('knowledge.editor.content')),
            h('textarea', {
              id: 'dsh-docs-knowledge-content',
              className: 'dsh-docs-textarea',
              rows: 10,
              value: content,
              placeholder: t('knowledge.editor.contentPlaceholder'),
              onChange: event => setContent(event.target.value),
              disabled: busy,
            })),
          errorAlert,
          h('div', { className: 'dsh-docs-modal-footer' },
            h('button', { type: 'button', className: 'dsh-docs-btn', onClick: onClose, disabled: busy }, t('common.cancel')),
            h('button', { type: 'submit', className: 'dsh-docs-btn dsh-docs-btn-primary', disabled: busy }, submitLabel)))
      }
      return h(Modal, {
        title: t(mode === 'edit' ? 'knowledge.editor.editTitle' : 'knowledge.editor.createTitle'),
        onClose: busy ? () => {} : onClose,
        t,
        size: 'wide',
      }, body)
    }

    function ConfirmDialog({ t, title, message, confirmLabel, busy, onConfirm, onCancel }) {
      return h('div', {
        className: 'dsh-docs-modal-backdrop',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !busy) onCancel() },
      },
      h('div', { className: 'dsh-docs-modal compact', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title },
        h('div', { className: 'dsh-docs-modal-head' },
          h('h2', null, title),
          h('button', {
            type: 'button',
            className: 'dsh-docs-btn dsh-docs-btn-sm dsh-docs-btn-icon',
            onClick: onCancel,
            disabled: busy,
            'aria-label': t('common.close'),
          }, h(IconClose, { size: 15 }))),
        h('div', { className: 'dsh-docs-modal-body' },
          h('p', { className: 'dsh-docs-muted', style: { margin: 0 } }, message),
          h('div', { className: 'dsh-docs-modal-footer' },
            h('button', { type: 'button', className: 'dsh-docs-btn', onClick: onCancel, disabled: busy }, t('common.cancel')),
            h('button', { type: 'button', className: 'dsh-docs-btn dsh-docs-btn-danger', onClick: onConfirm, disabled: busy }, confirmLabel)))))
    }

    function DocsPanel(props) {
      const t = props.t
      const tRef = useRef(t)
      tRef.current = t
      const alive = useRef(true)
      const [tab, setTab] = useState('documents')
      const [notice, setNotice] = useState(null)
      const [summary, setSummary] = useState({ loading: true, data: null, error: null })
      const [docQueryInput, setDocQueryInput] = useState('')
      const [docQuery, setDocQuery] = useState('')
      const [docCategory, setDocCategory] = useState('')
      const [docClassification, setDocClassification] = useState('')
      const [docSource, setDocSource] = useState('')
      const [docPage, setDocPage] = useState(1)
      const [docPageSize, setDocPageSize] = useState(20)
      const [docReload, setDocReload] = useState(0)
      const [docState, setDocState] = useState({ loading: true, data: null, error: null })
      const [knQueryInput, setKnQueryInput] = useState('')
      const [knQuery, setKnQuery] = useState('')
      const [knCategory, setKnCategory] = useState('')
      const [knPage, setKnPage] = useState(1)
      const [knPageSize, setKnPageSize] = useState(20)
      const [knReload, setKnReload] = useState(0)
      const [knState, setKnState] = useState({ loading: true, data: null, error: null })
      const [uploadOpen, setUploadOpen] = useState(false)
      const [platformOpen, setPlatformOpen] = useState(false)
      const [docDetailId, setDocDetailId] = useState(null)
      const [knowledgeDetailId, setKnowledgeDetailId] = useState(null)
      const [knowledgeEditor, setKnowledgeEditor] = useState(null)
      const [extractOpen, setExtractOpen] = useState(false)
      const [confirmDelete, setConfirmDelete] = useState(null)
      const [confirmBusy, setConfirmBusy] = useState(false)
      const [extractingId, setExtractingId] = useState(null)
      const [reparsingId, setReparsingId] = useState(null)

      const refreshState = useCallback(async () => {
        const result = await apiRequest('/state')
        if (!alive.current) return result
        if (result.code === 200 && result.data) {
          setSummary({ loading: false, data: result.data, error: null })
        } else {
          setSummary(previous => ({
            loading: false,
            data: previous.data,
            error: formatError(tRef.current, result),
          }))
        }
        return result
      }, [])

      useEffect(() => {
        alive.current = true
        void refreshState()
        return () => { alive.current = false }
      }, [refreshState])

      useEffect(() => {
        let cancelled = false
        setDocState(previous => ({ loading: true, data: previous.data, error: null }))
        const params = new URLSearchParams({
          limit: String(docPageSize),
          offset: String((docPage - 1) * docPageSize),
        })
        if (docQuery !== '') params.set('query', docQuery)
        if (docCategory !== '') params.set('category', docCategory)
        if (docClassification !== '') params.set('classification', docClassification)
        if (docSource !== '') params.set('source', docSource)
        void apiRequest(`/documents?${params.toString()}`).then((result) => {
          if (cancelled || !alive.current) return
          if (result.code === 200 && result.data) {
            setDocState({ loading: false, data: result.data, error: null })
            const total = Number(result.data.total) || 0
            const offset = (docPage - 1) * docPageSize
            if (total === 0 && docPage > 1) setDocPage(1)
            else if (total > 0 && offset >= total) setDocPage(Math.max(1, Math.ceil(total / docPageSize)))
            return
          }
          setDocState(previous => ({ loading: false, data: previous.data, error: formatError(tRef.current, result) }))
        })
        return () => { cancelled = true }
      }, [docQuery, docCategory, docClassification, docSource, docPage, docPageSize, docReload])

      useEffect(() => {
        let cancelled = false
        setKnState(previous => ({ loading: true, data: previous.data, error: null }))
        const params = new URLSearchParams({
          limit: String(knPageSize),
          offset: String((knPage - 1) * knPageSize),
        })
        if (knQuery !== '') params.set('query', knQuery)
        if (knCategory !== '') params.set('category', knCategory)
        void apiRequest(`/knowledge?${params.toString()}`).then((result) => {
          if (cancelled || !alive.current) return
          if (result.code === 200 && result.data) {
            setKnState({ loading: false, data: result.data, error: null })
            const total = Number(result.data.total) || 0
            const offset = (knPage - 1) * knPageSize
            if (total === 0 && knPage > 1) setKnPage(1)
            else if (total > 0 && offset >= total) setKnPage(Math.max(1, Math.ceil(total / knPageSize)))
            return
          }
          setKnState(previous => ({ loading: false, data: previous.data, error: formatError(tRef.current, result) }))
        })
        return () => { cancelled = true }
      }, [knQuery, knCategory, knPage, knPageSize, knReload])

      const platform = summary.data?.platform ?? (summary.loading ? null : { available: false, authenticated: false, status: 'unavailable' })
      const platformReady = platform !== null && platform.available !== false && platform.authenticated === true
      const docFacets = docState.data?.facets ?? { categories: summary.data?.categories ?? [], tags: [] }
      const knFacets = knState.data?.facets ?? { categories: summary.data?.knowledgeCategories ?? [], tags: [] }
      const docs = Array.isArray(docState.data?.items) ? docState.data.items : []
      const knowledge = Array.isArray(knState.data?.items) ? knState.data.items : []
      const docTotal = Number(docState.data?.total) || 0
      const docPages = Math.max(1, Math.ceil(docTotal / docPageSize))
      const knTotal = Number(knState.data?.total) || 0
      const knPages = Math.max(1, Math.ceil(knTotal / knPageSize))

      function resetDocFilters() {
        setDocQueryInput('')
        setDocQuery('')
        setDocCategory('')
        setDocClassification('')
        setDocSource('')
        setDocPage(1)
      }

      function submitDocSearch(event) {
        if (event) event.preventDefault()
        setDocQuery(docQueryInput.trim())
        setDocPage(1)
      }

      function resetKnFilters() {
        setKnQueryInput('')
        setKnQuery('')
        setKnCategory('')
        setKnPage(1)
      }

      function submitKnSearch(event) {
        if (event) event.preventDefault()
        setKnQuery(knQueryInput.trim())
        setKnPage(1)
      }

      async function handleExtractDocument(doc) {
        if (extractingId !== null) return
        setExtractingId(doc.id)
        const result = await apiRequest(`/documents/${encodeURIComponent(doc.id)}/extract-knowledge`, { method: 'POST', body: {} })
        if (!alive.current) return
        setExtractingId(null)
        if (result.code === 200 && result.data) {
          const count = Number(result.data.count) || 0
          setNotice({
            kind: 'success',
            key: result.data.truncated ? 'docs.extract.doneTruncated' : 'docs.extract.done',
            params: { count },
          })
          void refreshState()
          setKnReload(value => value + 1)
          return
        }
        setNotice({ kind: 'error', text: formatError(tRef.current, result) })
      }

      async function applyText(text, successKey) {
        try {
          if (typeof props.addToConversation === 'function') {
            props.addToConversation(text)
            setNotice({ kind: 'success', key: successKey })
            return
          }
        } catch (_applyError) {
          // Fall through to the clipboard path below.
        }
        const copied = await copyText(text)
        setNotice(copied
          ? { kind: 'info', key: 'notice.appliedFallback' }
          : { kind: 'error', key: 'notice.applyUnavailable' })
      }

      async function applyEntry(entry) {
        await applyText(knowledgeReferenceText(tRef.current, entry), 'notice.applied')
      }

      async function applyDocumentSummary(doc) {
        await applyText(documentSummaryText(tRef.current, doc), 'docs.apply.done')
      }

      async function handleReparseDocument(doc) {
        if (reparsingId !== null) return
        setReparsingId(doc.id)
        const result = await apiRequest(`/documents/${encodeURIComponent(doc.id)}/reparse`, { method: 'POST' })
        if (!alive.current) return
        setReparsingId(null)
        if (result.code === 200) {
          const failed = result.data?.textStatus === 'failed'
          setNotice({
            kind: failed ? 'error' : 'success',
            key: failed ? 'docs.reparse.failed' : 'docs.reparse.done',
          })
          setDocReload(value => value + 1)
          void refreshState()
          return
        }
        setNotice({ kind: 'error', text: formatError(tRef.current, result) })
      }

      async function copyEntry(entry) {
        const copied = await copyText(knowledgeReferenceText(tRef.current, entry))
        setNotice(copied
          ? { kind: 'success', key: 'notice.copied' }
          : { kind: 'error', key: 'notice.copyFailed' })
      }

      async function applyOrCopyFromList(item, action) {
        const result = await apiRequest(`/knowledge/${encodeURIComponent(item.id)}`)
        if (result.code !== 200 || !result.data) {
          setNotice({ kind: 'error', text: formatError(tRef.current, result) })
          return
        }
        if (action === 'apply') await applyEntry(result.data)
        else await copyEntry(result.data)
      }

      async function confirmDeleteAction() {
        if (confirmDelete === null || confirmBusy) return
        setConfirmBusy(true)
        const target = confirmDelete
        const path = target.kind === 'doc'
          ? `/documents/${encodeURIComponent(target.id)}`
          : `/knowledge/${encodeURIComponent(target.id)}`
        const result = await apiRequest(path, { method: 'DELETE' })
        if (!alive.current) return
        setConfirmBusy(false)
        if (result.code === 200) {
          setConfirmDelete(null)
          setNotice({ kind: 'success', key: target.kind === 'doc' ? 'docs.delete.done' : 'knowledge.delete.done' })
          if (target.kind === 'doc' && docDetailId === target.id) setDocDetailId(null)
          if (target.kind === 'knowledge' && knowledgeDetailId === target.id) setKnowledgeDetailId(null)
          void refreshState()
          if (target.kind === 'doc') setDocReload(value => value + 1)
          else setKnReload(value => value + 1)
          return
        }
        setNotice({ kind: 'error', text: formatError(tRef.current, result) })
      }

      async function downloadFromList(doc) {
        const result = await saveDocumentToDisk(doc)
        if (result.code !== 200) setNotice({ kind: 'error', text: formatError(tRef.current, result) })
      }

      async function openDocumentFromKnowledge(documentId) {
        setKnowledgeDetailId(null)
        setDocDetailId(documentId)
      }

      const header = h('header', { className: 'dsh-docs-header' },
        h('div', null,
          h('p', { className: 'dsh-docs-kicker' }, t('page.eyebrow')),
          h('h1', null, t('page.title')),
          h('p', { className: 'dsh-docs-subtitle' }, t('page.subtitle'))),
        h('div', { className: 'dsh-docs-actions' },
          h('button', {
            type: 'button',
            className: 'dsh-docs-btn',
            onClick: () => { void refreshState(); setDocReload(value => value + 1); setKnReload(value => value + 1) },
            disabled: summary.loading,
          }, h(IconRefresh, { size: 15 }), t('common.refresh'))))

      const stats = h('div', { className: 'dsh-docs-stats' },
        h('div', { className: 'dsh-docs-stat' },
          h('div', { className: 'dsh-docs-stat-icon' }, h(IconBook, { size: 20 })),
          h('div', { className: 'dsh-docs-stat-copy' },
            h('span', { className: 'dsh-docs-stat-label' }, t('stats.documents')),
            h('span', { className: 'dsh-docs-stat-value' }, String(summary.data?.documents ?? '—')))),
        h('div', { className: 'dsh-docs-stat' },
          h('div', { className: 'dsh-docs-stat-icon' }, h(IconLayers, { size: 20 })),
          h('div', { className: 'dsh-docs-stat-copy' },
            h('span', { className: 'dsh-docs-stat-label' }, t('stats.knowledge')),
            h('span', { className: 'dsh-docs-stat-value' }, String(summary.data?.knowledge ?? '—')))),
        h('div', { className: 'dsh-docs-stat' },
          h('div', { className: 'dsh-docs-stat-icon' }, h(IconInfo, { size: 20 })),
          h('div', { className: 'dsh-docs-stat-copy' },
            h('span', { className: 'dsh-docs-stat-label' }, t('stats.platform')),
            h('span', { className: 'dsh-docs-stat-value is-text' },
              h('span', { className: `dsh-docs-pill ${pillToneForPlatform(platform)}` },
                h('span', { className: 'dsh-docs-pill-dot', 'aria-hidden': 'true' }),
                platformShortLabel(t, platform))))))

      const tabs = h('div', { className: 'dsh-docs-tabs', role: 'tablist', 'aria-label': t('tabs.aria') },
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'documents',
          className: `dsh-docs-tab${tab === 'documents' ? ' is-active' : ''}`,
          'data-testid': 'docs-tab-documents',
          onClick: () => setTab('documents'),
        }, t('tabs.documents'), h('span', { className: 'dsh-docs-tab-count' }, String(summary.data?.documents ?? 0))),
        h('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': tab === 'knowledge',
          className: `dsh-docs-tab${tab === 'knowledge' ? ' is-active' : ''}`,
          'data-testid': 'docs-tab-knowledge',
          onClick: () => setTab('knowledge'),
        }, t('tabs.knowledge'), h('span', { className: 'dsh-docs-tab-count' }, String(summary.data?.knowledge ?? 0))))

      const platformDisabledHint = h('p', {
        className: `dsh-docs-hint${platformReady ? '' : ' is-warn'}`,
        id: 'dsh-docs-platform-hint',
      }, platformHint(t, platform))

      let docsList = null
      if (docState.loading && docState.data === null) {
        docsList = h('section', { className: 'dsh-docs-card' }, h('p', { className: 'dsh-docs-hint' }, t('docs.loading')))
      } else if (docs.length === 0) {
        docsList = h('section', { className: 'dsh-docs-card dsh-docs-empty' },
          h('div', { className: 'dsh-docs-empty-mark' }, h(IconBook, { size: 21 })),
          h('h3', null, t('docs.empty')),
          h('p', null, t('docs.emptyHint')))
      } else {
        docsList = h('div', { className: 'dsh-docs-items' },
          ...docs.map((doc) => {
            const statusPill = parseStatusPill(t, doc)
            const tagsBlock = Array.isArray(doc.tags) && doc.tags.length > 0
              ? h('div', { className: 'dsh-docs-tags' }, ...doc.tags.map(tag => h('span', { key: tag, className: 'dsh-docs-tag' }, tag)))
              : null
            const snippetBlock = typeof doc.snippet === 'string' && doc.snippet !== ''
              ? h('p', { className: 'dsh-docs-snippet' }, doc.snippet)
              : null
            const warnings = Array.isArray(doc.warnings)
              ? doc.warnings.filter(warning => typeof warning === 'string' && warning !== '')
              : []
            const warningBlock = warnings.length > 0
              ? h('div', { className: 'dsh-docs-warnings' },
                  ...warnings.slice(0, 3).map((warning, index) => h('p', { key: index, className: 'dsh-docs-hint is-warn' }, warning)))
              : null
            const metaParts = []
            if (Number.isInteger(doc.pageCount) && doc.pageCount > 0) {
              metaParts.push(t('docs.meta.pages', { count: doc.pageCount }))
            }
            if (Number.isInteger(doc.sheetCount) && doc.sheetCount > 0) {
              metaParts.push(t('docs.meta.sheets', { count: doc.sheetCount }))
            }
            if (doc.parseCached === true) metaParts.push(t('docs.meta.cached'))
            const metaBlock = metaParts.length > 0
              ? h('p', { className: 'dsh-docs-hint' }, metaParts.join(' · '))
              : null
            const extractTitle = doc.hasText ? undefined : t('docs.action.extractDisabled')
            const extractLabel = extractingId === doc.id ? t('docs.extracting') : t('docs.action.extract')
            const reparseLabel = reparsingId === doc.id ? t('docs.reparsing') : t('docs.action.reparse')
            // Overlapping reparses share one cache write; disable other rows while one runs.
            const reparseDisabled = reparsingId !== null
            return h('article', { key: doc.id, className: 'dsh-docs-item', 'data-testid': 'docs-item', 'data-doc-id': doc.id },
              h('div', { className: 'dsh-docs-item-head' },
                h('h3', { className: 'dsh-docs-item-title' }, doc.name),
                h('div', { className: 'dsh-docs-item-pills' },
                  h('span', { className: 'dsh-docs-pill tone-brand' }, sourceLabel(t, doc.source)),
                  h('span', { className: 'dsh-docs-pill tone-idle' }, classificationLabel(t, doc.classification)),
                  statusPill)),
              h('div', { className: 'dsh-docs-kv-grid' },
                h('div', { className: 'dsh-docs-kv' }, h('span', null, t('docs.field.category')), h('span', null, doc.category || t('common.dash'))),
                h('div', { className: 'dsh-docs-kv' }, h('span', null, t('docs.field.size')), h('span', null, formatSize(doc.size))),
                h('div', { className: 'dsh-docs-kv' }, h('span', null, t('docs.field.updated')), h('span', null, formatTime(doc.updatedAt))),
                h('div', { className: 'dsh-docs-kv' }, h('span', null, t('docs.field.device')), h('span', null, deviceLabel(t, doc.device)))),
              tagsBlock,
              h('p', { className: `dsh-docs-item-text${doc.textStatus === 'pending-ocr' || doc.textStatus === 'failed' ? ' is-warn' : ''}` }, documentTextLabel(t, doc)),
              metaBlock,
              warningBlock,
              snippetBlock,
              h('div', { className: 'dsh-docs-item-actions' },
                h('button', { type: 'button', className: 'dsh-docs-btn dsh-docs-btn-sm', onClick: () => setDocDetailId(doc.id) }, t('docs.action.view')),
                h('button', { type: 'button', className: 'dsh-docs-btn dsh-docs-btn-sm', onClick: () => { void downloadFromList(doc) } }, t('docs.action.download')),
                h('button', {
                  type: 'button',
                  className: 'dsh-docs-btn dsh-docs-btn-sm',
                  disabled: !doc.hasText || extractingId !== null,
                  title: extractTitle,
                  onClick: () => { void handleExtractDocument(doc) },
                }, extractLabel),
                h('button', {
                  type: 'button',
                  className: 'dsh-docs-btn dsh-docs-btn-sm',
                  'data-testid': 'docs-item-reparse',
                  disabled: reparseDisabled,
                  onClick: () => { void handleReparseDocument(doc) },
                }, reparseLabel),
                h('button', {
                  type: 'button',
                  className: 'dsh-docs-btn dsh-docs-btn-sm dsh-docs-btn-danger',
                  onClick: () => setConfirmDelete({ kind: 'doc', id: doc.id, name: doc.name }),
                }, t('docs.action.delete'))))
          }))
      }
      const documentsSection = h('div', { className: 'dsh-docs-section', role: 'tabpanel' },
        h('section', { className: 'dsh-docs-card dsh-docs-toolbar-card' },
          h('form', { className: 'dsh-docs-toolbar', onSubmit: submitDocSearch, role: 'search' },
            h('div', { className: 'dsh-docs-search' },
              h(IconSearch, { size: 15 }),
              h('input', {
                className: 'dsh-docs-input',
                type: 'search',
                value: docQueryInput,
                placeholder: t('docs.searchPlaceholder'),
                'aria-label': t('docs.searchPlaceholder'),
                onChange: event => setDocQueryInput(event.target.value),
              })),
            h('button', { type: 'submit', className: 'dsh-docs-btn' }, t('common.search'))),
          h('div', { className: 'dsh-docs-filter-grid' },
            h('div', { className: 'dsh-docs-filter-field' },
              h('label', { htmlFor: 'dsh-docs-filter-category' }, t('docs.field.category')),
              h('select', {
                id: 'dsh-docs-filter-category',
                className: 'dsh-docs-select',
                value: docCategory,
                onChange: (event) => { setDocCategory(event.target.value); setDocPage(1) },
              },
              h('option', { value: '' }, t('docs.filter.category')),
              ...(docFacets.categories || []).map(item => h('option', { key: item, value: item }, item)))),
            h('div', { className: 'dsh-docs-filter-field' },
              h('label', { htmlFor: 'dsh-docs-filter-classification' }, t('docs.field.classification')),
              h('select', {
                id: 'dsh-docs-filter-classification',
                className: 'dsh-docs-select',
                value: docClassification,
                onChange: (event) => { setDocClassification(event.target.value); setDocPage(1) },
              },
              h('option', { value: '' }, t('docs.filter.classification')),
              ...CLASSIFICATIONS.map(value => h('option', { key: value, value }, classificationLabel(t, value))))),
            h('div', { className: 'dsh-docs-filter-field' },
              h('label', { htmlFor: 'dsh-docs-filter-source' }, t('docs.field.source')),
              h('select', {
                id: 'dsh-docs-filter-source',
                className: 'dsh-docs-select',
                value: docSource,
                onChange: (event) => { setDocSource(event.target.value); setDocPage(1) },
              },
              h('option', { value: '' }, t('docs.filter.source')),
              ...Object.keys(SOURCE_KEYS).map(value => h('option', { key: value, value }, sourceLabel(t, value))))),
            h('div', { className: 'dsh-docs-filter-field' },
              h('button', { type: 'button', className: 'dsh-docs-btn', onClick: resetDocFilters }, t('docs.filter.reset')))),
          h('div', { className: 'dsh-docs-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-docs-btn dsh-docs-btn-primary',
              'data-testid': 'docs-upload-open',
              onClick: () => setUploadOpen(true),
            }, h(IconUpload, { size: 15 }), t('docs.upload.open')),
            h('button', {
              type: 'button',
              className: 'dsh-docs-btn',
              'data-testid': 'docs-platform-open',
              disabled: !platformReady,
              'aria-describedby': 'dsh-docs-platform-hint',
              onClick: () => setPlatformOpen(true),
            }, h(IconDownload, { size: 15 }), t('docs.platform.open')))),
        docState.error
          ? h('div', { className: 'dsh-docs-alert error', role: 'alert' },
              h(IconAlert, { size: 17 }),
              h('div', { className: 'dsh-docs-alert-content' }, docState.error),
              h('button', {
                type: 'button',
                className: 'dsh-docs-btn',
                onClick: () => { setDocReload(value => value + 1); void refreshState() },
              }, t('common.retry')))
          : null,
        docsList,
        h(Pager, {
          t,
          total: docTotal,
          page: docPage,
          pageSize: docPageSize,
          pages: docPages,
          onPage: setDocPage,
          onPageSize: (value) => { setDocPageSize(value); setDocPage(1) },
        }))

      let knList = null
      if (knState.loading && knState.data === null) {
        knList = h('section', { className: 'dsh-docs-card' }, h('p', { className: 'dsh-docs-hint' }, t('knowledge.loading')))
      } else if (knowledge.length === 0) {
        knList = h('section', { className: 'dsh-docs-card dsh-docs-empty' },
          h('div', { className: 'dsh-docs-empty-mark' }, h(IconLayers, { size: 21 })),
          h('h3', null, t('knowledge.empty')),
          h('p', null, t('knowledge.emptyHint')))
      } else {
        knList = h('div', { className: 'dsh-docs-items' },
          ...knowledge.map((entry) => {
            const originKey = entry.origin === 'extracted' ? 'knowledge.origin.extracted' : 'knowledge.origin.manual'
            const tagsBlock = Array.isArray(entry.tags) && entry.tags.length > 0
              ? h('div', { className: 'dsh-docs-tags' }, ...entry.tags.map(tag => h('span', { key: tag, className: 'dsh-docs-tag' }, tag)))
              : null
            let sourceButton = null
            if (entry.sourceDocumentId) {
              sourceButton = h('button', {
                type: 'button',
                className: 'dsh-docs-btn dsh-docs-btn-sm',
                onClick: () => { void openDocumentFromKnowledge(entry.sourceDocumentId) },
              }, t('knowledge.action.viewSource'))
            }
            return h('article', { key: entry.id, className: 'dsh-docs-item', 'data-testid': 'knowledge-item', 'data-knowledge-id': entry.id },
              h('div', { className: 'dsh-docs-item-head' },
                h('h3', { className: 'dsh-docs-item-title' }, entry.title),
                h('div', { className: 'dsh-docs-item-pills' },
                  h('span', { className: 'dsh-docs-pill tone-brand' }, entry.category || t('common.dash')),
                  h('span', { className: 'dsh-docs-pill tone-idle' }, t(originKey)))),
              h('div', { className: 'dsh-docs-kv-grid' },
                h('div', { className: 'dsh-docs-kv' },
                  h('span', null, t('knowledge.field.source')),
                  h('span', null, entry.sourceDocumentName || entry.sourceDocumentId || t('knowledge.source.none'))),
                (() => {
                  const locationText = knowledgeLocationLabel(t, entry)
                  return locationText === ''
                    ? null
                    : h('div', { className: 'dsh-docs-kv' },
                        h('span', null, t('knowledge.field.location')),
                        h('span', null, locationText))
                })(),
                h('div', { className: 'dsh-docs-kv' }, h('span', null, t('knowledge.field.updated')), h('span', null, formatTime(entry.updatedAt)))),
              tagsBlock,
              h('p', { className: 'dsh-docs-snippet' }, entry.snippet || entry.contentPreview || ''),
              h('div', { className: 'dsh-docs-item-actions' },
                h('button', { type: 'button', className: 'dsh-docs-btn dsh-docs-btn-sm', onClick: () => setKnowledgeDetailId(entry.id) }, t('common.view')),
                h('button', {
                  type: 'button',
                  className: 'dsh-docs-btn dsh-docs-btn-sm dsh-docs-btn-primary',
                  onClick: () => { void applyOrCopyFromList(entry, 'apply') },
                }, t('knowledge.action.apply')),
                h('button', {
                  type: 'button',
                  className: 'dsh-docs-btn dsh-docs-btn-sm',
                  onClick: () => { void applyOrCopyFromList(entry, 'copy') },
                }, t('knowledge.action.copy')),
                sourceButton,
                h('button', {
                  type: 'button',
                  className: 'dsh-docs-btn dsh-docs-btn-sm',
                  onClick: () => setKnowledgeEditor({ mode: 'edit', id: entry.id, initial: null }),
                }, t('common.edit')),
                h('button', {
                  type: 'button',
                  className: 'dsh-docs-btn dsh-docs-btn-sm dsh-docs-btn-danger',
                  onClick: () => setConfirmDelete({ kind: 'knowledge', id: entry.id, name: entry.title }),
                }, t('common.delete'))))
          }))
      }
      const knowledgeSection = h('div', { className: 'dsh-docs-section', role: 'tabpanel' },
        h('section', { className: 'dsh-docs-card dsh-docs-toolbar-card' },
          h('form', { className: 'dsh-docs-toolbar', onSubmit: submitKnSearch, role: 'search' },
            h('div', { className: 'dsh-docs-search' },
              h(IconSearch, { size: 15 }),
              h('input', {
                className: 'dsh-docs-input',
                type: 'search',
                value: knQueryInput,
                placeholder: t('knowledge.searchPlaceholder'),
                'aria-label': t('knowledge.searchPlaceholder'),
                onChange: event => setKnQueryInput(event.target.value),
              })),
            h('button', { type: 'submit', className: 'dsh-docs-btn' }, t('common.search'))),
          h('div', { className: 'dsh-docs-filter-grid' },
            h('div', { className: 'dsh-docs-filter-field' },
              h('label', { htmlFor: 'dsh-docs-kn-category' }, t('knowledge.field.category')),
              h('select', {
                id: 'dsh-docs-kn-category',
                className: 'dsh-docs-select',
                value: knCategory,
                onChange: (event) => { setKnCategory(event.target.value); setKnPage(1) },
              },
              h('option', { value: '' }, t('knowledge.filter.category')),
              ...(knFacets.categories || []).map(item => h('option', { key: item, value: item }, item)))),
            h('div', { className: 'dsh-docs-filter-field' },
              h('button', { type: 'button', className: 'dsh-docs-btn', onClick: resetKnFilters }, t('docs.filter.reset')))),
          h('div', { className: 'dsh-docs-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-docs-btn dsh-docs-btn-primary',
              'data-testid': 'knowledge-create-open',
              onClick: () => setKnowledgeEditor({ mode: 'create', id: null, initial: null }),
            }, h(IconPlus, { size: 15 }), t('knowledge.action.create')),
            h('button', {
              type: 'button',
              className: 'dsh-docs-btn',
              'data-testid': 'knowledge-extract-open',
              onClick: () => setExtractOpen(true),
            }, h(IconBook, { size: 15 }), t('knowledge.action.extract')))),
        knState.error
          ? h('div', { className: 'dsh-docs-alert error', role: 'alert' },
              h(IconAlert, { size: 17 }),
              h('div', { className: 'dsh-docs-alert-content' }, knState.error),
              h('button', {
                type: 'button',
                className: 'dsh-docs-btn',
                onClick: () => { setKnReload(value => value + 1); void refreshState() },
              }, t('common.retry')))
          : null,
        knList,
        h(Pager, {
          t,
          total: knTotal,
          page: knPage,
          pageSize: knPageSize,
          pages: knPages,
          onPage: setKnPage,
          onPageSize: (value) => { setKnPageSize(value); setKnPage(1) },
        }))

      let confirmDialog = null
      if (confirmDelete !== null) {
        const isDoc = confirmDelete.kind === 'doc'
        const title = t(isDoc ? 'docs.delete.title' : 'knowledge.delete.title')
        const message = t(isDoc ? 'docs.delete.message' : 'knowledge.delete.message', { name: confirmDelete.name, title: confirmDelete.name })
        let confirmLabel = t(isDoc ? 'docs.delete.confirm' : 'common.delete')
        if (confirmBusy) confirmLabel = t('common.saving')
        confirmDialog = h(ConfirmDialog, {
          t,
          title,
          message,
          confirmLabel,
          busy: confirmBusy,
          onConfirm: () => { void confirmDeleteAction() },
          onCancel: () => { if (!confirmBusy) setConfirmDelete(null) },
        })
      }
      return h('section', { className: 'dsh-docs-page', 'aria-label': t('page.title'), 'data-testid': 'docs-library-page' },
        h('style', null, CSS),
        h('div', { className: 'dsh-docs-scroll' },
          h('div', { className: 'dsh-docs-content' },
            header,
            h(Notice, { t, notice, onDismiss: () => setNotice(null) }),
            summary.error
              ? h('div', { className: 'dsh-docs-alert error', role: 'alert' }, h(IconAlert, { size: 17 }), h('div', { className: 'dsh-docs-alert-content' }, summary.error))
              : null,
            platformDisabledHint,
            stats,
            tabs,
            tab === 'documents' ? documentsSection : knowledgeSection,
            h('p', { className: 'dsh-docs-footer' }, t('footer.note')))),
        uploadOpen
          ? h(UploadModal, {
              t,
              categories: summary.data?.categories ?? [],
              onClose: () => setUploadOpen(false),
              onDone: () => {
                setUploadOpen(false)
                setNotice({ kind: 'success', key: 'docs.upload.done' })
                setDocPage(1)
                setDocReload(value => value + 1)
                void refreshState()
              },
            })
          : null,
        platformOpen
          ? h(PlatformModal, {
              t,
              platform,
              refreshState,
              onClose: () => setPlatformOpen(false),
              onDone: () => {
                setPlatformOpen(false)
                setNotice({ kind: 'success', key: 'platform.modal.done' })
                setDocPage(1)
                setDocReload(value => value + 1)
                void refreshState()
              },
            })
          : null,
        docDetailId !== null
          ? h(DocumentDetailModal, {
              t,
              id: docDetailId,
              onClose: () => setDocDetailId(null),
              onApplySummary: (doc) => { void applyDocumentSummary(doc) },
              onChanged: () => {
                setDocReload(value => value + 1)
                void refreshState()
              },
            })
          : null,
        knowledgeDetailId !== null
          ? h(KnowledgeDetailModal, {
              t,
              id: knowledgeDetailId,
              onClose: () => setKnowledgeDetailId(null),
              onApply: (entry) => { void applyEntry(entry) },
              onCopy: (entry) => { void copyEntry(entry) },
              onEdit: (entry) => {
                setKnowledgeDetailId(null)
                setKnowledgeEditor({ mode: 'edit', id: entry.id, initial: entry })
              },
              onOpenDocument: (sourceId) => { void openDocumentFromKnowledge(sourceId) },
            })
          : null,
        knowledgeEditor !== null
          ? h(KnowledgeEditorModal, {
              t,
              mode: knowledgeEditor.mode,
              id: knowledgeEditor.id,
              initial: knowledgeEditor.initial,
              categories: summary.data?.knowledgeCategories ?? [],
              onClose: () => setKnowledgeEditor(null),
              onDone: (_result, mode) => {
                setKnowledgeEditor(null)
                setNotice({ kind: 'success', key: mode === 'edit' ? 'knowledge.editor.updated' : 'knowledge.editor.created' })
                setKnPage(1)
                setKnReload(value => value + 1)
                void refreshState()
              },
            })
          : null,
        extractOpen
          ? h(ExtractKnowledgeModal, {
              t,
              onClose: () => setExtractOpen(false),
              onCompleted: (result) => {
                setExtractOpen(false)
                const count = Number(result.data?.count) || 0
                setNotice({
                  kind: 'success',
                  key: result.data?.truncated ? 'docs.extract.doneTruncated' : 'docs.extract.done',
                  params: { count },
                })
                setKnPage(1)
                setKnReload(value => value + 1)
                void refreshState()
              },
            })
          : null,
        confirmDialog)
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'docs-library: dictionaries')
        const addToConversation = (prompt) => {
          ctx.uiWorkspace.startSession(undefined, { prompt, whenDraftExists: 'append' })
        }
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ addToConversation }),
        }, DocsPanel))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 21,
          locale: NS,
          label: () => ctx.locale.bind(NS)('nav.title'),
        }, PanelIcon))
      },
    }
  },
})
