const PRECACHE_EXT = /\.(html|css|js|mjs|json|png|jpe?g|webp|gif|svg|ico|woff2|wasm|onnx|txt|webmanifest)$/i

const SKIP_BASE = new Set([
  'sw.js',
  'serve.mjs',
  'bake-catalog-i18n.mjs',
  'build-sw.mjs',
  'build-light-models.mjs',
  'bench-model-load.mjs',
  'verify-offline.mjs',
  'sync-scan-assets.mjs',
  'check-scan-assets.mjs',
])

export function shouldPrecache(relPath) {
  const rel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '')
  if (!rel || rel.endsWith('/')) return false
  if (rel.startsWith('models/catalog/') && rel.endsWith('.glb')) return false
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

export async function clearModelCache(cacheApi = globalThis.caches) {
  if (!cacheApi || typeof cacheApi.delete !== 'function') return false
  try {
    return !!(await cacheApi.delete(MODEL_CACHE))
  } catch {
    return false
  }
}
