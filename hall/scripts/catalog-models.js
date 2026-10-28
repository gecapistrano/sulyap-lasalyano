import { CATALOG_GLB_CODES } from './catalog-glb-ids.js?v=2'

const VENDORED_GLBS = new Set(
  (Array.isArray(CATALOG_GLB_CODES) ? CATALOG_GLB_CODES : []).map(function (code) {
    return String(code || '').trim().toUpperCase()
  }),
)

export function accessionCodesFromLabel(value) {
  const raw = String(value || '').trim().toUpperCase().replace(/\s+/g, '')
  if (!raw) return []
  const found = []
  const seen = new Set()
  const looks = (code) => /^[A-Z]{1,4}\d{1,4}$/.test(code)
  const add = (code) => {
    const item = String(code || '').trim().toUpperCase().replace(/\s+/g, '')
    if (!item || seen.has(item) || !looks(item)) return
    seen.add(item)
    found.push(item)
  }
  add(raw)
  let lastPrefix = ''
  for (const part of raw.split(/[-_/]+/)) {
    if (looks(part)) {
      lastPrefix = (part.match(/^[A-Z]+/) || [''])[0]
      add(part)
    } else if (lastPrefix && /^\d{1,4}$/.test(part)) {
      add(lastPrefix + part)
    }
  }
  return found
}

function firstVendoredCode(idCode) {
  const raw = String(idCode || '').trim().toUpperCase()
  const codes = raw ? [raw, ...accessionCodesFromLabel(raw)] : accessionCodesFromLabel(idCode)
  for (const code of codes) {
    if (VENDORED_GLBS.has(code)) return code
  }
  return ''
}

export function hasVendoredCatalogModel(idCode) {
  return Boolean(firstVendoredCode(idCode))
}

export function catalogModelSrc(modelUrl, idCode) {
  const vendored = firstVendoredCode(idCode)
  if (vendored) return `/models/catalog/${encodeURIComponent(vendored)}.glb?v=meshopt1`
  const value = typeof modelUrl === 'string' ? modelUrl.trim() : ''
  if (!value || /^https?:\/\//i.test(value)) return ''
  if (value.startsWith('/') && /\/models\/catalog\//i.test(value)) return value
  return ''
}

export function catalogLightUrl(modelUrl) {
  const value = String(modelUrl || '').trim()
  if (!value) return ''
  const noHash = value.split('#')[0]
  const path = noHash.split('?')[0]
  if (/\/models\/catalog\/light\//i.test(path)) return ''
  const match = path.match(/\/models\/catalog\/([A-Za-z0-9]+)\.glb$/i)
  if (!match) return ''
  return `/models/catalog/light/${encodeURIComponent(match[1].toUpperCase())}.glb?v=light1`
}

export function catalogDetailUpgrade(hasPreview, env = {}) {
  if (!hasPreview) return 'never'
  const width = Number(env.width) || 0
  const mem = env.deviceMemory
  if (typeof mem === 'number' && mem > 0 && mem <= 2) return 'never'
  const narrow = width > 0 && width < 720
  if (narrow || env.saveData) return 'zoom'
  return 'background'
}
