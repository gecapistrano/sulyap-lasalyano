import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCatalogGraph, slugifyPresident } from './catalog-graph.mjs'
import { missingPresidentBioTranslations, presidentBioTranslation, setCatalogTranslations } from './catalog-translate.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const catalog = JSON.parse(readFileSync(join(root, 'public/data/catalog.json'), 'utf8'))

const TERMS = [
  [/gonzalez|gonzales/i, '1987 - 1991; 1994 - 1998', 'Andy', 5],
  [/donato/i, '1991 - 1994', 'Rafe', 3],
  [/dizon/i, '1998 - 2003', 'Roly', 2],
  [/quebengco/i, '2003 - 2004', 'Dr. Q', 3],
  [/luistro/i, '2004 - 2006', 'BAL', 2],
  [/pajarillo/i, '2006 - 2007', 'Mawel', 2],
  [/boquer/i, '2007 - 2022', 'Gus', 2],
  [/dela rosa/i, '2022 - 2025', 'Sockie', 1],
  [/riola/i, '2025 - Present', 'BIR', 1],
]

assert.equal(catalog.presidents.length, 9)

for (const [match, service, nickname, refs] of TERMS) {
  const row = catalog.presidents.find((p) => match.test(p.name))
  assert.ok(row, `catalog must include ${match}`)
  assert.equal(row.service, service, row.name)
  assert.equal(row.nickname, nickname, row.name)
  assert.equal((row.references || []).length, refs, row.name)
  assert.ok(String(row.biography || '').trim(), `${row.name} biography`)
}

const missingBios = missingPresidentBioTranslations(catalog)
assert.deepEqual(missingBios, [], `missing president translations: ${JSON.stringify(missingBios)}`)

setCatalogTranslations(catalog.translations)
globalThis.window = globalThis.window || {}
for (const row of catalog.presidents) {
  for (const ui of ['fil', 'es', 'zh']) {
    window.pmLang = () => ui
    const out = presidentBioTranslation(row.biography, ui)
    assert.ok(out && out !== row.biography, `${row.name} ${ui} Information`)
    assert.match(out, /(?:\(|（)[A-Za-zÀ-ÖØ-öø-ÿ].+,\s*\d{4}/, `${row.name} ${ui} keeps citation`)
  }
}

const francisco = catalog.presidents.find((p) => /dela rosa/i.test(p.name))
assert.equal(francisco.name, 'Br. Francisco dela Rosa VI FSC')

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
