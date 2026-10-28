import assert from 'node:assert/strict'
import {
  cachedCatalogTranslation,
  localizePresidentName,
  sanitizeTranslation,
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

const store = new Map()
globalThis.sessionStorage = {
  getItem(key) {
    return store.has(key) ? store.get(key) : null
  },
  setItem(key, value) {
    store.set(key, String(value))
  },
  removeItem(key) {
    store.delete(key)
  },
}
globalThis.window = globalThis.window || {}
let online = true
Object.defineProperty(globalThis.navigator, 'onLine', {
  configurable: true,
  get() {
    return online
  },
})
let fetched = ''
globalThis.fetch = async (url) => {
  fetched = String(url)
  return {
    ok: true,
    async json() {
      return { responseData: { translatedText: 'Peso de papel con caballo' } }
    },
  }
}

window.pmLang = () => 'en'
fetched = 'no-fetch'
assert.equal(await translateCatalogText(source), source)
assert.equal(fetched, 'no-fetch')

window.pmLang = () => 'es'
fetched = ''
assert.equal(await translateCatalogText(source), 'Peso de papel con caballo')
assert.match(fetched, /mymemory\.translated\.net/)
assert.match(fetched, /langpair=en/)
assert.equal(cachedCatalogTranslation(source), 'Peso de papel con caballo')

fetched = 'no-fetch'
assert.equal(await translateCatalogText(source), 'Peso de papel con caballo')
assert.equal(fetched, 'no-fetch')

store.clear()
online = false
fetched = ''
assert.equal(await translateCatalogText(source), source)
assert.equal(fetched, '')

online = true
globalThis.fetch = async () => ({
  ok: true,
  async json() {
    return { responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' } }
  },
})
assert.equal(await translateCatalogText(source), source)

window.pmLang = () => 'es'
assert.equal(localizePresidentName('Br. Rafael S. Donato FSC'), 'Hno. Rafael S. Donato FSC')
window.pmLang = () => 'en'
assert.equal(localizePresidentName('Br. Rafael S. Donato FSC'), 'Br. Rafael S. Donato FSC')

console.log('ok')
