/**
 * Shared artifact-sheet helpers: owner portrait, tag headings, related chips.
 * Tags are display-only; sibling artifacts under each tag are clickable.
 */
import { presidentPortraitSrc as hallPortraitSrc, shortPresidentLabel } from './catalog-graph.mjs?v=5'
import { catalogModelSrc, hasVendoredCatalogModel } from './catalog-models.js?v=6'

export const RELATED_LIMIT = 3

const KIND_ORDER = {
  year: 0,
  owner: 1,
  type: 2,
  country: 3,
  theme: 4,
  manual: 5,
}

function text(value) {
  return String(value == null ? '' : value).trim()
}

export function slugifyTag(label) {
  return text(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
}

export function presidentPortraitSrc(name) {
  return hallPortraitSrc(name)
}

export function normalizeTags(raw) {
  var out = []
  var seen = Object.create(null)
  if (!Array.isArray(raw)) return out
  for (var i = 0; i < raw.length; i++) {
    var tag = raw[i]
    if (!tag) continue
    var label = ''
    var slug = ''
    var kind = 'theme'
    if (typeof tag === 'string') {
      label = text(tag)
      slug = slugifyTag(label)
    } else {
      label = text(tag.label || tag.name || tag.slug)
      slug = text(tag.slug) || slugifyTag(label)
      kind = text(tag.kind) || 'theme'
    }
    if (!label || !slug || seen[slug]) continue
    seen[slug] = true
    out.push({ slug: slug, label: label, kind: kind })
  }
  return out
}

export function catalogItem(row) {
  if (!row || typeof row !== 'object') return null
  var code = text(row.rdCode || row.id_code || row.rd_code || row.code).toUpperCase()
  if (!code) return null
  return {
    code: code,
    title: text(row.name || row.title || row.label) || code,
    description: text(row.description),
    owner: text(row.owner || row.owner_name),
    year: text(row.year || row.year_acquired),
    type: text(row.type || row.artifact_type || row.category),
    country: text(row.country || row.country_of_origin || row.place),
    subtitle: text(row.subtitle),
    tags: row.tags,
    modelUrl: text(row.modelUrl || row.model_url || row.modelFile || row.glb),
  }
}

function pushTag(list, seen, label, kind) {
  var value = text(label)
  if (!value) return
  if (kind === 'year' && !/^(19|20)\d{2}$/.test(value)) return
  var slug = slugifyTag(value)
  if (!slug || seen[slug]) return
  seen[slug] = true
  list.push({ slug: slug, label: value, kind: kind || 'theme' })
}

function yearsFromItem(item) {
  var blob = [item.year, item.title, item.description].join(' ')
  return blob.match(/\b(?:19|20)\d{2}\b/g) || []
}

function typeFromTitle(item) {
  if (text(item.type)) return text(item.type)
  var title = (item.title || '').toLowerCase()
  var kinds = [
    ['letter opener', 'letter opener'],
    ['paperweight', 'paperweight'],
    ['medallion', 'medallion'],
    ['incense', 'incense burner'],
    ['candle holder', 'candle holder'],
    ['medal', 'medal'],
    ['coin', 'coin'],
    ['plate', 'plate'],
    ['vase', 'vase'],
    ['fan', 'fan'],
    ['clock', 'clock'],
    ['doll', 'doll'],
    ['mug', 'mug']
  ]
  var i
  for (i = 0; i < kinds.length; i++) {
    if (title.indexOf(kinds[i][0]) !== -1) return kinds[i][1]
  }
  return ''
}

export function tagsForItem(row) {
  var item = catalogItem(row) || row
  if (!item) return []
  var tags = normalizeTags(item.tags).filter(function (tag) {
    return tag.kind !== 'year' || /^(19|20)\d{2}$/.test(tag.label)
  })
  var seen = Object.create(null)
  var i
  for (i = 0; i < tags.length; i++) seen[tags[i].slug] = true
  var years = yearsFromItem(item)
  for (i = 0; i < years.length; i++) pushTag(tags, seen, years[i], 'year')
  pushTag(tags, seen, item.owner, 'owner')
  pushTag(tags, seen, typeFromTitle(item), 'type')
  pushTag(tags, seen, item.country, 'country')
  pushTag(tags, seen, item.subtitle, 'theme')
  tags.sort(function (a, b) {
    var da = KIND_ORDER[a.kind] == null ? 8 : KIND_ORDER[a.kind]
    var db = KIND_ORDER[b.kind] == null ? 8 : KIND_ORDER[b.kind]
    if (da !== db) return da - db
    return a.label.localeCompare(b.label)
  })
  return tags
}

export function headingForTag(tag, t) {
  var translate = t || function (_k, fallback) { return fallback }
  var kind = text(tag && tag.kind).toLowerCase()
  var label = text(tag && tag.label)
  if (kind === 'year') {
    return translate('scan.relatedYear', 'Acquired from year {year}:').replace('{year}', label)
  }
  if (kind === 'owner') {
    return translate('scan.relatedOwner', 'From {name}:').replace('{name}', shortPresidentLabel(label))
  }
  if (kind === 'type') {
    var article = /^[aeiou]/i.test(label) ? 'An' : 'A'
    return translate('scan.relatedType', '{article} {type}:')
      .replace('{article}', article)
      .replace('{type}', label.toLowerCase())
  }
  if (kind === 'country') {
    return translate('scan.relatedCountry', 'From {place}:').replace('{place}', label)
  }
  return translate('scan.relatedTheme', '{label}:').replace('{label}', label.replace(/:$/, ''))
}

function itemHasTag(item, tag) {
  if (!item || !tag) return false
  var slug = text(tag.slug) || slugifyTag(tag.label)
  var label = text(tag.label).toLowerCase()
  var kind = text(tag.kind).toLowerCase()
  var own = tagsForItem(item)
  var i
  for (i = 0; i < own.length; i++) {
    if (slug && own[i].slug === slug) return true
    if (label && text(own[i].label).toLowerCase() === label) return true
  }
  if (kind === 'year') {
    var years = yearsFromItem(item)
    for (i = 0; i < years.length; i++) {
      if (years[i].toLowerCase() === label || slugifyTag(years[i]) === slug) return true
    }
  }
  if (kind === 'type') {
    var inferred = typeFromTitle(item)
    if (inferred && (slugifyTag(inferred) === slug || inferred.toLowerCase() === label)) return true
  }
  var fields = [item.year, item.owner, item.type, item.country, item.subtitle]
  for (i = 0; i < fields.length; i++) {
    var value = text(fields[i])
    if (!value) continue
    if (slug && slugifyTag(value) === slug) return true
    if (label && value.toLowerCase() === label) return true
  }
  return false
}

function relatedHit(item) {
  return {
    code: item.code,
    title: item.title,
    owner: item.owner,
    modelUrl: hasVendoredCatalogModel(item.code)
      ? catalogModelSrc(item.modelUrl, item.code)
      : '',
  }
}

export function compareModelFirst(a, b) {
  var am = a && a.modelUrl ? 0 : 1
  var bm = b && b.modelUrl ? 0 : 1
  if (am !== bm) return am - bm
  return String((a && a.code) || '').localeCompare(String((b && b.code) || ''))
}

function sortRelatedHits(hits) {
  hits.sort(compareModelFirst)
}

function groupHasModel(group) {
  var items = (group && group.items) || []
  var i
  for (i = 0; i < items.length; i++) {
    if (items[i] && items[i].modelUrl) return true
  }
  return false
}

function kindRank(kind) {
  return KIND_ORDER[kind] == null ? 8 : KIND_ORDER[kind]
}

export function relatedGroups(source, catalog, t, limit) {
  var current = catalogItem(source)
  if (!current) return []
  var cap = Math.max(1, Math.min(RELATED_LIMIT, Number(limit) || RELATED_LIMIT))
  var pool = []
  var seenCode = Object.create(null)
  var rows = Array.isArray(catalog) ? catalog : []
  var i
  for (i = 0; i < rows.length; i++) {
    var mapped = catalogItem(rows[i])
    if (!mapped || mapped.code === current.code || seenCode[mapped.code]) continue
    if (!hasVendoredCatalogModel(mapped.code)) continue
    seenCode[mapped.code] = true
    pool.push(mapped)
  }
  pool.sort(function (a, b) { return a.code.localeCompare(b.code) })
  var tags = tagsForItem(current)
  var drafts = []
  for (i = 0; i < tags.length; i++) {
    var tag = tags[i]
    var hits = []
    var j
    for (j = 0; j < pool.length; j++) {
      if (!itemHasTag(pool[j], tag)) continue
      hits.push(relatedHit(pool[j]))
    }
    if (!hits.length) continue
    sortRelatedHits(hits)
    drafts.push({
      tag: tag,
      heading: headingForTag(tag, t),
      hits: hits,
      unique: hits.length,
      rank: kindRank(tag.kind),
    })
  }
  drafts.sort(function (a, b) {
    if (a.unique !== b.unique) return a.unique - b.unique
    if (a.rank !== b.rank) return b.rank - a.rank
    return a.heading.localeCompare(b.heading)
  })
  var claimed = Object.create(null)
  var groups = []
  for (i = 0; i < drafts.length; i++) {
    var draft = drafts[i]
    var items = []
    for (j = 0; j < draft.hits.length; j++) {
      var hit = draft.hits[j]
      if (claimed[hit.code]) continue
      claimed[hit.code] = true
      items.push(hit)
      if (items.length >= cap) break
    }
    if (!items.length) continue
    sortRelatedHits(items)
    groups.push({
      tag: draft.tag,
      heading: draft.heading,
      items: items,
      rank: draft.rank,
    })
  }
  groups.sort(function (a, b) {
    var am = groupHasModel(a) ? 0 : 1
    var bm = groupHasModel(b) ? 0 : 1
    if (am !== bm) return am - bm
    if (a.rank !== b.rank) return a.rank - b.rank
    return a.heading.localeCompare(b.heading)
  })
  for (i = 0; i < groups.length; i++) delete groups[i].rank
  return groups
}

function setPortrait(img, owner, alt) {
  if (!img) return
  var src = presidentPortraitSrc(owner)
  if (!src || !owner) {
    img.hidden = true
    img.removeAttribute('src')
    img.alt = ''
    return
  }
  img.hidden = false
  img.alt = alt || owner
  img.onerror = function () {
    img.hidden = true
    img.removeAttribute('src')
  }
  img.src = src
}

export function paintOwnerYear(opts) {
  var t = opts.t || function (_k, fallback) { return fallback }
  var owner = text(opts.owner)
  var year = text(opts.year)
  if (!/^(19|20)\d{2}$/.test(year)) {
    var yearHits = [opts.title, opts.description, year].join(' ').match(/\b(?:19|20)\d{2}\b/g)
    year = (yearHits && yearHits[0]) || ''
  }
  var presEl = opts.presEl
  var yearEl = opts.yearEl
  var photoEl = opts.photoEl
  var wrapEl = opts.wrapEl
  if (presEl) {
    presEl.textContent = owner
    presEl.hidden = !owner
  }
  if (yearEl) {
    yearEl.replaceChildren()
    if (year) {
      var kicker = document.createElement('span')
      kicker.className = 'sheet-owner__kicker'
      kicker.textContent = t('scan.yearAcquired', 'Year acquired')
      var value = document.createElement('span')
      value.className = 'sheet-owner__year-value'
      value.textContent = year
      yearEl.appendChild(kicker)
      yearEl.appendChild(value)
    }
    yearEl.hidden = !year
  }
  setPortrait(photoEl, owner, owner)
  if (wrapEl) wrapEl.hidden = !owner && !year
}

function prefetchModel(url) {
  var src = text(url)
  if (!src || typeof fetch !== 'function') return
  fetch(src, { mode: 'cors', credentials: 'omit', cache: 'force-cache' }).catch(function () {})
}

function disposeRelatedStages(host) {
  if (host) {
    host._relatedPreviewGen = (host._relatedPreviewGen || 0) + 1
    host._relatedPreviewPending = []
    host._relatedPreviewInflight = 0
  }
  var list = (host && host._relatedStages) || []
  for (var i = 0; i < list.length; i++) {
    if (list[i] && typeof list[i].dispose === 'function') list[i].dispose()
  }
  if (host) host._relatedStages = []
}

function pumpPreviews(host) {
  host._relatedPreviewPending = host._relatedPreviewPending || []
  host._relatedPreviewInflight = host._relatedPreviewInflight || 0
  while (host._relatedPreviewInflight < 1 && host._relatedPreviewPending.length) {
    var job = host._relatedPreviewPending.shift()
    host._relatedPreviewInflight += 1
    Promise.resolve(job()).then(function () {}, function () {}).then(function () {
      host._relatedPreviewInflight -= 1
      pumpPreviews(host)
    })
  }
}

function enqueuePreview(host, job) {
  host._relatedPreviewPending = host._relatedPreviewPending || []
  host._relatedPreviewPending.push(job)
  pumpPreviews(host)
}

function stageOpaque(el) {
  if (!el || !el.isConnected) return false
  if (el.clientWidth < 8 || el.clientHeight < 8) return false
  var node = el
  while (node && node.nodeType === 1) {
    var cs = getComputedStyle(node)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
    if (Number(cs.opacity) === 0) return false
    node = node.parentElement
  }
  return true
}

function whenStageReady(el, gen, host) {
  return new Promise(function (resolve) {
    if (stageOpaque(el)) {
      resolve(true)
      return
    }
    var done = false
    var ro = typeof ResizeObserver === 'function' ? new ResizeObserver(ping) : null
    var io = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(ping, { threshold: 0.01 })
      : null
    var mo = typeof MutationObserver === 'function' ? new MutationObserver(ping) : null
    function finish(ok) {
      if (done) return
      done = true
      if (ro) ro.disconnect()
      if (io) io.disconnect()
      if (mo) mo.disconnect()
      resolve(!!ok)
    }
    function ping() {
      if (host._relatedPreviewGen !== gen) {
        finish(false)
        return
      }
      if (stageOpaque(el)) finish(true)
    }
    if (ro) ro.observe(el)
    if (io) io.observe(el)
    if (mo) {
      var watch = el.closest('.scan-shell, .kg-page, .pres-page, dialog') || document.body
      mo.observe(watch, { attributes: true, attributeFilter: ['class'] })
      if (watch !== document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class'] })
    }
    setTimeout(function () {
      ping()
      if (!done) finish(stageOpaque(el))
    }, 12000)
  })
}

function snapPainted(canvas) {
  if (!canvas || canvas.width < 4 || canvas.height < 4) return false
  var ctx = canvas.getContext('2d')
  if (!ctx) return false
  var data
  try { data = ctx.getImageData(0, 0, canvas.width, canvas.height).data } catch (err) { return false }
  var i
  for (i = 0; i < data.length; i += 16) {
    if (Math.abs(data[i] - 198) > 14 || Math.abs(data[i + 1] - 193) > 14 || Math.abs(data[i + 2] - 184) > 14) {
      return true
    }
  }
  return false
}

function waitFrames(n) {
  return new Promise(function (resolve) {
    function step() {
      n -= 1
      if (n <= 0) resolve()
      else requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}

function waitUntilPainted(stage, el, gen, host) {
  var tries = 0
  function once() {
    if (host._relatedPreviewGen !== gen || !el.isConnected) return Promise.resolve(null)
    if (stage.resize) stage.resize()
    var snap = document.createElement('canvas')
    snap.className = 'sheet-related__snap'
    snap.setAttribute('aria-hidden', 'true')
    if (stage.capture) stage.capture(snap)
    if (snapPainted(snap)) return Promise.resolve(snap)
    tries += 1
    if (tries > 180) return Promise.resolve(null)
    return waitFrames(2).then(once)
  }
  return once()
}

function dropStage(host, stage) {
  var list = host._relatedStages || []
  host._relatedStages = list.filter(function (item) { return item !== stage })
  if (stage && stage.dispose) stage.dispose()
}

function paintRelatedPreview(el, url, createStage, gen, host) {
  prefetchModel(url)
  return whenStageReady(el, gen, host).then(function (ok) {
    if (!ok || host._relatedPreviewGen !== gen || !el.isConnected) return
    var stage = createStage(el, { sparkles: false, preview: true })
    if (!stage) return
    var ro = typeof ResizeObserver === 'function'
      ? new ResizeObserver(function () {
        if (stage.resize) stage.resize()
        if (stage.resume) stage.resume()
      })
      : null
    if (ro) {
      ro.observe(el)
      var prevDispose = stage.dispose
      stage.dispose = function () {
        ro.disconnect()
        if (typeof prevDispose === 'function') prevDispose.call(stage)
      }
    }
    host._relatedStages.push(stage)
    if (stage.resume) stage.resume()
    if (stage.resize) stage.resize()
    var shown = stage.show ? stage.show({ modelUrl: url }) : null
    return Promise.resolve(shown).then(function () {
      if (host._relatedPreviewGen !== gen) {
        dropStage(host, stage)
        return
      }
      return waitUntilPainted(stage, el, gen, host).then(function (snap) {
        if (host._relatedPreviewGen !== gen || !el.isConnected) {
          dropStage(host, stage)
          return
        }
        if (snap) {
          el.appendChild(snap)
          dropStage(host, stage)
        }
      })
    }).catch(function () {
      dropStage(host, stage)
    })
  })
}

export function renderRelatedSection(host, opts) {
  if (!host) return
  var t = (opts && opts.t) || function (_k, fallback) { return fallback }
  var code = text(opts && opts.code).toUpperCase()
  var groups = (opts && opts.groups) || []
  var onOpen = (opts && opts.onOpen) || function () {}
  var createStage = opts && opts.createStage
  disposeRelatedStages(host)
  host.replaceChildren()
  if (!code || !groups.length) {
    host.hidden = true
    return
  }
  host.hidden = false
  host._relatedPreviewGen = (host._relatedPreviewGen || 0) + 1
  var gen = host._relatedPreviewGen
  host._relatedPreviewPending = []
  host._relatedPreviewInflight = 0
  var title = document.createElement('h3')
  title.className = 'sheet-related__title'
  title.textContent = t('scan.relatedTo', 'Related to {code}').replace('{code}', code)
  host.appendChild(title)
  var stages = []
  for (var i = 0; i < groups.length; i++) {
    var group = groups[i]
    var block = document.createElement('div')
    block.className = 'sheet-related__group'
    var label = document.createElement('p')
    label.className = 'sheet-related__label'
    label.textContent = group.heading
    block.appendChild(label)
    var list = document.createElement('div')
    list.className = 'sheet-related__list'
    var items = group.items || []
    for (var j = 0; j < items.length; j++) {
      var item = items[j]
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'sheet-related__item'
      btn.setAttribute('data-code', item.code)
      btn.setAttribute('aria-label', [item.code, item.title].filter(Boolean).join(', '))
      var stageEl = document.createElement('div')
      stageEl.className = 'sheet-related__stage'
      stageEl.setAttribute('aria-hidden', 'true')
      var meta = document.createElement('span')
      meta.className = 'sheet-related__meta'
      var photo = document.createElement('img')
      photo.className = 'sheet-related__president'
      setPortrait(photo, item.owner, item.owner)
      var codeEl = document.createElement('strong')
      codeEl.className = 'sheet-related__code'
      codeEl.textContent = item.code
      meta.appendChild(photo)
      meta.appendChild(codeEl)
      btn.appendChild(stageEl)
      btn.appendChild(meta)
      btn.addEventListener('click', (function (nextCode) {
        return function (ev) {
          ev.preventDefault()
          onOpen(nextCode)
        }
      })(item.code))
      list.appendChild(btn)
      if (typeof createStage === 'function' && item.modelUrl) {
        prefetchModel(item.modelUrl)
        enqueuePreview(host, (function (el, url) {
          return function () {
            return paintRelatedPreview(el, url, createStage, gen, host)
          }
        })(stageEl, item.modelUrl))
      }
    }
    block.appendChild(list)
    host.appendChild(block)
  }
  host._relatedStages = stages
}
