import assert from 'node:assert/strict'
import { accessionCodesFromLabel } from './catalog-models.js'

assert.deepEqual(accessionCodesFromLabel('AG028'), ['AG028'])
assert.deepEqual(accessionCodesFromLabel('AG028-029'), ['AG028', 'AG029'])
assert.deepEqual(accessionCodesFromLabel('AG028-AG029'), ['AG028', 'AG029'])
assert.deepEqual(accessionCodesFromLabel('ag059-060'), ['AG059', 'AG060'])
console.log('ok')
