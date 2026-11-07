import assert from 'node:assert/strict'
import {
  cachedCatalogTranslation,
  localizePresidentName,
  sanitizeTranslation,
  setCatalogTranslations,
  translateCatalogText,
} from './catalog-translate.mjs'

const source = 'Paperweight, designed with horse (cream) and gold chain'
const junk = 'Paperweight, dinisenyo na may kabayo (cream) at gintong chain\nEmail: admin@redavantgarde.com'
assert.equal(
  sanitizeTranslation(source, junk),
  'Paperweight, dinisenyo na may kabayo (cream) at gintong chain',
)
assert.equal(sanitizeTranslation(source, 'Email: admin@redavantgarde.com'), '')
assert.equal(sanitizeTranslation(source, 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS'), '')

globalThis.window = globalThis.window || {}
let fetched = false
globalThis.fetch = async () => {
  fetched = true
  throw new Error('network')
}

window.pmLang = () => 'en'
setCatalogTranslations({})
fetched = false
assert.equal(await translateCatalogText(source), source)
assert.equal(fetched, false)

window.pmLang = () => 'es'
setCatalogTranslations({
  es: { [source]: 'Peso de papel con caballo' },
})
fetched = false
assert.equal(await translateCatalogText(source), 'Peso de papel con caballo')
assert.equal(cachedCatalogTranslation(source), 'Peso de papel con caballo')
assert.equal(fetched, false)

setCatalogTranslations({})
fetched = false
assert.equal(await translateCatalogText(source), source)
assert.equal(fetched, false)

window.pmLang = () => 'es'
assert.equal(localizePresidentName('Br. Rafael S. Donato FSC'), 'Hermano Rafael S. Donato FSC')
window.pmLang = () => 'en'
assert.equal(localizePresidentName('Br. Rafael S. Donato FSC'), 'Br. Rafael S. Donato FSC')

console.log('ok')
