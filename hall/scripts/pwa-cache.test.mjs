import assert from 'node:assert/strict'
import {
  classifyRequest,
  isCatalogModelPath,
  isQuotaError,
  navigationFallback,
  shouldPrecache,
} from './pwa-cache.mjs'

assert.equal(isCatalogModelPath('/models/catalog/AG001.glb'), true)
assert.equal(isCatalogModelPath('/models/catalog/light/AB208.glb'), true)
assert.equal(isCatalogModelPath('/models/catalog/AG001.glb?v=meshopt1'), false)
assert.equal(isCatalogModelPath('/models/model.onnx'), false)

assert.equal(shouldPrecache('models/catalog/AG001.glb'), false)
assert.equal(shouldPrecache('models/catalog/light/AB208.glb'), false)
assert.equal(shouldPrecache('models/catalog/light/manifest.json'), true)
assert.equal(shouldPrecache('models/model.onnx'), true)
assert.equal(shouldPrecache('vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm'), true)
assert.equal(shouldPrecache('vendor/three/addons/libs/meshopt_decoder.module.js'), true)
assert.equal(shouldPrecache('public/data/catalog.json'), true)
assert.equal(shouldPrecache('assets/catalog/AG001.png'), true)
assert.equal(shouldPrecache('scripts/pwa-cache.test.mjs'), false)
assert.equal(shouldPrecache('assets/icon-splash-screen3.mp4'), false)

assert.equal(navigationFallback('/'), '/index.html')
assert.equal(navigationFallback('/scan'), '/scan.html')
assert.equal(navigationFallback('/knowledge-graph'), '/knowledge-graph.html')
assert.equal(navigationFallback('/presidents/br-donato'), '/president.html')
assert.equal(navigationFallback('/curator'), '/curator.html')

assert.equal(
  classifyRequest({ url: 'https://hall.local/models/catalog/RD246.glb?v=meshopt1', method: 'GET' }),
  'model',
)
assert.equal(
  classifyRequest({ url: 'https://hall.local/models/catalog/light/AB208.glb?v=light1', method: 'GET' }),
  'model',
)
assert.equal(
  classifyRequest({ url: 'https://hall.local/scan', method: 'GET', mode: 'navigate' }),
  'navigate',
)
assert.equal(
  classifyRequest({ url: 'https://hall.local/styles/01-tokens.css?v=17', method: 'GET' }),
  'shell',
)

assert.equal(isQuotaError({ name: 'QuotaExceededError' }), true)
assert.equal(isQuotaError({ name: 'TypeError', message: 'no' }), false)
