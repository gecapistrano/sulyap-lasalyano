import assert from 'node:assert/strict'
import { createScanZoom } from './zoom-control.mjs'

const z = createScanZoom()
z.apply(2.4)
assert.equal(Number(z.shown.toFixed(2)), 2.4)
assert.equal(z.label, '×2.4')

z.apply(3, { fromButton: true })
assert.equal(z.label, '×3')
assert.ok(z.shown < 3, 'button jump eases instead of snapping')
z.tick(320)
assert.equal(z.shown, 3)

z.apply(1, { fromButton: true })
assert.equal(z.label, '×1')
z.tick(80)
assert.ok(z.shown > 1 && z.shown < 3, '×3 to ×1 is one ease, not a stop at ×2')
assert.notEqual(z.label, '×2')
z.tick(320)
assert.equal(z.shown, 1)

console.log('ok')
