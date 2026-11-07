import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCatalogGraph, slugifyPresident } from './catalog-graph.mjs'
import {
  TRANSLATE_LANG,
  localizePresidentName,
  missingPresidentBioTranslations,
  presidentBioTranslation,
  setCatalogTranslations,
} from './catalog-translate.mjs'

assert.equal(TRANSLATE_LANG.fil, 'tl')
assert.equal(TRANSLATE_LANG.zh, 'zh-CN')
assert.equal(TRANSLATE_LANG.es, 'es')
assert.equal(TRANSLATE_LANG.en, 'en')

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const catalog = JSON.parse(readFileSync(join(root, 'public/data/catalog.json'), 'utf8'))
const source = JSON.parse(
  readFileSync(join(root, 'public/data/president-information-translations.json'), 'utf8'),
)

const MATCH = {
  gonzalez: /Gonzalez/i,
  donato: /Donato/i,
  dizon: /Dizon/i,
  quebengco: /Quebengco/i,
  luistro: /Luistro/i,
  pajarillo: /Pajarillo/i,
  boquer: /Boquer/i,
  'dela-rosa': /dela Rosa/i,
  riola: /Riola/i,
}

const REFS = {
  gonzalez: 5,
  donato: 3,
  dizon: 2,
  quebengco: 3,
  luistro: 2,
  pajarillo: 2,
  boquer: 2,
  'dela-rosa': 1,
  riola: 1,
}

assert.equal(catalog.presidents.length, 9)
assert.equal(source.presidents.length, 9)
setCatalogTranslations(catalog.translations)
assert.deepEqual(missingPresidentBioTranslations(catalog), [])

for (const p of source.presidents) {
  const row = catalog.presidents.find((r) => MATCH[p.id].test(r.name))
  assert.ok(row, p.id)
  assert.equal(row.name, p.fullName)
  assert.equal(row.nickname, p.nickname)
  assert.equal(row.service, p.years)
  assert.equal(row.biography, p.info.en)
  assert.deepEqual(row.references, p.references)
  assert.equal((row.references || []).length, REFS[p.id], p.id)
  for (const lang of ['en', 'fil', 'es', 'zh']) {
    const value = lang === 'en' ? row.biography : presidentBioTranslation(row.biography, lang)
    assert.equal(value, p.info[lang], `${p.id} ${lang}`)
    assert.ok(String(value || '').trim(), `${p.id} ${lang} non-empty`)
    if (lang !== 'en') {
      assert.equal(
        presidentBioTranslation(`  ${row.biography}  `, lang),
        p.info[lang],
        `${p.id} ${lang} trimmed lookup`,
      )
    }
  }
  assert.equal(presidentBioTranslation('__missing_bio_key__', 'fil'), '')
  assert.equal(presidentBioTranslation('__missing_bio_key__', 'es'), '')
  assert.equal(presidentBioTranslation('__missing_bio_key__', 'zh'), '')
}

globalThis.window = globalThis.window || {}
window.pmLang = () => 'es'
for (const row of catalog.presidents) {
  const shown = localizePresidentName(row.name)
  assert.doesNotMatch(shown, /\bHno\.?\b/i, row.name)
  const bio = presidentBioTranslation(row.biography, 'es')
  assert.doesNotMatch(bio, /\bHno\.?\b/, `${row.name} es info`)
}

const francisco = catalog.presidents.find((p) => /dela rosa/i.test(p.name))
assert.equal(francisco.name, 'Br. Francisco dela Rosa VI')

const graph = buildCatalogGraph(catalog.presidents, [])
const starts = graph.nodes
  .filter((n) => n.type === 'president')
  .map((n) => Number(n.termStart) || 0)
assert.deepEqual(
  starts,
  [...starts].sort((a, b) => a - b),
  'timeline presidents must follow term-start order',
)
assert.equal(starts[0], 1987, 'earliest presidency on the timeline is 1987')

const slugs = catalog.presidents.map((row) => slugifyPresident(row.name)).sort()
assert.deepEqual(slugs, [
  'br-andrew',
  'br-armin',
  'br-donato',
  'br-gus',
  'br-inigo',
  'br-mawel',
  'br-rolly',
  'br-sockie',
  'dr-quebengco',
])

console.log('ok')
