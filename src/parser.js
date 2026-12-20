/**
 * Host-only document parser for uploaded and platform-downloaded files.
 *
 * Plain text is decoded natively; PDF text/per-page layout and scanned-page
 * image extraction use `pdfjs-dist`; DOCX uses `mammoth.extractRawText`;
 * XLSX uses `node-xlsx`; images and scanned PDF pages use `tesseract.js` with
 * local `@tesseract.js-data/eng` and `@tesseract.js-data/chi_sim` language
 * packages copied into the plugin data directory. No worker or language asset
 * is fetched from a CDN, and no absolute local path appears in a result.
 */

import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import {
  MAX_EXTRACT_CHARS,
  OCR_IMAGE_EXTENSIONS,
  STRUCTURED_DOCUMENT_EXTENSIONS,
  TEXT_EXTENSIONS,
  decodeTextBuffer,
  normalizeExtension,
  normalizeExtractedText,
} from './extract.js'

export const PARSER_VERSION = 1

const require = createRequire(import.meta.url)
const MAX_OCR_IMAGE_PIXELS = 25_000_000
const MAX_OCR_IMAGES_PER_PAGE = 3
const MAX_WARNINGS = 20
const OCR_CONFIDENCE_WARNING = 60

const FORMAT_BY_EXTENSION = Object.freeze({
  '.txt': { kind: 'text', mimeType: 'text/plain' },
  '.md': { kind: 'text', mimeType: 'text/markdown' },
  '.markdown': { kind: 'text', mimeType: 'text/markdown' },
  '.json': { kind: 'text', mimeType: 'application/json' },
  '.csv': { kind: 'text', mimeType: 'text/csv' },
  '.log': { kind: 'text', mimeType: 'text/plain' },
  '.yaml': { kind: 'text', mimeType: 'text/yaml' },
  '.yml': { kind: 'text', mimeType: 'text/yaml' },
  '.xml': { kind: 'text', mimeType: 'application/xml' },
  '.html': { kind: 'text', mimeType: 'text/html' },
  '.htm': { kind: 'text', mimeType: 'text/html' },
  '.pdf': { kind: 'pdf', mimeType: 'application/pdf' },
  '.docx': { kind: 'docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  '.xlsx': { kind: 'xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  '.png': { kind: 'image', mimeType: 'image/png' },
  '.jpg': { kind: 'image', mimeType: 'image/jpeg' },
  '.jpeg': { kind: 'image', mimeType: 'image/jpeg' },
  '.bmp': { kind: 'image', mimeType: 'image/bmp' },
  '.webp': { kind: 'image', mimeType: 'image/webp' },
  '.tif': { kind: 'image', mimeType: 'image/tiff' },
  '.tiff': { kind: 'image', mimeType: 'image/tiff' },
})

const IMAGE_MAGIC = [
  { extension: '.png', bytes: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] },
  { extension: '.jpg', bytes: [0xFF, 0xD8, 0xFF] },
  { extension: '.bmp', bytes: [0x42, 0x4D] },
  { extension: '.tif', bytes: [0x49, 0x49, 0x2A, 0x00] },
  { extension: '.tif', bytes: [0x4D, 0x4D, 0x00, 0x2A] },
]

class ParseFailure extends Error {
  constructor(code, message, warnings = []) {
    super(message)
    this.code = code
    this.warnings = warnings
  }
}

function resolveDataDir(environment = process.env) {
  const configured = typeof environment.DSH_HOME === 'string' ? environment.DSH_HOME.trim() : ''
  const home = configured !== '' ? configured : join(homedir(), '.dsh')
  return join(home, 'storages', 'ops-docs-platform')
}

function preferUnpacked(filePath) {
  const unpacked = filePath.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2')
  if (unpacked === filePath) return filePath
  return existsSync(unpacked) ? unpacked : filePath
}

function toAssetBase(directory) {
  return `${directory.replace(/\\/g, '/').replace(/\/+$/, '')}/`
}

function sanitizeDiagnostic(value, maxLength = 240) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/(?:[A-Za-z]:[\\/][^\s'"`]+|\/(?:Users|home|tmp|private|var|etc|opt|mnt)\/[^\s'"`]+)/g, '[local-path]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

function formatDescriptor(extension) {
  const spec = FORMAT_BY_EXTENSION[extension]
  if (spec === undefined) {
    return { kind: 'unsupported', extension, mimeType: 'application/octet-stream' }
  }
  return { kind: spec.kind, extension, mimeType: spec.mimeType }
}

function matchesMagic(buffer, bytes) {
  if (buffer.length < bytes.length) return false
  for (let index = 0; index < bytes.length; index += 1) {
    if (buffer[index] !== bytes[index]) return false
  }
  return true
}

function detectImageMagic(buffer) {
  for (const entry of IMAGE_MAGIC) {
    if (matchesMagic(buffer, entry.bytes)) return entry.extension
  }
  if (buffer.length >= 12
    && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return '.webp'
  }
  return null
}

function looksLikePdf(buffer) {
  const head = buffer.subarray(0, Math.min(buffer.length, 1024)).toString('latin1')
  return head.includes('%PDF-')
}

function looksLikeZip(buffer) {
  return matchesMagic(buffer, [0x50, 0x4B, 0x03, 0x04])
    || matchesMagic(buffer, [0x50, 0x4B, 0x05, 0x06])
    || matchesMagic(buffer, [0x50, 0x4B, 0x07, 0x08])
}

function detectOoxmlMagic(buffer) {
  if (!looksLikeZip(buffer)) return null
  const scan = buffer.toString('latin1')
  if (scan.includes('word/document.xml')) return '.docx'
  if (scan.includes('xl/workbook.xml')) return '.xlsx'
  return null
}

function addWarning(warnings, message) {
  if (warnings.length >= MAX_WARNINGS) return
  const clean = sanitizeDiagnostic(message, 300)
  if (clean === '' || warnings.includes(clean)) return
  warnings.push(clean)
}

function normalizeOcrText(value) {
  return normalizeExtractedText(value).replace(/([\u4E00-\u9FFF])\s+(?=[\u4E00-\u9FFF])/g, '$1')
}

let pdfjsModulePromise = null

async function loadPdfjs() {
  if (pdfjsModulePromise === null) pdfjsModulePromise = import('pdfjs-dist/legacy/build/pdf.mjs')
  const pdfjs = await pdfjsModulePromise
  const packageRoot = dirname(require.resolve('pdfjs-dist/package.json'))
  const workerPath = preferUnpacked(join(packageRoot, 'legacy', 'build', 'pdf.worker.mjs'))
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href
  return { pdfjs, packageRoot }
}

function pdfjsAssetOptions(packageRoot) {
  const options = { cMapPacked: true }
  const cmaps = preferUnpacked(join(packageRoot, 'cmaps'))
  if (existsSync(cmaps)) options.cMapUrl = toAssetBase(cmaps)
  const fonts = preferUnpacked(join(packageRoot, 'standard_fonts'))
  if (existsSync(fonts)) options.standardFontDataUrl = toAssetBase(fonts)
  const wasm = preferUnpacked(join(packageRoot, 'wasm'))
  if (existsSync(wasm)) options.wasmUrl = toAssetBase(wasm)
  return options
}

function classifyPdfError(error, warnings) {
  const name = typeof error?.name === 'string' ? error.name : ''
  const message = typeof error?.message === 'string' ? error.message : ''
  if (name === 'PasswordException' || /password/i.test(message)) {
    return new ParseFailure('pdf_encrypted', 'PDF 已加密，无法解析文本', warnings)
  }
  if (name === 'InvalidPDFException' || /invalid pdf/i.test(message)) {
    return new ParseFailure('pdf_parse_failed', 'PDF 解析失败，文件可能已损坏', warnings)
  }
  return new ParseFailure('pdf_parse_failed', 'PDF 解析失败，无法提取文本', warnings)
}

function buildPdfPageText(items) {
  const lines = []
  let current = null
  for (const item of items) {
    if (typeof item?.str !== 'string') continue
    const transform = Array.isArray(item.transform) ? item.transform : null
    const x = transform !== null && Number.isFinite(transform[4]) ? transform[4] : 0
    const y = transform !== null && Number.isFinite(transform[5]) ? transform[5] : 0
    const fontHeight = transform !== null
      ? Math.max(1, Math.hypot(transform[2] ?? 0, transform[3] ?? 0) || Math.abs(transform[3] ?? 0) || 10)
      : 10
    const lineThreshold = Math.max(fontHeight * 0.5, 2)
    if (current === null || Math.abs(y - current.y) > lineThreshold) {
      if (current !== null) lines.push(current)
      current = { y, endX: x, parts: [] }
    }
    const previous = current.parts.length > 0 ? current.parts[current.parts.length - 1] : ''
    if (previous !== '' && !/\s$/.test(previous) && x > current.endX + Math.max(fontHeight * 0.15, 0.6)) {
      current.parts.push(' ')
    }
    current.parts.push(item.str)
    current.endX = x + (Number.isFinite(item.width) ? item.width : 0)
    if (item.hasEOL) {
      lines.push(current)
      current = null
    }
  }
  if (current !== null) lines.push(current)
  const text = lines
    .map(line => line.parts.join('').replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text
}

function pdfInfoFromMetadata(metadata) {
  const info = metadata?.info
  if (!info || typeof info !== 'object') return null
  const result = {}
  for (const key of ['Title', 'Author', 'Subject', 'Keywords', 'PDFFormatVersion']) {
    if (typeof info[key] === 'string' && info[key].trim() !== '') {
      result[key] = sanitizeDiagnostic(info[key], 200)
    }
  }
  return Object.keys(result).length === 0 ? null : result
}

async function collectPageImages(page, pdfjs, warnings) {
  const images = []
  let ops
  try {
    ops = await page.getOperatorList()
  } catch (_opsError) {
    // Image operator extraction is best-effort; text-layer extraction still succeeds.
    addWarning(warnings, 'PDF 页面图像列表读取失败，已跳过该页 OCR')
    return images
  }
  const objectIds = new Set()
  for (let index = 0; index < ops.fnArray.length; index += 1) {
    const fn = ops.fnArray[index]
    const args = ops.argsArray[index]
    if (fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintImageXObjectRepeat) {
      if (Array.isArray(args) && typeof args[0] === 'string') objectIds.add(args[0])
    } else if (fn === pdfjs.OPS.paintInlineImageXObject) {
      if (Array.isArray(args) && args[0] && typeof args[0] === 'object') images.push(args[0])
    } else if (fn === pdfjs.OPS.paintInlineImageXObjectGroup) {
      const group = Array.isArray(args) ? args[1] : null
      if (Array.isArray(group)) {
        for (const entry of group) {
          if (entry && typeof entry === 'object' && entry.data) images.push(entry)
        }
      }
    }
  }
  for (const id of objectIds) {
    try {
      const object = await page.objs.get(id)
      if (object && typeof object === 'object' && object.data) images.push(object)
    } catch (_objectError) {
      // Non-image or unresolved XObjects are skipped without failing the PDF.
      addWarning(warnings, 'PDF 页面包含无法解码的图像对象，已跳过 OCR')
    }
  }
  return images
}

function imageObjectToBmp(image) {
  const width = Number.isInteger(image?.width) ? image.width : 0
  const height = Number.isInteger(image?.height) ? image.height : 0
  if (width <= 0 || height <= 0) return null
  const pixels = width * height
  if (!Number.isSafeInteger(pixels) || pixels > MAX_OCR_IMAGE_PIXELS) return null
  const raw = image.data
  let bytes
  if (Buffer.isBuffer(raw)) bytes = raw
  else if (ArrayBuffer.isView(raw)) bytes = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength)
  else if (raw instanceof ArrayBuffer) bytes = Buffer.from(raw)
  else return null
  let channels = 0
  if (bytes.length === pixels * 4) channels = 4
  else if (bytes.length === pixels * 3) channels = 3
  else if (bytes.length === pixels) channels = 1
  if (channels === 0) return null
  const rowSize = Math.ceil((width * 3) / 4) * 4
  const bmp = Buffer.alloc(54 + rowSize * height)
  bmp.write('BM', 0, 'ascii')
  bmp.writeUInt32LE(bmp.length, 2)
  bmp.writeUInt32LE(54, 10)
  bmp.writeUInt32LE(40, 14)
  bmp.writeInt32LE(width, 18)
  bmp.writeInt32LE(height, 22)
  bmp.writeUInt16LE(1, 26)
  bmp.writeUInt16LE(24, 28)
  bmp.writeUInt32LE(0, 30)
  bmp.writeUInt32LE(rowSize * height, 34)
  for (let row = 0; row < height; row += 1) {
    const sourceRow = height - 1 - row
    const rowOffset = 54 + row * rowSize
    for (let column = 0; column < width; column += 1) {
      const pixelIndex = (sourceRow * width + column) * channels
      const red = channels === 1 ? bytes[pixelIndex] : bytes[pixelIndex]
      const green = channels === 1 ? bytes[pixelIndex] : bytes[pixelIndex + 1]
      const blue = channels === 1 ? bytes[pixelIndex] : bytes[pixelIndex + 2]
      const target = rowOffset + column * 3
      bmp[target] = blue
      bmp[target + 1] = green
      bmp[target + 2] = red
    }
  }
  return bmp
}

let ocrQueue = Promise.resolve()

function withOcrSlot(work) {
  const next = ocrQueue.then(work, work)
  ocrQueue = next.then(() => undefined, () => undefined)
  return next
}

function formatCellValue(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString()
  if (typeof value === 'string') return value.replace(/\r\n?/g, '\n').replace(/\n/g, ' ')
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object') {
    if (typeof value.text === 'string') return formatCellValue(value.text)
    if (typeof value.w === 'string') return formatCellValue(value.w)
    if (typeof value.v === 'string' || typeof value.v === 'number') return formatCellValue(value.v)
  }
  return ''
}

/** Host document parser with format detection, segmentation, and local OCR. */
export class DocumentParser {
  /**
   * @param {object} [options] Parser configuration and storage seam.
   * @param {string} [options.dataDir] Plugin data directory for local OCR assets/caches.
   * @param {readonly string[]} [options.ocrLanguages] Tesseract language codes.
   * @param {number} [options.maxChars] Maximum combined extracted text characters.
   * @param {boolean} [options.ocr] Set false to skip OCR and report pending OCR state.
   */
  constructor(options = {}) {
    this.dataDir = typeof options.dataDir === 'string' && options.dataDir.trim() !== ''
      ? options.dataDir
      : resolveDataDir()
    this.ocrLanguages = Array.isArray(options.ocrLanguages) && options.ocrLanguages.length > 0
      ? options.ocrLanguages.filter(language => typeof language === 'string' && language.trim() !== '')
      : ['eng', 'chi_sim']
    this.maxChars = Number.isInteger(options.maxChars) && options.maxChars > 0
      ? Math.min(options.maxChars, MAX_EXTRACT_CHARS)
      : MAX_EXTRACT_CHARS
    this.ocrEnabled = options.ocr !== false
  }

  /**
   * Detect the document format from filename extension and magic bytes.
   * @param fileName - Display filename (never used as a filesystem path).
   * @param buffer - File bytes used to sniff PDF, OOXML, and image signatures.
   * @returns Format descriptor `{ kind, extension, mimeType }`.
   */
  detectFormat(fileName, buffer) {
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? [])
    const extension = normalizeExtension(fileName)
    if (extension !== '' && FORMAT_BY_EXTENSION[extension] !== undefined) {
      return formatDescriptor(extension)
    }
    if (looksLikePdf(bytes)) return formatDescriptor('.pdf')
    const imageExtension = detectImageMagic(bytes)
    if (imageExtension !== null) return formatDescriptor(imageExtension)
    const ooxmlExtension = detectOoxmlMagic(bytes)
    if (ooxmlExtension !== null) return formatDescriptor(ooxmlExtension)
    return {
      kind: 'unsupported',
      extension: extension === '' ? '.bin' : extension,
      mimeType: 'application/octet-stream',
    }
  }

  /**
   * Parse file bytes into text plus optional page/worksheet segments.
   * Expected failures are returned as a result with `text: ''`, `warnings`,
   * and an `error: { code, message }`; they are never reported as success.
   * @param buffer - Complete file bytes.
   * @param format - Format descriptor returned by `detectFormat`.
   * @returns Result `{ text, pages?, sheets?, metadata, warnings, error? }`.
   */
  async parse(buffer, format) {
    const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? [])
    const spec = this.#normalizeFormat(format, bytes)
    if (spec.kind === 'unsupported') {
      return {
        text: '',
        metadata: { format: 'unsupported', extension: spec.extension },
        warnings: ['该文件类型暂不支持文本解析'],
        error: { code: 'unsupported_format', message: '该文件类型暂不支持文本解析' },
      }
    }
    if (bytes.length === 0) {
      return {
        text: '',
        metadata: { format: spec.kind, extension: spec.extension },
        warnings: ['文件内容为空'],
        error: { code: 'empty_input', message: '文件内容为空，无法解析' },
      }
    }
    try {
      if (spec.kind === 'text') return this.#parseText(bytes, spec)
      if (spec.kind === 'pdf') return await this.#parsePdf(bytes, spec)
      if (spec.kind === 'docx') return await this.#parseDocx(bytes, spec)
      if (spec.kind === 'xlsx') return await this.#parseXlsx(bytes, spec)
      if (spec.kind === 'image') return await this.#parseImage(bytes, spec)
      return {
        text: '',
        metadata: { format: spec.kind, extension: spec.extension },
        warnings: ['该文件类型暂不支持文本解析'],
        error: { code: 'unsupported_format', message: '该文件类型暂不支持文本解析' },
      }
    } catch (error) {
      const warnings = []
      let code = 'parse_failed'
      let message = '文档解析失败，请稍后重新解析'
      if (error instanceof ParseFailure) {
        code = error.code
        message = error.message
        for (const warning of error.warnings) addWarning(warnings, warning)
      } else {
        const detail = sanitizeDiagnostic(typeof error?.message === 'string' ? error.message : '')
        if (detail !== '') addWarning(warnings, `解析异常：${detail}`)
      }
      addWarning(warnings, message)
      return {
        text: '',
        metadata: { format: spec.kind, extension: spec.extension },
        warnings,
        error: { code, message },
      }
    }
  }

  #normalizeFormat(format, bytes) {
    if (format !== null && typeof format === 'object' && typeof format.kind === 'string') {
      const extension = typeof format.extension === 'string' && format.extension !== ''
        ? format.extension
        : '.bin'
      return {
        kind: format.kind,
        extension,
        mimeType: typeof format.mimeType === 'string' ? format.mimeType : 'application/octet-stream',
      }
    }
    if (typeof format === 'string') {
      const extension = format.startsWith('.') ? format.toLowerCase() : `.${format.toLowerCase()}`
      return this.detectFormat(`document${extension}`, bytes)
    }
    return { kind: 'unsupported', extension: '.bin', mimeType: 'application/octet-stream' }
  }

  #parseText(bytes, spec) {
    const text = normalizeExtractedText(decodeTextBuffer(bytes))
    const truncated = text.length > this.maxChars
    const clipped = truncated ? text.slice(0, this.maxChars) : text
    const warnings = []
    if (clipped === '') addWarning(warnings, '未检测到可提取文本')
    if (truncated) addWarning(warnings, '文本过长，仅保留前 2,000,000 个字符')
    return {
      text: clipped,
      metadata: {
        format: 'text',
        extension: spec.extension,
        encoding: 'utf-8',
        truncated,
      },
      warnings,
    }
  }

  async #parsePdf(bytes, spec) {
    const warnings = []
    const { pdfjs, packageRoot } = await loadPdfjs()
    let task
    try {
      task = pdfjs.getDocument({
        data: Uint8Array.from(bytes),
        ...pdfjsAssetOptions(packageRoot),
        useSystemFonts: true,
        disableFontFace: true,
        isEvalSupported: false,
        useWorkerFetch: false,
        verbosity: 0,
      })
    } catch (error) {
      throw classifyPdfError(error, warnings)
    }
    let document
    try {
      document = await task.promise
    } catch (error) {
      try { await task.destroy() } catch (_destroyError) { /* loading already failed */ }
      throw classifyPdfError(error, warnings)
    }
    try {
      const pageCount = Number.isInteger(document.numPages) ? document.numPages : 0
      const rawPages = []
      const scannedPages = []
      let rawChars = 0
      let truncated = false
      let failedPages = 0
      const maxPageScan = pageCount
      for (let pageNumber = 1; pageNumber <= maxPageScan; pageNumber += 1) {
        if (rawChars >= this.maxChars) {
          truncated = true
          break
        }
        let page
        try {
          page = await document.getPage(pageNumber)
        } catch (_pageError) {
          failedPages += 1
          addWarning(warnings, `PDF 第 ${pageNumber} 页读取失败，已跳过`)
          continue
        }
        let pageText = ''
        try {
          const content = await page.getTextContent({ includeMarkedContent: false, disableNormalization: false })
          pageText = normalizeExtractedText(buildPdfPageText(content.items))
        } catch (_textError) {
          failedPages += 1
          addWarning(warnings, `PDF 第 ${pageNumber} 页文本提取失败，已跳过`)
        }
        if (pageText !== '') {
          rawPages.push({ page: pageNumber, text: pageText, ocr: false })
          rawChars += pageText.length
          try { page.cleanup() } catch (_cleanupError) { /* page cleanup is best effort */ }
          continue
        }
        let images = await collectPageImages(page, pdfjs, warnings)
        try { page.cleanup() } catch (_cleanupError) { /* page cleanup is best effort */ }
        const usable = images
          .filter(image => Number.isInteger(image?.width) && image.width >= 16
            && Number.isInteger(image?.height) && image.height >= 16)
          .sort((left, right) => (right.width * right.height) - (left.width * left.height))
          .slice(0, MAX_OCR_IMAGES_PER_PAGE)
        if (usable.length > 0) {
          scannedPages.push({ page: pageNumber, images: usable })
        }
      }

      let ocrPages = 0
      let ocrAvailable = true
      if (scannedPages.length > 0) {
        if (!this.ocrEnabled) {
          ocrAvailable = false
        } else {
          const images = []
          const owners = []
          for (const scanned of scannedPages) {
            for (const image of scanned.images) {
              const bmp = imageObjectToBmp(image)
              if (bmp === null) {
                addWarning(warnings, `PDF 第 ${scanned.page} 页扫描图像过大或格式不支持，已跳过 OCR`)
                continue
              }
              images.push(bmp)
              owners.push(scanned.page)
            }
          }
          if (images.length > 0) {
            let results
            try {
              results = await this.#recognizeImages(images)
            } catch (error) {
              ocrAvailable = false
              const message = error instanceof ParseFailure
                ? error.message
                : 'PDF 扫描页 OCR 暂不可用，请稍后重新解析'
              addWarning(warnings, message)
              results = []
            }
            const pageTexts = new Map()
            for (let index = 0; index < results.length; index += 1) {
              const result = results[index]
              const pageNumber = owners[index]
              if (!result.ok) {
                addWarning(warnings, `PDF 第 ${pageNumber} 页 OCR 失败，已跳过`)
                continue
              }
              if (result.text !== '') {
                const existing = pageTexts.get(pageNumber) ?? []
                existing.push(result.text)
                pageTexts.set(pageNumber, existing)
                if (Number.isFinite(result.confidence) && result.confidence < OCR_CONFIDENCE_WARNING) {
                  addWarning(warnings, `PDF 第 ${pageNumber} 页 OCR 置信度较低（${Math.round(result.confidence)}%），请核对文本`)
                }
              }
            }
            for (const [pageNumber, texts] of [...pageTexts.entries()].sort((left, right) => left[0] - right[0])) {
              const text = normalizeOcrText(texts.join('\n\n'))
              if (text === '') continue
              rawPages.push({ page: pageNumber, text, ocr: true })
              rawChars += text.length
              ocrPages += 1
            }
            if (ocrPages > 0) addWarning(warnings, `已对 ${ocrPages} 页扫描内容执行本地 OCR`)
          }
        }
      }

      const pages = []
      const textParts = []
      let usedChars = 0
      rawPages.sort((left, right) => left.page - right.page)
      for (const page of rawPages) {
        const marker = `[第 ${page.page} 页]${page.ocr ? ' [OCR]' : ''}\n`
        const remaining = this.maxChars - usedChars - marker.length - (textParts.length > 0 ? 2 : 0)
        if (remaining <= 0) {
          truncated = true
          break
        }
        let pageText = page.text
        if (pageText.length > remaining) {
          pageText = pageText.slice(0, remaining)
          truncated = true
        }
        const entry = { page: page.page, text: pageText }
        if (page.ocr) entry.ocr = true
        pages.push(entry)
        textParts.push(`${marker}${pageText}`)
        usedChars += marker.length + pageText.length + (textParts.length > 1 ? 2 : 0)
        if (truncated) break
      }
      const text = textParts.join('\n\n')
      if (truncated) addWarning(warnings, '文本过长，仅保留前 2,000,000 个字符')

      let metadataInfo = null
      try {
        metadataInfo = pdfInfoFromMetadata(await document.getMetadata())
      } catch (_metadataError) {
        // PDF metadata is optional; text extraction remains authoritative.
      }

      const metadata = {
        format: 'pdf',
        extension: spec.extension,
        pageCount,
        parsedPages: pages.length,
        ocrPages,
        scanned: scannedPages.length > 0,
        truncated,
      }
      if (metadataInfo !== null) metadata.info = metadataInfo
      if (failedPages > 0) metadata.failedPages = failedPages

      if (text === '' && scannedPages.length > 0) {
        metadata.ocrRequired = true
        if (!ocrAvailable) {
          addWarning(warnings, 'PDF 包含扫描页，OCR 暂不可用，等待重新解析')
        } else {
          addWarning(warnings, 'PDF 未检测到文本层（可能为扫描件），OCR 未识别出文本')
        }
        return { text: '', pages: [], metadata, warnings }
      }
      if (text === '') {
        if (failedPages > 0 && rawPages.length === 0 && scannedPages.length === 0) {
          throw new ParseFailure('pdf_parse_failed', 'PDF 页面解析失败，文件可能已损坏', warnings)
        }
        metadata.scanned = false
        if (warnings.length === 0) addWarning(warnings, '未检测到可提取文本')
        return { text: '', pages: [], metadata, warnings }
      }
      return { text, pages, metadata, warnings }
    } finally {
      try { await task.destroy() } catch (_destroyError) { /* loading task already closed */ }
    }
  }

  async #parseDocx(bytes, spec) {
    const moduleValue = await import('mammoth')
    const mammoth = moduleValue.default ?? moduleValue
    let result
    try {
      result = await mammoth.extractRawText({ buffer: bytes })
    } catch (_extractError) {
      throw new ParseFailure('docx_parse_failed', 'DOCX 解析失败，文件可能已损坏')
    }
    const warnings = []
    const messages = Array.isArray(result?.messages) ? result.messages : []
    let hasError = false
    for (const message of messages) {
      if (message?.type === 'error') hasError = true
      if (typeof message?.message === 'string') {
        addWarning(warnings, `${message.type === 'error' ? '错误' : '提示'}：${message.message}`)
      }
    }
    const text = normalizeExtractedText(typeof result?.value === 'string' ? result.value : '')
    if (text === '' && hasError) {
      throw new ParseFailure('docx_parse_failed', 'DOCX 解析失败，文件可能已损坏', warnings)
    }
    const truncated = text.length > this.maxChars
    const clipped = truncated ? text.slice(0, this.maxChars) : text
    if (clipped === '' && warnings.length === 0) addWarning(warnings, '未检测到可提取文本')
    if (truncated) addWarning(warnings, '文本过长，仅保留前 2,000,000 个字符')
    return {
      text: clipped,
      metadata: {
        format: 'docx',
        extension: spec.extension,
        messageCount: messages.length,
        truncated,
      },
      warnings,
    }
  }

  async #parseXlsx(bytes, spec) {
    if (detectOoxmlMagic(bytes) !== '.xlsx') {
      throw new ParseFailure('xlsx_parse_failed', 'XLSX 解析失败，文件可能已损坏')
    }
    const moduleValue = await import('node-xlsx')
    const xlsx = moduleValue.default ?? moduleValue
    let rawSheets
    try {
      rawSheets = xlsx.parse(bytes, { type: 'buffer', cellDates: true })
    } catch (error) {
      const detail = typeof error?.message === 'string' ? error.message : ''
      if (/password|encrypt/i.test(detail)) {
        throw new ParseFailure('xlsx_encrypted', 'XLSX 已加密，无法解析内容')
      }
      throw new ParseFailure('xlsx_parse_failed', 'XLSX 解析失败，文件可能已损坏')
    }
    if (!Array.isArray(rawSheets)) {
      throw new ParseFailure('xlsx_parse_failed', 'XLSX 解析失败，文件格式无法识别')
    }
    const warnings = []
    const sheets = []
    let totalChars = 0
    let truncated = false
    for (let index = 0; index < rawSheets.length; index += 1) {
      const rawSheet = rawSheets[index]
      const name = typeof rawSheet?.name === 'string' && rawSheet.name.trim() !== ''
        ? rawSheet.name.trim().slice(0, 120)
        : `工作表 ${index + 1}`
      const data = Array.isArray(rawSheet?.data) ? rawSheet.data : []
      const lines = []
      let rowCount = 0
      let columnCount = 0
      let sheetStopped = false
      for (const row of data) {
        if (!Array.isArray(row)) continue
        const cells = row.map(formatCellValue)
        while (cells.length > 0 && cells[cells.length - 1] === '') cells.pop()
        if (cells.length === 0) continue
        columnCount = Math.max(columnCount, cells.length)
        const line = cells.join('\t')
        if (totalChars + line.length + 1 > this.maxChars) {
          const remaining = Math.max(0, this.maxChars - totalChars - 1)
          if (remaining > 0) {
            lines.push(line.slice(0, remaining))
            totalChars += remaining + 1
            rowCount += 1
          }
          truncated = true
          sheetStopped = true
          break
        }
        lines.push(line)
        totalChars += line.length + 1
        rowCount += 1
      }
      const sheetText = lines.join('\n').trim()
      if (sheetText === '') addWarning(warnings, `工作表“${name}”没有可提取数据`)
      sheets.push({
        index,
        name,
        text: sheetText,
        rowCount,
        columnCount,
      })
      if (sheetStopped) break
    }
    if (truncated) addWarning(warnings, '表格过长，仅保留前 2,000,000 个字符')
    const nonEmpty = sheets.filter(sheet => sheet.text !== '')
    if (nonEmpty.length === 0 && warnings.length === 0) addWarning(warnings, '未检测到可提取文本')
    const textParts = nonEmpty.map(sheet => `【工作表：${sheet.name}】\n${sheet.text}`)
    let text = textParts.join('\n\n')
    if (text.length > this.maxChars) {
      text = text.slice(0, this.maxChars)
      truncated = true
    }
    return {
      text,
      sheets,
      metadata: {
        format: 'xlsx',
        extension: spec.extension,
        sheetCount: sheets.length,
        sheetNames: sheets.map(sheet => sheet.name),
        truncated,
      },
      warnings,
    }
  }

  async #parseImage(bytes, spec) {
    if (detectImageMagic(bytes) === null) {
      throw new ParseFailure('image_parse_failed', '无法识别图片格式，文件可能已损坏')
    }
    if (!this.ocrEnabled) {
      return {
        text: '',
        pages: [],
        metadata: {
          format: 'image',
          extension: spec.extension,
          pageCount: 1,
          parsedPages: 0,
          ocrRequired: true,
          truncated: false,
        },
        warnings: ['OCR 识别暂不可用，等待重新解析'],
      }
    }
    let results
    try {
      results = await this.#recognizeImages([bytes])
    } catch (error) {
      if (error instanceof ParseFailure) throw error
      throw new ParseFailure('ocr_unavailable', 'OCR 识别暂不可用，请稍后重新解析')
    }
    const result = results[0]
    const warnings = []
    if (result === undefined || !result.ok) {
      const failure = result?.failure
      if (failure instanceof ParseFailure) throw failure
      throw new ParseFailure('ocr_failed', 'OCR 识别失败，请检查图片内容或重新解析')
    }
    const text = normalizeOcrText(result.text)
    const confidence = Number.isFinite(result.confidence) ? Math.round(result.confidence) : null
    if (confidence !== null && confidence < OCR_CONFIDENCE_WARNING && text !== '') {
      addWarning(warnings, `OCR 识别置信度较低（${confidence}%），请核对文本`)
    }
    if (text === '') addWarning(warnings, 'OCR 未识别出文本')
    const pages = text === '' ? [] : [{ page: 1, text, ocr: true }]
    const truncated = text.length > this.maxChars
    const clipped = truncated ? text.slice(0, this.maxChars) : text
    if (truncated) addWarning(warnings, '文本过长，仅保留前 2,000,000 个字符')
    return {
      text: clipped,
      pages: clipped === '' ? [] : pages.map(page => ({ ...page, text: clipped })),
      metadata: {
        format: 'image',
        extension: spec.extension,
        pageCount: 1,
        parsedPages: clipped === '' ? 0 : 1,
        ocrRequired: clipped === '',
        ocrLanguages: [...this.ocrLanguages],
        ocrConfidence: confidence,
        truncated,
      },
      warnings,
    }
  }

  async #ensureOcrLanguageDir() {
    const langDir = join(this.dataDir, 'ocr', 'lang')
    await mkdir(langDir, { recursive: true })
    for (const language of this.ocrLanguages) {
      const source = this.#resolveLanguageData(language)
      const sourceInfo = await stat(source)
      const target = join(langDir, `${language}.traineddata.gz`)
      let targetInfo = null
      try {
        targetInfo = await stat(target)
      } catch (_missingTarget) {
        // Missing destination is copied below from the packaged data package.
      }
      if (targetInfo !== null && targetInfo.size === sourceInfo.size && targetInfo.size > 0) continue
      const temp = join(langDir, `.${language}.${process.pid}.${Date.now()}.tmp`)
      try {
        await copyFile(source, temp)
        await rename(temp, target)
      } catch (error) {
        try { await rm(temp, { force: true }) } catch (_cleanupError) { /* temp cleanup is best effort */ }
        throw error
      }
    }
    return langDir
  }

  #resolveLanguageData(language) {
    const packageRoot = dirname(require.resolve(`@tesseract.js-data/${language}`))
    const candidates = [
      join(packageRoot, '4.0.0_best_int', `${language}.traineddata.gz`),
      join(packageRoot, '4.0.0', `${language}.traineddata.gz`),
    ]
    const found = candidates.find(candidate => existsSync(candidate))
    if (found === undefined) {
      throw new ParseFailure('ocr_unavailable', `缺少本地 OCR 语言数据：${language}`)
    }
    return preferUnpacked(found)
  }

  #resolveTesseractWorker() {
    const packageRoot = dirname(require.resolve('tesseract.js'))
    const workerPath = join(packageRoot, 'worker-script', 'node', 'index.js')
    if (!existsSync(workerPath)) {
      throw new ParseFailure('ocr_unavailable', 'OCR Worker 文件缺失，请检查插件依赖')
    }
    return preferUnpacked(workerPath)
  }

  async #ensureOcrCacheDir() {
    const cacheDir = join(this.dataDir, 'ocr', 'cache')
    await mkdir(cacheDir, { recursive: true })
    return cacheDir
  }

  async #createOcrWorker(language) {
    const workerPath = this.#resolveTesseractWorker()
    const langPath = await this.#ensureOcrLanguageDir()
    const cachePath = await this.#ensureOcrCacheDir()
    const moduleValue = await import('tesseract.js')
    const tesseract = moduleValue.default ?? moduleValue
    let worker
    try {
      worker = await tesseract.createWorker(language, tesseract.OEM.LSTM_ONLY, {
        workerPath,
        langPath,
        cachePath,
        gzip: true,
        logger: () => {},
        errorHandler: () => {},
      })
    } catch (_workerError) {
      throw new ParseFailure('ocr_unavailable', 'OCR 识别引擎初始化失败，请稍后重新解析')
    }
    let terminated = false
    return {
      recognize: async (image) => {
        try {
          const output = await worker.recognize(image)
          const data = output?.data ?? {}
          const text = normalizeOcrText(typeof data.text === 'string' ? data.text : '')
          const confidence = Number.isFinite(data.confidence) ? data.confidence : null
          return { ok: true, text, confidence }
        } catch (_recognizeError) {
          return {
            ok: false,
            failure: new ParseFailure('ocr_failed', 'OCR 识别失败，请检查图片内容或重新解析'),
          }
        }
      },
      terminate: async () => {
        if (terminated) return
        terminated = true
        try {
          await worker.terminate()
        } catch (_terminateError) {
          // Worker teardown is best effort; recognition results are already settled.
        }
      },
    }
  }

  async #recognizeImages(images) {
    return withOcrSlot(async () => {
      const perLanguage = []
      let setupFailure = null
      for (const language of this.ocrLanguages) {
        let workerSession = null
        try {
          try {
            workerSession = await this.#createOcrWorker(language)
          } catch (error) {
            if (error instanceof ParseFailure) throw error
            throw new ParseFailure('ocr_unavailable', 'OCR 识别暂不可用，请稍后重新解析')
          }
          const results = []
          for (const image of images) {
            results.push(await workerSession.recognize(image))
          }
          perLanguage.push(results)
        } catch (error) {
          if (setupFailure === null) {
            setupFailure = error instanceof ParseFailure
              ? error
              : new ParseFailure('ocr_unavailable', 'OCR 识别暂不可用，请稍后重新解析')
          }
        } finally {
          if (workerSession !== null) await workerSession.terminate()
        }
      }
      if (perLanguage.length === 0) {
        throw setupFailure ?? new ParseFailure('ocr_unavailable', 'OCR 识别暂不可用，请稍后重新解析')
      }
      const merged = []
      for (let index = 0; index < images.length; index += 1) {
        const candidates = perLanguage
          .map(results => results[index])
          .filter(result => result?.ok === true)
        if (candidates.length === 0) {
          const failed = perLanguage.map(results => results[index]).find(result => result?.failure)
          merged.push(failed ?? {
            ok: false,
            failure: new ParseFailure('ocr_failed', 'OCR 识别失败，请检查图片内容或重新解析'),
          })
          continue
        }
        const best = candidates.reduce((selected, candidate) => {
          if (candidate.text === '' && selected.text !== '') return selected
          if (selected.text === '' && candidate.text !== '') return candidate
          const candidateConfidence = Number.isFinite(candidate.confidence) ? candidate.confidence : 0
          const selectedConfidence = Number.isFinite(selected.confidence) ? selected.confidence : 0
          return candidateConfidence > selectedConfidence ? candidate : selected
        })
        merged.push(best)
      }
      return merged
    })
  }
}

/**
 * Create the default Host document parser.
 * @param {object} [options] Parser options forwarded to `DocumentParser`.
 * @returns {DocumentParser} Configured parser instance.
 */
export function createDocumentParser(options = {}) {
  return new DocumentParser(options)
}

export { OCR_IMAGE_EXTENSIONS, STRUCTURED_DOCUMENT_EXTENSIONS, TEXT_EXTENSIONS }
