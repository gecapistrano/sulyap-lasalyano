/**
 * Fail the static deploy/build if Live Scan model or ORT WASM assets are missing.
 * Root cause of production "Could not load the recognition model" is often a deploy
 * without models/ + vendor/onnxruntime-web/ (they must ship with this folder).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const required = [
  'models/model.onnx',
  'models/labels.txt',
  'vendor/onnxruntime-web/ort.wasm.min.js',
  'vendor/onnxruntime-web/ort-wasm-simd-threaded.mjs',
  'vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm',
]

const missing = required.filter((rel) => !fs.existsSync(path.join(root, rel)))
if (missing.length) {
  console.error('[check-scan-assets] Missing required Live Scan files:')
  for (const rel of missing) console.error('  -', rel)
  console.error('Live Scan assets must stay in this site: models/ and vendor/onnxruntime-web/.')
  process.exit(1)
}

const modelPath = path.join(root, 'models/model.onnx')
const modelSize = fs.statSync(modelPath).size
const MIN_MODEL_BYTES = 1_000_000
if (modelSize < MIN_MODEL_BYTES) {
  console.error(
    `[check-scan-assets] models/model.onnx is only ${modelSize} bytes (expected ≥ ${MIN_MODEL_BYTES}). ` +
      'Re-run: node scripts/sync-scan-assets.mjs',
  )
  process.exit(1)
}

const labels = fs
  .readFileSync(path.join(root, 'models/labels.txt'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean)

const catalogDir = path.join(root, 'models/catalog')
let catalogNames = []
try {
  catalogNames = fs.readdirSync(catalogDir).filter((name) => name.toLowerCase().endsWith('.glb'))
} catch {
  catalogNames = []
}
if (!catalogNames.length) {
  console.error('[check-scan-assets] models/catalog has no .glb files.')
  console.error('Live Scan and the Knowledge Graph load /models/catalog/{CODE}.glb from this folder.')
  process.exit(1)
}

const POINTER_PREFIX = 'version https://git-lfs.github.com/spec/v1'
const pointers = []
const invalid = []
for (const name of catalogNames) {
  const fd = fs.openSync(path.join(catalogDir, name), 'r')
  const buf = Buffer.alloc(48)
  let n = 0
  try {
    n = fs.readSync(fd, buf, 0, buf.length, 0)
  } finally {
    fs.closeSync(fd)
  }
  const head = buf.subarray(0, n).toString('utf8')
  if (head.startsWith(POINTER_PREFIX)) {
    pointers.push(name)
    continue
  }
  if (n < 4 || buf.subarray(0, 4).toString('ascii') !== 'glTF') invalid.push(name)
}
if (pointers.length || invalid.length) {
  if (pointers.length) {
    console.error(
      `[check-scan-assets] ${pointers.length} catalog GLB(s) are Git LFS pointers, not model bytes.`,
    )
    console.error(
      'Local: git lfs install && git lfs pull. Vercel hall project: Settings → Git → Git Large File Storage, then redeploy.',
    )
    for (const name of pointers.slice(0, 8)) console.error('  -', name)
    if (pointers.length > 8) console.error(`  - … ${pointers.length - 8} more`)
  }
  if (invalid.length) {
    console.error(`[check-scan-assets] ${invalid.length} catalog file(s) are not glTF binaries:`)
    for (const name of invalid.slice(0, 8)) console.error('  -', name)
  }
  process.exit(1)
}

console.log(
  `[check-scan-assets] OK — model.onnx ${(modelSize / (1024 * 1024)).toFixed(1)}MB, ${labels.length} labels, ${catalogNames.length} catalog GLBs`,
)
