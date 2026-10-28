export const TRANSLATE_LANG = {
  en: 'en',
  fil: 'tl',
  es: 'es',
  fr: 'fr',
  zh: 'zh-CN',
  ko: 'ko',
  ja: 'ja',
}

const CONCURRENCY = 2
let inflight = 0
const waiters = []

export function isUsableTranslation(source, translated) {
  const src = String(source || '').trim()
  const out = String(translated || '').trim()
  if (!out) return false
  if (/MYMEMORY|QUERY LENGTH|USAGE LIMIT|PLEASE SELECT TWO DISTINCT/i.test(out)) return false
  if (/https?:\/\/|\bwww\./i.test(out) && !/https?:\/\/|\bwww\./i.test(src)) return false
  if (/\b[\w.+-]+@[\w.-]+\.\w{2,}\b/.test(out) && !/@/.test(src)) return false
  if (/\+\d{1,3}[\s.-]?\(?\d/.test(out) && !/\+\d/.test(src)) return false
  return true
}

export function sanitizeTranslation(source, translated) {
  let out = String(translated || '').trim()
  if (!out) return ''
  out = out.replace(/(?:^|\s)Email:\s*[\w.+-]+@[\w.-]+\.\w{2,}/gi, '')
  out = out.replace(/\bMYMEMORY WARNING:[\s\S]*/i, '')
  out = out.trim()
  return isUsableTranslation(source, out) ? out : ''
}

export function currentLang() {
  if (typeof window !== 'undefined' && typeof window.pmLang === 'function') {
    return window.pmLang() || 'en'
  }
  return 'en'
}

function hashText(text) {
  let h = 2166136261
  const src = String(text || '')
  for (let i = 0; i < src.length; i += 1) {
    h ^= src.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36)
}

function translateCacheKey(target, text) {
  return `sl_tr_${target}_${hashText(text)}`
}

function isOnline() {
  if (typeof navigator === 'undefined') return true
  return navigator.onLine !== false
}

function noteArchived() {
  if (typeof document === 'undefined' || typeof document.dispatchEvent !== 'function') return
  document.dispatchEvent(new CustomEvent('catalogarchived'))
}

function storage() {
  try {
    return sessionStorage
  } catch {
    return null
  }
}

export function cachedCatalogTranslation(text) {
  const source = String(text ?? '').trim()
  if (!source) return ''
  const target = TRANSLATE_LANG[currentLang()] || 'en'
  if (target === 'en') return source
  const bag = storage()
  if (!bag) return null
  try {
    const cached = bag.getItem(translateCacheKey(target, source))
    const clean = cached ? sanitizeTranslation(source, cached) : ''
    if (clean) return clean
    if (cached) bag.removeItem(translateCacheKey(target, source))
    return null
  } catch {
    return null
  }
}

function pump() {
  while (inflight < CONCURRENCY && waiters.length) {
    const job = waiters.shift()
    inflight += 1
    Promise.resolve()
      .then(job.start)
      .then(job.resolve, job.reject)
      .then(() => {
        inflight -= 1
        pump()
      })
  }
}

function enqueue(start) {
  return new Promise((resolve, reject) => {
    waiters.push({ start, resolve, reject })
    pump()
  })
}

async function fetchTranslation(source, target) {
  const chunk = source.slice(0, 900)
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|${encodeURIComponent(target)}`
  const res = await fetch(url)
  if (!res.ok) return ''
  const data = await res.json()
  const translated = data && data.responseData && data.responseData.translatedText
  if (typeof translated !== 'string') return ''
  const raw = source.length > 900 ? `${translated}…` : translated
  return sanitizeTranslation(source, raw)
}

export async function translateCatalogText(text) {
  const source = String(text ?? '').trim()
  if (!source) return ''
  const target = TRANSLATE_LANG[currentLang()] || 'en'
  if (target === 'en') return source
  const cached = cachedCatalogTranslation(source)
  if (cached) return cached
  if (!isOnline()) {
    noteArchived()
    return source
  }
  return enqueue(async () => {
    try {
      const out = await fetchTranslation(source, target)
      if (!out) {
        noteArchived()
        return source
      }
      const bag = storage()
      if (bag) {
        try {
          bag.setItem(translateCacheKey(target, source), out)
        } catch {
          /* quota */
        }
      }
      return out
    } catch {
      noteArchived()
      return source
    }
  })
}

export async function translateCatalogFields(fields) {
  const list = Array.isArray(fields) ? fields : []
  const unique = [...new Set(list.filter((s) => typeof s === 'string' && s.trim()))]
  const map = new Map()
  await Promise.all(unique.map(async (s) => {
    map.set(s, await translateCatalogText(s))
  }))
  return list.map((s) => (s ? (map.get(s) || s) : ''))
}

export function localizePresidentName(name) {
  const s = String(name || '').trim()
  if (!s) return s
  const rules = {
    es: [[/^Br\.\s+/i, 'Hno. '], [/^Brother\s+/i, 'Hermano ']],
    fr: [[/^Br\.\s+/i, 'F. '], [/^Brother\s+/i, 'Frère ']],
    fil: [[/^Brother\s+/i, 'Kapatid na ']],
    zh: [[/^Br\.\s+/i, '修士 '], [/^Brother\s+/i, '修士 '], [/^Dr\.\s+/i, '博士 ']],
    ko: [[/^Br\.\s+/i, '수사 '], [/^Brother\s+/i, '수사 '], [/^Dr\.\s+/i, '박사 ']],
    ja: [[/^Br\.\s+/i, 'ブラザー '], [/^Brother\s+/i, 'ブラザー '], [/^Dr\.\s+/i, '博士 ']],
  }[currentLang()]
  if (!rules) return s
  for (const [re, rep] of rules) {
    if (re.test(s)) return s.replace(re, rep)
  }
  return s
}
