/** Authenticated same-origin JSON bridge between the Client panel and the Host service. */

import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'

export const API_PREFIX = '/ops-docs-platform/api'

const MAX_BODY_BYTES = 256 * 1024
const MAX_UPLOAD_BODY_BYTES = 16 * 1024 * 1024

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded || res.destroyed) return
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  })
  res.end(body)
}

async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  const contentType = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
  if (contentType !== 'application/json') {
    throw new HttpError(415, '请求体必须使用 application/json')
  }
  const declaredLength = Number(req.headers['content-length'])
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new HttpError(413, '请求体过大')
  }
  const chunks = []
  let total = 0
  try {
    for await (const chunk of req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += bytes.length
      if (total > maxBytes) throw new HttpError(413, '请求体过大')
      chunks.push(bytes)
    }
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(400, '读取请求体失败')
  }
  if (total === 0) return {}
  let parsed
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch (_parseError) {
    throw new HttpError(400, '请求体不是有效的 JSON')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, '请求体必须为 JSON 对象')
  }
  return parsed
}

function queryText(search, key) {
  const raw = search.get(key)
  if (raw === null) return undefined
  const trimmed = raw.trim()
  return trimmed === '' ? undefined : trimmed
}

function queryInteger(search, key) {
  const raw = search.get(key)
  if (raw === null) return undefined
  const trimmed = raw.trim()
  if (trimmed === '') return undefined
  if (!/^\d+$/.test(trimmed)) throw new HttpError(400, `${key} 必须为非负整数`)
  const value = Number(trimmed)
  if (!Number.isSafeInteger(value)) throw new HttpError(400, `${key} 超出整数范围`)
  return value
}

function decodeSegments(route) {
  return route.split('/').filter(segment => segment !== '').map((segment) => {
    try {
      return decodeURIComponent(segment)
    } catch (_decodeError) {
      throw new HttpError(400, '无效的路径编码')
    }
  })
}

function withQueryInteger(args, search, key, field = key) {
  const value = queryInteger(search, key)
  if (value !== undefined) args[field] = value
}

function withQueryText(args, search, key, field = key) {
  const value = queryText(search, key)
  if (value !== undefined) args[field] = value
}

function dispositionFileName(name) {
  const fallback = String(name).replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_').trim() || 'document'
  const encoded = encodeURIComponent(String(name))
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`
}

async function sendStoredFile(res, filePath, name, contentType) {
  let info
  try {
    info = await stat(filePath)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      sendJson(res, 404, { code: 404, msg: '文档文件不存在' })
      return
    }
    throw error
  }
  if (!info.isFile()) {
    sendJson(res, 404, { code: 404, msg: '文档文件不存在' })
    return
  }
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': info.size,
    'Content-Disposition': dispositionFileName(name),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  await new Promise((resolve) => {
    const stream = createReadStream(filePath)
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }
    stream.on('error', (_streamError) => {
      res.destroy()
      finish()
    })
    res.on('close', finish)
    res.on('finish', finish)
    stream.pipe(res)
  })
}

function documentQuery(search) {
  const args = {}
  withQueryText(args, search, 'query')
  withQueryText(args, search, 'category')
  withQueryText(args, search, 'tag')
  withQueryText(args, search, 'classification')
  withQueryText(args, search, 'source')
  withQueryText(args, search, 'deviceId')
  withQueryInteger(args, search, 'limit')
  withQueryInteger(args, search, 'offset')
  return args
}

function knowledgeQuery(search) {
  const args = {}
  withQueryText(args, search, 'query')
  withQueryText(args, search, 'category')
  withQueryText(args, search, 'tag')
  withQueryText(args, search, 'sourceDocumentId')
  withQueryInteger(args, search, 'limit')
  withQueryInteger(args, search, 'offset')
  return args
}

function platformDevicesQuery(search) {
  const args = {}
  withQueryInteger(args, search, 'pageNo')
  withQueryInteger(args, search, 'pageSize')
  withQueryText(args, search, 'deviceName')
  return args
}

/**
 * Create the HTTP handler mounted at {@link API_PREFIX}.
 * @param {import('./service.js').DocsService} service - Initialized document service.
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>}
 */
export function createApiHandler(service) {
  return async function handle(req, res) {
    try {
      const url = new URL(req.url ?? '/', 'http://dsh.invalid')
      if (!url.pathname.startsWith(API_PREFIX)) {
        sendJson(res, 404, { code: 404, msg: '未找到接口' })
        return
      }
      const route = url.pathname.slice(API_PREFIX.length) || '/'
      const segments = decodeSegments(route)
      const search = url.searchParams

      if (req.method === 'GET') {
        if (segments.length === 1 && segments[0] === 'state') {
          sendJson(res, 200, await service.getState())
          return
        }
        if (segments.length === 2 && segments[0] === 'platform' && segments[1] === 'status') {
          sendJson(res, 200, { code: 200, msg: 'success', data: service.getPlatformStatus() })
          return
        }
        if (segments.length === 2 && segments[0] === 'platform' && segments[1] === 'devices') {
          sendJson(res, 200, await service.listPlatformDevices(platformDevicesQuery(search)))
          return
        }
        if (segments.length === 1 && segments[0] === 'documents') {
          sendJson(res, 200, await service.listDocuments(documentQuery(search)))
          return
        }
        if (segments.length === 2 && segments[0] === 'documents') {
          const segment = queryText(search, 'segment')
          sendJson(res, 200, await service.getDocument(segments[1], segment === undefined ? {} : { segment }))
          return
        }
        if (segments.length === 3 && segments[0] === 'documents' && segments[2] === 'download') {
          const result = await service.resolveDocumentDownload(segments[1])
          if (result.code !== 200) {
            sendJson(res, result.code === 404 ? 404 : 200, result)
            return
          }
          await sendStoredFile(res, result.data.filePath, result.data.name, result.data.contentType)
          return
        }
        if (segments.length === 1 && segments[0] === 'knowledge') {
          sendJson(res, 200, await service.listKnowledge(knowledgeQuery(search)))
          return
        }
        if (segments.length === 2 && segments[0] === 'knowledge') {
          sendJson(res, 200, await service.getKnowledge(segments[1]))
          return
        }
        sendJson(res, 404, { code: 404, msg: '未找到接口' })
        return
      }

      if (req.method !== 'POST' && req.method !== 'PATCH' && req.method !== 'DELETE') {
        sendJson(res, 405, { code: 405, msg: '不支持的请求方法' }, { Allow: 'GET, POST, PATCH, DELETE' })
        return
      }
      if (req.headers['sec-fetch-site'] === 'cross-site') {
        throw new HttpError(403, '拒绝跨站请求')
      }

      if (req.method === 'POST' && segments.length === 1 && segments[0] === 'documents') {
        const body = await readJsonBody(req, MAX_UPLOAD_BODY_BYTES)
        sendJson(res, 200, await service.createUploadedDocument(body))
        return
      }
      if (req.method === 'PATCH' && segments.length === 2 && segments[0] === 'documents') {
        const body = await readJsonBody(req)
        sendJson(res, 200, await service.updateDocument(segments[1], body))
        return
      }
      if (req.method === 'DELETE' && segments.length === 2 && segments[0] === 'documents') {
        sendJson(res, 200, await service.deleteDocument(segments[1]))
        return
      }
      if (req.method === 'POST' && segments.length === 3 && segments[0] === 'documents' && segments[2] === 'extract-knowledge') {
        const body = await readJsonBody(req)
        sendJson(res, 200, await service.extractDocumentKnowledge(segments[1], body))
        return
      }
      if (req.method === 'POST' && segments.length === 3 && segments[0] === 'documents' && segments[2] === 'reparse') {
        sendJson(res, 200, await service.reparseDocument(segments[1]))
        return
      }
      if (req.method === 'POST' && segments.length === 1 && segments[0] === 'knowledge') {
        const body = await readJsonBody(req)
        sendJson(res, 200, await service.createKnowledge(body))
        return
      }
      if (req.method === 'PATCH' && segments.length === 2 && segments[0] === 'knowledge') {
        const body = await readJsonBody(req)
        sendJson(res, 200, await service.updateKnowledge(segments[1], body))
        return
      }
      if (req.method === 'DELETE' && segments.length === 2 && segments[0] === 'knowledge') {
        sendJson(res, 200, await service.deleteKnowledge(segments[1]))
        return
      }
      if (req.method === 'POST' && segments.length === 1 && segments[0] === 'import-platform-file') {
        const body = await readJsonBody(req)
        sendJson(res, 200, await service.importPlatformFile(body))
        return
      }
      sendJson(res, 404, { code: 404, msg: '未找到接口' })
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(res, error.status, { code: error.status, msg: error.message })
        return
      }
      // Never serialize error objects: transport details can contain local paths
      // or request context, and this bridge stays free of secrets.
      if (res.headersSent) {
        res.destroy()
        return
      }
      sendJson(res, 500, { code: 500, msg: '请求处理失败，请稍后重试' })
    }
  }
}
