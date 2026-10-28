import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

const runtime = [
  'scripts/13-scan.js',
  'scripts/15-kg-graph.js',
  'scripts/16-presidents.js',
  'scripts/17-browse.js',
  'scripts/kg-item-sheet.js',
  'scripts/catalog-models.js',
  'scripts/catalog-graph.mjs',
  'scripts/catalog-translate.mjs',
  'scripts/catalog-data.mjs',
  'scan.html',
  'knowledge-graph.html',
  'vercel.json',
  'serve.mjs',
]

const forbidden = ['onrender.com', 'supabase.co', 'mymemory.translated.net', 'api.mymemory']

for (const rel of runtime) {
  const text = read(rel)
  for (const needle of forbidden) {
    assert.equal(text.includes(needle), false, `${rel} still mentions ${needle}`)
  }
}

const catalog = JSON.parse(read('public/data/catalog.json'))
assert.ok(Array.isArray(catalog.presidents) && catalog.presidents.length > 0)
assert.ok(Array.isArray(catalog.artifacts) && catalog.artifacts.length > 0)
const media = []
for (const row of catalog.presidents) media.push(row.photo_url || '')
for (const row of catalog.artifacts) media.push(row.image_url || '', row.model_url || '')
const remote = media.filter((url) => /^https?:/i.test(url))
assert.deepEqual(remote, [])
