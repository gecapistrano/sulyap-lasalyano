import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../models/catalog')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'light/manifest.json'), 'utf8'))
const MAX_BYTES = 50 * 1024 * 1024
const MAX_TRIS = 500_000

function triangles(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const jsonLen = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLen)))
  const accessors = json.accessors || []
  let tris = 0
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      if ((prim.mode ?? 4) !== 4) continue
      if (prim.indices == null) {
        const pos = prim.attributes && prim.attributes.POSITION
        tris += Math.floor(((accessors[pos] && accessors[pos].count) || 0) / 3)
      } else {
        tris += Math.floor(((accessors[prim.indices] && accessors[prim.indices].count) || 0) / 3)
      }
    }
  }
  return tris
}

assert.ok(manifest.reduced.length > 0)
for (const code of manifest.reduced) {
  const light = path.join(root, 'light', `${code}.glb`)
  const full = path.join(root, `${code}.glb`)
  assert.equal(fs.existsSync(light), true, code)
  assert.equal(fs.existsSync(full), true, code)
  const buf = fs.readFileSync(light)
  assert.ok(buf.length <= MAX_BYTES, code)
  const tris = triangles(buf)
  assert.ok(tris > 0 && tris <= MAX_TRIS, `${code} ${tris}`)
  const meta = manifest.models[code]
  assert.equal(meta.bytes, buf.length)
  assert.equal(meta.triangles, tris)
  assert.ok(meta.sourceTriangles > MAX_TRIS)
}
console.log('ok', manifest.reduced.length)
