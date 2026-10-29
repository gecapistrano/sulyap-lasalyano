import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const stage = readFileSync(join(root, 'scripts/scan/model-stage.js'), 'utf8')
const scanCss = readFileSync(join(root, 'styles/11-scan.css'), 'utf8')
const kgCss = readFileSync(join(root, 'styles/12-kg.css'), 'utf8')
const presCss = readFileSync(join(root, 'styles/13-presidents.css'), 'utf8')

function luminance(hex) {
  const n = Number.parseInt(hex, 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

assert.doesNotMatch(
  stage,
  /setClearColor\(\s*0x000000\s*,\s*0\s*\)/,
  'stage canvas must not be a transparent black clear',
)

const clear = stage.match(/setClearColor\(\s*0x([0-9a-fA-F]{6})\s*,\s*(1(?:\.0)?)\s*\)/)
assert.ok(clear, 'stage canvas must clear to an opaque color')
const clearLum = luminance(clear[1])
assert.ok(
  clearLum >= 0.38 && clearLum <= 0.82,
  `clear color 0x${clear[1]} luminance ${clearLum.toFixed(3)} must sit in a mid-neutral band`,
)

assert.match(stage, /shownGlb/)
assert.match(stage, /glb === shownGlb/)
assert.match(stage, /matchModelCache/)
assert.match(stage, /\/models\/catalog\/light\//)
assert.match(stage, /MeshStandardMaterial|MeshLambertMaterial/)
assert.doesNotMatch(stage, /MeshBasicMaterial/)
assert.doesNotMatch(stage, /lights:\s*false/)

const fills = [...stage.matchAll(/new THREE\.DirectionalLight\(\s*0x[0-9a-fA-F]+\s*,\s*([0-9.]+)\s*\)/g)]
assert.ok(fills.length >= 2, 'need key and fill directional lights on the object')
const strongest = Math.max(...fills.map((m) => Number(m[1])))
const weakest = Math.min(...fills.map((m) => Number(m[1])))
assert.ok(strongest >= 1.2, 'key light must hit the object harder than the current 1.05')
assert.ok(weakest >= 0.55, 'fill light must lift the dark side of the object')
assert.match(stage, /new THREE\.AmbientLight\(\s*0x[0-9a-fA-F]+\s*,\s*(0\.(?:[7-9]\d*|1)|[1-9])/)

assert.doesNotMatch(presCss, /\.pres-item-stage\{[^}]*#07110c/)
assert.doesNotMatch(presCss, /\.pres-lightbox-stage\{[^}]*#0a140f/)
assert.doesNotMatch(kgCss, /\.kg-item-stage\{[^}]*rgba\(8,10,9/)
assert.doesNotMatch(scanCss, /\.scan-shell\.is-result\{[^}]*#0c0b0a/)

console.log('ok')
