/**
 * Local static server with correct MIME types for ONNX Runtime Web.
 * Python's `http.server` serves `.mjs` as text/plain, which blocks dynamic import
 * of ort-wasm-simd-threaded.mjs and breaks Live Scan model load.
 *
 * Usage (from this folder):  node serve.mjs [port]
 * Default port: 8765
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { imageExtForType, sanitizeCatalog } from './scripts/catalog-file.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname)
const PORT = Number(process.argv[2]) || 8765
const CATALOG_FILE = path.join(ROOT, 'public', 'data', 'catalog.json')
const MAX_CATALOG_BYTES = 8 * 1024 * 1024
const MAX_IMAGE_BYTES = 8 * 1024 * 1024

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
  '.glb': 'model/gltf-binary',
}

function safeJoin(root, reqPath) {
  const decoded = decodeURIComponent((reqPath || '/').split('?')[0])
  const rel = decoded.replace(/^\/+/, '')
  const full = path.resolve(root, rel)
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep
  if (full !== root && !full.startsWith(rootWithSep)) return null
  return full
}

function send(res, status, body, type, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-cache',
    ...extraHeaders,
  })
  res.end(body)
}

function rewriteUrlPath(urlPath) {
  if (urlPath === '/scan' || urlPath === '/scan/') return '/scan.html'
  if (urlPath === '/knowledge-graph' || urlPath === '/knowledge-graph/') return '/knowledge-graph.html'
  if (urlPath === '/curator' || urlPath === '/curator/') return '/curator.html'
  if (urlPath === '/president' || urlPath === '/president/') return '/president.html'
  if (/^\/presidents\/[^/]+\/?$/.test(urlPath)) return '/president.html'
  return urlPath
}

function looksLikeImage(bytes, ext) {
  if (ext === 'png') return bytes[0] === 0x89 && bytes[1] === 0x50
  if (ext === 'jpg') return bytes[0] === 0xff && bytes[1] === 0xd8
  if (ext === 'gif') return bytes.slice(0, 3).toString('ascii') === 'GIF'
  if (ext === 'webp') return bytes.slice(0, 4).toString('ascii') === 'RIFF' && bytes.slice(8, 12).toString('ascii') === 'WEBP'
  return false
}

function isLoopback(req) {
  const addr = req.socket?.remoteAddress || ''
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function curatorAllowed(req) {
  return isLoopback(req) && req.headers['x-curator-local'] === 'hall'
}

async function saveCatalog(req, res) {
  if (!curatorAllowed(req)) return send(res, 403, 'Catalog edits are local only')
  let body
  try {
    body = await readBody(req, MAX_CATALOG_BYTES)
  } catch {
    return send(res, 413, 'Catalog is too large')
  }
  let parsed
  try {
    parsed = sanitizeCatalog(JSON.parse(body.toString('utf8')))
  } catch (err) {
    return send(res, 400, err instanceof Error ? err.message : 'Invalid catalog')
  }
  parsed.editedAt = new Date().toISOString()
  fs.writeFileSync(CATALOG_FILE, `${JSON.stringify(parsed, null, 2)}\n`)
  send(res, 200, JSON.stringify({ ok: true, editedAt: parsed.editedAt }), 'application/json; charset=utf-8')
}

async function saveImage(req, res) {
  if (!curatorAllowed(req)) return send(res, 403, 'Catalog edits are local only')
  let body
  try {
    body = await readBody(req, MAX_IMAGE_BYTES + 1024 * 1024)
  } catch {
    return send(res, 413, 'Image is too large')
  }
  let parsed
  try {
    parsed = JSON.parse(body.toString('utf8'))
  } catch {
    return send(res, 400, 'Invalid image')
  }
  const ext = imageExtForType(parsed.contentType)
  const code = String(parsed.id_code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const president = parsed.kind === 'president'
  const slug = president ? String(parsed.slug || '').toLowerCase().replace(/[^a-z0-9-]/g, '') : ''
  if (!ext || (president ? !slug : !code)) return send(res, 400, 'Invalid image name')
  let bytes
  try {
    bytes = Buffer.from(String(parsed.dataBase64 || ''), 'base64')
  } catch {
    return send(res, 400, 'Invalid image')
  }
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES || !looksLikeImage(bytes, ext)) {
    return send(res, 400, 'Invalid image')
  }
  const rel = president ? `assets/catalog/presidents/${slug}.${ext}` : `assets/catalog/${code}.${ext}`
  const dest = path.join(ROOT, rel)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, bytes)
  send(res, 200, JSON.stringify({ image_url: `/${rel}` }), 'application/json; charset=utf-8')
}

const server = http.createServer((req, res) => {
  // Aborted client connections (ORT cancels, page reload) must not crash the process.
  res.on('error', () => {})
  req.on('error', () => {})

  const method = (req.method || 'GET').toUpperCase()
  const urlPath = (req.url || '/').split('?')[0]
  if (method === 'PUT' && urlPath === '/local-curator/catalog') {
    void saveCatalog(req, res)
    return
  }
  if (method === 'POST' && urlPath === '/local-curator/media') {
    void saveImage(req, res)
    return
  }
  if (method !== 'GET' && method !== 'HEAD') {
    return send(res, 405, 'Method not allowed')
  }

  const routed = rewriteUrlPath(urlPath)
  let filePath = safeJoin(ROOT, routed === '/' ? '/index.html' : routed)
  if (!filePath) return send(res, 403, 'Forbidden')
  const lightFallback = lightCatalogFallback(urlPath)
  if (lightFallback && !fs.existsSync(filePath)) filePath = lightFallback

  fs.stat(filePath, (err, st) => {
    if (!err && st.isDirectory()) {
      filePath = path.join(filePath, 'index.html')
      fs.stat(filePath, (dirErr, dirSt) => {
        if (dirErr || !dirSt.isFile()) return send(res, 404, 'Not found')
        streamFile(req, res, filePath, dirSt.size, method === 'HEAD')
      })
      return
    }
    if (err || !st.isFile()) return send(res, 404, 'Not found')
    streamFile(req, res, filePath, st.size, method === 'HEAD')
  })
})

function lightCatalogFallback(urlPath) {
  const match = String(urlPath || '').match(/^\/models\/catalog\/light\/([A-Za-z0-9]+)\.glb$/i)
  if (!match) return ''
  const full = safeJoin(ROOT, `/models/catalog/${match[1].toUpperCase()}.glb`)
  if (!full || !fs.existsSync(full)) return ''
  return full
}

function streamFile(req, res, filePath, size, headOnly) {
  const ext = path.extname(filePath).toLowerCase()
  const type = TYPES[ext] || 'application/octet-stream'
  if (res.writableEnded || res.destroyed) return
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': size,
    'Cache-Control': 'no-cache',
  })
  if (headOnly) {
    res.end()
    return
  }
  const stream = fs.createReadStream(filePath)
  const fail = () => {
    stream.destroy()
    if (!res.writableEnded) res.destroy()
  }
  req.on('aborted', fail)
  stream.on('error', fail)
  res.on('close', () => {
    if (!stream.destroyed) stream.destroy()
  })
  stream.pipe(res)
}

server.on('error', (err) => {
  console.error('[serve] server error:', err.message)
  process.exitCode = 1
})

process.on('uncaughtException', (err) => {
  console.error('[serve] uncaughtException:', err)
})
process.on('unhandledRejection', (err) => {
  console.error('[serve] unhandledRejection:', err)
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Sulyap static site: http://127.0.0.1:${PORT}/`)
  console.log(`Live Scan:          http://127.0.0.1:${PORT}/scan`)
  console.log(`Curator desk:       http://127.0.0.1:${PORT}/curator  (direct URL only)`)
  console.log(`API proxy:          /catalog and /media → ${API_PROXY}`)
})
