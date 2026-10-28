import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCatalogGraph } from './catalog-graph.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const catalog = JSON.parse(readFileSync(join(root, 'public/data/catalog.json'), 'utf8'))

const TERMS = [
  [/gonzalez|gonzales/i, '1978 - 1991'],
  [/donato/i, '1991 - 1994'],
  [/dizon/i, '1998 - 2003'],
  [/quebengco/i, '2003 - 2004'],
  [/luistro/i, '2004 - 2010'],
]

for (const [match, service] of TERMS) {
  const row = catalog.presidents.find((p) => match.test(p.name))
  assert.ok(row, `catalog must include ${match}`)
  assert.equal(row.service, service, row.name)
}

for (const row of catalog.presidents) {
  assert.doesNotMatch(row.name, /,(?=\s*(?:FSC|Jr\.?)\b)/, row.name)
}

const graph = buildCatalogGraph(catalog.presidents, [])
const starts = graph.nodes
  .filter((n) => n.type === 'president')
  .map((n) => Number(n.termStart) || 0)
assert.deepEqual(
  starts,
  [...starts].sort((a, b) => a - b),
  'timeline presidents must follow term-start order',
)
assert.equal(starts[0], 1978, 'earliest presidency on the timeline is 1978')

console.log('ok')
