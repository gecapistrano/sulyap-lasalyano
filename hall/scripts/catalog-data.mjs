import { catalogCodeKeys, findArtifact } from './catalog-file.mjs?v=2'
import { setCatalogTranslations } from './catalog-translate.mjs?v=6'

const URL = '/public/data/catalog.json?v=6'
let pending = null

export function loadCatalog() {
  if (!pending) {
    pending = fetch(URL, { credentials: 'omit' }).then(async (res) => {
      if (!res.ok) throw new Error('catalog file')
      const data = await res.json()
      if (!data || !Array.isArray(data.presidents) || !Array.isArray(data.artifacts)) {
        throw new Error('catalog shape')
      }
      setCatalogTranslations(data.translations)
      return data
    })
  }
  return pending
}

export function resetCatalogCache() {
  pending = null
}

export { catalogCodeKeys, findArtifact }
