/**
 * Preview GLBs for hall/models/catalog/light/{CODE}.glb.
 *
 * Full files stay at hall/models/catalog/{CODE}.glb. A code is written here only
 * when the source mesh is over 500k triangles. The preview targets 200k triangles,
 * meshopt, 1024 JPEG textures. Smaller catalog files are served at the light URL
 * by falling back to the full file (see hall/serve.mjs and hall/vercel.json).
 *
 * Usage (repo root or hall/):
 *   node hall/scripts/build-light-models.mjs
 *   node hall/scripts/build-light-models.mjs --only AB208,RDI011
 *   node hall/scripts/build-light-models.mjs --force --jobs 2
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HALL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC_DIR = path.join(HALL, 'models/catalog')
const OUT_DIR = path.join(SRC_DIR, 'light')
const TARGET_TRIS = 200_000
const MAX_TRIS = 500_000
const MAX_BYTES = 50 * 1024 * 1024
const CLI_VERSION = '4.1.4'
const TOOL_DIR = path.join(os.tmpdir(), `sulyap-gltf-transform-${CLI_VERSION}`)

function triangleCount(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) return 0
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

function ensureCli() {
  const bin = path.join(TOOL_DIR, 'node_modules', '.bin', 'gltf-transform')
  if (fs.existsSync(bin)) return bin
  fs.mkdirSync(TOOL_DIR, { recursive: true })
  const install = spawnSync(
    'npm',
    ['install', '--prefix', TOOL_DIR, `--silent`, `@gltf-transform/cli@${CLI_VERSION}`],
    { stdio: 'inherit' },
  )
  if (install.status !== 0) throw new Error('gltf-transform install failed')
  if (!fs.existsSync(bin)) throw new Error(`missing ${bin}`)
  return bin
}

function runOptimize(bin, src, dest, ratio, error) {
  return new Promise((resolve, reject) => {
    const args = [
      'optimize',
      src,
      dest,
      '--compress', 'meshopt',
      '--simplify', 'true',
      '--simplify-ratio', String(ratio),
      '--simplify-error', String(error),
      '--simplify-lock-border', 'false',
      '--texture-compress', 'false',
      '--texture-size', '1024',
      '--palette', 'false',
      '--instance', 'false',
      '--flatten', 'false',
      '--join', 'false',
    ]
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    child.stderr.on('data', (chunk) => {
      err += chunk.toString()
    })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(err.trim() || `gltf-transform exit ${code}`))
    })
  })
}

async function simplifyOne(bin, src, dest, sourceTris) {
  const attempts = [
    { ratio: Math.min(0.95, TARGET_TRIS / sourceTris), error: 0.02 },
    { ratio: Math.min(0.5, (TARGET_TRIS * 0.75) / sourceTris), error: 0.05 },
    { ratio: Math.min(0.2, (TARGET_TRIS * 0.5) / sourceTris), error: 0.1 },
  ]
  let lastTris = sourceTris
  let lastBytes = fs.statSync(src).size
  for (const attempt of attempts) {
    await runOptimize(bin, src, dest, attempt.ratio, attempt.error)
    const buf = fs.readFileSync(dest)
    lastBytes = buf.length
    lastTris = triangleCount(buf)
    if (lastTris > 0 && lastTris <= MAX_TRIS && lastBytes <= MAX_BYTES) {
      return { triangles: lastTris, bytes: lastBytes }
    }
  }
  throw new Error(`preview still ${lastTris} tris / ${lastBytes} bytes`)
}

async function mapPool(items, limit, worker) {
  const queue = items.slice()
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (queue.length) {
      const item = queue.shift()
      await worker(item)
    }
  })
  await Promise.all(runners)
}

function parseArgs(argv) {
  const out = { only: null, force: false, jobs: 2 }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--force') out.force = true
    else if (arg === '--jobs') out.jobs = Math.max(1, Number(argv[++i]) || 2)
    else if (arg === '--only') out.only = new Set(String(argv[++i] || '').split(',').map((code) => code.trim().toUpperCase()).filter(Boolean))
  }
  return out
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const bin = ensureCli()
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const sources = fs.readdirSync(SRC_DIR).filter((name) => name.endsWith('.glb')).sort()
  const jobs = []
  for (const name of sources) {
    const code = name.slice(0, -4).toUpperCase()
    if (args.only && !args.only.has(code)) continue
    const src = path.join(SRC_DIR, name)
    const buf = fs.readFileSync(src)
    const tris = triangleCount(buf)
    if (tris <= MAX_TRIS) continue
    jobs.push({ code, src, tris, bytes: buf.length, dest: path.join(OUT_DIR, `${code}.glb`) })
  }

  const models = {}
  const failures = []
  await mapPool(jobs, args.jobs, async (job) => {
    if (!args.force && fs.existsSync(job.dest)) {
      const existing = fs.readFileSync(job.dest)
      const tris = triangleCount(existing)
      if (tris > 0 && tris <= MAX_TRIS && existing.length <= MAX_BYTES) {
        models[job.code] = {
          bytes: existing.length,
          triangles: tris,
          sourceBytes: job.bytes,
          sourceTriangles: job.tris,
        }
        console.log(`keep ${job.code}  ${tris} tris`)
        return
      }
    }
    const tmp = path.join(OUT_DIR, `.${job.code}.${process.pid}.glb`)
    try {
      const result = await simplifyOne(bin, job.src, tmp, job.tris)
      fs.renameSync(tmp, job.dest)
      models[job.code] = {
        bytes: result.bytes,
        triangles: result.triangles,
        sourceBytes: job.bytes,
        sourceTriangles: job.tris,
      }
      console.log(
        `light ${job.code}  ${job.tris} -> ${result.triangles} tris  ${(job.bytes / 1048576).toFixed(2)} -> ${(result.bytes / 1048576).toFixed(2)} MB`,
      )
    } catch (err) {
      failures.push(`${job.code}: ${err.message}`)
      console.error(`fail ${job.code}: ${err.message}`)
      if (fs.existsSync(tmp)) fs.rmSync(tmp, { force: true })
    }
  })

  if (failures.length) {
    console.error(failures.join('\n'))
    process.exitCode = 1
    return
  }

  const reduced = Object.keys(models).sort()
  const manifest = {
    previewTriangles: TARGET_TRIS,
    maxTriangles: MAX_TRIS,
    reduced,
    models,
  }
  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  const lightBytes = reduced.reduce((sum, code) => sum + models[code].bytes, 0)
  console.log(`reduced ${reduced.length}  light ${(lightBytes / 1048576).toFixed(1)} MB`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
