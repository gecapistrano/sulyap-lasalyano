import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const js = readFileSync(join(root, 'scripts/13-scan.js'), 'utf8')
const css = readFileSync(join(root, 'styles/11-scan.css'), 'utf8')

const helperStart = js.indexOf('function visibleScanOutline')
const phaseStart = js.indexOf('function scanMonitorPhase')
const phaseEnd = js.indexOf('function paintScanMonitor')
assert.ok(helperStart >= 0 && phaseStart > helperStart && phaseEnd > phaseStart, 'scanMonitorPhase must exist')
const phase = js.slice(helperStart, phaseEnd)
assert.match(
  phase,
  /scan-outline:not\(\.is-leaving\)/,
  'Found label must wait until a green outline is already in the overlay',
)
assert.match(phase, /if \(visibleScanOutline\(\)\) return 'found'/)
assert.doesNotMatch(
  phase,
  /tracks\.find\(\(tr\) => tr\.locked/,
  'Found must not fire from a locked track before the overlay box exists',
)

const finStart = js.indexOf('} finally {')
const finEnd = js.indexOf('scheduleNext(nextDelay)', finStart)
assert.ok(finStart >= 0 && finEnd > finStart, 'inference finally must exist')
const fin = js.slice(finStart, finEnd)
assert.match(fin, /renderOverlay\(\)/, 'Box must be painted in the same inference turn as the monitor')
assert.ok(
  fin.indexOf('renderOverlay()') < fin.indexOf('paintScanMonitor()'),
  'Green box must be in the overlay before the Found label paints',
)

assert.doesNotMatch(
  js,
  /if \(!tr\.display\) \{\s*tr\.display = copyBox\(pred\)\s*continue/,
  'First display box must be usable this frame, not skipped',
)

const outline = css.match(/\.scan-outline\{[^}]+\}/)
assert.ok(outline, '.scan-outline rule must exist')
assert.match(
  outline[0],
  /animation:\s*none/,
  'Green box must appear immediately, not fade in after the Found label',
)
assert.doesNotMatch(css, /animation:scan-outline-in \.18s/)

assert.match(js, /is-unlisted/)
assert.match(js, /Recognized \$\{code\}! But it's not in the 3D collection/)
assert.match(css, /\.scan-outline\.is-unlisted\{[^}]*pointer-events:\s*none/)

console.log('ok')
