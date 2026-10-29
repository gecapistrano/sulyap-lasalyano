import { clearModelCache, countModelCache, isQuotaError, MODEL_CACHE } from './pwa-cache.mjs?v=2'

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
  const mb = n / (1024 * 1024)
  if (mb >= 10) return `${Math.round(mb)} MB`
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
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
  const langNote = document.createElement('p')
  langNote.className = 'pwa-lang'
  langNote.id = 'pwaLangNote'
  langNote.hidden = true
  actions.append(button, remove)
  tools.append(actions, where, progress, langNote)

  const paint = () => {
    title.textContent = t('pwa.offline', 'You are offline')
    detail.textContent = t(
      'pwa.offline.detail',
      'Saved pages, catalog text, and images still open. 3D models you already viewed open too.',
    )
    if (!button.disabled) button.textContent = t('pwa.download', 'Download all 3D models')
    remove.textContent = t('pwa.remove', 'Remove saved models')
    where.textContent = t(
      'pwa.download.where',
      'They stay in this site’s browser storage so 3D can open offline. They are not files in Downloads. Remove them here to free space.',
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

  const footer = document.querySelector('.site-footer .f-tile')
  if (!footer) return
  footer.append(tools)
  document.addEventListener('catalogarchived', () => {
    langNote.hidden = false
    paint()
  })

  const syncRemove = () => countModelCache().then((n) => {
    remove.disabled = n === 0
    paint()
    return n
  })
  syncRemove().then((n) => {
    if (n && !progress.textContent) {
      progress.textContent = fill('pwa.saved', '{total} models are in this site’s browser storage.', { total: n })
    }
  })

  let busy = false
  button.addEventListener('click', () => {
    if (busy) return
    busy = true
    button.disabled = true
    remove.disabled = true
    downloadModels(progress, button).finally(() => {
      busy = false
      button.disabled = false
      syncRemove()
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
    remove.disabled = true
    remove.textContent = t('pwa.remove.busy', 'Removing saved models…')
    clearModelCache().then((ok) => {
      progress.textContent = t(
        ok ? 'pwa.remove.done' : 'pwa.remove.empty',
        ok ? 'Saved models were removed from this browser.' : 'No saved models in this browser.',
      )
    }).finally(() => {
      busy = false
      button.disabled = false
      syncRemove()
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

async function downloadModels(progress, button) {
  button.textContent = t('pwa.download.busy', 'Saving models on this device…')
  let pack
  try {
    const res = await fetch('/public/data/model-pack.json', { credentials: 'omit' })
    if (!res.ok) throw new Error('pack')
    pack = await res.json()
  } catch {
    progress.textContent = t('pwa.download.needOnline', 'Connect once to save models for offline use.')
    return
  }
  const urls = Array.isArray(pack.urls) ? pack.urls : []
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
    const first = await cache.match(urls[0])
    if (!first) {
      progress.textContent = t('pwa.download.needOnline', 'Connect once to save models for offline use.')
      return
    }
  }
  if (navigator.storage && navigator.storage.persist) {
    try {
      await navigator.storage.persist()
    } catch {
    }
  }
  const cache = await caches.open(MODEL_CACHE)
  let done = 0
  for (const url of urls) {
    try {
      const hit = await cache.match(url)
      if (!hit) {
        const res = await fetch(url, { credentials: 'omit' })
        if (!res.ok) throw new Error('http')
        await cache.put(url, res)
      }
      done += 1
      progress.textContent = fill('pwa.download.progress', '{done} of {total}', {
        done,
        total: urls.length,
      })
    } catch (err) {
      const quota = isQuotaError(err)
      progress.textContent = fill(
        quota ? 'pwa.download.partial' : 'pwa.download.stopped',
        quota
          ? 'Saved {done} of {total}. This browser stopped because storage is full. Models already saved still open offline. On iPhone, add the site to the Home Screen, free some space, and try again.'
          : 'Saved {done} of {total}. The rest need a connection.',
        { done, total: urls.length },
      )
      return
    }
  }
  progress.textContent = fill(
    'pwa.download.done',
    'All {total} models are saved in this browser, not in Downloads.',
    { total: urls.length },
  )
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
