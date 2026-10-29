import assert from 'node:assert/strict'
import {
  MODEL_CACHE,
  SCAN_CACHE,
  SCAN_URLS,
  classifyRequest,
  clearModelCache,
  countModelCache,
  countPackCached,
  isCatalogModelPath,
  isScanAssetPath,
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
assert.equal(shouldPrecache('models/model.onnx'), false)
assert.equal(shouldPrecache('vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm'), false)
assert.equal(shouldPrecache('vendor/onnxruntime-web/ort.wasm.min.js'), true)
assert.equal(shouldPrecache('vendor/3d-force-graph/3d-force-graph.min.js'), true)
assert.equal(shouldPrecache('vendor/three/addons/libs/meshopt_decoder.module.js'), true)
assert.equal(shouldPrecache('public/data/catalog.json'), true)
assert.equal(shouldPrecache('scripts/bake-catalog-i18n.mjs'), false)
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
assert.equal(
  classifyRequest({ url: 'https://hall.local/models/model.onnx?v=v147-yolov8s-20261022', method: 'GET' }),
  'scan',
)
assert.equal(
  classifyRequest({ url: 'https://hall.local/vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm', method: 'GET' }),
  'scan',
)
assert.equal(isScanAssetPath('/models/model.onnx'), true)
assert.equal(isScanAssetPath('/vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm'), true)
assert.equal(isScanAssetPath('/models/catalog/AG001.glb'), false)
assert.equal(SCAN_CACHE, 'sl-scan')
assert.ok(SCAN_URLS.includes('/models/model.onnx'))
assert.ok(SCAN_URLS.includes('/vendor/onnxruntime-web/ort-wasm-simd-threaded.wasm'))

assert.equal(isQuotaError({ name: 'QuotaExceededError' }), true)
assert.equal(isQuotaError({ name: 'TypeError', message: 'no' }), false)

function fakeCaches(urls) {
  const bags = new Map()
  if (urls) bags.set(MODEL_CACHE, urls.slice())
  return {
    async open(name) {
      if (!bags.has(name)) bags.set(name, [])
      const list = bags.get(name)
      return {
        keys: async () => list.map((url) => ({ url })),
      }
    },
    async delete(name) {
      return bags.delete(name)
    },
  }
}

const api = fakeCaches(['/models/catalog/RD244.glb', '/models/catalog/RD246.glb'])
assert.equal(await countModelCache(api), 2)
assert.equal(
  await countPackCached(
    ['/models/catalog/RD246.glb?v=meshopt1', '/models/catalog/AG001.glb?v=meshopt1'],
    api,
  ),
  1,
)
assert.equal(await clearModelCache(api), true)
assert.equal(await clearModelCache(api), false)
assert.equal(await countModelCache(api), 0)
assert.equal(await countModelCache(null), 0)
assert.equal(await countPackCached(['/models/catalog/RD246.glb?v=meshopt1'], api), 0)
