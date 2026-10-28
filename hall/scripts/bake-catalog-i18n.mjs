/**
 * One-time bake of catalog body copy into catalog.json translations.
 * The public site reads the baked map and does not call a translation API.
 * Usage from hall/: node scripts/bake-catalog-i18n.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { TRANSLATE_LANG, sanitizeTranslation } from './catalog-translate.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CATALOG = path.join(root, 'public', 'data', 'catalog.json')
const TARGETS = Object.values(TRANSLATE_LANG).filter((code) => code !== 'en')

export function collectCatalogStrings(doc) {
  const out = new Set()
  for (const row of doc?.presidents || []) {
    for (const key of ['biography', 'service']) {
      const value = String(row?.[key] || '').trim()
      if (value) out.add(value)
    }
  }
  for (const row of doc?.artifacts || []) {
    for (const key of ['title', 'description', 'subtitle']) {
      const value = String(row?.[key] || '').trim()
      if (value) out.add(value)
    }
  }
  return [...out]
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

async function mapPool(items, limit, worker) {
  const queue = items.slice()
  const runners = Array.from({ length: limit }, async () => {
    while (queue.length) await worker(queue.shift())
  })
  await Promise.all(runners)
}

export async function bakeCatalogTranslations(doc, translate = fetchTranslation) {
  const translations = { ...(doc.translations && typeof doc.translations === 'object' ? doc.translations : {}) }
  const sources = collectCatalogStrings(doc)
  let wrote = 0
  let skipped = 0
  for (const target of TARGETS) {
    if (!translations[target] || typeof translations[target] !== 'object') translations[target] = {}
    const bag = translations[target]
    await mapPool(sources, 2, async (source) => {
      if (bag[source]) {
        skipped += 1
        return
      }
      const out = await translate(source, target)
      if (out) {
        bag[source] = out
        wrote += 1
      }
    })
  }
  return { translations, wrote, skipped, sources: sources.length }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const doc = JSON.parse(fs.readFileSync(CATALOG, 'utf8'))
  const result = await bakeCatalogTranslations(doc)
  doc.translations = result.translations
  fs.writeFileSync(CATALOG, `${JSON.stringify(doc, null, 2)}\n`)
  console.log(
    `baked ${result.wrote} strings, skipped ${result.skipped} existing, ${result.sources} unique sources`,
  )
}
