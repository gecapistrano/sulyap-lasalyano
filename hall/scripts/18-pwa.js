import { isQuotaError, MODEL_CACHE } from './pwa-cache.mjs?v=1'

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

function mount() {
  const offline = document.createElement('div')
  offline.className = 'pwa-offline'
  offline.hidden = navigator.onLine
  offline.setAttribute('role', 'status')
  const title = document.createElement('b')
  const detail = document.createElement('span')
  offline.append(title, detail)

  const tools = document.createElement('div')
  tools.className = 'pwa-tools'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'pwa-download'
  button.id = 'pwaDownload'
  const progress = document.createElement('p')
  progress.className = 'pwa-progress'
  progress.id = 'pwaProgress'
  const langNote = document.createElement('p')
  langNote.className = 'pwa-lang'
  langNote.id = 'pwaLangNote'
  langNote.hidden = true
  tools.append(button, progress, langNote)

  const paint = () => {
    title.textContent = t('pwa.offline', 'You are offline')
    detail.textContent = t(
      'pwa.offline.detail',
      'Saved pages, catalog text, and images still open. 3D models you already viewed open too.',
    )
    if (!button.disabled) button.textContent = t('pwa.download', 'Download all 3D models')
    if (!langNote.hidden) langNote.textContent = t('pwa.catalogLang', 'These catalog records are archived in English.')
  }
  paint()

  document.body.prepend(offline)
  const footer = document.querySelector('.site-footer .f-tile')
  const shell = document.querySelector('.pres-shell, .kg-shell, .scan-shell')
  if (footer) footer.append(tools)
  else if (shell) shell.append(tools)
  else document.body.append(tools)

  const setOffline = (on) => {
    offline.hidden = !on
  }
  addEventListener('offline', () => setOffline(true))
  addEventListener('online', () => setOffline(false))
  document.addEventListener('langchange', paint)
  document.addEventListener('catalogarchived', () => {
    langNote.hidden = false
    paint()
  })

  let busy = false
  button.addEventListener('click', () => {
    if (busy) return
    busy = true
    button.disabled = true
    downloadModels(progress, button).finally(() => {
      busy = false
      button.disabled = false
      paint()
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
  progress.textContent = fill('pwa.download.done', 'All {total} models are saved on this device.', {
    total: urls.length,
  })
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
