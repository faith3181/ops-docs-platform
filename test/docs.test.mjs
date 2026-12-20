import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { MaintenanceService, CREDENTIAL_KEY } from '../../../ops-maintenance-platform/dsh-ping-bundle/src/service.js'
import { createMaintenancePlatformService } from '../../../ops-maintenance-platform/dsh-ping-bundle/src/platform-service.js'
import { DocumentParser, PARSER_VERSION } from '../src/parser.js'
import { API_PREFIX, createApiHandler } from '../src/routes.js'
import { DocsService } from '../src/service.js'
import { createToolDefinitions } from '../src/tools.js'
import { extractKnowledgeCandidates, extractKnowledgeFromSegments } from '../src/extract.js'

const FIXTURES_DIR = fileURLToPath(new URL('./fixtures/', import.meta.url))

function fixtureBuffer(name) {
  return readFileSync(join(FIXTURES_DIR, name))
}

const SECRET_TOKEN = 'docs-test-token-should-never-leak'
const SECRET_PASSWORD = 'docs-test-password-should-never-leak'

class MemoryCredentials {
  constructor() {
    this.records = new Map()
  }

  async readRecord(key) {
    return this.records.has(key) ? structuredClone(this.records.get(key)) : undefined
  }

  async modifyRecord(key, mutate) {
    const current = this.records.has(key) ? structuredClone(this.records.get(key)) : undefined
    const next = await mutate(current)
    if (next !== undefined) this.records.set(key, structuredClone(next))
    return this.records.has(key) ? structuredClone(this.records.get(key)) : undefined
  }
}

async function makeTempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-docs-test-'))
  t.after(async () => { await rm(dir, { recursive: true, force: true }) })
  return dir
}

async function makeService(t, options = {}) {
  const dataDir = options.dataDir ?? await makeTempDir(t)
  const service = new DocsService({}, {
    dataDir,
    ...(options.getPlatform ? { getPlatform: options.getPlatform } : {}),
    ...(options.parser ? { parser: options.parser } : {}),
  })
  await service.init()
  return { service, dataDir }
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server.address().port))
  })
}

function close(server) {
  return new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

async function withBridge(t, service) {
  const handler = createApiHandler(service)
  const server = http.createServer((req, res) => { void handler(req, res) })
  const port = await listen(server)
  t.after(() => close(server))
  const base = `http://127.0.0.1:${port}${API_PREFIX}`
  async function request(path, options = {}) {
    const headers = { ...(options.headers ?? {}) }
    let body = options.rawBody
    if (options.json !== undefined) {
      headers['Content-Type'] = headers['Content-Type'] ?? 'application/json'
      body = JSON.stringify(options.json)
    }
    const response = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
    })
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('application/json')) {
      return { status: response.status, headers: response.headers, body: await response.json() }
    }
    return { status: response.status, headers: response.headers, buffer: Buffer.from(await response.arrayBuffer()) }
  }
  return { request, base }
}

function uploadInput(name, content, extra = {}) {
  return {
    name,
    contentBase64: (Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')).toString('base64'),
    ...extra,
  }
}

function fakePlatform(overrides = {}) {
  const state = {
    authenticated: true,
    status: 'authenticated',
    account: { accountMasked: '138****1234', userName: '测试用户', companyName: '演示公司', roleName: '维保员' },
    downloadCalls: [],
    deviceCalls: [],
    downloadResult: null,
    deviceResult: null,
    ...overrides,
  }
  const platform = {
    state,
    isAuthenticated: () => state.authenticated,
    getAccount: () => state.account,
    getAuthState: () => ({ authenticated: state.authenticated, status: state.status, account: state.account }),
    getPublicState: () => ({ status: state.status, accountMasked: state.account?.accountMasked }),
    onAuthChange: () => () => {},
    async downloadFile(id) {
      state.downloadCalls.push(id)
      if (state.downloadResult) return state.downloadResult
      const bytes = fixtureBuffer('manual.pdf')
      return {
        code: 200,
        msg: 'success',
        data: {
          id: String(id),
          filename: 'manual.pdf',
          contentType: 'application/pdf',
          contentDisposition: 'attachment; filename="manual.pdf"',
          size: bytes.length,
          bytes,
        },
      }
    },
    async findDevicePage(args) {
      state.deviceCalls.push(args)
      if (state.deviceResult) return state.deviceResult
      return {
        code: 200,
        msg: 'success',
        data: {
          records: [
            { id: 7, deviceShowName: '演示水泵', deviceName: 'pump-01', deviceStatus: 1, projectName: '演示项目', token: SECRET_TOKEN },
          ],
          total: 1,
          pages: 1,
          current: args.pageNo,
          size: args.pageSize,
        },
      }
    },
    async findDeviceDetail(input) {
      return { code: 200, msg: 'success', data: { id: input.id ?? 7, deviceShowName: '演示水泵' } }
    },
  }
  return platform
}

test('knowledge text splitting uses Markdown headings or paragraphs', () => {
  const markdown = '# 水泵维护\n\n检查密封圈。\n\n## 故障排查\n\n1. 断电\n2. 检查电源'
  const headings = extractKnowledgeCandidates(markdown, 'manual.md')
  assert.deepEqual(headings.entries.map(entry => entry.title), ['水泵维护', '故障排查'])
  assert.match(headings.entries[0].content, /检查密封圈/)
  assert.equal(headings.truncated, false)

  const paragraphs = extractKnowledgeCandidates('第一段说明。\n\n第二段说明。', 'notes.txt')
  assert.equal(paragraphs.entries.length, 1)
  assert.match(paragraphs.entries[0].content, /第一段说明/)
})

test('local documents support upload, search, detail, update and delete', async (t) => {
  const { service, dataDir } = await makeService(t)
  const created = await service.createUploadedDocument(uploadInput('manual.md', '# 水泵手册\n\n更换密封圈时先断电。\n', {
    category: '设备说明书',
    tags: ['水泵', '维护'],
    classification: 'internal',
    deviceId: 7,
    deviceName: '演示水泵',
  }))
  assert.equal(created.code, 200)
  assert.equal(created.msg, '文档已导入')
  const doc = created.data
  assert.match(doc.id, /^doc_/)
  assert.equal(doc.name, 'manual.md')
  assert.equal(doc.category, '设备说明书')
  assert.deepEqual(doc.tags, ['水泵', '维护'])
  assert.equal(doc.classification, 'internal')
  assert.equal(doc.status, 'ready')
  assert.equal(doc.source, 'upload')
  assert.equal(doc.textStatus, 'extracted')
  assert.equal(doc.hasText, true)
  assert.deepEqual(doc.device, { id: 7, name: '演示水泵' })
  assert.equal(doc.blobRef, `files/${doc.id}.md`)
  assert.equal(JSON.stringify(created).includes(dataDir), false)
  assert.equal(existsSync(join(dataDir, 'index.json')), true)
  assert.equal(await readFile(join(dataDir, 'files', `${doc.id}.md`), 'utf8'), '# 水泵手册\n\n更换密封圈时先断电。\n')

  const second = await service.createUploadedDocument(uploadInput('faq.json', '{"question":"如何复位报警？","answer":"长按复位键"}', {
    category: '常见问题',
    tags: ['报警'],
    classification: 'public',
  }))
  assert.equal(second.code, 200)

  const byContent = await service.listDocuments({ query: '密封圈' })
  assert.equal(byContent.code, 200)
  assert.equal(byContent.data.total, 1)
  assert.equal(byContent.data.items[0].id, doc.id)
  assert.match(byContent.data.items[0].snippet, /密封圈/)
  assert.deepEqual(byContent.data.facets.categories, ['常见问题', '设备说明书'].sort((a, b) => a.localeCompare(b, 'zh-CN')))

  const byTag = await service.listDocuments({ tag: '报警', category: '常见问题', classification: 'public', source: 'upload' })
  assert.equal(byTag.data.total, 1)
  assert.equal(byTag.data.items[0].name, 'faq.json')
  assert.equal(byTag.data.items[0].hasText, true)

  const byDevice = await service.listDocuments({ deviceId: 7 })
  assert.equal(byDevice.data.total, 1)
  assert.equal(byDevice.data.items[0].id, doc.id)

  const detail = await service.getDocument(doc.id)
  assert.equal(detail.code, 200)
  assert.match(detail.data.extractedText, /更换密封圈时先断电/)

  const updated = await service.updateDocument(doc.id, {
    name: '水泵说明书.md',
    category: '维保手册',
    tags: ['水泵', '说明书'],
    classification: 'confidential',
    device: { id: 9, name: '备用泵' },
  })
  assert.equal(updated.code, 200)
  assert.equal(updated.data.name, '水泵说明书.md')
  assert.equal(updated.data.classification, 'confidential')
  assert.deepEqual(updated.data.device, { id: 9, name: '备用泵' })
  assert.equal((await service.updateDocument(doc.id, {})).code, 400)
  assert.equal((await service.updateDocument(doc.id, { classification: 'top-secret' })).code, 400)

  const state = await service.getState()
  assert.equal(state.code, 200)
  assert.equal(state.data.documents, 2)
  assert.equal(state.data.platform.available, false)
  assert.equal(state.data.platform.authenticated, false)

  const removed = await service.deleteDocument(doc.id)
  assert.equal(removed.code, 200)
  assert.equal(removed.data.deleted, true)
  assert.equal((await service.getDocument(doc.id)).code, 404)
  assert.equal(existsSync(join(dataDir, 'files', `${doc.id}.md`)), false)
  assert.equal(existsSync(join(dataDir, 'texts', `${doc.id}.txt`)), false)
  assert.equal((await service.deleteDocument('doc_missing')).code, 404)
  assert.equal((await service.createUploadedDocument(uploadInput('bad.exe', 'x'))).code, 400)
  assert.equal((await service.createUploadedDocument({ name: 'empty.txt', contentBase64: '' })).code, 400)
})

test('DocumentParser detects formats and parses real txt/md/csv/json/pdf/docx/xlsx fixtures', async (t) => {
  const dataDir = await makeTempDir(t)
  const parser = new DocumentParser({ dataDir })
  const sniffedPdf = parser.detectFormat('renamed.bin', fixtureBuffer('manual.pdf'))
  assert.deepEqual(sniffedPdf, { kind: 'pdf', extension: '.pdf', mimeType: 'application/pdf' })
  assert.equal(parser.detectFormat('renamed.bin', fixtureBuffer('manual.docx')).kind, 'docx')
  assert.equal(parser.detectFormat('renamed.bin', fixtureBuffer('manual.xlsx')).kind, 'xlsx')
  assert.equal(parser.detectFormat('renamed.bin', fixtureBuffer('scan.png')).kind, 'image')
  assert.equal(parser.detectFormat('note.md', Buffer.from('# x')).kind, 'text')
  assert.equal(parser.detectFormat('program.exe', Buffer.from('MZ')).kind, 'unsupported')

  for (const [name, expected] of [
    ['manual.txt', /更换密封圈前请先断电/],
    ['manual.md', /故障排查/],
    ['manual.csv', /水泵,密封圈,每季度/],
    ['manual.json', /水泵复位说明/],
  ]) {
    const bytes = fixtureBuffer(name)
    const result = await parser.parse(bytes, parser.detectFormat(name, bytes))
    assert.equal(result.error, undefined, name)
    assert.equal(result.metadata.format, 'text', name)
    assert.match(result.text, expected)
    assert.deepEqual(result.warnings, [])
    assert.equal(JSON.stringify(result).includes(dataDir), false)
  }

  const pdfBytes = fixtureBuffer('manual.pdf')
  const pdf = await parser.parse(pdfBytes, parser.detectFormat('manual.pdf', pdfBytes))
  assert.equal(pdf.error, undefined)
  assert.equal(pdf.pages.length, 2)
  assert.deepEqual(pdf.pages.map(page => page.page), [1, 2])
  assert.match(pdf.pages[0].text, /Pump maintenance manual/)
  assert.match(pdf.pages[1].text, /Replace the filter/)
  assert.match(pdf.text, /\[第 1 页\]/)
  assert.equal(pdf.metadata.pageCount, 2)
  assert.equal(pdf.metadata.scanned, false)
  assert.deepEqual(pdf.warnings, [])

  const docxBytes = fixtureBuffer('manual.docx')
  const docx = await parser.parse(docxBytes, parser.detectFormat('manual.docx', docxBytes))
  assert.equal(docx.error, undefined)
  assert.match(docx.text, /水泵维护手册/)
  assert.match(docx.text, /压力过低时检查并更换滤网/)
  assert.equal(docx.metadata.format, 'docx')
  assert.equal(docx.pages, undefined)

  const xlsxBytes = fixtureBuffer('manual.xlsx')
  const xlsx = await parser.parse(xlsxBytes, parser.detectFormat('manual.xlsx', xlsxBytes))
  assert.equal(xlsx.error, undefined)
  assert.equal(xlsx.sheets.length, 2)
  assert.deepEqual(xlsx.sheets.map(sheet => sheet.name), ['设备参数', '维护步骤'])
  assert.match(xlsx.sheets[0].text, /0\.6 MPa/)
  assert.match(xlsx.sheets[1].text, /检查密封圈/)
  assert.match(xlsx.text, /【工作表：设备参数】/)
  assert.equal(xlsx.metadata.sheetCount, 2)

  const brokenPdfBytes = Buffer.from('%PDF-1.7 broken body')
  const brokenPdf = await parser.parse(brokenPdfBytes, parser.detectFormat('broken.pdf', brokenPdfBytes))
  assert.equal(brokenPdf.text, '')
  assert.equal(brokenPdf.error.code, 'pdf_parse_failed')
  assert.equal(brokenPdf.warnings.length > 0, true)
  assert.equal(JSON.stringify(brokenPdf).includes(dataDir), false)

  const brokenDocx = await parser.parse(Buffer.from('not a zip'), parser.detectFormat('broken.docx', Buffer.from('not a zip')))
  assert.equal(brokenDocx.error.code, 'docx_parse_failed')
  const brokenXlsx = await parser.parse(Buffer.from('not a zip'), parser.detectFormat('broken.xlsx', Buffer.from('not a zip')))
  assert.equal(brokenXlsx.error.code, 'xlsx_parse_failed')
  const unsupported = await parser.parse(Buffer.from('MZ'), parser.detectFormat('program.exe', Buffer.from('MZ')))
  assert.equal(unsupported.error.code, 'unsupported_format')

  const limitedParser = new DocumentParser({ dataDir, maxChars: 20 })
  const limited = await limitedParser.parse(fixtureBuffer('manual.txt'), limitedParser.detectFormat('manual.txt', fixtureBuffer('manual.txt')))
  assert.equal(limited.text.length <= 20, true)
  assert.equal(limited.metadata.truncated, true)
  assert.match(limited.warnings.join(' '), /文本过长/)
})

test('DocumentParser runs local OCR for scanned images and image-only PDFs with packaged language data', async (t) => {
  const dataDir = await makeTempDir(t)
  const parser = new DocumentParser({ dataDir })

  const scanBytes = fixtureBuffer('scan.png')
  const scan = await parser.parse(scanBytes, parser.detectFormat('scan.png', scanBytes))
  assert.equal(scan.error, undefined)
  assert.match(scan.text, /PUMP MAINTENANCE 123/)
  assert.match(scan.text, /SEAL RING/)
  assert.equal(scan.pages.length, 1)
  assert.equal(scan.pages[0].page, 1)
  assert.equal(scan.pages[0].ocr, true)
  assert.deepEqual(scan.metadata.ocrLanguages, ['eng', 'chi_sim'])
  assert.equal(scan.metadata.ocrConfidence >= 60, true)
  assert.equal(JSON.stringify(scan).includes(dataDir), false)

  const zhBytes = fixtureBuffer('scan-zh.png')
  const zh = await parser.parse(zhBytes, parser.detectFormat('scan-zh.png', zhBytes))
  assert.equal(zh.error, undefined)
  assert.match(zh.text, /维护/)
  assert.match(zh.text, /密封圈/)
  assert.equal(zh.pages[0].ocr, true)

  const scannedPdfBytes = fixtureBuffer('scanned.pdf')
  const scanned = await parser.parse(scannedPdfBytes, parser.detectFormat('scanned.pdf', scannedPdfBytes))
  assert.equal(scanned.error, undefined)
  assert.match(scanned.text, /PUMP MAINTENANCE 123/)
  assert.equal(scanned.pages.length, 1)
  assert.equal(scanned.pages[0].ocr, true)
  assert.equal(scanned.metadata.ocrPages, 1)
  assert.equal(scanned.metadata.scanned, true)
  assert.match(scanned.warnings.join(' '), /OCR/)

  assert.equal(existsSync(join(dataDir, 'ocr', 'lang', 'eng.traineddata.gz')), true)
  assert.equal(existsSync(join(dataDir, 'ocr', 'lang', 'chi_sim.traineddata.gz')), true)
  assert.equal(existsSync(join(dataDir, 'ocr', 'cache', 'eng.traineddata')), true)
  assert.equal(existsSync(join(dataDir, 'ocr', 'cache', 'chi_sim.traineddata')), true)

  const parserSource = readFileSync(fileURLToPath(new URL('../src/parser.js', import.meta.url)), 'utf8')
  assert.doesNotMatch(parserSource, /https?:\/\//, 'parser source must not reference remote assets')
  const requireFromParser = createRequire(fileURLToPath(new URL('../src/parser.js', import.meta.url)))
  const requireFromTesseract = createRequire(requireFromParser.resolve('tesseract.js'))
  for (const specifier of [
    'pdfjs-dist/package.json',
    'pdfjs-dist/legacy/build/pdf.worker.mjs',
    'pdfjs-dist/cmaps/Adobe-Japan1-UCS2.bcmap',
    'tesseract.js/src/worker-script/node/index.js',
    '@tesseract.js-data/eng',
    '@tesseract.js-data/chi_sim',
  ]) {
    assert.equal(existsSync(requireFromParser.resolve(specifier)), true, `missing parser asset ${specifier}`)
  }
  assert.equal(existsSync(requireFromTesseract.resolve('tesseract.js-core/package.json')), true, 'missing tesseract.js-core package asset')
})

test('PDF and DOCX uploads parse to extracted text and corrupt files record failed warnings', async (t) => {
  const { service, dataDir } = await makeService(t)
  const parsedPdf = await service.createUploadedDocument(uploadInput('manual.pdf', fixtureBuffer('manual.pdf')))
  assert.equal(parsedPdf.code, 200)
  assert.equal(parsedPdf.data.status, 'ready')
  assert.equal(parsedPdf.data.textStatus, 'extracted')
  assert.equal(parsedPdf.data.hasText, true)
  assert.equal(parsedPdf.data.pageCount, 2)
  assert.deepEqual(parsedPdf.data.warnings, [])
  assert.equal(parsedPdf.data.textMessage, null)
  assert.equal(parsedPdf.data.parseMetadata.format, 'pdf')
  const pdfDetail = await service.getDocument(parsedPdf.data.id)
  assert.equal(pdfDetail.code, 200)
  assert.match(pdfDetail.data.extractedText, /Check the seal ring before power off/)
  assert.deepEqual(pdfDetail.data.segments.map(segment => segment.id), ['page-1', 'page-2'])

  const parsedDocx = await service.createUploadedDocument(uploadInput('manual.docx', fixtureBuffer('manual.docx')))
  assert.equal(parsedDocx.code, 200)
  assert.equal(parsedDocx.data.textStatus, 'extracted')
  assert.equal(parsedDocx.data.hasText, true)
  assert.match((await service.getDocument(parsedDocx.data.id)).data.extractedText, /更换密封圈前请先断电/)

  const parsedXlsx = await service.createUploadedDocument(uploadInput('manual.xlsx', fixtureBuffer('manual.xlsx'), { category: '设备表格' }))
  assert.equal(parsedXlsx.code, 200)
  assert.equal(parsedXlsx.data.textStatus, 'extracted')
  assert.equal(parsedXlsx.data.sheetCount, 2)
  assert.equal(parsedXlsx.data.pageCount, 0)
  const xlsxDetail = await service.getDocument(parsedXlsx.data.id)
  assert.deepEqual(xlsxDetail.data.segments.map(segment => segment.id), ['sheet-0', 'sheet-1'])
  assert.match(xlsxDetail.data.extractedText, /设备参数/)

  const broken = await service.createUploadedDocument(uploadInput('broken.pdf', Buffer.from('%PDF-1.7 broken')))
  assert.equal(broken.code, 200)
  assert.equal(broken.data.status, 'ready')
  assert.equal(broken.data.textStatus, 'failed')
  assert.equal(broken.data.hasText, false)
  assert.match(broken.data.textMessage, /解析失败/)
  assert.equal(broken.data.warnings.length > 0, true)
  const brokenDetail = await service.getDocument(broken.data.id)
  assert.equal(brokenDetail.data.extractedText, null)
  assert.equal(JSON.stringify(brokenDetail).includes(dataDir), false)
  const brokenKnowledge = await service.extractDocumentKnowledge(broken.data.id, {})
  assert.equal(brokenKnowledge.code, 409)
  assert.match(brokenKnowledge.msg, /解析失败/)

  const reparsedBroken = await service.reparseDocument(broken.data.id)
  assert.equal(reparsedBroken.code, 200)
  assert.equal(reparsedBroken.data.textStatus, 'failed')
  assert.equal(JSON.stringify(reparsedBroken).includes(dataDir), false)

  const empty = await service.createUploadedDocument(uploadInput('empty.txt', '   \n\n'))
  assert.equal(empty.code, 200)
  assert.equal(empty.data.textStatus, 'empty')
  assert.equal(empty.data.hasText, false)
  assert.match(empty.data.textMessage, /未检测到可提取文本/)
  assert.equal((await service.extractDocumentKnowledge(empty.data.id, {})).code, 409)

  const brokenImage = await service.createUploadedDocument(uploadInput('broken.png', Buffer.from('not a png')))
  assert.equal(brokenImage.code, 200)
  assert.equal(brokenImage.data.textStatus, 'failed')
  assert.match(brokenImage.data.warnings.join(' '), /图片|解析/)
})

test('device binding accepts platform string identifiers as well as positive numeric ids', async (t) => {
  const { service } = await makeService(t)
  const pdf = await service.createUploadedDocument(uploadInput('温湿度变送器TH800中性.pdf', fixtureBuffer('manual.pdf'), {
    category: '设备说明书',
    deviceId: 'sHzTJZ9knE',
    deviceName: '温湿度变送器TH800中性',
  }))
  assert.equal(pdf.code, 200)
  assert.equal(pdf.data.name, '温湿度变送器TH800中性.pdf')
  assert.equal(pdf.data.status, 'ready')
  assert.equal(pdf.data.textStatus, 'extracted')
  assert.equal(pdf.data.hasText, true)
  assert.equal(pdf.data.pageCount, 2)
  assert.deepEqual(pdf.data.device, { id: 'sHzTJZ9knE', name: '温湿度变送器TH800中性' })
  assert.equal((await service.listDocuments({ deviceId: 'sHzTJZ9knE' })).data.total, 1)
  assert.equal((await service.listDocuments({ deviceId: '7' })).data.total, 0)

  const numeric = await service.createUploadedDocument(uploadInput('numeric.txt', '数字设备内容', {
    deviceId: '7',
    deviceName: '数字设备',
  }))
  assert.equal(numeric.code, 200)
  assert.deepEqual(numeric.data.device, { id: 7, name: '数字设备' })
  assert.equal((await service.listDocuments({ deviceId: '7' })).data.total, 1)
  assert.equal((await service.listDocuments({ deviceId: 7 })).data.total, 1)

  let updated = await service.updateDocument(pdf.data.id, { device: { id: 'sHzTJZ9knE', name: '改名设备' } })
  assert.equal(updated.code, 200)
  assert.deepEqual(updated.data.device, { id: 'sHzTJZ9knE', name: '改名设备' })
  updated = await service.updateDocument(pdf.data.id, { device: null })
  assert.equal(updated.code, 200)
  assert.equal(updated.data.device, null)
  updated = await service.updateDocument(pdf.data.id, { deviceId: ' sHzTJZ9knE ', deviceName: '温湿度变送器TH800中性' })
  assert.equal(updated.code, 200)
  assert.deepEqual(updated.data.device, { id: 'sHzTJZ9knE', name: '温湿度变送器TH800中性' })

  for (const bad of [0, -1, '0', '-3', 'x'.repeat(129), 'bad\u0000id']) {
    const result = await service.updateDocument(pdf.data.id, { deviceId: bad })
    assert.equal(result.code, 400, `expected 400 for invalid deviceId ${JSON.stringify(bad)}`)
  }

  const { request } = await withBridge(t, service)
  let reply = await request(`/documents?deviceId=${encodeURIComponent('sHzTJZ9knE')}`)
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.total, 1)
  assert.equal(reply.body.data.items[0].device.id, 'sHzTJZ9knE')
  reply = await request('/documents', {
    method: 'POST',
    json: uploadInput('route-upload.txt', '路由上传内容', { deviceId: 'sHzTJZ9knE', deviceName: '温湿度变送器TH800中性' }),
  })
  assert.equal(reply.body.code, 200)
  assert.deepEqual(reply.body.data.device, { id: 'sHzTJZ9knE', name: '温湿度变送器TH800中性' })
})

test('knowledge entries support manual CRUD, extraction replacement and source view', async (t) => {
  const { service } = await makeService(t)
  const docResult = await service.createUploadedDocument(uploadInput('guide.md', '# 日常保养\n\n每周检查压力表。\n\n# 故障排查\n\n先关闭进水阀，再检查滤网。\n', {
    category: '设备维护',
    tags: ['保养'],
  }))
  const docId = docResult.data.id

  const manual = await service.createKnowledge({
    title: '压力表读数',
    content: '正常读数应稳定在 0.4 到 0.6 MPa。',
    category: '设备维护',
    tags: ['压力表'],
    sourceDocumentId: docId,
  })
  assert.equal(manual.code, 200)
  assert.match(manual.data.id, /^kn_/)
  assert.equal(manual.data.origin, 'manual')
  assert.equal(manual.data.sourceDocumentName, 'guide.md')

  const extracted = await service.extractDocumentKnowledge(docId, {})
  assert.equal(extracted.code, 200)
  assert.equal(extracted.data.count, 2)
  assert.equal(extracted.data.items.every(item => item.origin === 'extracted'), true)

  const again = await service.extractDocumentKnowledge(docId, {})
  assert.equal(again.code, 200)
  const list = await service.listKnowledge({ query: '滤网' })
  assert.equal(list.code, 200)
  assert.equal(list.data.total, 1)
  assert.match(list.data.items[0].snippet, /滤网/)
  assert.equal(list.data.items[0].sourceDocumentName, 'guide.md')
  const all = await service.listKnowledge({})
  assert.equal(all.data.total, 3, 're-extraction replaces earlier extracted entries and keeps manual entries')

  const detail = await service.getKnowledge(manual.data.id)
  assert.equal(detail.code, 200)
  assert.equal(detail.data.sourceDocumentAvailable, true)
  assert.equal(detail.data.content, manual.data.content)

  const updated = await service.updateKnowledge(manual.data.id, { title: '压力表范围', tags: ['压力表', '读数'] })
  assert.equal(updated.code, 200)
  assert.equal(updated.data.title, '压力表范围')
  assert.deepEqual(updated.data.tags, ['压力表', '读数'])
  assert.equal((await service.updateKnowledge(manual.data.id, { title: '' })).code, 400)

  assert.equal((await service.createKnowledge({ title: 'x', content: 'y', sourceDocumentId: 'doc_unknown' })).code, 404)

  assert.equal((await service.deleteDocument(docId)).code, 200)
  const afterDelete = await service.listKnowledge({})
  assert.equal(afterDelete.data.total >= 3, true, 'knowledge entries survive source document deletion')
  const survived = await service.getKnowledge(manual.data.id)
  assert.equal(survived.data.sourceDocumentAvailable, false)

  assert.equal((await service.deleteKnowledge(manual.data.id)).code, 200)
  assert.equal((await service.getKnowledge(manual.data.id)).code, 404)
  assert.equal((await service.deleteKnowledge('kn_missing')).code, 404)
})

test('HTTP bridge exposes document and knowledge routes without leaking filesystem paths', async (t) => {
  const { service, dataDir } = await makeService(t)
  const { request } = await withBridge(t, service)

  let reply = await request('/state')
  assert.equal(reply.status, 200)
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.documents, 0)

  reply = await request('/documents', {
    method: 'POST',
    json: {
      name: 'manual.txt',
      contentBase64: Buffer.from('阀门检查步骤').toString('base64'),
      category: '手册',
      tags: '阀门, 检查',
      classification: 'internal',
      deviceId: 7,
      deviceName: '演示水泵',
    },
  })
  assert.equal(reply.status, 200)
  assert.equal(reply.body.code, 200)
  const docId = reply.body.data.id
  assert.equal(JSON.stringify(reply.body).includes(dataDir), false)

  reply = await request(`/documents?query=${encodeURIComponent('阀门')}`)
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.total, 1)

  reply = await request(`/documents/${docId}`)
  assert.equal(reply.body.data.extractedText, '阀门检查步骤')

  reply = await request(`/documents/${docId}`, { method: 'PATCH', json: { category: '新分类' } })
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.category, '新分类')

  const download = await request(`/documents/${docId}/download`)
  assert.equal(download.status, 200)
  assert.equal(download.buffer.toString('utf8'), '阀门检查步骤')
  assert.match(download.headers.get('content-disposition') ?? '', /attachment/)
  assert.equal(download.headers.get('content-type'), 'text/plain; charset=utf-8')
  assert.equal(JSON.stringify(download.headers.get('content-disposition')).includes(dataDir), false)

  reply = await request(`/documents/${docId}/download-missing`)
  assert.equal(reply.status, 404)

  reply = await request('/knowledge', { method: 'POST', json: { title: '阀门', content: '检查阀门', category: '手册', tags: ['阀门'] } })
  assert.equal(reply.body.code, 200)
  const knowledgeId = reply.body.data.id
  reply = await request(`/knowledge/${knowledgeId}`)
  assert.equal(reply.body.data.title, '阀门')
  reply = await request(`/knowledge/${knowledgeId}`, { method: 'PATCH', json: { title: '阀门检查' } })
  assert.equal(reply.body.data.title, '阀门检查')

  reply = await request('/documents', { method: 'POST', rawBody: 'not-json', headers: { 'Content-Type': 'text/plain' } })
  assert.equal(reply.status, 415)
  assert.equal(reply.body.code, 415)

  reply = await request('/documents', { method: 'POST', rawBody: '{bad json', headers: { 'Content-Type': 'application/json' } })
  assert.equal(reply.status, 400)

  reply = await request('/documents', { method: 'POST', json: {}, headers: { 'Sec-Fetch-Site': 'cross-site' } })
  assert.equal(reply.status, 403)

  reply = await request('/documents', { method: 'PUT' })
  assert.equal(reply.status, 405)

  reply = await request('/unknown')
  assert.equal(reply.status, 404)

  reply = await request(`/documents/${docId}`, { method: 'DELETE' })
  assert.equal(reply.body.code, 200)
  reply = await request(`/documents/${docId}`)
  assert.equal(reply.body.code, 404)
  reply = await request(`/documents/${docId}/download`)
  assert.equal(reply.status, 404)
  assert.equal(reply.body.code, 404)

  reply = await request('/documents', { method: 'POST', json: uploadInput('parsed.pdf', fixtureBuffer('manual.pdf')) })
  assert.equal(reply.body.code, 200)
  const parsedId = reply.body.data.id
  assert.equal(reply.body.data.textStatus, 'extracted')
  assert.equal(reply.body.data.pageCount, 2)
  reply = await request(`/documents/${parsedId}`)
  assert.deepEqual(reply.body.data.segments.map(segment => segment.id), ['page-1', 'page-2'])
  reply = await request(`/documents/${parsedId}?segment=page-2`)
  assert.equal(reply.body.code, 200)
  assert.match(reply.body.data.extractedText, /Troubleshooting/)
  assert.doesNotMatch(reply.body.data.extractedText, /Check the seal ring/)
  assert.equal(reply.body.data.selectedSegment.id, 'page-2')
  reply = await request(`/documents/${parsedId}?segment=page-99`)
  assert.equal(reply.body.code, 404)
  reply = await request(`/documents/${parsedId}/reparse`, { method: 'POST' })
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.textStatus, 'extracted')
  assert.equal(reply.body.data.parseCached, false)
  assert.equal(JSON.stringify(reply.body).includes(dataDir), false)
})

test('platform unavailable leaves local documents and knowledge usable', async (t) => {
  const { service } = await makeService(t, { getPlatform: () => undefined })
  const { request } = await withBridge(t, service)

  let reply = await request('/platform/status')
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.available, false)
  assert.equal(reply.body.data.authenticated, false)
  assert.match(reply.body.data.message, /维保平台插件未加载/)

  reply = await request('/platform/devices')
  assert.equal(reply.body.code, 503)
  reply = await request('/import-platform-file', { method: 'POST', json: { fileId: 42 } })
  assert.equal(reply.body.code, 503)
  assert.equal(JSON.stringify(reply.body).includes(SECRET_TOKEN), false)

  reply = await request('/documents', { method: 'POST', json: uploadInput('local.md', '# 本地\n\n内容') })
  assert.equal(reply.body.code, 200)
  reply = await request('/documents', { method: 'POST', json: uploadInput('local.pdf', fixtureBuffer('manual.pdf')) })
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.textStatus, 'extracted')
  reply = await request('/documents', { method: 'POST', json: uploadInput('local.xlsx', fixtureBuffer('manual.xlsx')) })
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.textStatus, 'extracted')
  reply = await request('/knowledge', { method: 'POST', json: { title: '本地知识', content: '离线可用' } })
  assert.equal(reply.body.code, 200)
  const docsWithoutPlatform = await request('/documents')
  assert.equal(docsWithoutPlatform.body.data.total, 3)
  const offlinePdf = docsWithoutPlatform.body.data.items.find(doc => doc.name === 'local.pdf')
  assert.equal(offlinePdf.textStatus, 'extracted')
  assert.equal(offlinePdf.pageCount, 2)
  assert.equal((await request('/knowledge')).body.data.total, 1)
})

test('platform device query and manual import use the shared service with unified errors', async (t) => {
  const platform = fakePlatform()
  const { service, dataDir } = await makeService(t, { getPlatform: () => platform })
  const { request } = await withBridge(t, service)

  let reply = await request('/platform/status')
  assert.equal(reply.body.data.available, true)
  assert.equal(reply.body.data.authenticated, true)
  assert.equal(reply.body.data.account.accountMasked, '138****1234')
  assert.equal(JSON.stringify(reply.body).includes(SECRET_TOKEN), false)
  assert.equal(JSON.stringify(reply.body).includes(SECRET_PASSWORD), false)

  reply = await request('/platform/devices?pageNo=1&pageSize=10&deviceName=%E6%B3%B5')
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.records.length, 1)
  assert.deepEqual(reply.body.data.records[0], {
    id: 7,
    name: '演示水泵',
    deviceName: 'pump-01',
    deviceStatus: 1,
    projectName: '演示项目',
  })
  assert.equal(JSON.stringify(reply.body).includes(SECRET_TOKEN), false)
  assert.equal(platform.state.deviceCalls[0].deviceName, '泵')

  reply = await request('/import-platform-file', {
    method: 'POST',
    json: { fileId: 42, category: '设备说明书', tags: ['说明书'], deviceId: 7, deviceName: '演示水泵' },
  })
  assert.equal(reply.body.code, 200)
  assert.equal(platform.state.downloadCalls[0], 42)
  const imported = reply.body.data
  assert.equal(imported.source, 'platform')
  assert.equal(imported.platformFileId, '42')
  assert.equal(imported.name, 'manual.pdf')
  assert.equal(imported.status, 'ready')
  assert.equal(imported.textStatus, 'extracted')
  assert.equal(imported.hasText, true)
  assert.equal(imported.pageCount, 2)
  assert.deepEqual(imported.device, { id: 7, name: '演示水泵' })
  const serialized = JSON.stringify(reply.body)
  assert.equal(serialized.includes(dataDir), false)
  assert.equal(serialized.includes(SECRET_TOKEN), false)
  assert.equal(serialized.includes('bytes'), false)
  const importedDetail = await request(`/documents/${imported.id}`)
  assert.match(importedDetail.body.data.extractedText, /Pump maintenance manual/)
  const stored = await request(`/documents/${imported.id}/download`)
  assert.deepEqual(stored.buffer, fixtureBuffer('manual.pdf'))

  const markdownPlatform = fakePlatform({
    downloadResult: {
      code: 200,
      msg: 'success',
      data: {
        id: '43',
        filename: 'guide.md',
        contentType: 'text/markdown',
        size: 20,
        bytes: Buffer.from('# 标题\n\n平台下载正文'),
      },
    },
  })
  const second = await makeService(t, { getPlatform: () => markdownPlatform })
  const secondBridge = await withBridge(t, second.service)
  reply = await secondBridge.request('/import-platform-file', { method: 'POST', json: { fileId: '43' } })
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.textStatus, 'extracted')
  assert.equal(reply.body.data.category, '设备说明书')
  reply = await secondBridge.request(`/documents/${reply.body.data.id}`)
  assert.match(reply.body.data.extractedText, /平台下载正文/)

  const pending = await request('/import-platform-file', { method: 'POST', json: { fileId: 'abc' } })
  assert.equal(pending.body.code, 400)
  assert.equal(platform.state.downloadCalls.length, 1, 'invalid file id never calls the platform')

  for (const [code, msg] of [[20202, '认证失效'], [22002, '登录过频'], [401, '未登录'], [502, '无法连接维保平台：网络错误 ECONNREFUSED'], [400, '文件不存在']]) {
    platform.state.downloadResult = { code, msg }
    reply = await request('/import-platform-file', { method: 'POST', json: { fileId: 50 } })
    assert.equal(reply.body.code, code)
    assert.equal(typeof reply.body.msg, 'string')
    assert.equal(reply.body.msg.length > 0, true)
    if (code === 20202) assert.match(reply.body.msg, /重新登录/)
    if (code === 22002) assert.match(reply.body.msg, /频繁/)
    assert.equal(JSON.stringify(reply.body).includes(SECRET_TOKEN), false)
  }
  platform.state.downloadResult = null

  platform.state.authenticated = false
  platform.state.status = 'anonymous'
  reply = await request('/import-platform-file', { method: 'POST', json: { fileId: 42 } })
  assert.equal(reply.body.code, 401)
  const callsBefore = platform.state.downloadCalls.length
  platform.state.downloadResult = { code: 20202, msg: 'x' }
  platform.state.authenticated = false
  platform.state.status = 'expired'
  reply = await request('/import-platform-file', { method: 'POST', json: { fileId: 42 } })
  assert.equal(reply.body.code, 20202)
  assert.equal(platform.state.downloadCalls.length, callsBefore, 'unauthenticated imports do not call downloadFile')
})

test('docs tools return structured sanitized results and respect platform auth', async (t) => {
  const platform = fakePlatform()
  const { service, dataDir } = await makeService(t, { getPlatform: () => platform })
  await service.createUploadedDocument(uploadInput('pump.md', '# 水泵维护\n\n检查密封圈与压力表。', {
    category: '设备手册',
    tags: ['水泵'],
    deviceId: 7,
    deviceName: '演示水泵',
  }))
  await service.createKnowledge({ title: '密封圈检查', content: '每季度检查密封圈磨损。', category: '设备手册', tags: ['密封圈'] })

  const tools = createToolDefinitions(service)
  const byName = new Map(tools.map(tool => [tool.name, tool]))
  for (const name of ['docsList', 'docsSearch', 'docsGetKnowledge', 'docsGetDocument', 'docsImportPlatformFile']) {
    assert.equal(byName.has(name), true)
  }
  assert.deepEqual(tools.find(tool => tool.name === 'docsImportPlatformFile').presentCall().kind, 'execute')
  assert.equal(tools.find(tool => tool.name === 'docsList').isConcurrencySafe(), true)

  let result = await byName.get('docsList').execute({ tag: '水泵' })
  assert.equal(result.code, 200)
  assert.equal(result.data.items.length, 1)
  assert.equal(result.data.items[0].name, 'pump.md')
  assert.equal(JSON.stringify(result).includes(dataDir), false)
  assert.equal(JSON.stringify(result).includes('blobRef'), false)

  result = await byName.get('docsSearch').execute({ query: '压力表', scope: 'documents' })
  assert.equal(result.code, 200)
  assert.equal(result.data.documents.length, 1)
  assert.match(result.data.documents[0].snippet, /压力表/)
  assert.equal(result.data.knowledge.length, 0)

  result = await byName.get('docsSearch').execute({ query: '密封圈' })
  assert.equal(result.code, 200)
  assert.equal(result.data.documents.length >= 1, true)
  assert.equal(result.data.knowledge.length >= 1, true)

  result = await byName.get('docsGetKnowledge').execute({ query: '密封圈' })
  assert.equal(result.code, 200)
  const entryId = result.data.items[0].id
  result = await byName.get('docsGetKnowledge').execute({ id: entryId })
  assert.equal(result.code, 200)
  assert.equal(result.data.title, '密封圈检查')
  assert.equal(result.data.content, '每季度检查密封圈磨损。')
  assert.equal(JSON.stringify(result).includes(dataDir), false)

  const docId = (await service.listDocuments({})).data.items[0].id
  result = await byName.get('docsGetDocument').execute({ id: docId, maxChars: 100 })
  assert.equal(result.code, 200)
  assert.equal(result.data.id, docId)
  assert.equal(JSON.stringify(result).includes(dataDir), false)
  assert.equal(JSON.stringify(result).includes('blobRef'), false)

  result = await byName.get('docsImportPlatformFile').execute({
    fileId: 42,
    deviceId: 'sHzTJZ9knE',
    deviceName: '演示水泵字符串ID',
  })
  assert.equal(result.code, 200)
  assert.equal(result.data.source, 'platform')
  assert.deepEqual(result.data.device, { id: 'sHzTJZ9knE', name: '演示水泵字符串ID' })
  assert.equal(JSON.stringify(result).includes(SECRET_TOKEN), false)
  assert.equal(JSON.stringify(result).includes(dataDir), false)
  assert.equal(JSON.stringify(result).includes('bytes'), false)

  result = await byName.get('docsList').execute({ deviceId: 'sHzTJZ9knE' })
  assert.equal(result.code, 200)
  assert.equal(result.data.items.length, 1)
  assert.equal(result.data.items[0].platformFileId, '42')

  platform.state.authenticated = false
  platform.state.status = 'anonymous'
  result = await byName.get('docsImportPlatformFile').execute({ fileId: 42 })
  assert.equal(result.code, 401)
  assert.equal(JSON.stringify(result).includes(SECRET_TOKEN), false)
})

test('docs bundle consumes the real maintenancePlatform shared Host service contract', async (t) => {
  const credentials = new MemoryCredentials()
  const fetchCalls = []
  const fetchImpl = async (url, init) => {
    fetchCalls.push({ url: String(url), init })
    if (String(url).endsWith('/sys/sysAccount/login')) {
      return new Response(JSON.stringify({
        code: 200,
        msg: 'success',
        data: { token: SECRET_TOKEN, userName: '维保用户', companyName: '维保公司', roleName: '工程师' },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    if (String(url).includes('/fileInfo/download')) {
      return new Response(fixtureBuffer('manual.pdf'), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="pump-manual.pdf"',
        },
      })
    }
    if (String(url).includes('/dev/deviceInfo/findPage')) {
      return new Response(JSON.stringify({
        code: 200,
        msg: 'success',
        data: { records: [{ id: 7, deviceShowName: '演示水泵', deviceName: 'pump-01', deviceStatus: 1 }], total: 1, pages: 1, current: 1, size: 10 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return new Response(JSON.stringify({ code: 404, msg: 'not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
  }
  const maintenanceCtx = { credentials, emit() {} }
  const maintenance = new MaintenanceService(maintenanceCtx, { credentials, fetchImpl, auditPath: false })
  await maintenance.init()
  const login = await maintenance.login('13800001234', SECRET_PASSWORD)
  assert.equal(login.code, 200)
  const shared = createMaintenancePlatformService(maintenance)
  const changes = []
  const unsubscribe = shared.onAuthChange(state => changes.push(state))
  assert.equal(shared.isAuthenticated(), true)
  assert.match(JSON.stringify(shared.getAccount()), /138\*\*\*\*1234/)
  assert.equal(JSON.stringify(shared.getAccount()).includes(SECRET_PASSWORD), false)
  assert.equal(JSON.stringify(shared.getAccount()).includes(SECRET_TOKEN), false)

  const { service, dataDir } = await makeService(t, { getPlatform: () => shared })
  const { request } = await withBridge(t, service)

  let reply = await request('/platform/devices?pageNo=1&pageSize=10')
  assert.equal(reply.body.code, 200)
  assert.equal(reply.body.data.records[0].name, '演示水泵')

  reply = await request('/import-platform-file', {
    method: 'POST',
    json: { fileId: 42, deviceId: 7, deviceName: '演示水泵' },
  })
  assert.equal(reply.body.code, 200)
  const doc = reply.body.data
  assert.equal(doc.name, 'pump-manual.pdf')
  assert.equal(doc.source, 'platform')
  assert.equal(doc.platformFileId, '42')
  assert.equal(doc.textStatus, 'extracted')
  assert.equal(doc.hasText, true)
  assert.equal(doc.pageCount, 2)
  assert.deepEqual(doc.device, { id: 7, name: '演示水泵' })
  assert.equal(JSON.stringify(reply.body).includes(SECRET_TOKEN), false)
  assert.equal(JSON.stringify(reply.body).includes(SECRET_PASSWORD), false)
  assert.equal(JSON.stringify(reply.body).includes(dataDir), false)
  const downloadCall = fetchCalls.find(call => call.url.includes('/fileInfo/download'))
  assert.match(downloadCall.url, /\/chsFileupload\/fileInfo\/download\?id=42$/)
  assert.equal(downloadCall.init.headers.Authorization, `Bearer ${SECRET_TOKEN}`)

  const stored = await request(`/documents/${doc.id}/download`)
  assert.deepEqual(stored.buffer, fixtureBuffer('manual.pdf'))
  const docDetail = await request(`/documents/${doc.id}`)
  assert.match(docDetail.body.data.extractedText, /Check the seal ring before power off/)
  const extractedKnowledge = await request(`/documents/${doc.id}/extract-knowledge`, { method: 'POST', json: {} })
  assert.equal(extractedKnowledge.body.code, 200)
  assert.deepEqual(extractedKnowledge.body.data.items.map(item => item.pageNumber), [1, 2])
  assert.equal(JSON.stringify(extractedKnowledge.body).includes(SECRET_TOKEN), false)
  assert.equal(JSON.stringify(extractedKnowledge.body).includes(dataDir), false)

  await maintenance.logout()
  assert.equal(changes.length, 1)
  assert.equal('token' in changes[0], false)
  reply = await request('/platform/status')
  assert.equal(reply.body.data.available, true)
  assert.equal(reply.body.data.authenticated, false)
  reply = await request('/import-platform-file', { method: 'POST', json: { fileId: 42 } })
  assert.equal(reply.body.code, 401)
  unsubscribe()
})

test('bundle apply registers tools and route and degrades without maintenancePlatform', async (t) => {
  const home = await makeTempDir(t)
  const previous = process.env.DSH_HOME
  process.env.DSH_HOME = home
  t.after(() => {
    if (previous === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previous
  })
  const registeredTools = []
  const registeredRoutes = []
  const fakeCtx = {
    tools: { register(tool) { registeredTools.push(tool); return () => {} } },
    webServer: { register(route) { registeredRoutes.push(route); return () => {} } },
    get(name) {
      assert.equal(name, 'maintenancePlatform')
      return undefined
    },
    effect(fn) { return fn() },
  }
  const bundle = await import('../index.js')
  assert.deepEqual(bundle.inject, ['tools', 'webServer'])
  assert.equal(typeof bundle.apply, 'function')
  await bundle.apply(fakeCtx)
  assert.equal(registeredTools.length, 5)
  assert.deepEqual(registeredTools.map(tool => tool.name).sort(), [
    'docsGetDocument', 'docsGetKnowledge', 'docsImportPlatformFile', 'docsList', 'docsSearch',
  ])
  assert.equal(registeredRoutes.length, 1)
  assert.equal(registeredRoutes[0].path, API_PREFIX)
  assert.equal(registeredRoutes[0].auth, 'required')
  assert.equal(registeredRoutes[0].kind, 'prefix')
  assert.equal(existsSync(join(home, 'storages', 'ops-docs-platform', 'files')), true)
  assert.equal(existsSync(join(home, 'storages', 'ops-docs-platform', 'texts')), true)
})

test('credentials store key expected by the maintenance service remains unchanged', () => {
  assert.equal(CREDENTIAL_KEY, 'dsh-ping-bundle/maintenance-session')
})

test('segment knowledge extraction splits by page/worksheet, caps entries, and keeps locations', () => {
  const byPage = extractKnowledgeFromSegments({
    text: '',
    pages: [
      { page: 2, text: '# 第二页标题\n\n内容 A' },
      { page: 5, text: '第一行说明\n\n第二段说明' },
    ],
    fallbackTitle: 'manual.pdf',
  })
  assert.deepEqual(byPage.entries.map(entry => [entry.title, entry.pageNumber, entry.sheetName]), [
    ['第二页标题', 2, null],
    ['第一行说明', 5, null],
  ])
  assert.equal(byPage.truncated, false)

  const bySheet = extractKnowledgeFromSegments({
    text: '',
    sheets: [{ name: '参数', text: '压力\n0.6 MPa' }],
    fallbackTitle: 'book.xlsx',
  })
  assert.deepEqual(bySheet.entries.map(entry => [entry.title, entry.pageNumber, entry.sheetName]), [
    ['压力', null, '参数'],
  ])

  const many = extractKnowledgeFromSegments({
    text: '',
    pages: [{
      page: 1,
      text: Array.from({ length: 60 }, (_, index) => `## 标题${index}\n\n内容${index}`).join('\n\n'),
    }],
    fallbackTitle: 'many.pdf',
  })
  assert.equal(many.entries.length, 50)
  assert.equal(many.truncated, true)
  assert.equal(many.entries.every(entry => entry.pageNumber === 1), true)
})

test('knowledge extraction keeps page/worksheet locations and replaces earlier extracted entries', async (t) => {
  const { service, dataDir } = await makeService(t)
  const pdf = await service.createUploadedDocument(uploadInput('manual.pdf', fixtureBuffer('manual.pdf')))
  const xlsx = await service.createUploadedDocument(uploadInput('manual.xlsx', fixtureBuffer('manual.xlsx')))
  const manual = await service.createKnowledge({
    title: '手动条目',
    content: '手动内容',
    category: '设备维护',
    tags: ['手动'],
    sourceDocumentId: pdf.data.id,
  })
  assert.equal(manual.code, 200)
  assert.equal(manual.data.pageNumber, null)
  assert.equal(manual.data.sheetName, null)

  let extracted = await service.extractDocumentKnowledge(pdf.data.id, { category: '设备维护', tags: ['水泵'] })
  assert.equal(extracted.code, 200)
  assert.equal(extracted.data.count, 2)
  assert.deepEqual(extracted.data.items.map(item => [item.pageNumber, item.sheetName]), [[1, null], [2, null]])
  assert.equal(extracted.data.items.every(item => item.sourceDocumentId === pdf.data.id
    && item.sourceDocumentName === 'manual.pdf' && item.origin === 'extracted'), true)
  assert.deepEqual(extracted.data.items.map(item => item.title), ['Pump maintenance manual', 'Troubleshooting'])
  assert.match(extracted.data.items[1].contentPreview, /Replace the filter/)

  extracted = await service.extractDocumentKnowledge(pdf.data.id, {})
  assert.equal(extracted.code, 200)
  const all = await service.listKnowledge({ sourceDocumentId: pdf.data.id })
  assert.equal(all.data.total, 3)
  assert.equal(all.data.items.filter(item => item.origin === 'extracted').length, 2)
  assert.equal(all.data.items.some(item => item.id === manual.data.id), true)
  const detail = await service.getKnowledge(extracted.data.items[1].id)
  assert.equal(detail.data.pageNumber, 2)
  assert.equal(detail.data.sheetName, null)

  const xlsxResult = await service.extractDocumentKnowledge(xlsx.data.id, { category: '设备表格' })
  assert.equal(xlsxResult.code, 200)
  assert.deepEqual(xlsxResult.data.items.map(item => [item.pageNumber, item.sheetName]), [
    [null, '设备参数'],
    [null, '维护步骤'],
  ])
  assert.match(xlsxResult.data.items[0].contentPreview, /0\.6 MPa/)
  const search = await service.listKnowledge({ query: '断电', category: '设备表格' })
  assert.equal(search.data.total, 1)
  assert.equal(search.data.items[0].sheetName, '维护步骤')

  const tools = createToolDefinitions(service)
  const getDoc = tools.find(tool => tool.name === 'docsGetDocument')
  const segmentResult = await getDoc.execute({ id: pdf.data.id, segment: 'page-2' })
  assert.equal(segmentResult.code, 200)
  assert.match(segmentResult.data.extractedText, /Troubleshooting/)
  assert.doesNotMatch(segmentResult.data.extractedText, /Pump maintenance manual/)
  assert.deepEqual(segmentResult.data.segments.map(segment => segment.id), ['page-1', 'page-2'])
  const getKnowledge = tools.find(tool => tool.name === 'docsGetKnowledge')
  const knowledgeList = await getKnowledge.execute({ sourceDocumentId: xlsx.data.id })
  assert.equal(knowledgeList.code, 200)
  assert.equal(knowledgeList.data.items[0].sheetName, '设备参数')
  assert.equal(knowledgeList.data.items[0].pageNumber, null)
  assert.equal(JSON.stringify(segmentResult).includes(dataDir), false)
  assert.equal(JSON.stringify(knowledgeList).includes(dataDir), false)
})

test('duplicate files reuse the hash parse cache and reparse bypasses it', async (t) => {
  const dataDir = await makeTempDir(t)
  const baseParser = new DocumentParser({ dataDir })
  const counts = { detect: 0, parse: 0 }
  const countingParser = {
    detectFormat(fileName, buffer) {
      counts.detect += 1
      return baseParser.detectFormat(fileName, buffer)
    },
    async parse(buffer, format) {
      counts.parse += 1
      return baseParser.parse(buffer, format)
    },
  }
  const service = new DocsService({}, { dataDir, parser: countingParser })
  await service.init()
  const first = await service.createUploadedDocument(uploadInput('manual.pdf', fixtureBuffer('manual.pdf')))
  assert.equal(first.code, 200)
  assert.equal(first.data.parseCached, false)
  assert.match(first.data.contentHash, /^[0-9a-f]{64}$/)
  assert.equal(counts.parse, 1)

  const second = await service.createUploadedDocument(uploadInput('copy.pdf', fixtureBuffer('manual.pdf')))
  assert.equal(second.code, 200)
  assert.equal(second.data.parseCached, true)
  assert.equal(second.data.contentHash, first.data.contentHash)
  assert.equal(second.data.textStatus, 'extracted')
  assert.equal(second.data.pageCount, 2)
  assert.equal(counts.parse, 1)
  assert.equal(existsSync(join(dataDir, 'cache', 'parse', `${first.data.contentHash}.json`)), true)
  const cachedDetail = await service.getDocument(second.data.id)
  assert.match(cachedDetail.data.extractedText, /Pump maintenance manual/)
  assert.equal(JSON.stringify(cachedDetail).includes(dataDir), false)

  const reparsed = await service.reparseDocument(second.data.id)
  assert.equal(reparsed.code, 200)
  assert.equal(reparsed.data.parseCached, false)
  assert.equal(reparsed.data.textStatus, 'extracted')
  assert.equal(counts.parse, 2)
  const third = await service.createUploadedDocument(uploadInput('third.pdf', fixtureBuffer('manual.pdf')))
  assert.equal(third.data.parseCached, true)
  assert.equal(counts.parse, 2)
  assert.equal(JSON.stringify(third).includes(dataDir), false)
})

test('OCR pending state is reported and reparse recovers after enabling local OCR', async (t) => {
  const dataDir = await makeTempDir(t)
  const parser = new DocumentParser({ dataDir, ocr: false })
  const service = new DocsService({}, { dataDir, parser })
  await service.init()
  const pendingImage = await service.createUploadedDocument(uploadInput('scan.png', fixtureBuffer('scan.png')))
  assert.equal(pendingImage.code, 200)
  assert.equal(pendingImage.data.status, 'text-pending')
  assert.equal(pendingImage.data.textStatus, 'pending-ocr')
  assert.equal(pendingImage.data.hasText, false)
  assert.match(pendingImage.data.warnings.join(' '), /OCR/)
  assert.equal((await service.extractDocumentKnowledge(pendingImage.data.id, {})).code, 409)

  const pendingPdf = await service.createUploadedDocument(uploadInput('scanned.pdf', fixtureBuffer('scanned.pdf')))
  assert.equal(pendingPdf.code, 200)
  assert.equal(pendingPdf.data.status, 'text-pending')
  assert.equal(pendingPdf.data.textStatus, 'pending-ocr')
  assert.match(pendingPdf.data.warnings.join(' '), /OCR/)

  parser.ocrEnabled = true
  const reparsedImage = await service.reparseDocument(pendingImage.data.id)
  assert.equal(reparsedImage.code, 200)
  assert.equal(reparsedImage.data.status, 'ready')
  assert.equal(reparsedImage.data.textStatus, 'extracted')
  assert.equal(reparsedImage.data.hasText, true)
  const imageDetail = await service.getDocument(pendingImage.data.id)
  assert.match(imageDetail.data.extractedText, /PUMP MAINTENANCE 123/)
  assert.equal(imageDetail.data.segments[0].ocr, true)
  const imageKnowledge = await service.extractDocumentKnowledge(pendingImage.data.id, {})
  assert.equal(imageKnowledge.code, 200)
  assert.equal(imageKnowledge.data.items[0].pageNumber, 1)

  const reparsedPdf = await service.reparseDocument(pendingPdf.data.id)
  assert.equal(reparsedPdf.code, 200)
  assert.equal(reparsedPdf.data.textStatus, 'extracted')
  const pdfDetail = await service.getDocument(pendingPdf.data.id)
  assert.match(pdfDetail.data.extractedText, /PUMP MAINTENANCE 123/)
  assert.equal(pdfDetail.data.segments[0].ocr, true)
  assert.match(pdfDetail.data.warnings.join(' '), /OCR/)
  assert.equal(JSON.stringify(reparsedPdf).includes(dataDir), false)
})

test('local OCR parsing works while the maintenance platform is signed out', async (t) => {
  const platform = fakePlatform({ authenticated: false, status: 'anonymous' })
  const { service, dataDir } = await makeService(t, { getPlatform: () => platform })
  const blockedImport = await service.importPlatformFile({ fileId: 42 })
  assert.equal(blockedImport.code, 401)
  assert.equal(platform.state.downloadCalls.length, 0)

  const scan = await service.createUploadedDocument(uploadInput('scan.png', fixtureBuffer('scan.png'), { category: '设备图片' }))
  assert.equal(scan.code, 200)
  assert.equal(scan.data.textStatus, 'extracted')
  assert.equal(scan.data.hasText, true)
  const detail = await service.getDocument(scan.data.id)
  assert.match(detail.data.extractedText, /PUMP MAINTENANCE 123/)
  const extracted = await service.extractDocumentKnowledge(scan.data.id, {})
  assert.equal(extracted.code, 200)
  assert.equal(extracted.data.items[0].pageNumber, 1)
  assert.equal(JSON.stringify(detail).includes(dataDir), false)
})

test('parser assets ship locally and package dependencies stay free of native compile packages', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.deepEqual(manifest.dependencies, {
    '@tesseract.js-data/chi_sim': '1.0.0',
    '@tesseract.js-data/eng': '1.0.0',
    mammoth: '1.13.1',
    'node-xlsx': '0.25.0',
    'pdfjs-dist': '6.3.289',
    'tesseract.js': '7.0.0',
  })
  assert.equal(manifest.files.includes('src'), true)
  assert.equal(Object.keys(manifest.dependencies).some(name => /node-gyp|canvas|sharp|node-pty/.test(name)), false)

  const requireFromPlugin = createRequire(join(root, 'package.json'))
  const requireFromTesseract = createRequire(requireFromPlugin.resolve('tesseract.js'))
  for (const specifier of [
    'pdfjs-dist/package.json',
    'pdfjs-dist/legacy/build/pdf.worker.mjs',
    'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
    'mammoth/package.json',
    'node-xlsx/package.json',
    'tesseract.js/src/worker-script/node/index.js',
    '@tesseract.js-data/eng',
    '@tesseract.js-data/chi_sim',
  ]) {
    assert.equal(existsSync(requireFromPlugin.resolve(specifier)), true, `missing package asset ${specifier}`)
  }
  assert.equal(existsSync(requireFromTesseract.resolve('tesseract.js-core/package.json')), true)
  const pdfRoot = dirname(requireFromPlugin.resolve('pdfjs-dist/package.json'))
  assert.equal(existsSync(join(pdfRoot, 'cmaps')), true)
  assert.equal(existsSync(join(pdfRoot, 'standard_fonts')), true)
  for (const language of ['eng', 'chi_sim']) {
    const dataRoot = dirname(requireFromPlugin.resolve(`@tesseract.js-data/${language}`))
    assert.equal(existsSync(join(dataRoot, '4.0.0_best_int', `${language}.traineddata.gz`)), true)
  }
  const parserSource = readFileSync(join(root, 'src', 'parser.js'), 'utf8')
  assert.doesNotMatch(parserSource, /https?:\/\//, 'parser must not fetch workers, core, or language data from a CDN')
})

test('bundle manifest, exports, client registration, imports, and source hygiene stay consistent', () => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.name, '@local/dsh-docs-bundle')
  assert.equal(manifest.version, '0.1.0')
  assert.equal(manifest.private, true)
  assert.equal(manifest.type, 'module')
  assert.equal(manifest.engines.dsh, '>=0.3.0-rc.2 <0.4.0-0')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')

  for (const target of [manifest.main, manifest.exports['.'], manifest.exports['./client'], manifest.exports['./icon']]) {
    assert.equal(existsSync(join(root, target)), true, `missing export target ${target}`)
  }
  for (const declared of manifest.files) {
    if (declared === 'locale/*.json') {
      assert.equal(existsSync(join(root, 'locale', 'zh.json')), true)
      assert.equal(existsSync(join(root, 'locale', 'en.json')), true)
    } else {
      assert.equal(existsSync(join(root, declared)), true, `missing packaged file ${declared}`)
    }
  }
  for (const required of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'src/service.js', 'src/store.js', 'src/routes.js', 'src/tools.js', 'src/extract.js', 'src/parser.js']) {
    assert.equal(existsSync(join(root, required)), true, `missing required file ${required}`)
  }

  const inject = manifest.dsh.client.inject
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.dsh.client.immediately, true)
  assert.equal(manifest.peerDependencies['@deepseek-ai/cordis'], 'workspace:~')
  assert.equal(manifest.devDependencies['@deepseek-ai/cordis'], 'workspace:~')
  for (const name of inject) {
    assert.equal(typeof manifest.devDependencies[name], 'string', `dsh.client.inject entry ${name} missing from devDependencies`)
  }
  const clientDevDeps = Object.keys(manifest.devDependencies).filter(name => name.startsWith('@deepseek-ai/dsh-client-'))
  assert.deepEqual([...clientDevDeps].sort(), [...inject].sort())

  const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: dsh-docs-bundle/)
  assert.match(patch, /name: '@local\/dsh-docs-bundle'/)
  assert.match(patch, /ctx\.get\('maintenancePlatform'\)/)

  const indexSource = readFileSync(join(root, 'index.js'), 'utf8')
  assert.match(indexSource, /export const inject = \['tools', 'webServer'\]/)
  assert.doesNotMatch(indexSource, /maintenancePlatform/)
  const serviceSource = readFileSync(join(root, 'src', 'service.js'), 'utf8')
  assert.match(serviceSource, /ctx\.get\('maintenancePlatform'\)/)

  const runtimeFiles = [
    'index.js', 'client.js', 'src/extract.js', 'src/parser.js', 'src/routes.js', 'src/service.js', 'src/store.js', 'src/tools.js',
    'package.json', 'cordis.patch.yml', 'locale/zh.json', 'locale/en.json', 'icon.svg',
  ]
  for (const relative of runtimeFiles) {
    const source = readFileSync(join(root, relative), 'utf8')
    assert.doesNotMatch(source, /D:[\\/]DG|C:[\\/]Users|AppData[\\/]Local|Temp[\\/]opencode/i, `${relative} contains a local absolute or temp path`)
    assert.doesNotMatch(source, /ctx\.credentials|maintenance-session|Bearer\s+[A-Za-z0-9]/i, `${relative} contains credential or token handling`)
  }

  const declaredPackages = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ])
  const packageNameOf = (specifier) => specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : specifier.split('/')[0]
  for (const script of ['index.js', 'src/extract.js', 'src/parser.js', 'src/routes.js', 'src/service.js', 'src/store.js', 'src/tools.js']) {
    const source = readFileSync(join(root, script), 'utf8')
    for (const match of source.matchAll(/(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)) {
      const specifier = match[1]
      const internal = specifier.startsWith('./') || specifier.startsWith('../') || specifier.startsWith('node:')
      assert.equal(
        internal || declaredPackages.has(packageNameOf(specifier)),
        true,
        `${script} imports undeclared external package ${specifier}`,
      )
    }
  }
  const clientSource = readFileSync(join(root, 'client.js'), 'utf8')
  assert.match(clientSource, /window\.__ModuleLoader__\.load\(\{\s*id: '@local\/dsh-docs-bundle'/)
  assert.match(clientSource, /name: 'sidebar\.panellist'/)
  assert.match(clientSource, /name: 'main'/)
  assert.match(clientSource, /docs\.action\.reparse/)
  assert.match(clientSource, /\/reparse/)
  assert.match(clientSource, /docs\.parse\.pendingOcr/)
  assert.match(clientSource, /docs\.segment\.page/)
  const requires = [...clientSource.matchAll(/require\('([^']+)'\)/g)].map(match => match[1])
  assert.deepEqual([...new Set(requires)], ['react'])
  assert.doesNotThrow(() => new Function(clientSource), 'client.js must remain a syntactically valid classic module factory script')
})
