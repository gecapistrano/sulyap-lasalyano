import assert from 'node:assert/strict'
import { createScanZoom, nextZoomStep } from './zoom-control.mjs'

const z = createScanZoom()
z.apply(2.4)
assert.equal(Number(z.shown.toFixed(2)), 2.4)
assert.equal(z.label, '×2.4')

z.apply(3, { fromButton: true })
assert.equal(z.shown, 3)
assert.equal(z.label, '×3')

z.apply(1, { fromButton: true })
assert.equal(z.shown, 1)
assert.equal(z.label, '×1')
assert.equal(nextZoomStep(1), 2)
assert.equal(nextZoomStep(3), 1)

console.log('ok')
