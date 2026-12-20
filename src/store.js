/**
 * File-backed local document and knowledge storage.
 *
 * Metadata lives in `index.json`; document bytes live under `files/`,
 * extracted text under `texts/`, page/sheet segments under `texts/*.parse.json`,
 * and hash-keyed parse cache entries under `cache/parse/`. Records only carry
 * relative blob/text/parse references, and absolute paths never leave this
 * module through public results.
 */

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const PARSE_CACHE_HASH = /^[0-9a-f]{64}$/

function cloneDocument(document) {
  return {
    ...document,
    tags: [...document.tags],
    device: document.device === null ? null : { ...document.device },
    warnings: Array.isArray(document.warnings) ? [...document.warnings] : [],
    parseMetadata: document.parseMetadata === null || document.parseMetadata === undefined
      ? null
      : structuredClone(document.parseMetadata),
  }
}

function cloneKnowledge(entry) {
  return { ...entry, tags: [...entry.tags] }
}

function newestFirst(left, right) {
  if (left.updatedAt < right.updatedAt) return 1
  if (left.updatedAt > right.updatedAt) return -1
  return 0
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validIndex(value) {
  return isRecord(value)
    && value.version === 1
    && Array.isArray(value.documents)
    && Array.isArray(value.knowledge)
    && value.documents.every(item => isRecord(item) && typeof item.id === 'string')
    && value.knowledge.every(item => isRecord(item) && typeof item.id === 'string')
}

function cloneWarnings(value) {
  if (!Array.isArray(value)) return []
  return value.filter(item => typeof item === 'string').map(item => item.slice(0, 500)).slice(0, 20)
}

function cloneParseMetadata(value) {
  if (!isRecord(value)) return null
  try {
    return structuredClone(value)
  } catch (_cloneError) {
    return null
  }
}

function parseSegments(pages, sheets) {
  const hasPages = Array.isArray(pages) && pages.length > 0
  const hasSheets = Array.isArray(sheets) && sheets.length > 0
  if (!hasPages && !hasSheets) return null
  return {
    version: 1,
    pages: hasPages ? pages : [],
    sheets: hasSheets ? sheets : [],
  }
}

function pageCountOf(parseMetadata, pages) {
  if (Number.isInteger(parseMetadata?.pageCount)) return parseMetadata.pageCount
  return Array.isArray(pages) ? pages.length : 0
}

function sheetCountOf(parseMetadata, sheets) {
  if (Number.isInteger(parseMetadata?.sheetCount)) return parseMetadata.sheetCount
  return Array.isArray(sheets) ? sheets.length : 0
}

async function removeQuietly(path) {
  try {
    await rm(path, { force: true })
  } catch (_removeError) {
    // Best-effort cleanup; the caller still reports the original operation failure.
  }
}

async function readFileIfExists(path) {
  try {
    return await readFile(path)
  } catch (error) {
    if (error?.code === 'ENOENT') return null
    throw error
  }
}

async function writeAtomic(path, data, tempDirectory) {
  const temp = join(tempDirectory, `.tmp-${randomUUID()}`)
  try {
    await writeFile(temp, data)
    await rename(temp, path)
  } catch (error) {
    await removeQuietly(temp)
    throw error
  }
}

/** Storage owner serialized through one write queue. */
export class LocalDocsStore {
  /**
   * @param {object} options Storage options.
   * @param {string} options.dataDir - Plugin-owned writable data directory.
   * @param {() => Date} [options.now] - Clock seam for deterministic timestamps.
   */
  constructor({ dataDir, now = () => new Date() }) {
    if (typeof dataDir !== 'string' || dataDir.trim() === '') throw new Error('dataDir is required')
    this.dataDir = dataDir
    this.indexPath = join(dataDir, 'index.json')
    this.filesDir = join(dataDir, 'files')
    this.textsDir = join(dataDir, 'texts')
    this.cacheDir = join(dataDir, 'cache', 'parse')
    this.now = now
    this.state = { version: 1, documents: [], knowledge: [] }
    this.queue = Promise.resolve()
  }

  /** Create storage directories and load the metadata index. A corrupt index is preserved beside it. */
  async init() {
    await mkdir(this.filesDir, { recursive: true })
    await mkdir(this.textsDir, { recursive: true })
    await mkdir(this.cacheDir, { recursive: true })
    this.state = await this.#load()
  }

  async #load() {
    let text
    try {
      text = await readFile(this.indexPath, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return { version: 1, documents: [], knowledge: [] }
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch (_parseError) {
      // Malformed JSON is handled as an unreadable index below.
    }
    if (validIndex(parsed)) return parsed
    try {
      await rename(this.indexPath, join(this.dataDir, `index.corrupt-${Date.now()}.json`))
    } catch (_backupError) {
      // A failed backup still leaves an empty in-memory library; the next write replaces the index.
    }
    return { version: 1, documents: [], knowledge: [] }
  }

  #enqueue(work) {
    const run = this.queue.then(work, work)
    this.queue = run.then(() => undefined, () => undefined)
    return run
  }

  async #persist(next) {
    const body = `${JSON.stringify({ version: 1, documents: next.documents, knowledge: next.knowledge }, null, 2)}\n`
    await writeAtomic(this.indexPath, body, this.dataDir)
  }

  #nowIso() {
    return this.now().toISOString()
  }

  #blobPath(document) {
    return join(this.filesDir, document.blobRef.slice('files/'.length))
  }

  #textPath(document) {
    return document.textRef === null || document.textRef === undefined
      ? null
      : join(this.textsDir, document.textRef.slice('texts/'.length))
  }

  #parsePath(document) {
    return document.parseRef === null || document.parseRef === undefined
      ? null
      : join(this.textsDir, document.parseRef.slice('texts/'.length))
  }

  #parseCachePath(contentHash) {
    return join(this.cacheDir, `${contentHash}.json`)
  }

  /** All document metadata records, newest first. */
  listDocuments() {
    return this.state.documents
      .map(cloneDocument)
      .sort(newestFirst)
  }

  /** Read one document metadata record. */
  getDocument(id) {
    const document = this.state.documents.find(item => item.id === id)
    return document === undefined ? undefined : cloneDocument(document)
  }

  /**
   * Write a document blob, optional extracted text/segments, and its metadata record.
   * @param {object} input Record fields plus the document buffer and optional parsed content.
   * @returns {Promise<object>} Stored metadata record.
   */
  async createDocument({
    buffer,
    extension,
    text,
    textStatus,
    textMessage,
    contentHash = null,
    parseCached = false,
    warnings = [],
    parseMetadata = null,
    pages = [],
    sheets = [],
    ...metadata
  }) {
    const now = this.#nowIso()
    const id = metadata.id
    if (this.state.documents.some(item => item.id === id)) throw new Error('duplicate document id')
    const blobRef = `files/${id}${extension}`
    const hasText = typeof text === 'string' && text !== ''
    const textRef = hasText ? `texts/${id}.txt` : null
    const segments = parseSegments(pages, sheets)
    const parseRef = segments === null ? null : `texts/${id}.parse.json`
    const document = {
      ...metadata,
      id,
      size: buffer.byteLength,
      createdAt: now,
      updatedAt: now,
      blobRef,
      textRef,
      parseRef,
      textStatus,
      textMessage: textMessage ?? null,
      textChars: hasText ? text.length : 0,
      contentHash: typeof contentHash === 'string' ? contentHash : null,
      parseCached: parseCached === true,
      warnings: cloneWarnings(warnings),
      parseMetadata: cloneParseMetadata(parseMetadata),
      pageCount: pageCountOf(parseMetadata, pages),
      sheetCount: sheetCountOf(parseMetadata, sheets),
    }
    const blobPath = join(this.filesDir, `${id}${extension}`)
    const textPath = textRef === null ? null : join(this.textsDir, `${id}.txt`)
    const parsePath = parseRef === null ? null : join(this.textsDir, `${id}.parse.json`)
    try {
      await writeAtomic(blobPath, buffer, this.dataDir)
      if (textPath !== null) await writeAtomic(textPath, text, this.dataDir)
      if (parsePath !== null) await writeAtomic(parsePath, `${JSON.stringify(segments, null, 2)}\n`, this.dataDir)
      await this.#enqueue(async () => {
        const next = {
          version: 1,
          documents: [...this.state.documents, document],
          knowledge: this.state.knowledge,
        }
        await this.#persist(next)
        this.state = next
      })
    } catch (error) {
      await removeQuietly(blobPath)
      if (textPath !== null) await removeQuietly(textPath)
      if (parsePath !== null) await removeQuietly(parsePath)
      throw error
    }
    return cloneDocument(document)
  }

  /**
   * Update mutable document metadata.
   * @param {string} id - Document id.
   * @param {object} patch - Validated metadata fields.
   * @returns {Promise<object | undefined>} Updated record, or undefined when absent.
   */
  async updateDocument(id, patch) {
    return this.#enqueue(async () => {
      const index = this.state.documents.findIndex(item => item.id === id)
      if (index < 0) return undefined
      const updated = { ...this.state.documents[index], ...patch, updatedAt: this.#nowIso() }
      const documents = [...this.state.documents]
      documents[index] = updated
      const next = { version: 1, documents, knowledge: this.state.knowledge }
      await this.#persist(next)
      this.state = next
      return cloneDocument(updated)
    })
  }

  /**
   * Replace one document's extracted text, parsed segments, and parse status.
   * Used by reparse without changing the stored original blob or metadata.
   * @param {string} id - Document id.
   * @param {object} extraction - Normalized extraction result from the service.
   * @returns {Promise<object | undefined>} Updated record, or undefined when absent.
   */
  async replaceParsedContent(id, extraction) {
    return this.#enqueue(async () => {
      const index = this.state.documents.findIndex(item => item.id === id)
      if (index < 0) return undefined
      const existing = this.state.documents[index]
      const text = typeof extraction.text === 'string' && extraction.text !== '' ? extraction.text : null
      const segments = parseSegments(extraction.pages, extraction.sheets)
      const textPath = join(this.textsDir, `${id}.txt`)
      const parsePath = join(this.textsDir, `${id}.parse.json`)
      const previousText = await readFileIfExists(textPath)
      const previousParse = await readFileIfExists(parsePath)
      const updated = {
        ...existing,
        updatedAt: this.#nowIso(),
        status: extraction.status ?? (extraction.textStatus === 'pending-ocr' ? 'text-pending' : 'ready'),
        textRef: text === null ? null : `texts/${id}.txt`,
        parseRef: segments === null ? null : `texts/${id}.parse.json`,
        textStatus: extraction.textStatus,
        textMessage: extraction.textMessage ?? null,
        textChars: text === null ? 0 : text.length,
        contentHash: typeof extraction.contentHash === 'string'
          ? extraction.contentHash
          : (existing.contentHash ?? null),
        parseCached: extraction.parseCached === true,
        warnings: cloneWarnings(extraction.warnings),
        parseMetadata: cloneParseMetadata(extraction.parseMetadata),
        pageCount: pageCountOf(extraction.parseMetadata, extraction.pages),
        sheetCount: sheetCountOf(extraction.parseMetadata, extraction.sheets),
      }
      try {
        if (text !== null) await writeAtomic(textPath, text, this.dataDir)
        else await removeQuietly(textPath)
        if (segments !== null) {
          await writeAtomic(parsePath, `${JSON.stringify(segments, null, 2)}\n`, this.dataDir)
        } else {
          await removeQuietly(parsePath)
        }
        const documents = [...this.state.documents]
        documents[index] = updated
        const next = { version: 1, documents, knowledge: this.state.knowledge }
        await this.#persist(next)
        this.state = next
        return cloneDocument(updated)
      } catch (error) {
        try {
          if (previousText !== null) await writeAtomic(textPath, previousText, this.dataDir)
          else await removeQuietly(textPath)
        } catch (_restoreTextError) {
          // Restoring the previous sidecar is best effort; the index still holds the old record.
        }
        try {
          if (previousParse !== null) await writeAtomic(parsePath, previousParse, this.dataDir)
          else await removeQuietly(parsePath)
        } catch (_restoreParseError) {
          // Restoring the previous sidecar is best effort; the index still holds the old record.
        }
        throw error
      }
    })
  }

  /**
   * Remove a document record and its blob/text/segment files.
   * @param {string} id - Document id.
   * @returns {Promise<object | undefined>} Removed record, or undefined when absent.
   */
  async deleteDocument(id) {
    let removed
    await this.#enqueue(async () => {
      const target = this.state.documents.find(item => item.id === id)
      if (target === undefined) return
      const next = {
        version: 1,
        documents: this.state.documents.filter(item => item.id !== id),
        knowledge: this.state.knowledge,
      }
      await this.#persist(next)
      this.state = next
      removed = cloneDocument(target)
    })
    if (removed === undefined) return undefined
    for (const path of [this.#blobPath(removed), this.#textPath(removed), this.#parsePath(removed)]) {
      if (path === null) continue
      try {
        await rm(path, { force: true })
      } catch (_cleanupError) {
        // Metadata removal already committed; a leftover private blob cannot be listed or exported.
      }
    }
    return removed
  }

  /** Read the original stored blob bytes for one document; returns null when missing. */
  async readDocumentBlob(document) {
    try {
      return await readFile(this.#blobPath(document))
    } catch (error) {
      if (error?.code === 'ENOENT') return null
      throw error
    }
  }

  /** Read extracted text for one document; returns null when no text file exists. */
  async readDocumentText(document) {
    const path = this.#textPath(document)
    if (path === null) return null
    try {
      return await readFile(path, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return null
      throw error
    }
  }

  /** Read page/worksheet segments for one document; returns null when no sidecar exists. */
  async readDocumentParse(document) {
    const path = this.#parsePath(document)
    if (path === null) return null
    try {
      const parsed = JSON.parse(await readFile(path, 'utf8'))
      if (!isRecord(parsed)) return null
      return {
        pages: Array.isArray(parsed.pages) ? parsed.pages : [],
        sheets: Array.isArray(parsed.sheets) ? parsed.sheets : [],
      }
    } catch (_parseReadError) {
      // A missing or corrupt sidecar falls back to whole-text extraction without leaking paths.
      return null
    }
  }

  /**
   * Read a cached parse result by content hash.
   * @param {string} contentHash - Lowercase SHA-256 hex digest.
   * @returns {Promise<object | null>} Cached payload when valid JSON exists.
   */
  async readParseCache(contentHash) {
    if (typeof contentHash !== 'string' || !PARSE_CACHE_HASH.test(contentHash)) return null
    try {
      const parsed = JSON.parse(await readFile(this.#parseCachePath(contentHash), 'utf8'))
      return isRecord(parsed) ? parsed : null
    } catch (_cacheReadError) {
      // Missing or corrupt cache entries are treated as cache misses.
      return null
    }
  }

  /**
   * Store a parse cache entry keyed by content hash.
   * @param {string} contentHash - Lowercase SHA-256 hex digest.
   * @param {object} entry - JSON-serializable cache payload.
   */
  async writeParseCache(contentHash, entry) {
    if (typeof contentHash !== 'string' || !PARSE_CACHE_HASH.test(contentHash)) return
    await writeAtomic(this.#parseCachePath(contentHash), `${JSON.stringify(entry)}\n`, this.cacheDir)
  }

  /** Resolve the blob path and extension for a download; callers keep the path Host-local. */
  resolveDocumentFile(document) {
    const extension = document.blobRef.slice(document.blobRef.lastIndexOf('.')).toLowerCase()
    return { path: this.#blobPath(document), extension }
  }

  /** All knowledge entries, newest first. */
  listKnowledge() {
    return this.state.knowledge
      .map(cloneKnowledge)
      .sort(newestFirst)
  }

  /** Read one knowledge entry. */
  getKnowledge(id) {
    const entry = this.state.knowledge.find(item => item.id === id)
    return entry === undefined ? undefined : cloneKnowledge(entry)
  }

  /**
   * Add one manual knowledge entry.
   * @param {object} input Validated entry fields without timestamps.
   * @returns {Promise<object>} Stored entry.
   */
  async createKnowledge(input) {
    const now = this.#nowIso()
    const entry = { ...input, tags: [...input.tags], createdAt: now, updatedAt: now }
    await this.#enqueue(async () => {
      const next = {
        version: 1,
        documents: this.state.documents,
        knowledge: [...this.state.knowledge, entry],
      }
      await this.#persist(next)
      this.state = next
    })
    return cloneKnowledge(entry)
  }

  /**
   * Update mutable knowledge fields.
   * @param {string} id - Knowledge entry id.
   * @param {object} patch - Validated fields to replace.
   * @returns {Promise<object | undefined>} Updated entry, or undefined when absent.
   */
  async updateKnowledge(id, patch) {
    return this.#enqueue(async () => {
      const index = this.state.knowledge.findIndex(item => item.id === id)
      if (index < 0) return undefined
      const updated = { ...this.state.knowledge[index], ...patch, updatedAt: this.#nowIso() }
      const knowledge = [...this.state.knowledge]
      knowledge[index] = updated
      const next = { version: 1, documents: this.state.documents, knowledge }
      await this.#persist(next)
      this.state = next
      return cloneKnowledge(updated)
    })
  }

  /**
   * Remove one knowledge entry.
   * @param {string} id - Knowledge entry id.
   * @returns {Promise<object | undefined>} Removed entry, or undefined when absent.
   */
  async deleteKnowledge(id) {
    return this.#enqueue(async () => {
      const target = this.state.knowledge.find(item => item.id === id)
      if (target === undefined) return undefined
      const next = {
        version: 1,
        documents: this.state.documents,
        knowledge: this.state.knowledge.filter(item => item.id !== id),
      }
      await this.#persist(next)
      this.state = next
      return cloneKnowledge(target)
    })
  }

  /**
   * Replace previously extracted entries for one source document with a fresh set.
   * @param {string} documentId - Source document id.
   * @param {readonly object[]} entries - New entry records without timestamps.
   * @returns {Promise<object[]>} Stored entries.
   */
  async replaceExtractedKnowledge(documentId, entries) {
    const now = this.#nowIso()
    const added = entries.map(entry => ({
      ...entry,
      tags: [...entry.tags],
      createdAt: now,
      updatedAt: now,
    }))
    await this.#enqueue(async () => {
      const kept = this.state.knowledge.filter(item => !(
        item.origin === 'extracted' && item.sourceDocumentId === documentId
      ))
      const next = {
        version: 1,
        documents: this.state.documents,
        knowledge: [...kept, ...added],
      }
      await this.#persist(next)
      this.state = next
    })
    return added.map(cloneKnowledge)
  }
}
