import { clearModelCache, countModelCache, countPackCached, MODEL_CACHE, SCAN_CACHE, SCAN_URLS } from './pwa-cache.mjs?v=3'

function t(key, fallback) {
  if (typeof window.pmLookup === 'function') {
    const value = window.pmLookup(key)
    if (value) return value
  }
  const lang = typeof window.pmLang === 'function' ? window.pmLang() : 'en'
  const table = window.T && (window.T[lang] || window.T.en)
  if (table && table[key]) return table[key]
  if (window.T && window.T.en && window.T.en[key]) return window.T.en[key]
  return fallback
}

function fill(key, fallback, vars) {
  let text = t(key, fallback)
  for (const [name, value] of Object.entries(vars || {})) {
    text = text.replaceAll(`{${name}}`, String(value))
  }
  return text
}

function formatBytes(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return t('pwa.bytesUnknown', 'an unknown amount')
  if (n === 0) return '0 MB'
  const mb = n / (1024 * 1024)
  if (mb >= 10) return `${Math.round(mb)} MB`
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}

let packCache = null

async function loadPack() {
  if (packCache) return packCache
  const res = await fetch('/public/data/model-pack.json', { credentials: 'omit' })
  if (!res.ok) throw new Error('pack')
  const pack = await res.json()
  const all = Array.isArray(pack.urls) ? pack.urls : []
  const urls = all.filter((url) => (
    !/\/models\/catalog\/light\//i.test(url) && !/\/RDI005\.glb/i.test(url)
  ))
  const light = (Array.isArray(pack.light) ? pack.light : all.filter((url) => (
    /\/models\/catalog\/light\//i.test(url)
  ))).filter((url) => !/\/RDI005\.glb/i.test(url))
  packCache = { urls, light, bytes: pack.bytes }
  return packCache
}

async function persistStorage() {
  if (navigator.storage && navigator.storage.persist) {
    try {
      await navigator.storage.persist()
    } catch {
    }
  }
}

function catalogFacts(doc) {
  const facts = []
  const rows = doc && Array.isArray(doc.artifacts) ? doc.artifacts : []
  for (const row of rows) {
    const code = String(row.id_code || '').trim()
    const title = String(row.title || row.description || '').trim()
    const year = String(row.year_acquired || '').trim()
    const owner = String(row.owner_name || '').trim()
    if (!code && !title) continue
    let line = code && title ? `${code} · ${title}` : (title || code)
    if (year) line += `, ${year}`
    else if (owner) line += ` · ${owner}`
    facts.push(line)
  }
  return facts
}

function rotateFacts(card, facts) {
  if (!card) return () => {}
  const body = card.querySelector('.pwa-fact-body')
  const kicker = card.querySelector('.pwa-fact-kicker')
  if (!body || !facts.length) {
    card.hidden = true
    return () => {}
  }
  let i = 0
  let fadeTimer = 0
  if (kicker) kicker.textContent = t('pwa.fact.kicker', 'Did you know?')
  body.textContent = facts[0]
  body.style.opacity = '1'
  card.hidden = false
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || facts.length < 2) {
    return () => {
      card.hidden = true
    }
  }
  const timer = setInterval(() => {
    i = (i + 1) % facts.length
    card.classList.add('is-fade')
    fadeTimer = setTimeout(() => {
      body.textContent = facts[i]
      card.classList.remove('is-fade')
    }, 280)
  }, 3000)
  return () => {
    clearInterval(timer)
    clearTimeout(fadeTimer)
    card.classList.remove('is-fade')
    card.hidden = true
  }
}

function codeFromUrl(url) {
  const path = String(url || '').split('?')[0]
  const match = path.match(/\/([A-Za-z0-9]+)\.glb$/i)
  return match ? match[1].toUpperCase() : String(url || '')
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchModel(cache, url) {
  let lastErr
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(url, { credentials: 'omit' })
      if (!res.ok) throw new Error('http ' + res.status)
      const buf = await res.arrayBuffer()
      await cache.put(url, new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers }))
      return buf.byteLength
    } catch (err) {
      lastErr = err
      if (attempt < 3) await wait([2000, 5000, 10000][attempt])
    }
  }
  throw lastErr
}

async function responseBytes(res) {
  const n = Number(res && res.headers && res.headers.get('content-length'))
  return Number.isFinite(n) && n > 0 ? n : 0
}

const OFFLINE_DISMISS_KEY = 'sl_offline_banner'

function offlineDismissed() {
  try {
    return sessionStorage.getItem(OFFLINE_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

function mount() {
  const offline = document.createElement('div')
  offline.className = 'pwa-offline'
  offline.hidden = navigator.onLine || offlineDismissed()
  offline.setAttribute('role', 'status')
  const title = document.createElement('b')
  const detail = document.createElement('span')
  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'pwa-offline-close'
  close.setAttribute('aria-label', 'Close')
  close.textContent = '×'
  offline.append(title, detail, close)

  const tools = document.createElement('div')
  tools.className = 'pwa-tools'
  const actions = document.createElement('div')
  actions.className = 'pwa-actions'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'pwa-download'
  button.id = 'pwaDownload'
  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'pwa-remove'
  remove.id = 'pwaRemove'
  remove.disabled = true
  const where = document.createElement('p')
  where.className = 'pwa-where'
  where.id = 'pwaWhere'
  button.setAttribute('aria-describedby', 'pwaWhere')
  remove.setAttribute('aria-describedby', 'pwaWhere')
  const progress = document.createElement('p')
  progress.className = 'pwa-progress'
  progress.id = 'pwaProgress'
  const fact = document.createElement('div')
  fact.className = 'pwa-fact'
  fact.id = 'pwaFact'
  fact.hidden = true
  const factKicker = document.createElement('p')
  factKicker.className = 'pwa-fact-kicker'
  const factBody = document.createElement('p')
  factBody.className = 'pwa-fact-body'
  fact.append(factKicker, factBody)
  const langNote = document.createElement('p')
  langNote.className = 'pwa-lang'
  langNote.id = 'pwaLangNote'
  langNote.hidden = true
  actions.append(button, remove)
  tools.append(actions, where, fact, progress, langNote)

  let busy = false
  let packTotal = 0
  let packCached = 0
  let failedCodes = []

  const paintDownload = () => {
    if (busy) return
    if (failedCodes.length) {
      button.disabled = false
      button.classList.remove('is-saved')
      button.textContent = fill(
        'pwa.download.retry',
        "{count} couldn't download — Retry",
        { count: failedCodes.length },
      )
      return
    }
    const saved = packTotal > 0 && packCached >= packTotal
    button.classList.toggle('is-saved', saved)
    if (saved) {
      button.disabled = true
      button.textContent = fill(
        'pwa.download.saved',
        '✓ 3D models saved for offline ({done}/{total})',
        { done: packTotal, total: packTotal },
      )
    } else if (packCached > 0 && packTotal > 0) {
      button.disabled = false
      button.textContent = fill(
        'pwa.download.continue',
        'Continue download ({done}/{total})',
        { done: packCached, total: packTotal },
      )
    } else {
      button.disabled = false
      button.textContent = t('pwa.download', 'Download all 3D models')
    }
  }

  const paint = () => {
    title.textContent = t('pwa.offline', 'You are offline')
    detail.textContent = t(
      'pwa.offline.detail',
      'Saved pages, catalog text, and images still open. 3D models you already viewed open too.',
    )
    paintDownload()
    remove.textContent = t('pwa.remove', 'Remove saved models')
    where.textContent = t(
      'pwa.download.where',
      'Saved in this browser — reloading is safe. Clearing browser data removes them.',
    )
    if (!langNote.hidden) langNote.textContent = t('pwa.catalogLang', 'These catalog records are archived in English.')
  }
  paint()

  document.body.prepend(offline)
  const setOffline = (on) => {
    offline.hidden = offlineDismissed() || !on
  }
  close.addEventListener('click', () => {
    try {
      sessionStorage.setItem(OFFLINE_DISMISS_KEY, '1')
    } catch {
    }
    offline.hidden = true
  })
  addEventListener('offline', () => setOffline(true))
  addEventListener('online', () => setOffline(false))
  document.addEventListener('langchange', paint)

  const attachTools = () => {
    const slot = document.getElementById('settingsPwa')
    if (!slot) return false
    slot.append(tools)
    return true
  }
  if (!attachTools()) {
    document.addEventListener('sl-settings-ready', attachTools, { once: true })
  }
  document.addEventListener('catalogarchived', () => {
    langNote.hidden = false
    paint()
  })

  const syncState = () => loadPack().then(async (pack) => {
    packTotal = pack.urls.length
    packCached = await countPackCached(pack.urls)
    remove.disabled = packCached === 0
    paint()
    return packCached
  }).catch(async () => {
    packCached = await countModelCache()
    packTotal = 0
    remove.disabled = packCached === 0
    paint()
    return packCached
  })
  syncState()

  button.addEventListener('click', () => {
    if (busy || button.disabled) return
    busy = true
    button.disabled = true
    button.classList.remove('is-saved')
    failedCodes = []
    remove.disabled = true
    downloadModels(progress, button, fact).then((failed) => {
      failedCodes = Array.isArray(failed) ? failed : []
      if (failedCodes.length) console.warn('GLB download failed', failedCodes)
    }).finally(() => {
      busy = false
      syncState()
    })
  })
  remove.addEventListener('click', () => {
    if (busy) return
    if (!window.confirm(t(
      'pwa.remove.confirm',
      'Remove all saved 3D models from this browser? This frees space, but they will need a connection to open again.',
    ))) return
    busy = true
    button.disabled = true
    button.classList.remove('is-saved')
    remove.disabled = true
    remove.textContent = t('pwa.remove.busy', 'Removing saved models…')
    clearModelCache().then((ok) => {
      packCached = 0
      failedCodes = []
      progress.textContent = t(
        ok ? 'pwa.remove.done' : 'pwa.remove.empty',
        ok ? 'Saved models were removed from this browser.' : 'No saved models in this browser.',
      )
    }).finally(() => {
      busy = false
      syncState()
    })
  })
}

async function storageFree() {
  if (!navigator.storage || !navigator.storage.estimate) return null
  try {
    const estimate = await navigator.storage.estimate()
    if (!estimate || !Number.isFinite(estimate.quota)) return null
    return Math.max(0, estimate.quota - (estimate.usage || 0))
  } catch {
    return null
  }
}

async function downloadModels(progress, button, fact) {
  button.textContent = t('pwa.download.busy', 'Saving models on this device…')
  await persistStorage()
  let pack
  try {
    pack = await loadPack()
  } catch {
    progress.textContent = t('pwa.download.needOnline', 'Connect once to save models for offline use.')
    return
  }
  const urls = pack.urls
  const free = await storageFree()
  progress.textContent = fill(
    'pwa.download.estimate',
    'Full set is about {size}. About {free} is free for this site.',
    {
      size: formatBytes(pack.bytes),
      free: free == null ? t('pwa.bytesUnknown', 'an unknown amount') : formatBytes(free),
    },
  )
  if (!navigator.onLine && urls.length) {
    const cache = await caches.open(MODEL_CACHE)
    const first = await cache.match(urls[0]) || await cache.match(urls[0], { ignoreSearch: true })
    if (!first) {
      progress.textContent = t('pwa.download.needOnline', 'Connect once to save models for offline use.')
      return
    }
  }
  const cache = await caches.open(MODEL_CACHE)
  let facts = []
  try {
    const catalogRes = await fetch('/public/data/catalog.json', { credentials: 'omit' })
    if (catalogRes.ok) facts = catalogFacts(await catalogRes.json())
  } catch {
  }
  const stopFacts = rotateFacts(fact, facts)
  let done = 0
  let bytes = 0
  const failed = []
  try {
    for (const url of urls) {
      try {
        const hit = await cache.match(url) || await cache.match(url, { ignoreSearch: true })
        if (hit) {
          bytes += await responseBytes(hit)
        } else {
          bytes += await fetchModel(cache, url)
        }
        done += 1
      } catch (err) {
        failed.push(codeFromUrl(url))
        console.warn('GLB download failed', codeFromUrl(url), err && err.message)
      }
      progress.textContent = fill('pwa.download.progress', '{done}/{total} · {size}', {
        done,
        total: urls.length,
        size: formatBytes(bytes),
      })
    }
    for (const url of pack.light || []) {
      try {
        const hit = await cache.match(url) || await cache.match(url, { ignoreSearch: true })
        if (!hit) await fetchModel(cache, url)
      } catch {
        console.warn('GLB light preview failed', codeFromUrl(url))
      }
    }
    const scanCache = await caches.open(SCAN_CACHE)
    for (const url of SCAN_URLS) {
      try {
        const hit = await scanCache.match(url) || await scanCache.match(url, { ignoreSearch: true })
        if (!hit) await fetchModel(scanCache, url)
      } catch {
        console.warn('Scan asset cache failed', url)
      }
    }
    if (!failed.length) {
      progress.textContent = fill(
        'pwa.download.done',
        'All {total} models are saved in this browser, not in Downloads.',
        { total: urls.length },
      )
    }
    return failed
  } finally {
    stopFacts()
  }
}

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || window.__pwaReloaded) return
    window.__pwaReloaded = true
    location.reload()
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { type: 'module', updateViaCache: 'none' }).catch(() => {})
  })
}

if (document.body) mount()
else document.addEventListener('DOMContentLoaded', mount)
