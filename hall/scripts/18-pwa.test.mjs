import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const hall = join(dirname(fileURLToPath(import.meta.url)), '..')
const pwa = readFileSync(join(hall, 'scripts/18-pwa.js'), 'utf8')
assert.match(pwa, /\.site-footer \.f-tile/)
assert.doesNotMatch(pwa, /kg-shell/)
assert.doesNotMatch(pwa, /pres-shell/)
assert.doesNotMatch(pwa, /scan-shell/)
assert.doesNotMatch(pwa, /document\.body\.append\(tools\)/)

const css = readFileSync(join(hall, 'styles/15-pwa.css'), 'utf8')
assert.doesNotMatch(css, /\.kg-page \.pwa-tools/)
assert.doesNotMatch(css, /\.pres-shell \.pwa-tools/)
assert.doesNotMatch(css, /\.scan-page \.pwa-tools/)
assert.match(pwa, /pwa-remove/)
assert.match(pwa, /clearModelCache/)
assert.match(pwa, /pwa\.download\.where/)
assert.match(pwa, /pwa\.remove\.confirm/)
assert.match(pwa, /not in Downloads/)
assert.match(css, /\.pwa-remove/)
assert.doesNotMatch(css, /text-transform:\s*uppercase/)
assert.doesNotMatch(css, /min-height:\s*48px/)

console.log('ok')
