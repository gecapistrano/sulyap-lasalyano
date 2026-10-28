import assert from 'node:assert/strict'
import { accessionCodesFromLabel, catalogDetailUpgrade, catalogLightUrl, catalogModelSrc } from './catalog-models.js'

assert.deepEqual(accessionCodesFromLabel('AG028'), ['AG028'])
assert.deepEqual(accessionCodesFromLabel('AG028-029'), ['AG028', 'AG029'])
assert.deepEqual(accessionCodesFromLabel('AG028-AG029'), ['AG028', 'AG029'])
assert.deepEqual(accessionCodesFromLabel('ag059-060'), ['AG059', 'AG060'])

assert.equal(
  catalogLightUrl('/models/catalog/AB208.glb?v=meshopt1'),
  '/models/catalog/light/AB208.glb?v=light1',
)
assert.equal(catalogLightUrl('/models/catalog/light/AB208.glb?v=light1'), '')
assert.equal(catalogLightUrl('/media/models/AG013.glb'), '')
assert.equal(catalogLightUrl(''), '')
assert.equal(catalogModelSrc('/models/catalog/RD246.glb?v=meshopt1', 'RD246'), '/models/catalog/RD246.glb?v=meshopt1')
assert.equal(catalogModelSrc('https://example.supabase.co/storage/v1/object/public/RD246.glb', 'XX999'), '')
assert.equal(catalogModelSrc('/media/models/ZZ001.glb', 'ZZ001'), '')

assert.equal(catalogDetailUpgrade(false, { width: 1440 }), 'never')
assert.equal(catalogDetailUpgrade(true, { width: 1440 }), 'background')
assert.equal(catalogDetailUpgrade(true, { width: 390 }), 'zoom')
assert.equal(catalogDetailUpgrade(true, { width: 1440, deviceMemory: 2 }), 'never')
assert.equal(catalogDetailUpgrade(true, { width: 1440, saveData: true }), 'zoom')
assert.equal(catalogDetailUpgrade(true, { width: 1280, deviceMemory: 4 }), 'background')
assert.equal(catalogDetailUpgrade(true, { width: 390, deviceMemory: 4 }), 'zoom')

console.log('ok')
