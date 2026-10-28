/**
 * One-shot copy of the public catalog into hall/public/data and hall/assets/catalog.
 * Run from hall/: node scripts/export-catalog.mjs
 * The site reads the written files. It does not call this URL.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { slugifyPresident } from './catalog-graph.mjs'
import { imageExtForType, sanitizeCatalog } from './catalog-file.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const API = process.env.CATALOG_EXPORT_URL || 'https://sulyap-lasalyano-api.onrender.com'
const SPLASH = '/assets/splash-logo.png?v=2'

async function getJson(pathname) {
  const res = await fetch(`${API}${pathname}`)
  if (!res.ok) throw new Error(`${pathname} ${res.status}`)
  return res.json()
}

async function mapPool(items, limit, worker) {
  const queue = items.slice()
  const runners = Array.from({ length: limit }, async () => {
    while (queue.length) await worker(queue.shift())
  })
  await Promise.all(runners)
}

async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return fs.statSync(dest).size
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const type = res.headers.get('content-type') || ''
  const buf = Buffer.from(await res.arrayBuffer())
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, buf)
  return { bytes: buf.length, type }
}

function modelFile(code) {
  if (!/^[A-Z0-9]+$/.test(code)) return ''
  const full = path.join(root, 'models', 'catalog', `${code}.glb`)
  return fs.existsSync(full) ? `/models/catalog/${code}.glb?v=meshopt1` : ''
}

const presidents = await getJson('/catalog/presidents')
const artifacts = await getJson('/catalog/artifacts?limit=2000&sort=id')
const gaps = []
const missingModels = []
const placeholders = []
let photoBytes = 0

if (!presidents.every((row) => !String(row.biography || '').trim())) {
  /* biographies present */
} else {
  gaps.push('President biographies were empty in the public catalog response. No biography text was added.')
}
gaps.push(
  'The public catalog does not include curator-only fields (remarks, published flag, llm_assist_enabled, created_at) or user accounts. Unpublished rows, if any, were not in the response.',
)
gaps.push(
  'Catalog wording was stored in English only. Per-language catalog translations were not in the database; they were requested live from MyMemory and were not copied.',
)

await mapPool(presidents, 4, async (row) => {
  const slug = slugifyPresident(row.name).replace(/[^a-z0-9-]/g, '')
  const url = String(row.photo_url || '')
  if (!slug || !url.startsWith('http')) {
    row.photo_url = ''
    gaps.push(`No photo URL for president ${row.name || row.id}`)
    return
  }
  const extGuess = path.extname(new URL(url).pathname).slice(1) || 'jpg'
  const dest = path.join(root, 'assets', 'catalog', 'presidents', `${slug}.${extGuess === 'jpeg' ? 'jpg' : extGuess}`)
  try {
    const saved = await download(url, dest)
    photoBytes += saved.bytes || saved
    const ext = path.extname(dest).slice(1)
    row.photo_url = `/assets/catalog/presidents/${slug}.${ext}`
  } catch (err) {
    const local = path.join(root, 'assets', 'presidents', `${slug}.jpg`)
    if (fs.existsSync(local)) {
      row.photo_url = `/assets/presidents/${slug}.jpg?v=3`
      gaps.push(`Could not download portrait for ${row.name}; kept the portrait already in assets/presidents.`)
    } else {
      row.photo_url = ''
      gaps.push(`Could not download portrait for ${row.name}: ${err.message}`)
    }
  }
})

let done = 0
await mapPool(artifacts, 8, async (row) => {
  const code = String(row.id_code || '').toUpperCase().replace(/\s+/g, '')
  row.id_code = code
  const image = String(row.image_url || '')
  if (!image || image.includes('/splash/splash-logo')) {
    row.image_url = SPLASH
    placeholders.push(code || String(row.id))
  } else if (image.startsWith('http')) {
    try {
      const res = await fetch(image)
      if (!res.ok) throw new Error(String(res.status))
      const type = res.headers.get('content-type') || ''
      const ext = imageExtForType(type) || 'png'
      const rel = `assets/catalog/${code}.${ext}`
      const dest = path.join(root, rel)
      const buf = Buffer.from(await res.arrayBuffer())
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.writeFileSync(dest, buf)
      photoBytes += buf.length
      row.image_url = `/${rel}`
    } catch (err) {
      row.image_url = ''
      gaps.push(`Image download failed for ${code}: ${err.message}`)
    }
  }
  const vendored = modelFile(code)
  const apiModel = String(row.model_url || '')
  if (vendored) row.model_url = vendored
  else {
    row.model_url = ''
    if (apiModel) missingModels.push(code)
  }
  done += 1
  if (done % 40 === 0) console.log(`[export] images ${done}/${artifacts.length}`)
})

if (placeholders.length) {
  gaps.push(
    `${placeholders.length} artifacts had no catalog photo in the response (placeholder splash logo): ${placeholders.join(', ')}`,
  )
}
if (missingModels.length) {
  gaps.push(`Model URL in the catalog but no file in hall/models/catalog: ${missingModels.join(', ')}`)
}
const emptyModels = artifacts.filter((row) => !row.model_url).map((row) => row.id_code)
gaps.push(`${emptyModels.length} artifacts have no 3D file in hall/models/catalog.`)

const doc = sanitizeCatalog({
  exportedAt: new Date().toISOString(),
  source: 'Public catalog response saved into this repository. The site reads this file.',
  gaps,
  presidents,
  artifacts,
})

const out = path.join(root, 'public', 'data', 'catalog.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`)
console.log(
  `[export] presidents ${doc.presidents.length}, artifacts ${doc.artifacts.length}, photo bytes ${photoBytes}, gaps ${doc.gaps.length}`,
)
