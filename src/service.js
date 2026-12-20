/**
 * Host domain service for the local document library and knowledge base.
 *
 * Every public method returns the bundle's uniform `{ code, msg, data? }`
 * result. The optional `maintenancePlatform` Cordis service is resolved via
 * `ctx.get('maintenancePlatform')` on demand so local capabilities keep
 * working when the maintenance bundle is absent or signed out. No method
 * returns credentials, tokens, or absolute local paths.
 */

import { createHash, randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

import {
  MAX_EXTRACT_CHARS,
  MAX_UPLOAD_BYTES,
  SUPPORTED_UPLOAD_EXTENSIONS,
  contentTypeForExtension,
  extensionForContentType,
  extractKnowledgeFromSegments,
  normalizeExtension,
  normalizeExtractedText,
} from './extract.js'
import { DocumentParser, PARSER_VERSION } from './parser.js'
import { LocalDocsStore } from './store.js'

export const DEFAULT_CATEGORY = '未分类'
export const DEFAULT_PLATFORM_CATEGORY = '设备说明书'
export const CLASSIFICATIONS = Object.freeze(['public', 'internal', 'secret', 'confidential'])
export const SOURCES = Object.freeze(['upload', 'platform'])

const MAX_CATEGORY_LENGTH = 64
const MAX_TAGS = 20
const MAX_TAG_LENGTH = 40
const MAX_NAME_LENGTH = 180
const MAX_TITLE_LENGTH = 200
const MAX_KNOWLEDGE_CONTENT_LENGTH = 200_000
const MAX_DEVICE_NAME_LENGTH = 256
const MAX_DEVICE_ID_LENGTH = 128
const MAX_QUERY_LENGTH = 200
const LIST_DEFAULT = 50
const LIST_MAX = 100
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

class ServiceError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function success(data, msg = 'success') {
  return { code: 200, msg, data }
}

function failure(code, msg) {
  return { code, msg }
}

/**
 * Resolve the plugin-owned writable data directory under the DSH home.
 * @param {Record<string, string | undefined>} [environment] - Environment source.
 * @returns {string} Absolute plugin data directory kept Host-local.
 */
export function resolveDataDir(environment = process.env) {
  const configured = typeof environment.DSH_HOME === 'string' ? environment.DSH_HOME.trim() : ''
  const home = configured !== '' ? configured : join(homedir(), '.dsh')
  return join(home, 'storages', 'ops-docs-platform')
}

function requireObject(value) {
  if (!isRecord(value)) throw new ServiceError(400, '参数必须为 JSON 对象')
  return value
}

function readOptionalText(value, key, max) {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new ServiceError(400, `${key} 必须为字符串`)
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (trimmed.length > max) throw new ServiceError(400, `${key} 长度不能超过 ${max}`)
  return trimmed
}

function readRequiredText(value, key, max) {
  const text = readOptionalText(value, key, max)
  if (text === undefined) throw new ServiceError(400, `${key} 不能为空`)
  return text
}

function parsePositiveInt(value, key) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim())
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed
  }
  throw new ServiceError(400, `${key} 必须为正整数`)
}

function parseDeviceId(value, key = 'deviceId') {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new ServiceError(400, `${key} 必须为正整数或非空字符串`)
    }
    return value
  }
  if (typeof value !== 'string') throw new ServiceError(400, `${key} 必须为正整数或非空字符串`)
  const id = value.trim()
  if (id === '') return undefined
  if (id.length > MAX_DEVICE_ID_LENGTH) {
    throw new ServiceError(400, `${key} 长度不能超过 ${MAX_DEVICE_ID_LENGTH}`)
  }
  if (/[\u0000-\u001f\u007f]/.test(id)) throw new ServiceError(400, `${key} 不能包含控制字符`)
  if (/^\d+$/.test(id)) {
    const parsed = Number(id)
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new ServiceError(400, `${key} 必须为正整数或非空字符串`)
    }
    return parsed
  }
  if (/^[+-]\d+$/.test(id)) throw new ServiceError(400, `${key} 必须为正整数或非空字符串`)
  return id
}

function parseOptionalDeviceId(value, key = 'deviceId') {
  if (value === undefined || value === null || value === '') return undefined
  return parseDeviceId(value, key)
}

function parseNonNegativeInt(value, key, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim())
    if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed
  }
  throw new ServiceError(400, `${key} 必须为非负整数`)
}

function parseLimit(value, fallback = LIST_DEFAULT, max = LIST_MAX) {
  if (value === undefined || value === null || value === '') return fallback
  const limit = parsePositiveInt(value, 'limit')
  if (limit > max) throw new ServiceError(400, `limit 不能大于 ${max}`)
  return limit
}

function parseCategory(value, fallback) {
  const category = readOptionalText(value, 'category', MAX_CATEGORY_LENGTH)
  return category ?? fallback
}

function parseTags(value, fallback) {
  if (value === undefined || value === null) return [...fallback]
  let items
  if (typeof value === 'string') items = value.split(/[,，]/)
  else if (Array.isArray(value)) items = value
  else throw new ServiceError(400, 'tags 必须为字符串数组')
  const tags = []
  const seen = new Set()
  for (const item of items) {
    if (typeof item !== 'string') throw new ServiceError(400, 'tags 必须为字符串数组')
    const tag = item.trim()
    if (tag === '') continue
    if (tag.length > MAX_TAG_LENGTH) throw new ServiceError(400, `单个标签长度不能超过 ${MAX_TAG_LENGTH}`)
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
    if (tags.length > MAX_TAGS) throw new ServiceError(400, `标签最多 ${MAX_TAGS} 个`)
  }
  return tags
}

function parseClassification(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value !== 'string' || !CLASSIFICATIONS.includes(value.trim())) {
    throw new ServiceError(400, 'classification 只能为 public、internal、secret 或 confidential')
  }
  return value.trim()
}

function parseSource(value) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || !SOURCES.includes(value.trim())) {
    throw new ServiceError(400, 'source 只能为 upload 或 platform')
  }
  return value.trim()
}

function normalizeFileName(value, fallback) {
  if (value === undefined || value === null) return fallback
  if (typeof value !== 'string') throw new ServiceError(400, 'name 必须为字符串')
  const leaf = value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\\/g, '/').split('/').pop() ?? ''
  let name = leaf.replace(/\s+/g, ' ').trim()
  if (name === '' || name === '.' || name === '..') return fallback
  if (name.length > MAX_NAME_LENGTH) {
    const extension = normalizeExtension(name)
    const base = extension === '' ? name : name.slice(0, -extension.length)
    name = `${base.slice(0, Math.max(1, MAX_NAME_LENGTH - extension.length))}${extension}`
  }
  return name
}

function parseId(value, subject) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value.trim())) {
    throw new ServiceError(400, `无效的${subject} id`)
  }
  return value.trim()
}

function parseDeviceFields(input) {
  const rawId = input.deviceId
  const id = rawId === undefined || rawId === null ? null : (parseDeviceId(rawId, 'deviceId') ?? null)
  const rawName = input.deviceName
  let name = ''
  if (rawName !== undefined && rawName !== null) {
    if (typeof rawName !== 'string') throw new ServiceError(400, 'deviceName 必须为字符串')
    name = rawName.trim()
    if (name.length > MAX_DEVICE_NAME_LENGTH) {
      throw new ServiceError(400, `deviceName 长度不能超过 ${MAX_DEVICE_NAME_LENGTH}`)
    }
  }
  if (id === null && name === '') return null
  return { id, name }
}

function parseUpdateDevice(input) {
  if (Object.hasOwn(input, 'device')) {
    if (input.device === null) return null
    if (!isRecord(input.device)) throw new ServiceError(400, 'device 必须为对象或 null')
    return parseDeviceFields({
      deviceId: input.device.deviceId !== undefined ? input.device.deviceId : input.device.id,
      deviceName: input.device.deviceName !== undefined ? input.device.deviceName : input.device.name,
    })
  }
  if (Object.hasOwn(input, 'deviceId') || Object.hasOwn(input, 'deviceName')) {
    return parseDeviceFields(input)
  }
  return undefined
}

function decodeBase64Content(value) {
  if (typeof value !== 'string') throw new ServiceError(400, 'contentBase64 必须为 Base64 字符串')
  const compact = value.replace(/\s+/g, '')
  if (compact === '') throw new ServiceError(400, '文件内容不能为空')
  if (compact.length > Math.ceil(MAX_UPLOAD_BYTES / 3) * 4 + 4) {
    throw new ServiceError(413, '文件大小超过限制（10 MB）')
  }
  if (compact.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(compact)) {
    throw new ServiceError(400, 'contentBase64 不是有效的 Base64')
  }
  const buffer = Buffer.from(compact, 'base64')
  if (buffer.byteLength === 0) throw new ServiceError(400, '文件内容不能为空')
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new ServiceError(413, '文件大小超过限制（10 MB）')
  }
  return buffer
}

function makeSnippet(text, terms, max = 160) {
  if (typeof text !== 'string' || text === '') return ''
  const lower = text.toLowerCase()
  let index = -1
  for (const term of terms) {
    const at = lower.indexOf(term)
    if (at >= 0 && (index < 0 || at < index)) index = at
  }
  if (index < 0) return text.replace(/\s+/g, ' ').trim().slice(0, max)
  const start = Math.max(0, index - 50)
  const end = Math.min(text.length, start + max)
  const prefix = start > 0 ? '...' : ''
  const suffix = end < text.length ? '...' : ''
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`
}

function documentSummary(document, extra = {}) {
  return {
    id: document.id,
    name: document.name,
    category: document.category,
    tags: document.tags,
    classification: document.classification,
    status: document.status,
    source: document.source,
    size: document.size,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    blobRef: document.blobRef,
    textStatus: document.textStatus,
    textMessage: document.textMessage,
    textChars: document.textChars,
    contentHash: document.contentHash ?? null,
    parseCached: document.parseCached === true,
    warnings: Array.isArray(document.warnings) ? [...document.warnings] : [],
    parseMetadata: document.parseMetadata ?? null,
    pageCount: Number.isInteger(document.pageCount) ? document.pageCount : 0,
    sheetCount: Number.isInteger(document.sheetCount) ? document.sheetCount : 0,
    device: document.device,
    platformFileId: document.platformFileId,
    hasText: document.textStatus === 'extracted' && document.textChars > 0,
    ...extra,
  }
}

function knowledgeSummary(entry, extra = {}) {
  const content = typeof entry.content === 'string' ? entry.content : ''
  const previewLimit = 300
  return {
    id: entry.id,
    title: entry.title,
    category: entry.category,
    tags: entry.tags,
    sourceDocumentId: entry.sourceDocumentId,
    sourceDocumentName: entry.sourceDocumentName,
    pageNumber: Number.isInteger(entry.pageNumber) && entry.pageNumber > 0 ? entry.pageNumber : null,
    sheetName: typeof entry.sheetName === 'string' && entry.sheetName !== '' ? entry.sheetName : null,
    origin: entry.origin,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    contentPreview: content.length > previewLimit ? `${content.slice(0, previewLimit)}...` : content,
    contentChars: content.length,
    ...extra,
  }
}

function sanitizeWarnings(value) {
  if (!Array.isArray(value)) return []
  const warnings = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const clean = item
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/(?:[A-Za-z]:[\\/][^\s'"`]+|\/(?:Users|home|tmp|private|var|etc|opt|mnt)\/[^\s'"`]+)/g, '[local-path]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 400)
    if (clean !== '' && !warnings.includes(clean)) warnings.push(clean)
    if (warnings.length >= 20) break
  }
  return warnings
}

function sanitizeMessage(value, fallback) {
  if (typeof value !== 'string') return fallback
  const clean = value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/(?:[A-Za-z]:[\\/][^\s'"`]+|\/(?:Users|home|tmp|private|var|etc|opt|mnt)\/[^\s'"`]+)/g, '[local-path]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
  return clean === '' ? fallback : clean
}

function normalizePages(value) {
  if (!Array.isArray(value)) return []
  const pages = []
  for (let index = 0; index < value.length; index += 1) {
    const page = value[index]
    if (!isRecord(page) || typeof page.text !== 'string') continue
    const number = Number.isInteger(page.page) && page.page > 0 ? page.page : index + 1
    const text = normalizeExtractedText(page.text)
    if (text === '') continue
    pages.push({ page: number, text, ...(page.ocr === true ? { ocr: true } : {}) })
  }
  return pages
}

function normalizeSheets(value) {
  if (!Array.isArray(value)) return []
  const sheets = []
  for (let index = 0; index < value.length; index += 1) {
    const sheet = value[index]
    if (!isRecord(sheet)) continue
    const name = typeof sheet.name === 'string' && sheet.name.trim() !== ''
      ? sheet.name.trim().slice(0, 120)
      : `工作表 ${index + 1}`
    sheets.push({
      index: Number.isInteger(sheet.index) ? sheet.index : index,
      name,
      text: typeof sheet.text === 'string' ? normalizeExtractedText(sheet.text) : '',
      rowCount: Number.isInteger(sheet.rowCount) ? sheet.rowCount : 0,
      columnCount: Number.isInteger(sheet.columnCount) ? sheet.columnCount : 0,
    })
  }
  return sheets
}

function sanitizeAccount(account) {
  if (!isRecord(account)) return null
  const result = {}
  for (const key of ['accountMasked', 'userName', 'companyName', 'roleName']) {
    if (typeof account[key] === 'string' && account[key] !== '') result[key] = account[key]
  }
  return Object.keys(result).length === 0 ? null : result
}

function platformFailure(result) {
  const code = Number.isInteger(result?.code) ? result.code : 502
  if (code === 20202) return failure(20202, '维保平台登录已失效，请重新登录（本地 Token 已清除）')
  if (code === 22002) return failure(22002, '登录操作过于频繁，请稍后再试；插件不会自动重试')
  if (code === 401) return failure(401, '尚未登录维保平台，请先在“维保平台”面板登录')
  if (code === 413) return failure(413, '平台文件过大，无法导入文档资料库')
  const rawMessage = typeof result?.msg === 'string' ? result.msg.trim() : ''
  const msg = rawMessage.length > 300 ? rawMessage.slice(0, 300) : rawMessage
  if (code === 502) {
    return failure(502, msg === '' ? '无法连接维保平台，请检查网络或 Base URL 后重试' : msg)
  }
  return failure(code, msg === '' ? `维保平台返回错误（业务码 ${code}）` : msg)
}

function uniqueSorted(values) {
  return [...new Set(values.filter(value => typeof value === 'string' && value !== ''))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

function compareUpdatedDesc(left, right) {
  if (left.updatedAt < right.updatedAt) return 1
  if (left.updatedAt > right.updatedAt) return -1
  return 0
}

/** Domain operations shared by Host routes, tools, and tests. */
export class DocsService {
  /**
   * @param {object} ctx - Host Cordis context providing optional `maintenancePlatform` via `ctx.get`.
   * @param {object} [options] - Test seams for storage and platform lookup.
   * @param {string} [options.dataDir] - Override the plugin data directory.
   * @param {() => Date} [options.now] - Clock seam.
   * @param {() => object | undefined} [options.getPlatform] - Optional platform resolver seam.
   */
  constructor(ctx, options = {}) {
    this.ctx = ctx
    this.dataDir = options.dataDir ?? resolveDataDir()
    this.store = new LocalDocsStore({ dataDir: this.dataDir, now: options.now })
    this.parser = options.parser ?? new DocumentParser({ dataDir: this.dataDir })
    this.getPlatform = options.getPlatform ?? (() => {
      if (typeof ctx?.get === 'function') return ctx.get('maintenancePlatform')
      return undefined
    })
  }

  /** Load persisted metadata and prepare storage directories. */
  async init() {
    await this.store.init()
  }

  async #extractFromBuffer({ name, extension, buffer, force = false }) {
    const contentHash = createHash('sha256').update(buffer).digest('hex')
    let parsed = null
    let parseCached = false
    let format
    if (!force) {
      const cached = await this.store.readParseCache(contentHash)
      if (cached !== null && cached.version === PARSER_VERSION && isRecord(cached.result)
        && typeof cached.result.text === 'string' && isRecord(cached.result.metadata)) {
        parsed = cached.result
        parseCached = true
        format = {
          kind: typeof parsed.metadata.format === 'string' ? parsed.metadata.format : 'unknown',
          extension: typeof parsed.metadata.extension === 'string' ? parsed.metadata.extension : extension,
          mimeType: 'application/octet-stream',
        }
      }
    }
    if (parsed === null) {
      try {
        format = typeof this.parser.detectFormat === 'function'
          ? this.parser.detectFormat(name, buffer)
          : { kind: 'unsupported', extension, mimeType: 'application/octet-stream' }
        parsed = await this.parser.parse(buffer, format)
      } catch (_parserError) {
        parsed = {
          text: '',
          metadata: {
            format: typeof format?.kind === 'string' ? format.kind : 'unknown',
            extension,
          },
          warnings: [],
          error: { code: 'parse_failed', message: '文档解析失败，请检查文件或稍后重新解析' },
        }
      }
    }
    const normalized = this.#normalizeParsedResult(parsed, extension, format)
    if (!parseCached && normalized.cacheable) {
      try {
        await this.store.writeParseCache(contentHash, {
          version: PARSER_VERSION,
          result: {
            text: normalized.text,
            pages: normalized.pages,
            sheets: normalized.sheets,
            metadata: normalized.parseMetadata ?? {},
            warnings: normalized.warnings,
          },
        })
      } catch (_cacheError) {
        // Parse cache persistence is an optimization; document storage still succeeds.
      }
    }
    return { ...normalized, contentHash, parseCached }
  }

  #normalizeParsedResult(parsed, extension, format) {
    const value = isRecord(parsed) ? parsed : {}
    const metadata = isRecord(value.metadata) ? value.metadata : {}
    let formatKind = typeof format?.kind === 'string' ? format.kind : 'unknown'
    if (typeof metadata.format === 'string' && metadata.format !== '') formatKind = metadata.format
    const warnings = sanitizeWarnings(value.warnings)
    const error = isRecord(value.error) && typeof value.error.message === 'string'
      ? value.error
      : null
    let errorCode = ''
    if (error !== null) {
      errorCode = typeof error.code === 'string' ? error.code : 'parse_failed'
    }
    let text = typeof value.text === 'string' ? normalizeExtractedText(value.text) : ''
    let truncated = metadata.truncated === true
    if (text.length > MAX_EXTRACT_CHARS) {
      text = text.slice(0, MAX_EXTRACT_CHARS)
      truncated = true
      if (!warnings.includes('文本过长，仅保留前 2,000,000 个字符')) {
        warnings.push('文本过长，仅保留前 2,000,000 个字符')
      }
    }
    let textStatus
    let status = 'ready'
    let textMessage = null
    if (error !== null) {
      if (errorCode === 'ocr_unavailable' || errorCode === 'ocr_failed' || errorCode === 'ocr_pending') {
        textStatus = 'pending-ocr'
        status = 'text-pending'
        textMessage = sanitizeMessage(error.message, 'OCR 待解析，请稍后重新解析')
      } else if (errorCode === 'unsupported_format') {
        textStatus = 'unsupported'
        textMessage = sanitizeMessage(error.message, '该文件类型暂不支持文本提取')
      } else {
        textStatus = 'failed'
        textMessage = sanitizeMessage(error.message, '文档解析失败，请检查文件或稍后重新解析')
      }
    } else if (metadata.ocrRequired === true && text === '') {
      textStatus = 'pending-ocr'
      status = 'text-pending'
      textMessage = '扫描件或图片等待 OCR 文本识别，请稍后重新解析'
    } else if (text === '') {
      textStatus = 'empty'
      textMessage = '未检测到可提取文本'
    } else {
      textStatus = 'extracted'
      textMessage = truncated ? '文本过长，仅保留前 2,000,000 个字符' : null
    }
    const pages = textStatus === 'extracted' ? normalizePages(value.pages) : []
    const sheets = textStatus === 'extracted' ? normalizeSheets(value.sheets) : []
    if ((textStatus === 'failed' || textStatus === 'pending-ocr') && textMessage !== null
      && !warnings.includes(textMessage)) {
      warnings.push(textMessage)
    }
    if (textStatus === 'empty' && warnings.length === 0 && textMessage !== null) warnings.push(textMessage)
    const parseMetadata = { ...metadata, format: formatKind, truncated }
    const pageCountValue = Number.isInteger(metadata.pageCount)
      ? metadata.pageCount
      : pages.length
    const sheetCountValue = Number.isInteger(metadata.sheetCount)
      ? metadata.sheetCount
      : sheets.length
    return {
      text,
      textStatus,
      status,
      textMessage,
      warnings: sanitizeWarnings(warnings),
      pages,
      sheets,
      parseMetadata,
      pageCount: pageCountValue,
      sheetCount: sheetCountValue,
      cacheable: error === null && textStatus !== 'pending-ocr'
        && textStatus !== 'failed' && textStatus !== 'unsupported',
    }
  }

  async #validated(work) {
    try {
      return await work()
    } catch (error) {
      if (error instanceof ServiceError) return failure(error.code, error.message)
      return failure(500, '请求处理失败，请稍后重试')
    }
  }

  #platform() {
    try {
      const platform = this.getPlatform()
      return platform !== null && typeof platform === 'object' ? platform : undefined
    } catch (_resolverError) {
      return undefined
    }
  }

  #platformUnavailableMessage() {
    return '维保平台插件未加载，平台说明书下载已禁用；本地文档与知识库可正常使用'
  }

  #platformAuthFailure(platform) {
    let status = 'anonymous'
    try {
      if (typeof platform.getAuthState === 'function') {
        const state = platform.getAuthState()
        if (isRecord(state) && typeof state.status === 'string') status = state.status
      }
      if (typeof platform.isAuthenticated === 'function' && platform.isAuthenticated() === true) return null
    } catch (_authError) {
      status = 'anonymous'
    }
    if (status === 'expired') return failure(20202, '维保平台登录已失效，请重新登录（本地 Token 已清除）')
    return failure(401, '尚未登录维保平台，请先在“维保平台”面板登录')
  }

  /** Current maintenance platform availability and auth state without any secrets. */
  getPlatformStatus() {
    const platform = this.#platform()
    if (platform === undefined) {
      return {
        available: false,
        authenticated: false,
        status: 'unavailable',
        account: null,
        message: this.#platformUnavailableMessage(),
      }
    }
    let authenticated = false
    let status = 'anonymous'
    try {
      if (typeof platform.isAuthenticated === 'function') authenticated = platform.isAuthenticated() === true
      if (typeof platform.getAuthState === 'function') {
        const state = platform.getAuthState()
        if (isRecord(state) && typeof state.status === 'string') status = state.status
        if (isRecord(state) && state.authenticated === true) authenticated = true
      }
    } catch (_authError) {
      authenticated = false
      status = 'anonymous'
    }
    let account = null
    try {
      if (typeof platform.getAccount === 'function') account = sanitizeAccount(platform.getAccount())
    } catch (_accountError) {
      account = null
    }
    if (!authenticated && status === 'authenticated') status = 'anonymous'
    const result = {
      available: true,
      authenticated,
      status: authenticated ? 'authenticated' : status,
      account,
    }
    if (!authenticated) {
      result.message = status === 'expired'
        ? '维保平台登录已失效，请重新登录后再下载说明书'
        : '尚未登录维保平台，请先在“维保平台”面板登录后再下载说明书'
    }
    return result
  }

  /** Summary counts, facets, and platform availability for the panel. */
  async getState() {
    return this.#validated(() => {
      const documents = this.store.listDocuments()
      const knowledge = this.store.listKnowledge()
      const timestamps = [
        ...documents.map(document => document.updatedAt),
        ...knowledge.map(entry => entry.updatedAt),
      ].filter(value => typeof value === 'string')
      timestamps.sort()
      return success({
        documents: documents.length,
        knowledge: knowledge.length,
        categories: uniqueSorted(documents.map(document => document.category)),
        tags: uniqueSorted(documents.flatMap(document => document.tags)),
        knowledgeCategories: uniqueSorted(knowledge.map(entry => entry.category)),
        knowledgeTags: uniqueSorted(knowledge.flatMap(entry => entry.tags)),
        updatedAt: timestamps.length === 0 ? null : timestamps[timestamps.length - 1],
        platform: this.getPlatformStatus(),
      })
    })
  }

  /** List or search local documents with exact filters and pagination. */
  async listDocuments(input = {}) {
    return this.#validated(async () => {
      const query = requireObject(input)
      const textQuery = readOptionalText(query.query, 'query', MAX_QUERY_LENGTH)
      const category = readOptionalText(query.category, 'category', MAX_CATEGORY_LENGTH)
      const tag = readOptionalText(query.tag, 'tag', MAX_TAG_LENGTH)
      const classification = parseClassification(query.classification, undefined)
      const source = parseSource(query.source)
      const deviceId = parseOptionalDeviceId(query.deviceId, 'deviceId')
      const limit = parseLimit(query.limit)
      const offset = parseNonNegativeInt(query.offset, 'offset', 0)
      const terms = textQuery === undefined ? [] : textQuery.toLowerCase().split(/\s+/).filter(Boolean)

      const all = this.store.listDocuments()
      const facets = {
        categories: uniqueSorted(all.map(document => document.category)),
        tags: uniqueSorted(all.flatMap(document => document.tags)),
        classifications: [...CLASSIFICATIONS],
      }
      const filtered = []
      for (const document of all) {
        if (category !== undefined && document.category !== category) continue
        if (tag !== undefined && !document.tags.some(item => item.toLowerCase() === tag.toLowerCase())) continue
        if (classification !== undefined && document.classification !== classification) continue
        if (source !== undefined && document.source !== source) continue
        if (deviceId !== undefined && (
          document.device?.id === null
          || document.device?.id === undefined
          || String(document.device.id) !== String(deviceId)
        )) continue
        if (terms.length === 0) {
          filtered.push({ document, score: 0, snippet: undefined })
          continue
        }
        let text = ''
        try {
          text = (await this.store.readDocumentText(document)) ?? ''
        } catch (_readError) {
          text = ''
        }
        const metaHaystack = [
          document.name,
          document.category,
          ...document.tags,
          document.device?.name ?? '',
          document.device?.id === null || document.device?.id === undefined ? '' : `设备 ${document.device.id}`,
        ].join('\n').toLowerCase()
        const fullHaystack = `${metaHaystack}\n${text.toLowerCase()}`
        if (!terms.every(term => fullHaystack.includes(term))) continue
        let score = 0
        const lowerName = document.name.toLowerCase()
        for (const term of terms) {
          if (lowerName.includes(term)) score += 4
          if (document.tags.some(item => item.toLowerCase().includes(term))) score += 3
          if (document.category.toLowerCase().includes(term)) score += 2
          if (text.toLowerCase().includes(term)) score += 1
        }
        const snippet = makeSnippet(text, terms, 160) || makeSnippet(document.name, terms, 120)
        filtered.push({ document, score, snippet })
      }
      if (terms.length > 0) {
        filtered.sort((left, right) => {
          if (left.score !== right.score) return right.score - left.score
          return compareUpdatedDesc(left.document, right.document)
        })
      }
      const total = filtered.length
      const page = filtered.slice(offset, offset + limit).map(({ document, snippet }) => documentSummary(
        document,
        snippet === undefined ? {} : { snippet },
      ))
      return success({ items: page, total, limit, offset, facets })
    })
  }

  /** Read one document with optional extracted text or one page/sheet segment. */
  async getDocument(id, options = {}) {
    return this.#validated(async () => {
      const documentId = parseId(id, '文档')
      const document = this.store.getDocument(documentId)
      if (document === undefined) return failure(404, '未找到文档')
      const text = await this.store.readDocumentText(document)
      const parseData = document.textStatus === 'extracted'
        ? await this.store.readDocumentParse(document)
        : null
      const segments = []
      const segmentEntries = []
      if (parseData !== null) {
        for (const page of normalizePages(parseData.pages)) {
          const segmentId = `page-${page.page}`
          const info = {
            id: segmentId,
            kind: 'page',
            page: page.page,
            sheet: null,
            index: page.page,
            chars: page.text.length,
            ...(page.ocr === true ? { ocr: true } : {}),
          }
          segments.push(info)
          segmentEntries.push({ info, text: page.text })
        }
        const normalizedSheets = normalizeSheets(parseData.sheets)
        for (const sheet of normalizedSheets) {
          const sheetIndex = Number.isInteger(sheet.index) ? sheet.index : segments.length
          const segmentId = `sheet-${sheetIndex}`
          const info = {
            id: segmentId,
            kind: 'sheet',
            page: null,
            sheet: sheet.name,
            index: sheetIndex,
            chars: sheet.text.length,
            rowCount: sheet.rowCount,
            columnCount: sheet.columnCount,
          }
          segments.push(info)
          segmentEntries.push({ info, text: sheet.text })
        }
      }
      const requestedSegment = isRecord(options) && typeof options.segment === 'string'
        ? options.segment.trim()
        : ''
      let selectedSegment = null
      let displayText = text
      if (requestedSegment !== '') {
        const found = segmentEntries.find(entry => entry.info.id === requestedSegment)
        if (found === undefined) return failure(404, '未找到文档分段')
        selectedSegment = found.info
        displayText = found.text
      }
      const maxChars = isRecord(options) && Number.isInteger(options.maxChars) && options.maxChars > 0
        ? Math.min(options.maxChars, MAX_EXTRACT_CHARS)
        : null
      const truncated = maxChars !== null && displayText !== null && displayText.length > maxChars
      const extractedText = truncated ? displayText.slice(0, maxChars) : displayText
      return success({
        ...documentSummary(document),
        extractedText: extractedText ?? null,
        extractedTextTruncated: truncated,
        extractedTextChars: displayText === null ? 0 : displayText.length,
        totalTextChars: text === null ? 0 : text.length,
        selectedSegment,
        segments,
      })
    })
  }

  /** Upload one local document as Base64 JSON content. */
  async createUploadedDocument(input) {
    return this.#validated(async () => {
      const body = requireObject(input)
      const name = normalizeFileName(body.name, '')
      if (name === '') throw new ServiceError(400, '文件名不能为空')
      const extension = normalizeExtension(name)
      if (extension === '' || !SUPPORTED_UPLOAD_EXTENSIONS.has(extension)) {
        throw new ServiceError(400, '不支持的文件类型（支持 txt、md、markdown、json、csv、log、yaml、yml、xml、html、pdf、docx、xlsx、png、jpg、jpeg、bmp、webp、tif、tiff）')
      }
      const buffer = decodeBase64Content(body.contentBase64)
      const category = parseCategory(body.category, DEFAULT_CATEGORY)
      const tags = parseTags(body.tags, [])
      const classification = parseClassification(body.classification, 'internal')
      const device = parseDeviceFields(body)
      const extraction = await this.#extractFromBuffer({ name, extension, buffer })
      const document = await this.store.createDocument({
        id: `doc_${randomUUID()}`,
        name,
        extension,
        buffer,
        text: extraction.text,
        textStatus: extraction.textStatus,
        textMessage: extraction.textMessage ?? null,
        contentHash: extraction.contentHash,
        parseCached: extraction.parseCached,
        warnings: extraction.warnings,
        parseMetadata: extraction.parseMetadata,
        pages: extraction.pages,
        sheets: extraction.sheets,
        status: extraction.status,
        source: 'upload',
        platformFileId: null,
        category,
        tags,
        classification,
        device,
      })
      return success(documentSummary(document), '文档已导入')
    })
  }

  /** Re-run Host parsing for the stored original file, bypassing the hash parse cache. */
  async reparseDocument(id) {
    return this.#validated(async () => {
      const documentId = parseId(id, '文档')
      const document = this.store.getDocument(documentId)
      if (document === undefined) return failure(404, '未找到文档')
      const buffer = await this.store.readDocumentBlob(document)
      if (buffer === null) return failure(404, '文档文件不存在')
      const file = this.store.resolveDocumentFile(document)
      const extraction = await this.#extractFromBuffer({
        name: document.name,
        extension: file.extension,
        buffer,
        force: true,
      })
      const updated = await this.store.replaceParsedContent(documentId, extraction)
      if (updated === undefined) return failure(404, '未找到文档')
      let msg = '文档已重新解析'
      if (extraction.textStatus === 'failed') msg = '重新解析失败，请查看解析提示'
      else if (extraction.textStatus === 'pending-ocr') msg = 'OCR 仍待解析，请稍后重试'
      else if (extraction.textStatus === 'empty') msg = '重新解析完成，未检测到可提取文本'
      return success(documentSummary(updated), msg)
    })
  }

  /** Update mutable document metadata. */
  async updateDocument(id, input) {
    return this.#validated(async () => {
      const documentId = parseId(id, '文档')
      const body = requireObject(input)
      const existing = this.store.getDocument(documentId)
      if (existing === undefined) return failure(404, '未找到文档')
      const patch = {}
      if (Object.hasOwn(body, 'name')) {
        const name = normalizeFileName(body.name, '')
        if (name === '') throw new ServiceError(400, '文件名不能为空')
        patch.name = name
      }
      if (Object.hasOwn(body, 'category')) patch.category = parseCategory(body.category, DEFAULT_CATEGORY)
      if (Object.hasOwn(body, 'tags')) patch.tags = parseTags(body.tags, [])
      if (Object.hasOwn(body, 'classification')) patch.classification = parseClassification(body.classification, 'internal')
      const device = parseUpdateDevice(body)
      if (device !== undefined) patch.device = device
      if (Object.keys(patch).length === 0) throw new ServiceError(400, '没有可更新的字段')
      const updated = await this.store.updateDocument(documentId, patch)
      if (updated === undefined) return failure(404, '未找到文档')
      return success(documentSummary(updated), '文档信息已更新')
    })
  }

  /** Delete one document and its stored blob; knowledge entries stay readable. */
  async deleteDocument(id) {
    return this.#validated(async () => {
      const documentId = parseId(id, '文档')
      const deleted = await this.store.deleteDocument(documentId)
      if (deleted === undefined) return failure(404, '未找到文档')
      return success({ id: documentId, deleted: true }, '文档已删除')
    })
  }

  /** Host-only route helper: resolve a stored blob path without serializing it to clients. */
  async resolveDocumentDownload(id) {
    return this.#validated(async () => {
      const documentId = parseId(id, '文档')
      const document = this.store.getDocument(documentId)
      if (document === undefined) return failure(404, '未找到文档')
      const file = this.store.resolveDocumentFile(document)
      return success({
        filePath: file.path,
        name: document.name,
        size: document.size,
        contentType: contentTypeForExtension(file.extension),
      })
    })
  }

  /** Query devices through the optional maintenance platform service. */
  async listPlatformDevices(input = {}) {
    return this.#validated(async () => {
      const query = requireObject(input)
      const pageNo = query.pageNo === undefined || query.pageNo === null || query.pageNo === ''
        ? 1
        : parsePositiveInt(query.pageNo, 'pageNo')
      const pageSize = parseLimit(query.pageSize ?? 20, 20, 100)
      const deviceName = readOptionalText(query.deviceName, 'deviceName', MAX_DEVICE_NAME_LENGTH)
      const platform = this.#platform()
      if (platform === undefined || typeof platform.findDevicePage !== 'function') {
        return failure(503, this.#platformUnavailableMessage())
      }
      if (typeof platform.isAuthenticated === 'function') {
        const authFailure = this.#platformAuthFailure(platform)
        if (authFailure !== null) return authFailure
      }
      const args = { pageNo, pageSize }
      if (deviceName !== undefined) args.deviceName = deviceName
      let result
      try {
        result = await platform.findDevicePage(args)
      } catch (_platformError) {
        return failure(502, '查询维保平台设备失败，请稍后重试')
      }
      if (!isRecord(result) || !Number.isInteger(result.code)) {
        return failure(502, '维保平台返回了无法识别的响应')
      }
      if (result.code !== 200) return platformFailure(result)
      const data = result.data
      let rawRecords = []
      if (Array.isArray(data)) rawRecords = data
      else if (Array.isArray(data?.records)) rawRecords = data.records
      const records = []
      for (const record of rawRecords) {
        if (!isRecord(record) || record.id === undefined || record.id === null) continue
        const id = Number(record.id)
        const deviceId = Number.isSafeInteger(id) && id > 0 ? id : record.id
        const deviceShowName = typeof record.deviceShowName === 'string' ? record.deviceShowName : ''
        const deviceRecordName = typeof record.deviceName === 'string' ? record.deviceName : ''
        records.push({
          id: deviceId,
          name: deviceShowName || deviceRecordName || `设备 ${String(deviceId)}`,
          deviceName: deviceRecordName || deviceShowName,
          deviceStatus: Number.isInteger(record.deviceStatus) ? record.deviceStatus : null,
          projectName: typeof record.projectName === 'string' ? record.projectName : '',
        })
      }
      return success({
        records,
        total: Number.isInteger(data?.total) ? data.total : records.length,
        pages: Number.isInteger(data?.pages) ? data.pages : 1,
        current: Number.isInteger(data?.current) ? data.current : pageNo,
        size: Number.isInteger(data?.size) ? data.size : pageSize,
      })
    })
  }

  /**
   * Download one explicit platform file through the shared maintenancePlatform
   * service and store it in the local document library.
   */
  async importPlatformFile(input) {
    return this.#validated(async () => {
      const body = requireObject(input)
      const fileId = parsePositiveInt(body.fileId, 'fileId')
      const explicitName = body.name === undefined || body.name === null || body.name === ''
        ? ''
        : normalizeFileName(body.name, '')
      const category = parseCategory(body.category, DEFAULT_PLATFORM_CATEGORY)
      const tags = parseTags(body.tags, [])
      const classification = parseClassification(body.classification, 'internal')
      const device = parseDeviceFields(body)
      const platform = this.#platform()
      if (platform === undefined || typeof platform.downloadFile !== 'function') {
        return failure(503, this.#platformUnavailableMessage())
      }
      if (typeof platform.isAuthenticated === 'function') {
        const authFailure = this.#platformAuthFailure(platform)
        if (authFailure !== null) return authFailure
      }
      let result
      try {
        result = await platform.downloadFile(fileId)
      } catch (_platformError) {
        return failure(502, '无法连接维保平台，请稍后重试')
      }
      if (!isRecord(result) || !Number.isInteger(result.code)) {
        return failure(502, '维保平台返回了无法识别的响应')
      }
      if (result.code !== 200) return platformFailure(result)
      const payload = result.data
      if (!isRecord(payload)) return failure(502, '维保平台文件响应缺少 data')
      const rawBytes = payload.bytes
      let buffer
      if (Buffer.isBuffer(rawBytes)) buffer = rawBytes
      else if (rawBytes instanceof Uint8Array) buffer = Buffer.from(rawBytes)
      else if (rawBytes instanceof ArrayBuffer) buffer = Buffer.from(rawBytes)
      else return failure(502, '维保平台文件响应缺少文件内容')
      if (buffer.byteLength === 0) return failure(400, '平台返回了空文件')
      if (buffer.byteLength > MAX_UPLOAD_BYTES) return failure(413, '平台文件超过本地文档库限制（10 MB）')

      let name = explicitName !== '' ? explicitName : normalizeFileName(payload.filename, '')
      if (name === '') name = `platform-file-${fileId}`
      let extension = normalizeExtension(name)
      const detected = typeof this.parser.detectFormat === 'function'
        ? this.parser.detectFormat(name, buffer)
        : { kind: 'unsupported', extension: '' }
      if (!SUPPORTED_UPLOAD_EXTENSIONS.has(extension)) {
        const fromType = extensionForContentType(payload.contentType)
        let nextExtension = '.bin'
        if (SUPPORTED_UPLOAD_EXTENSIONS.has(fromType)) nextExtension = fromType
        else if (SUPPORTED_UPLOAD_EXTENSIONS.has(detected.extension)) nextExtension = detected.extension
        if (extension === '') {
          name = `${name}${nextExtension}`
        } else if (extension === '.bin' && nextExtension !== '.bin') {
          name = `${name.slice(0, -extension.length)}${nextExtension}`
        }
        extension = nextExtension
      }
      const extraction = await this.#extractFromBuffer({ name, extension, buffer })
      const document = await this.store.createDocument({
        id: `doc_${randomUUID()}`,
        name,
        extension,
        buffer,
        text: extraction.text,
        textStatus: extraction.textStatus,
        textMessage: extraction.textMessage ?? null,
        contentHash: extraction.contentHash,
        parseCached: extraction.parseCached,
        warnings: extraction.warnings,
        parseMetadata: extraction.parseMetadata,
        pages: extraction.pages,
        sheets: extraction.sheets,
        status: extraction.status,
        category,
        tags,
        classification,
        source: 'platform',
        platformFileId: String(fileId),
        device,
      })
      return success(documentSummary(document), '已从维保平台下载文档')
    })
  }

  /** Split a document's parsed text into knowledge entries, replacing earlier extracted ones. */
  async extractDocumentKnowledge(id, input = {}) {
    return this.#validated(async () => {
      const documentId = parseId(id, '文档')
      const body = input === undefined || input === null ? {} : requireObject(input)
      const document = this.store.getDocument(documentId)
      if (document === undefined) return failure(404, '未找到文档')
      if (document.textStatus !== 'extracted' || document.textRef === null) {
        let msg = '该文档没有可用于提取的文本'
        if (document.textStatus === 'pending-ocr' || document.textStatus === 'pending') {
          msg = '该文档等待 OCR 文本解析，暂不能提取知识条目，请稍后重新解析'
        } else if (document.textStatus === 'failed') {
          msg = '文档解析失败，无法提取知识条目，请先重新解析或检查文件'
        } else if (document.textStatus === 'empty') {
          msg = '该文档未检测到可提取文本，无法提取知识条目'
        } else if (document.textStatus === 'unsupported') {
          msg = '该文件类型暂不支持文本提取，无法提取知识条目'
        }
        return failure(409, msg)
      }
      const text = await this.store.readDocumentText(document)
      if (text === null || text.trim() === '') return failure(409, '该文档没有可用于提取的文本')
      const parseData = await this.store.readDocumentParse(document)
      const category = body.category === undefined
        ? (document.category || DEFAULT_CATEGORY)
        : parseCategory(body.category, DEFAULT_CATEGORY)
      const tags = body.tags === undefined ? [...document.tags] : parseTags(body.tags, [])
      const candidates = extractKnowledgeFromSegments({
        text,
        pages: parseData?.pages,
        sheets: parseData?.sheets,
        fallbackTitle: document.name,
      })
      if (candidates.entries.length === 0) return failure(422, '未能从文档中提取到知识条目')
      const records = candidates.entries.map(entry => ({
        id: `kn_${randomUUID()}`,
        title: entry.title,
        category,
        tags,
        sourceDocumentId: document.id,
        sourceDocumentName: document.name,
        pageNumber: entry.pageNumber ?? null,
        sheetName: entry.sheetName ?? null,
        content: entry.content,
        origin: 'extracted',
      }))
      const added = await this.store.replaceExtractedKnowledge(document.id, records)
      return success({
        documentId: document.id,
        documentName: document.name,
        count: added.length,
        truncated: candidates.truncated,
        items: added.map(entry => knowledgeSummary(entry)),
      }, '知识条目已提取')
    })
  }

  /** List or search knowledge entries with exact filters and pagination. */
  async listKnowledge(input = {}) {
    return this.#validated(async () => {
      const query = requireObject(input)
      const textQuery = readOptionalText(query.query, 'query', MAX_QUERY_LENGTH)
      const category = readOptionalText(query.category, 'category', MAX_CATEGORY_LENGTH)
      const tag = readOptionalText(query.tag, 'tag', MAX_TAG_LENGTH)
      const sourceDocumentId = query.sourceDocumentId === undefined || query.sourceDocumentId === null || query.sourceDocumentId === ''
        ? undefined
        : parseId(query.sourceDocumentId, '文档')
      const limit = parseLimit(query.limit)
      const offset = parseNonNegativeInt(query.offset, 'offset', 0)
      const terms = textQuery === undefined ? [] : textQuery.toLowerCase().split(/\s+/).filter(Boolean)

      const all = this.store.listKnowledge()
      const facets = {
        categories: uniqueSorted(all.map(entry => entry.category)),
        tags: uniqueSorted(all.flatMap(entry => entry.tags)),
      }
      const filtered = []
      for (const entry of all) {
        if (category !== undefined && entry.category !== category) continue
        if (tag !== undefined && !entry.tags.some(item => item.toLowerCase() === tag.toLowerCase())) continue
        if (sourceDocumentId !== undefined && entry.sourceDocumentId !== sourceDocumentId) continue
        if (terms.length === 0) {
          filtered.push({ entry, score: 0, snippet: undefined })
          continue
        }
        const haystack = [
          entry.title,
          entry.category,
          ...entry.tags,
          entry.sourceDocumentName ?? '',
          entry.sheetName ?? '',
          entry.pageNumber === null || entry.pageNumber === undefined ? '' : `第 ${entry.pageNumber} 页`,
          entry.content,
        ].join('\n').toLowerCase()
        if (!terms.every(term => haystack.includes(term))) continue
        let score = 0
        const lowerTitle = entry.title.toLowerCase()
        for (const term of terms) {
          if (lowerTitle.includes(term)) score += 4
          if (entry.tags.some(item => item.toLowerCase().includes(term))) score += 3
          if (entry.category.toLowerCase().includes(term)) score += 2
          if (entry.content.toLowerCase().includes(term)) score += 1
        }
        const snippet = makeSnippet(entry.content, terms, 160) || makeSnippet(entry.title, terms, 120)
        filtered.push({ entry, score, snippet })
      }
      if (terms.length > 0) {
        filtered.sort((left, right) => {
          if (left.score !== right.score) return right.score - left.score
          return compareUpdatedDesc(left.entry, right.entry)
        })
      }
      const total = filtered.length
      const items = filtered.slice(offset, offset + limit).map(({ entry, snippet }) => knowledgeSummary(
        entry,
        snippet === undefined ? {} : { snippet },
      ))
      return success({ items, total, limit, offset, facets })
    })
  }

  /** Read one knowledge entry with its source document availability. */
  async getKnowledge(id) {
    return this.#validated(async () => {
      const entryId = parseId(id, '知识')
      const entry = this.store.getKnowledge(entryId)
      if (entry === undefined) return failure(404, '未找到知识条目')
      const sourceDocument = entry.sourceDocumentId === null
        ? undefined
        : this.store.getDocument(entry.sourceDocumentId)
      return success({
        ...entry,
        pageNumber: Number.isInteger(entry.pageNumber) && entry.pageNumber > 0 ? entry.pageNumber : null,
        sheetName: typeof entry.sheetName === 'string' && entry.sheetName !== '' ? entry.sheetName : null,
        sourceDocumentName: sourceDocument?.name ?? entry.sourceDocumentName,
        sourceDocumentAvailable: sourceDocument !== undefined,
      })
    })
  }

  /** Add one manually written knowledge entry. */
  async createKnowledge(input) {
    return this.#validated(async () => {
      const body = requireObject(input)
      const title = readRequiredText(body.title, 'title', MAX_TITLE_LENGTH)
      const content = readRequiredText(body.content, 'content', MAX_KNOWLEDGE_CONTENT_LENGTH)
      const category = parseCategory(body.category, DEFAULT_CATEGORY)
      const tags = parseTags(body.tags, [])
      let sourceDocumentId = null
      let sourceDocumentName = null
      if (body.sourceDocumentId !== undefined && body.sourceDocumentId !== null && body.sourceDocumentId !== '') {
        sourceDocumentId = parseId(body.sourceDocumentId, '文档')
        const source = this.store.getDocument(sourceDocumentId)
        if (source === undefined) return failure(404, '来源文档不存在')
        sourceDocumentName = source.name
      }
      const entry = await this.store.createKnowledge({
        id: `kn_${randomUUID()}`,
        title,
        category,
        tags,
        sourceDocumentId,
        sourceDocumentName,
        pageNumber: null,
        sheetName: null,
        content,
        origin: 'manual',
      })
      return success({ ...entry, sourceDocumentAvailable: sourceDocumentId !== null }, '知识条目已创建')
    })
  }

  /** Update title, content, category, or tags of one knowledge entry. */
  async updateKnowledge(id, input) {
    return this.#validated(async () => {
      const entryId = parseId(id, '知识')
      const body = requireObject(input)
      const existing = this.store.getKnowledge(entryId)
      if (existing === undefined) return failure(404, '未找到知识条目')
      const patch = {}
      if (Object.hasOwn(body, 'title')) patch.title = readRequiredText(body.title, 'title', MAX_TITLE_LENGTH)
      if (Object.hasOwn(body, 'content')) patch.content = readRequiredText(body.content, 'content', MAX_KNOWLEDGE_CONTENT_LENGTH)
      if (Object.hasOwn(body, 'category')) patch.category = parseCategory(body.category, DEFAULT_CATEGORY)
      if (Object.hasOwn(body, 'tags')) patch.tags = parseTags(body.tags, [])
      if (Object.keys(patch).length === 0) throw new ServiceError(400, '没有可更新的字段')
      const updated = await this.store.updateKnowledge(entryId, patch)
      if (updated === undefined) return failure(404, '未找到知识条目')
      return success({
        ...updated,
        pageNumber: Number.isInteger(updated.pageNumber) && updated.pageNumber > 0 ? updated.pageNumber : null,
        sheetName: typeof updated.sheetName === 'string' && updated.sheetName !== '' ? updated.sheetName : null,
      }, '知识条目已更新')
    })
  }

  /** Delete one knowledge entry. */
  async deleteKnowledge(id) {
    return this.#validated(async () => {
      const entryId = parseId(id, '知识')
      const deleted = await this.store.deleteKnowledge(entryId)
      if (deleted === undefined) return failure(404, '未找到知识条目')
      return success({ id: entryId, deleted: true }, '知识条目已删除')
    })
  }
}
