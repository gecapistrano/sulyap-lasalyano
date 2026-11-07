export const TRANSLATE_LANG = {
  en: 'en',
  fil: 'tl',
  es: 'es',
  fr: 'fr',
  zh: 'zh-CN',
  ko: 'ko',
  ja: 'ja',
}

let baked = {}

export function setCatalogTranslations(map) {
  baked = map && typeof map === 'object' && !Array.isArray(map) ? map : {}
}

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

function noteArchived() {
  if (typeof document === 'undefined' || typeof document.dispatchEvent !== 'function') return
  document.dispatchEvent(new CustomEvent('catalogarchived'))
}

export function cachedCatalogTranslation(text) {
  const source = String(text ?? '').trim()
  if (!source) return ''
  const target = TRANSLATE_LANG[currentLang()] || 'en'
  if (target === 'en') return source
  const bag = baked[target]
  const hit = bag && typeof bag[source] === 'string' ? sanitizeTranslation(source, bag[source]) : ''
  return hit || null
}

export async function translateCatalogText(text) {
  const source = String(text ?? '').trim()
  if (!source) return ''
  const target = TRANSLATE_LANG[currentLang()] || 'en'
  if (target === 'en') return source
  const cached = cachedCatalogTranslation(source)
  if (cached) return cached
  noteArchived()
  return source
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
    es: [[/^Hno\.?\s+/i, 'Hermano '], [/^Br\.\s+/i, 'Hermano '], [/^Brother\s+/i, 'Hermano ']],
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

export function presidentBioTranslation(source, lang) {
  const text = String(source || '').trim()
  if (!text) return ''
  const ui = lang || currentLang()
  if (ui === 'en') return text
  const target = TRANSLATE_LANG[ui] || ui
  if (target === 'en') return text
  const bag = baked[target]
  const hit = bag && typeof bag[text] === 'string' ? sanitizeTranslation(text, bag[text]) : ''
  return hit || ''
}

export function missingPresidentBioTranslations(doc) {
  const presidents = Array.isArray(doc?.presidents) ? doc.presidents : []
  const translations = doc?.translations && typeof doc.translations === 'object' ? doc.translations : {}
  const missing = []
  for (const row of presidents) {
    const bio = String(row?.biography || '').trim()
    if (!bio) {
      missing.push({ name: row?.name || '', lang: 'en', reason: 'empty-biography' })
      continue
    }
    for (const [ui, code] of [['fil', 'tl'], ['es', 'es'], ['zh', 'zh-CN']]) {
      const bag = translations[code]
      const hit = bag && typeof bag[bio] === 'string' ? String(bag[bio]).trim() : ''
      if (!hit) missing.push({ name: row?.name || '', lang: ui, reason: 'missing-translation' })
    }
  }
  return missing
}
