import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '15-kg-graph.js'), 'utf8')
const build = src.slice(src.indexOf('function buildNode'), src.indexOf('function ensureArtifactLabel'))
assert.match(build, /presW = layout === 'timeline' \? 38 : 25/)
assert.match(build, /depthTest:\s*true/)
assert.doesNotMatch(build, /renderOrder:\s*40/)
assert.match(src, /var PRES_KEEP = 48/)
assert.match(src, /presKeep\(\) \+ 28/)
console.log('ok')
