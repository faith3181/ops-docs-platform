/**
 * File-format metadata, native plain-text decoding, and knowledge splitting
 * shared by the Host document parser and service.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const MAX_EXTRACT_CHARS = 2_000_000
export const MAX_KNOWLEDGE_ENTRIES = 50
export const MAX_KNOWLEDGE_CONTENT_CHARS = 20_000

export const TEXT_EXTENSIONS = Object.freeze(new Set([
  '.txt', '.md', '.markdown', '.json', '.csv', '.log', '.yaml', '.yml', '.xml', '.html', '.htm',
]))

export const STRUCTURED_DOCUMENT_EXTENSIONS = Object.freeze(new Set(['.pdf', '.docx', '.xlsx']))

export const OCR_IMAGE_EXTENSIONS = Object.freeze(new Set([
  '.png', '.jpg', '.jpeg', '.bmp', '.webp', '.tif', '.tiff',
]))

export const SUPPORTED_UPLOAD_EXTENSIONS = Object.freeze(new Set([
  ...TEXT_EXTENSIONS,
  ...STRUCTURED_DOCUMENT_EXTENSIONS,
  ...OCR_IMAGE_EXTENSIONS,
]))

const CONTENT_TYPE_BY_EXTENSION = Object.freeze({
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.markdown': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.bmp': 'image/bmp',
  '.webp': 'image/webp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
})

const EXTENSION_BY_CONTENT_TYPE = Object.freeze({
  'application/pdf': '.pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'application/json': '.json',
  'text/csv': '.csv',
  'text/yaml': '.yaml',
  'application/xml': '.xml',
  'text/xml': '.xml',
  'text/html': '.html',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/bmp': '.bmp',
  'image/webp': '.webp',
  'image/tiff': '.tiff',
})

export const CONTENT_TYPES_BY_EXTENSION = CONTENT_TYPE_BY_EXTENSION

/**
 * Read the lowercase extension of a display filename.
 * @param name - File name supplied by a user or platform response.
 * @returns Dot-prefixed extension, or an empty string when the name has none.
 */
export function normalizeExtension(name) {
  if (typeof name !== 'string') return ''
  const trimmed = name.trim()
  const dot = trimmed.lastIndexOf('.')
  if (dot <= 0) return ''
  const extension = trimmed.slice(dot).toLowerCase()
  return /^\.[a-z0-9]{1,10}$/.test(extension) ? extension : ''
}

/**
 * Map a stored extension to a download content type.
 * @param extension - Dot-prefixed lowercase extension.
 * @returns MIME type for HTTP responses.
 */
export function contentTypeForExtension(extension) {
  return CONTENT_TYPE_BY_EXTENSION[extension] ?? 'application/octet-stream'
}

/**
 * Derive a file extension from a platform response content type.
 * @param contentType - Raw Content-Type header value.
 * @returns Dot-prefixed extension, or an empty string when unknown.
 */
export function extensionForContentType(contentType) {
  if (typeof contentType !== 'string') return ''
  const base = contentType.split(';', 1)[0].trim().toLowerCase()
  return EXTENSION_BY_CONTENT_TYPE[base] ?? ''
}

/**
 * Normalize decoded or extracted text without inventing content.
 * @param value - Raw string from a parser or text decoder.
 * @returns LF-normalized trimmed text with control bytes removed.
 */
export function normalizeExtractedText(value) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .split('\n')
    .map(line => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/**
 * Decode a plain-text buffer, honoring UTF-16 and UTF-8 byte-order marks.
 * @param buffer - Complete file bytes.
 * @returns Decoded text.
 */
export function decodeTextBuffer(buffer) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? [])
  if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
    return new TextDecoder('utf-16le', { fatal: false }).decode(bytes.subarray(2))
  }
  if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
    return new TextDecoder('utf-16be', { fatal: false }).decode(bytes.subarray(2))
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

/**
 * Synchronously extract text for plain-text formats only.
 * Binary formats are parsed asynchronously by `DocumentParser`.
 * @param extension - Dot-prefixed lowercase extension.
 * @param buffer - Complete file bytes.
 * @returns Extraction status, optional text, and an optional user-readable note.
 */
export function extractDocumentText(extension, buffer) {
  if (!TEXT_EXTENSIONS.has(extension)) {
    return {
      status: 'unsupported',
      text: undefined,
      truncated: false,
      message: '该文件类型需由 DocumentParser 异步解析',
    }
  }
  let text = normalizeExtractedText(decodeTextBuffer(buffer))
  if (text === '') {
    return { status: 'empty', text: undefined, truncated: false, message: '未检测到可提取文本' }
  }
  const truncated = text.length > MAX_EXTRACT_CHARS
  if (truncated) text = text.slice(0, MAX_EXTRACT_CHARS)
  return {
    status: 'extracted',
    text,
    truncated,
    message: truncated ? '文本过长，仅保存前 2,000,000 个字符' : undefined,
  }
}

function compactTitle(value, fallback) {
  const compact = value.replace(/\s+/g, ' ').trim()
  if (compact === '') return fallback
  return compact.length > 120 ? `${compact.slice(0, 117)}...` : compact
}

function splitIntoCandidates(text, fallbackTitle) {
  const normalized = text.replace(/\r\n?/g, '\n')
  const baseTitle = typeof fallbackTitle === 'string' && fallbackTitle.trim() !== '' ? fallbackTitle.trim() : '文档'
  const entries = []
  const pushEntry = (title, content) => {
    const trimmed = content.trim()
    if (trimmed.length < 2) return
    entries.push({
      title: compactTitle(title, baseTitle),
      content: trimmed.length > MAX_KNOWLEDGE_CONTENT_CHARS
        ? trimmed.slice(0, MAX_KNOWLEDGE_CONTENT_CHARS)
        : trimmed,
    })
  }

  const lines = normalized.split('\n')
  const sections = []
  const preamble = []
  let current = null
  let sawHeading = false
  for (const line of lines) {
    const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (heading !== null) {
      sawHeading = true
      if (current !== null) sections.push(current)
      current = { title: heading[2], lines: [] }
    } else if (current !== null) {
      current.lines.push(line)
    } else {
      preamble.push(line)
    }
  }
  if (current !== null) sections.push(current)

  if (sawHeading) {
    const preText = preamble.join('\n').trim()
    if (preText !== '') pushEntry(`${baseTitle} - 概述`, preText)
    for (const section of sections) pushEntry(section.title, section.lines.join('\n'))
  } else {
    const paragraphs = normalized.split(/\n\s*\n+/).map(paragraph => paragraph.trim()).filter(Boolean)
    let chunk = ''
    let index = 0
    const flush = () => {
      if (chunk.trim() === '') {
        chunk = ''
        return
      }
      index += 1
      const firstLine = chunk.split('\n').map(line => line.trim()).find(line => line !== '') ?? ''
      const title = firstLine.length > 0 && firstLine.length <= 60
        ? firstLine
        : `${baseTitle} - 片段 ${index}`
      pushEntry(title, chunk)
      chunk = ''
    }
    for (const paragraph of paragraphs) {
      if (paragraph.length > 1200) {
        flush()
        for (let offset = 0; offset < paragraph.length; offset += 1200) {
          index += 1
          const piece = paragraph.slice(offset, offset + 1200).trim()
          if (piece !== '') pushEntry(`${baseTitle} - 片段 ${index}`, piece)
        }
        continue
      }
      if (chunk === '') chunk = paragraph
      else if (chunk.length + 2 + paragraph.length <= 1200) chunk += `\n\n${paragraph}`
      else {
        flush()
        chunk = paragraph
      }
    }
    flush()
  }
  return entries
}

/**
 * Split plain text or Markdown into knowledge candidates.
 * Markdown headings start sections; text without headings is grouped by paragraph.
 * @param text - Extracted document text.
 * @param fallbackTitle - Document name used for untitled overview or chunks.
 * @returns Candidate entries and whether the entry limit truncated the result.
 */
export function extractKnowledgeCandidates(text, fallbackTitle) {
  const entries = splitIntoCandidates(typeof text === 'string' ? text : '', fallbackTitle)
  const truncated = entries.length > MAX_KNOWLEDGE_ENTRIES
  return {
    entries: truncated ? entries.slice(0, MAX_KNOWLEDGE_ENTRIES) : entries,
    truncated,
  }
}

/**
 * Build knowledge candidates from parsed page or worksheet segments so every
 * entry keeps its page number or worksheet name alongside the source document.
 * @param input - Parsed document text plus optional page/sheet segments.
 * @param input.text - Combined extracted text used when no segments exist.
 * @param input.pages - Optional parsed page segments `[{ page, text }]`.
 * @param input.sheets - Optional parsed worksheet segments `[{ name, text }]`.
 * @param input.fallbackTitle - Document name used for untitled sections.
 * @returns Candidate entries with `pageNumber`/`sheetName` and truncation state.
 */
export function extractKnowledgeFromSegments(input) {
  const { text, pages, sheets, fallbackTitle } = input ?? {}
  const baseTitle = typeof fallbackTitle === 'string' && fallbackTitle.trim() !== '' ? fallbackTitle.trim() : '文档'
  const entries = []
  let truncated = false
  const push = (entry, pageNumber, sheetName) => {
    if (entries.length >= MAX_KNOWLEDGE_ENTRIES) {
      truncated = true
      return
    }
    entries.push({
      title: entry.title,
      content: entry.content,
      pageNumber,
      sheetName,
    })
  }

  if (Array.isArray(pages) && pages.length > 0) {
    for (let index = 0; index < pages.length; index += 1) {
      const segment = pages[index]
      const segmentText = typeof segment?.text === 'string' ? segment.text : ''
      if (segmentText.trim() === '') continue
      const pageNumber = Number.isInteger(segment.page) && segment.page > 0 ? segment.page : index + 1
      const candidates = splitIntoCandidates(segmentText, `${baseTitle} - 第 ${pageNumber} 页`)
      for (const candidate of candidates) push(candidate, pageNumber, null)
    }
  } else if (Array.isArray(sheets) && sheets.length > 0) {
    for (let index = 0; index < sheets.length; index += 1) {
      const segment = sheets[index]
      const segmentText = typeof segment?.text === 'string' ? segment.text : ''
      if (segmentText.trim() === '') continue
      const sheetName = typeof segment?.name === 'string' && segment.name.trim() !== ''
        ? segment.name.trim()
        : `工作表 ${index + 1}`
      const candidates = splitIntoCandidates(segmentText, `${baseTitle} - ${sheetName}`)
      for (const candidate of candidates) push(candidate, null, sheetName)
    }
  } else {
    const candidates = splitIntoCandidates(typeof text === 'string' ? text : '', baseTitle)
    for (const candidate of candidates) push(candidate, null, null)
  }
  return { entries, truncated }
}
