import assert from 'node:assert/strict'
import { bakeCatalogTranslations, collectCatalogStrings } from './bake-catalog-i18n.mjs'

const doc = {
  presidents: [{ biography: '', service: '1991 - 1994' }],
  artifacts: [
    { title: 'Plaque', description: 'A plaque.', subtitle: '' },
    { title: 'Plaque', description: 'Another.', subtitle: 'Award' },
  ],
}

assert.deepEqual(new Set(collectCatalogStrings(doc)), new Set(['1991 - 1994', 'Plaque', 'A plaque.', 'Another.', 'Award']))

const calls = []
const baked = await bakeCatalogTranslations(doc, async (source, target) => {
  calls.push(`${target}:${source}`)
  return `${target}-${source}`
})
assert.ok(baked.wrote > 0)
assert.equal(baked.translations.es.Plaque, 'es-Plaque')
assert.equal(baked.translations['zh-CN'].Plaque, 'zh-CN-Plaque')

const again = await bakeCatalogTranslations({ ...doc, translations: baked.translations }, async () => {
  throw new Error('should skip existing')
})
assert.equal(again.wrote, 0)
assert.ok(again.skipped > 0)
assert.equal(calls.length, baked.wrote)

console.log('ok')
