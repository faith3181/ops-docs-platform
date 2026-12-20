/**
 * Model-facing tools over the local document library and knowledge base.
 * Results are structured `{ code, msg, data? }` objects and expose neither
 * credentials nor absolute local paths.
 */

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['code', 'msg'],
  properties: {
    code: { type: 'integer' },
    msg: { type: 'string' },
    data: {},
  },
}

const CLASSIFICATION_ENUM = ['public', 'internal', 'secret', 'confidential']
const TOOL_KNOWLEDGE_CONTENT_MAX = 20_000

function renderResult(_args, value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

function readOnlyTool(name, description, parameters, run) {
  return {
    name,
    description,
    parameters,
    output: { schema: OUTPUT_SCHEMA, render: renderResult },
    host: 'independent',
    isConcurrencySafe: () => true,
    presentCall: () => ({ card: 'generic', title: name, kind: 'read' }),
    async execute(args, exec) {
      try {
        return await run(args, { signal: exec?.signal })
      } catch (_toolError) {
        return { code: 500, msg: '请求处理失败，请稍后重试' }
      }
    },
  }
}

function writeTool(name, description, parameters, run) {
  return {
    name,
    description,
    parameters,
    output: { schema: OUTPUT_SCHEMA, render: renderResult },
    host: 'independent',
    isConcurrencySafe: () => false,
    presentCall: () => ({ card: 'generic', title: name, kind: 'execute' }),
    async execute(args, exec) {
      try {
        return await run(args, { signal: exec?.signal })
      } catch (_toolError) {
        return { code: 500, msg: '请求处理失败，请稍后重试' }
      }
    },
  }
}

function toolDocument(item) {
  if (item === null || typeof item !== 'object') return item
  const result = {
    id: item.id,
    name: item.name,
    category: item.category,
    tags: item.tags,
    classification: item.classification,
    status: item.status,
    source: item.source,
    size: item.size,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    textStatus: item.textStatus,
    textMessage: item.textMessage,
    textChars: item.textChars,
    contentHash: item.contentHash ?? null,
    parseCached: item.parseCached === true,
    warnings: Array.isArray(item.warnings) ? item.warnings : [],
    parseMetadata: item.parseMetadata ?? null,
    pageCount: Number.isInteger(item.pageCount) ? item.pageCount : 0,
    sheetCount: Number.isInteger(item.sheetCount) ? item.sheetCount : 0,
    hasText: item.hasText,
    device: item.device,
    platformFileId: item.platformFileId,
  }
  if (typeof item.snippet === 'string') result.snippet = item.snippet
  return result
}

function toolKnowledge(item) {
  if (item === null || typeof item !== 'object') return item
  return {
    id: item.id,
    title: item.title,
    category: item.category,
    tags: item.tags,
    sourceDocumentId: item.sourceDocumentId,
    sourceDocumentName: item.sourceDocumentName,
    pageNumber: Number.isInteger(item.pageNumber) && item.pageNumber > 0 ? item.pageNumber : null,
    sheetName: typeof item.sheetName === 'string' && item.sheetName !== '' ? item.sheetName : null,
    origin: item.origin,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    contentPreview: item.contentPreview,
    contentChars: item.contentChars,
    ...(typeof item.snippet === 'string' ? { snippet: item.snippet } : {}),
  }
}

function mapDocumentsResult(result, mapItem = toolDocument) {
  if (result?.code !== 200 || !result.data || typeof result.data !== 'object') return result
  return {
    ...result,
    data: {
      ...result.data,
      items: Array.isArray(result.data.items) ? result.data.items.map(mapItem) : [],
    },
  }
}

function mapKnowledgeResult(result, mapItem = toolKnowledge) {
  if (result?.code !== 200 || !result.data || typeof result.data !== 'object') return result
  return {
    ...result,
    data: {
      ...result.data,
      items: Array.isArray(result.data.items) ? result.data.items.map(mapItem) : [],
    },
  }
}

/**
 * Build Host tool definitions closed over the document service.
 * @param {import('./service.js').DocsService} service - Initialized document service.
 * @returns {object[]} Tool registry definitions.
 */
export function createToolDefinitions(service) {
  return [
    readOnlyTool(
      'docsList',
      'Read-only: list local documents in the document library with optional filters. '
        + 'Returns document metadata (id, name, category, tags, classification, status, source, size, timestamps, '
        + 'textStatus, device binding, platformFileId). Never returns bytes, secrets, or absolute local paths. '
        + 'Use docsSearch to search extracted text; use docsGetDocument to read extracted text.',
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          query: { type: 'string', description: 'Optional keyword filter matching name, tags, category, or extracted text.' },
          category: { type: 'string', description: 'Exact category filter.' },
          tag: { type: 'string', description: 'Exact tag filter.' },
          classification: { type: 'string', enum: CLASSIFICATION_ENUM, description: 'Classification code.' },
          source: { type: 'string', enum: ['upload', 'platform'], description: 'Document source.' },
          deviceId: { type: ['integer', 'string'], description: 'Bound device id filter (positive integer or platform string identifier).' },
          limit: { type: 'integer', minimum: 1, maximum: 100, description: 'Maximum items, default 50, max 100.' },
          offset: { type: 'integer', minimum: 0, description: 'Result offset, default 0.' },
        },
      },
      async (args) => mapDocumentsResult(await service.listDocuments(args ?? {})),
    ),

    readOnlyTool(
      'docsSearch',
      'Read-only: search local documents and/or knowledge entries by keyword terms across name/title, content, '
        + 'category, tags, and source document name. Returns matching metadata with short snippets; never returns '
        + 'absolute paths or secrets. Use scope=documents or scope=knowledge to narrow the search.',
      {
        type: 'object',
        additionalProperties: false,
        required: ['query'],
        properties: {
          query: { type: 'string', description: 'Search terms; every whitespace-separated term must match.' },
          scope: {
            type: 'string',
            enum: ['documents', 'knowledge', 'all'],
            description: 'Search scope, default all.',
          },
          category: { type: 'string', description: 'Optional exact category filter.' },
          tag: { type: 'string', description: 'Optional exact tag filter.' },
          limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum items per scope, default 10, max 50.' },
        },
      },
      async (args) => {
        const input = args ?? {}
        const scope = input.scope === 'documents' || input.scope === 'knowledge' || input.scope === 'all'
          ? input.scope
          : 'all'
        const limit = input.limit === undefined ? 10 : input.limit
        const common = {
          query: input.query,
          limit,
          ...(input.category === undefined ? {} : { category: input.category }),
          ...(input.tag === undefined ? {} : { tag: input.tag }),
        }
        let documents = []
        let knowledge = []
        if (scope === 'all' || scope === 'documents') {
          const docResult = await service.listDocuments(common)
          if (docResult.code !== 200) return docResult
          documents = docResult.data.items.map(item => toolDocument(item))
        }
        if (scope === 'all' || scope === 'knowledge') {
          const knowledgeResult = await service.listKnowledge(common)
          if (knowledgeResult.code !== 200) return knowledgeResult
          knowledge = knowledgeResult.data.items.map(item => toolKnowledge(item))
        }
        return {
          code: 200,
          msg: 'success',
          data: {
            scope,
            documents,
            knowledge,
          },
        }
      },
    ),

    readOnlyTool(
      'docsGetKnowledge',
      'Read-only: read a local knowledge entry in full by id, or list/search knowledge entries with previews. '
        + 'With id: returns title, category, tags, source document id/name, pageNumber/sheetName location when '
        + 'extracted from a parsed document, origin, content (truncated at 20,000 characters with '
        + 'contentTruncated flag), and timestamps. Without id: returns summaries matching optional '
        + 'query/category/tag/sourceDocumentId filters. Never returns secrets or absolute paths.',
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string', description: 'Knowledge entry id; when present returns that entry in full.' },
          query: { type: 'string', description: 'Keyword filter for title, content, tags, category, or source document name.' },
          category: { type: 'string', description: 'Exact category filter.' },
          tag: { type: 'string', description: 'Exact tag filter.' },
          sourceDocumentId: { type: 'string', description: 'Source document id filter.' },
          limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum summaries, default 20, max 50.' },
          offset: { type: 'integer', minimum: 0, description: 'Result offset, default 0.' },
        },
      },
      async (args) => {
        const input = args ?? {}
        if (typeof input.id === 'string' && input.id.trim() !== '') {
          const result = await service.getKnowledge(input.id)
          if (result.code !== 200) return result
          const { content, ...rest } = result.data
          const text = typeof content === 'string' ? content : ''
          const contentTruncated = text.length > TOOL_KNOWLEDGE_CONTENT_MAX
          return {
            code: 200,
            msg: result.msg,
            data: {
              ...rest,
              content: contentTruncated ? text.slice(0, TOOL_KNOWLEDGE_CONTENT_MAX) : text,
              contentTruncated,
              contentChars: text.length,
            },
          }
        }
        const listInput = {
          ...(input.query === undefined ? {} : { query: input.query }),
          ...(input.category === undefined ? {} : { category: input.category }),
          ...(input.tag === undefined ? {} : { tag: input.tag }),
          ...(input.sourceDocumentId === undefined ? {} : { sourceDocumentId: input.sourceDocumentId }),
          limit: input.limit === undefined ? 20 : input.limit,
          ...(input.offset === undefined ? {} : { offset: input.offset }),
        }
        return mapKnowledgeResult(await service.listKnowledge(listInput))
      },
    ),

    readOnlyTool(
      'docsGetDocument',
      'Read-only: read one local document record by id, including metadata, parse status/warnings, page/sheet '
        + 'counts, and optionally its extracted text (plain text, Markdown, PDF, DOCX, XLSX, and OCR images). '
        + 'Large parsed documents are segmented by page/sheet: segments lists page-<n> and sheet-<index> ids, '
        + 'and passing segment returns only that segment text instead of the whole document. Text is truncated '
        + 'to maxChars (default 12,000, max 50,000) with extractedTextTruncated set when shortened. Never returns '
        + 'file bytes, secrets, or absolute local paths.',
      {
        type: 'object',
        additionalProperties: false,
        required: ['id'],
        properties: {
          id: { type: 'string', description: 'Document id.' },
          includeText: { type: 'boolean', description: 'Include extracted text, default true.' },
          maxChars: { type: 'integer', minimum: 100, maximum: 50000, description: 'Maximum extracted text characters, default 12000.' },
          segment: { type: 'string', description: 'Optional page-<n> or sheet-<index> segment id to return only that segment.' },
        },
      },
      async (args) => {
        const input = args ?? {}
        const maxChars = input.maxChars === undefined ? 12000 : input.maxChars
        const segment = typeof input.segment === 'string' && input.segment.trim() !== ''
          ? input.segment.trim()
          : undefined
        const result = await service.getDocument(input.id, {
          maxChars,
          ...(segment === undefined ? {} : { segment }),
        })
        if (result.code !== 200) return result
        const data = { ...result.data }
        const extractedText = typeof data.extractedText === 'string' ? data.extractedText : null
        const includeText = input.includeText !== false
        return {
          code: 200,
          msg: result.msg,
          data: {
            ...toolDocument(data),
            extractedText: includeText ? extractedText : null,
            extractedTextChars: data.extractedTextChars,
            extractedTextTruncated: includeText ? data.extractedTextTruncated === true : false,
            totalTextChars: data.totalTextChars ?? 0,
            selectedSegment: data.selectedSegment ?? null,
            segments: Array.isArray(data.segments) ? data.segments : [],
          },
        }
      },
    ),

    writeTool(
      'docsImportPlatformFile',
      'Write: download exactly one file from the maintenance platform into the local document library via the '
        + 'shared maintenancePlatform Host service, bind it to an optional device, and parse its text on the '
        + 'Host (PDF/DOCX/XLSX/OCR images/text; duplicate content may reuse the hash parse cache). Requires the '
        + 'maintenance platform plugin loaded and signed in, and must be triggered for a single explicit file '
        + 'request by the user; never batch-download platform files and never retry automatically. Optionally '
        + 'binds the imported document to a device (deviceId and deviceName). [fileId] is the platform file id '
        + '(positive integer). Returns document metadata only, never file bytes, tokens, passwords, or absolute '
        + 'paths. Known platform errors: 20202 login expired, 22002 login rate limited, 401 not signed in, 502 '
        + 'network failure, 503 maintenance plugin unavailable.',
      {
        type: 'object',
        additionalProperties: false,
        required: ['fileId'],
        properties: {
          fileId: {
            type: ['integer', 'string'],
            description: 'Platform file id (positive integer, from the device document metadata).',
          },
          name: { type: 'string', description: 'Optional local display name; defaults to the platform filename.' },
          category: { type: 'string', description: 'Optional category; defaults to 设备说明书.' },
          tags: { type: 'array', items: { type: 'string' }, description: 'Optional tags (max 20).' },
          classification: { type: 'string', enum: CLASSIFICATION_ENUM, description: 'Optional classification, default internal.' },
          deviceId: {
            type: ['integer', 'string'],
            description: 'Optional id of the bound device (positive integer or platform string identifier).',
          },
          deviceName: { type: 'string', description: 'Optional display name of the bound device.' },
        },
      },
      async (args) => {
        const result = await service.importPlatformFile(args ?? {})
        if (result.code !== 200 || !result.data || typeof result.data !== 'object') return result
        return { ...result, data: toolDocument(result.data) }
      },
    ),
  ]
}
