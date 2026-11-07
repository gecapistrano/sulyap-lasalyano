const IMAGE_URL = /^\/assets\/[A-Za-z0-9._/-]+\.(?:png|jpe?g|webp|gif|svg)(?:\?v=[\w.-]+)?$/
const MODEL_URL = /^\/models\/catalog\/[A-Z0-9]+\.glb(?:\?v=[\w.-]+)?$/

const LIMITS = {
  name: 200,
  service: 80,
  icon: 16,
  biography: 20000,
  nickname: 80,
  reference: 2000,
  title: 200,
  description: 20000,
  id_code: 32,
  owner_name: 200,
  year_acquired: 32,
  country_of_origin: 120,
  artifact_type: 120,
  subtitle: 200,
  tag: 80,
}

function clip(value, max) {
  return String(value ?? '').slice(0, max)
}

function localUrl(value, pattern, label) {
  const url = clip(value, 500).trim()
  if (!url) return ''
  if (!pattern.test(url) || url.includes('..')) {
    throw new Error(`Catalog ${label} must be a file in this repo`)
  }
  return url
}

function sanitizeTag(tag) {
  if (!tag || typeof tag !== 'object') return null
  const label = clip(tag.label, LIMITS.tag).trim()
  const slug = clip(tag.slug || label, LIMITS.tag)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  if (!label || !slug) return null
  const kind = ['year', 'owner', 'theme', 'manual'].includes(tag.kind) ? tag.kind : 'manual'
  const source = ['auto', 'manual', 'llm'].includes(tag.source) ? tag.source : 'manual'
  return { slug, label, kind, source }
}

function requireId(value) {
  const id = Number(value)
  if (!Number.isInteger(id) || id < 1) throw new Error('Catalog id must be a positive integer')
  return id
}

export function sanitizeCatalog(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Catalog document')
  const presidents = (Array.isArray(input.presidents) ? input.presidents : []).map((row) => ({
    id: requireId(row && row.id),
    name: clip(row && row.name, LIMITS.name).trim(),
    service: clip(row && row.service, LIMITS.service).trim(),
    nickname: clip(row && row.nickname, LIMITS.nickname).trim(),
    icon: clip(row && row.icon, LIMITS.icon).trim() || '👤',
    biography: clip(row && row.biography, LIMITS.biography).trim(),
    references: (Array.isArray(row && row.references) ? row.references : [])
      .map((item) => clip(item, LIMITS.reference).trim())
      .filter(Boolean)
      .slice(0, 40),
    photo_url: localUrl(row && row.photo_url, IMAGE_URL, 'photo'),
  }))
  if (presidents.some((row) => !row.name)) throw new Error('President name is required')

  const artifacts = (Array.isArray(input.artifacts) ? input.artifacts : []).map((row) => {
    const tags = []
    const seen = new Set()
    for (const tag of Array.isArray(row && row.tags) ? row.tags : []) {
      const clean = sanitizeTag(tag)
      if (!clean || seen.has(clean.slug)) continue
      seen.add(clean.slug)
      tags.push(clean)
    }
    const presidentId = row && row.president_id
    return {
      id: requireId(row && row.id),
      id_code: clip(row && row.id_code, LIMITS.id_code).trim().toUpperCase().replace(/\s+/g, ''),
      title: clip(row && row.title, LIMITS.title).trim(),
      description: clip(row && row.description, LIMITS.description).trim(),
      image_url: localUrl(row && row.image_url, IMAGE_URL, 'image'),
      model_url: localUrl(row && row.model_url, MODEL_URL, 'model'),
      owner_name: clip(row && row.owner_name, LIMITS.owner_name).trim(),
      year_acquired: clip(row && row.year_acquired, LIMITS.year_acquired).trim(),
      country_of_origin: clip(row && row.country_of_origin, LIMITS.country_of_origin).trim(),
      artifact_type: clip(row && row.artifact_type, LIMITS.artifact_type).trim(),
      subtitle: clip(row && row.subtitle, LIMITS.subtitle).trim(),
      icon: clip(row && row.icon, LIMITS.icon).trim() || '🏺',
      president_id: presidentId == null || presidentId === '' ? null : requireId(presidentId),
      tags,
    }
  })

  return {
    exportedAt: clip(input.exportedAt, 40),
    source: clip(input.source, 240),
    gaps: (Array.isArray(input.gaps) ? input.gaps : []).map((item) => clip(item, 400)).filter(Boolean).slice(0, 40),
    editedAt: clip(input.editedAt, 40),
    translations: sanitizeTranslations(input.translations),
    presidents,
    artifacts,
  }
}

function sanitizeTranslations(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {}
  const out = {}
  for (const [lang, bag] of Object.entries(input)) {
    const key = clip(lang, 12).trim()
    if (!key || !bag || typeof bag !== 'object' || Array.isArray(bag)) continue
    const clean = {}
    for (const [src, dst] of Object.entries(bag)) {
      const source = clip(src, LIMITS.description).trim()
      const translated = clip(dst, LIMITS.description).trim()
      if (source && translated) clean[source] = translated
    }
    if (Object.keys(clean).length) out[key] = clean
  }
  return out
}

const CATALOG_CODE_ALIASES = Object.freeze({
  AG185: 'AG186',
  FDR0010: 'FDR010',
})

export function catalogCodeKeys(code) {
  const needle = String(code || '').trim().toUpperCase().replace(/\s+/g, '')
  if (!needle) return []
  const alias = CATALOG_CODE_ALIASES[needle]
  return alias && alias !== needle ? [needle, alias] : [needle]
}

export function findArtifact(doc, code) {
  if (!doc) return null
  const rows = doc.artifacts || []
  for (const needle of catalogCodeKeys(code)) {
    const hit = rows.find((row) => String(row.id_code || '').toUpperCase() === needle)
    if (hit) return hit
  }
  return null
}

export function mediaUrls(doc) {
  const urls = []
  for (const row of doc?.presidents || []) urls.push(row.photo_url || '')
  for (const row of doc?.artifacts || []) urls.push(row.image_url || '', row.model_url || '')
  return urls
}

export function imageExtForType(contentType) {
  const type = String(contentType || '').toLowerCase()
  if (type.includes('png')) return 'png'
  if (type.includes('webp')) return 'webp'
  if (type.includes('gif')) return 'gif'
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg'
  return ''
}

export function catalogAssetPath(idCode, ext, { president = false } = {}) {
  const code = String(idCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const safeExt = imageExtForType(`image/${ext === 'jpg' ? 'jpeg' : ext}`)
  if (!code || !safeExt) throw new Error('Catalog image name')
  return president ? `assets/catalog/presidents/${code}.${safeExt}` : `assets/catalog/${code}.${safeExt}`
}
