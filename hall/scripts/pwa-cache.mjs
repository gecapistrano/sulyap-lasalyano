const PRECACHE_EXT = /\.(html|css|js|mjs|json|png|jpe?g|webp|gif|svg|ico|woff2|wasm|onnx|txt|webmanifest)$/i

const SKIP_BASE = new Set([
  'sw.js',
  'serve.mjs',
  'bake-catalog-i18n.mjs',
  'build-sw.mjs',
  'build-light-models.mjs',
  'bench-model-load.mjs',
  'verify-offline.mjs',
  'verify-scan-load.mjs',
  'sync-scan-assets.mjs',
  'check-scan-assets.mjs',
])

export function shouldPrecache(relPath) {
  const rel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '')
  if (!rel || rel.endsWith('/')) return false
  if (rel === 'curator.html' || /(^|\/)curator(\.html)?$/.test(rel)) return false
  if (rel.startsWith('models/catalog/') && rel.endsWith('.glb')) return false
  if (/\.onnx$/i.test(rel)) return false
  if (/onnxruntime-web\/.*\.wasm$/i.test(rel)) return false
  if (/onnxruntime-web-ios\//i.test(rel)) return false
  if (/\.(mp4|webm|map)$/i.test(rel)) return false
  if (/\.test\.mjs$/i.test(rel)) return false
  if (/(^|\/)scripts\/_/.test(rel)) return false
  const base = rel.split('/').pop()
  if (SKIP_BASE.has(base)) return false
  return PRECACHE_EXT.test(rel)
}

export function isCatalogModelPath(pathname) {
  return /^\/models\/catalog\/(?:light\/)?[A-Za-z0-9]+\.glb$/.test(pathname || '')
}

export function shellPath(url) {
  const parsed = new URL(url, 'https://hall.local')
  return parsed.pathname
}

export function navigationFallback(pathname) {
  const path = pathname || '/'
  if (path === '/' || path === '/index.html') return '/index.html'
  if (path === '/scan' || path === '/scan/' || path === '/scan.html') return '/scan.html'
  if (path === '/knowledge-graph' || path === '/knowledge-graph/' || path === '/knowledge-graph.html') {
    return '/knowledge-graph.html'
  }
  if (path === '/president' || path === '/president/' || path === '/president.html') return '/president.html'
  if (/^\/presidents\/[^/]+\/?$/.test(path)) return '/president.html'
  if (path === '/curator' || path === '/curator/' || path === '/curator.html') return '/curator.html'
  if (path === '/404.html') return '/404.html'
  return ''
}

export function classifyRequest(requestLike) {
  const method = requestLike.method || 'GET'
  if (method !== 'GET' && method !== 'HEAD') return 'bypass'
  const pathname = shellPath(requestLike.url || '/')
  if (isCatalogModelPath(pathname)) return 'model'
  if (isScanAssetPath(pathname)) return 'scan'
  if (requestLike.mode === 'navigate') return 'navigate'
  return 'shell'
}

export function isQuotaError(err) {
  const name = (err && (err.name || err.code)) || ''
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') return true
  return /quota/i.test(String((err && err.message) || ''))
}

export const SHELL_CACHE_PREFIX = 'sl-shell-'
export const MODEL_CACHE = 'sl-models'
export const SCAN_CACHE = 'sl-scan'
export const SCAN_URLS = Object.freeze([
  '/models/model.onnx',
  '/models/model-int8.onnx',
  '/models/labels.txt',
  '/vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm',
  '/vendor/onnxruntime-web/ort-wasm-simd-threaded.mjs',
  '/vendor/onnxruntime-web-ios/ort.wasm.min.js',
  '/vendor/onnxruntime-web-ios/ort-wasm-simd.wasm',
  '/vendor/onnxruntime-web-ios/ort-wasm.wasm',
])

export const PRESIDENT_URLS = Object.freeze([
  '/president.html',
  '/scripts/16-presidents.js',
  '/styles/13-presidents.css',
  '/public/data/catalog.json',
  '/assets/presidents/br-inigo.jpg',
  '/assets/presidents/br-andrew.jpg',
  '/assets/presidents/br-armin.jpg',
  '/assets/presidents/br-donato.jpg',
  '/assets/presidents/br-gus.jpg',
  '/assets/presidents/br-mawel.jpg',
  '/assets/presidents/br-rolly.jpg',
  '/assets/presidents/br-sockie.jpg',
  '/assets/presidents/dr-quebengco.jpg',
  '/assets/catalog/presidents/br-inigo.jpg',
  '/assets/catalog/presidents/br-andrew.jpg',
  '/assets/catalog/presidents/br-armin.jpg',
  '/assets/catalog/presidents/br-donato.jpg',
  '/assets/catalog/presidents/br-gus.jpg',
  '/assets/catalog/presidents/br-mawel.jpg',
  '/assets/catalog/presidents/br-rolly.jpg',
  '/assets/catalog/presidents/br-sockie.jpg',
  '/assets/catalog/presidents/dr-quebengco.jpg',
])

export function isScanAssetPath(pathname) {
  return SCAN_URLS.includes(pathname || '')
}

export function modelPathname(url) {
  const raw = String(url || '')
  try {
    return new URL(raw, 'https://hall.local').pathname
  } catch {
    return raw.split('?')[0]
  }
}

export async function matchModelCache(url, cacheApi = globalThis.caches) {
  if (!url || !cacheApi || typeof cacheApi.open !== 'function') return null
  try {
    const cache = await cacheApi.open(MODEL_CACHE)
    const direct = await cache.match(url)
    if (direct) return direct
    const loose = await cache.match(url, { ignoreSearch: true })
    if (loose) return loose
    const want = modelPathname(url)
    const keys = await cache.keys()
    for (const req of keys) {
      if (modelPathname(req.url) === want) return cache.match(req)
    }
    return null
  } catch {
    return null
  }
}

export async function countModelCache(cacheApi = globalThis.caches) {
  if (!cacheApi || typeof cacheApi.open !== 'function') return 0
  try {
    const cache = await cacheApi.open(MODEL_CACHE)
    const keys = await cache.keys()
    return keys.length
  } catch {
    return 0
  }
}

export async function countPackCached(urls, cacheApi = globalThis.caches) {
  if (!cacheApi || typeof cacheApi.open !== 'function') return 0
  const list = Array.isArray(urls) ? urls : []
  if (!list.length) return 0
  try {
    const cache = await cacheApi.open(MODEL_CACHE)
    const keys = await cache.keys()
    const have = new Set(keys.map((req) => modelPathname(req.url)))
    let n = 0
    for (const url of list) {
      if (have.has(modelPathname(url))) n += 1
    }
    return n
  } catch {
    return 0
  }
}

export async function clearModelCache(cacheApi = globalThis.caches) {
  if (!cacheApi || typeof cacheApi.delete !== 'function') return false
  try {
    return !!(await cacheApi.delete(MODEL_CACHE))
  } catch {
    return false
  }
}
