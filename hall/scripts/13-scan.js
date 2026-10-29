/**
 * Live Scan page controller — camera + YOLOv8 lock outlines + info sheet.
 * Ported from frontend ARCamera / DetectionOverlay / InfoSheet into vanilla JS for the static site.
 */
import {
  analyzeFrameSignals,
  classifyRdItemsFrame,
  getRdModelClasses,
  mapModelBoxToOverlayPercent,
  MODEL_INPUT_SIZE,
  nmsDetections,
  preloadRdScanner,
} from './scan/rd-classifier.js?v=8'
import { createScanZoom, nextZoomStep } from './scan/zoom-control.mjs?v=2'
import { createModelStage, prefetchCatalogModel } from './scan/model-stage.js?v=26'
import { accessionCodesFromLabel, catalogModelSrc } from './catalog-models.js?v=9'
import { catalogCodeKeys, findArtifact, loadCatalog } from './catalog-data.mjs?v=3'
import { relatedGroups, paintOwnerYear, renderRelatedSection } from './related-panel.js?v=13'
import {
  cachedCatalogTranslation,
  localizePresidentName,
  translateCatalogFields,
} from './catalog-translate.mjs?v=3'

const MIN_CANDIDATE_CONFIDENCE = 0.25
const POSSIBLE_MATCH_WAIT_MS = 3000
const POSSIBLE_MATCH_SCORE = 0.35
const MIN_LOCK_CONFIDENCE = 0.55
const MIN_LOCK_MARGIN = 0.12
const LOCK_HITS = 3
const FAST_LOCK_CONFIDENCE = 0.7
const FAST_LOCK_MARGIN = 0.18
const FAST_LOCK_HITS = 2
const INFERENCE_GAP_MS = 48
const IDLE_GAP_MS = 140
const TRACKING_GAP_MS = 16
const SCENE_CHANGE = 12
const HAND_REJECT_MAX_CONFIDENCE = 0.5
const HANDLIKE_SKIN_RATIO = 0.42
const HANDLIKE_EDGE_DENSITY = 0.08
const TRACK_MISS_TOLERANCE = 4
const LOCKED_MISS_TOLERANCE = 2
const LOCK_HOLD_CONFIDENCE = MIN_LOCK_CONFIDENCE * 0.8
const LOCKED_MATCH_IOU = 0.2
const CANDIDATE_MATCH_IOU = 0.26
const LOCKED_AREA_MIN = 0.28
const LOCKED_AREA_MAX = 2.6
const LOCKED_MAX_CENTER_JUMP = 1.25
const TRACK_TAU_LOCKED_MS = 12
const TRACK_TAU_FREE_MS = 26
const PREDICT_MAX_MS = 240
const VEL_SMOOTH = 0.62
const SCAN_TIP_KEYS = ['scan.tip1', 'scan.tip2', 'scan.tip3', 'scan.tip4']
const CENTER_CROP_FRAC = 0.6

/** English fallbacks for camera overlay copy (resolved via t() on every render / langchange). */
const CAMERA_MSG_FALLBACKS = {
  'scan.denied': 'Please allow camera access to scan artifacts.',
  'scan.notFound': 'No camera was found on this device.',
  'scan.inUse': 'Camera may be in use by another tab. Close other tabs and try again.',
  'scan.failed': 'Camera access failed. Try again.',
  'scan.unsupported': 'Camera is not supported in this browser.',
}

function cameraMsg(key) {
  return t(key, CAMERA_MSG_FALLBACKS[key] || '')
}

function t(key, fallback) {
  if (typeof window.pmLookup === 'function') {
    const looked = window.pmLookup(key)
    if (looked != null) return String(looked)
  }
  const lang = (typeof window.pmLang === 'function' && window.pmLang()) || 'en'
  const dict = (window.T && (window.T[lang] || window.T.en)) || {}
  const v = dict[key] ?? (window.T && window.T.en && window.T.en[key])
  return v != null ? String(v) : (fallback != null ? String(fallback) : key)
}

function currentLang() {
  return (typeof window.pmLang === 'function' && window.pmLang()) || 'en'
}

function boxIoU(a, b) {
  if (!a || !b) return 0
  const ax1 = a.cx - a.w / 2
  const ay1 = a.cy - a.h / 2
  const ax2 = a.cx + a.w / 2
  const ay2 = a.cy + a.h / 2
  const bx1 = b.cx - b.w / 2
  const by1 = b.cy - b.h / 2
  const bx2 = b.cx + b.w / 2
  const by2 = b.cy + b.h / 2
  const ix1 = Math.max(ax1, bx1)
  const iy1 = Math.max(ay1, by1)
  const ix2 = Math.min(ax2, bx2)
  const iy2 = Math.min(ay2, by2)
  const iw = Math.max(0, ix2 - ix1)
  const ih = Math.max(0, iy2 - iy1)
  const inter = iw * ih
  const union = a.w * a.h + b.w * b.h - inter
  return union > 0 ? inter / union : 0
}

function copyBox(box) {
  return { cx: box.cx, cy: box.cy, w: box.w, h: box.h }
}

function lerpBox(from, to, t) {
  return {
    cx: from.cx + (to.cx - from.cx) * t,
    cy: from.cy + (to.cy - from.cy) * t,
    w: from.w + (to.w - from.w) * t,
    h: from.h + (to.h - from.h) * t,
  }
}

function predictBox(track, now) {
  const age = Math.max(0, Math.min(PREDICT_MAX_MS, now - (track.updatedAt || now)))
  return {
    cx: track.box.cx + (track.vx || 0) * age,
    cy: track.box.cy + (track.vy || 0) * age,
    w: Math.max(4, track.box.w + (track.vw || 0) * age),
    h: Math.max(4, track.box.h + (track.vh || 0) * age),
  }
}

function velocityFromBoxes(prev, next, dt, prevVx, prevVy, prevVw, prevVh) {
  if (!(dt > 8 && dt < 420)) {
    return {
      vx: (prevVx || 0) * 0.82,
      vy: (prevVy || 0) * 0.82,
      vw: (prevVw || 0) * 0.82,
      vh: (prevVh || 0) * 0.82,
    }
  }
  const mix = VEL_SMOOTH
  const keep = 1 - mix
  return {
    vx: (prevVx || 0) * keep + ((next.cx - prev.cx) / dt) * mix,
    vy: (prevVy || 0) * keep + ((next.cy - prev.cy) / dt) * mix,
    vw: (prevVw || 0) * keep + ((next.w - prev.w) / dt) * mix,
    vh: (prevVh || 0) * keep + ((next.h - prev.h) / dt) * mix,
  }
}

function isKnownClass(knownSet, className) {
  if (!knownSet || knownSet.size === 0) return true
  return knownSet.has(className)
}

function computeLocked(track) {
  const conf = Number(track.confidence ?? 0)
  const margin = Number(track.margin ?? 0)
  const hits = Number(track.hits ?? 0)
  if (track.locked) {
    return conf >= LOCK_HOLD_CONFIDENCE && hits >= LOCK_HITS - 1
  }
  const fast =
    conf >= FAST_LOCK_CONFIDENCE && margin >= FAST_LOCK_MARGIN && hits >= FAST_LOCK_HITS
  const steady = conf >= MIN_LOCK_CONFIDENCE && margin >= MIN_LOCK_MARGIN && hits >= LOCK_HITS
  return fast || steady
}

function boxArea(box) {
  return Math.max(0, Number(box?.w || 0) * Number(box?.h || 0))
}

function boxesFollowSameObject(prev, next, locked) {
  if (!prev || !next) return false
  const a0 = boxArea(prev)
  const a1 = boxArea(next)
  if (!(a0 > 0 && a1 > 0)) return false
  if (locked) {
    const ratio = a1 / a0
    if (ratio < LOCKED_AREA_MIN || ratio > LOCKED_AREA_MAX) return false
    const jump = Math.hypot(prev.cx - next.cx, prev.cy - next.cy)
    const span = Math.max(prev.w, prev.h, next.w, next.h, 8)
    if (jump > span * LOCKED_MAX_CENTER_JUMP) return false
  }
  return true
}

function smoothDetectionTracks(prevTracks, rawDetections, knownSet, now = performance.now()) {
  const incoming = (rawDetections || []).filter(
    (d) =>
      d?.box &&
      isKnownClass(knownSet, d.className) &&
      Number(d.confidence ?? 0) >= MIN_CANDIDATE_CONFIDENCE,
  )
  const matchedPrev = new Set()
  const next = []
  let nextId = prevTracks.reduce((m, tr) => Math.max(m, tr.trackNum || 0), 0) + 1

  for (const det of incoming) {
    let bestIdx = -1
    let bestIoU = 0.18
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < prevTracks.length; i += 1) {
        if (matchedPrev.has(i)) continue
        const prev = prevTracks[i]
        if (pass === 0 && prev.className !== det.className) continue
        if (pass === 1 && prev.locked) continue
        const expected = prev.locked ? predictBox(prev, now) : prev.box
        const iou = boxIoU(expected, det.box)
        const minIou = pass === 0
          ? (prev.locked ? LOCKED_MATCH_IOU : CANDIDATE_MATCH_IOU)
          : 0.42
        if (
          iou >= minIou &&
          iou > bestIoU &&
          boxesFollowSameObject(expected, det.box, Boolean(prev.locked) && pass === 0)
        ) {
          bestIoU = iou
          bestIdx = i
        }
      }
      if (bestIdx >= 0) break
    }

    if (bestIdx >= 0) {
      matchedPrev.add(bestIdx)
      const prev = prevTracks[bestIdx]
      const sameClass = prev.className === det.className
      const follow = prev.locked ? 0.22 : 0.55
      const lead = 1 - follow
      const box = {
        cx: prev.box.cx * follow + det.box.cx * lead,
        cy: prev.box.cy * follow + det.box.cy * lead,
        w: prev.box.w * follow + det.box.w * lead,
        h: prev.box.h * follow + det.box.h * lead,
      }
      const dt = now - (prev.updatedAt || now)
      const vel = velocityFromBoxes(prev.box, box, dt, prev.vx, prev.vy, prev.vw, prev.vh)
      const detConf = Number(det.confidence ?? 0)
      const prevConf = Number(prev.confidence ?? 0)
      const blended = {
        ...det,
        box,
        confidence: Math.max(detConf, prevConf * 0.85),
        margin: Math.max(Number(det.margin ?? 0), Number(prev.margin ?? 0) * 0.8),
        trackId: prev.trackId,
        trackNum: prev.trackNum,
        hits: sameClass ? prev.hits + 1 : 1,
        miss: 0,
        firstSeenAt: sameClass ? (prev.firstSeenAt || now) : now,
        bestScore: sameClass ? Math.max(Number(prev.bestScore || 0), detConf) : detConf,
        locked: Boolean(prev.locked) && sameClass,
        display: prev.display || copyBox(box),
        updatedAt: now,
        vx: vel.vx,
        vy: vel.vy,
        vw: vel.vw,
        vh: vel.vh,
      }
      blended.locked = computeLocked(blended)
      const pred = predictBox(blended, performance.now())
      blended.display = prev.display
        ? lerpBox(prev.display, pred, blended.locked ? 0.72 : 0.45)
        : copyBox(pred)
      next.push(blended)
    } else {
      const created = {
        ...det,
        trackId: `t-${nextId}`,
        trackNum: nextId,
        hits: 1,
        miss: 0,
        firstSeenAt: now,
        bestScore: Number(det.confidence ?? 0),
        locked: false,
        display: copyBox(det.box),
        updatedAt: now,
        vx: 0,
        vy: 0,
        vw: 0,
        vh: 0,
      }
      created.locked = computeLocked(created)
      next.push(created)
      nextId += 1
    }
  }

  for (let i = 0; i < prevTracks.length; i += 1) {
    if (matchedPrev.has(i)) continue
    const prev = prevTracks[i]
    const miss = (prev.miss || 0) + 1
    const maxMiss = prev.locked ? LOCKED_MISS_TOLERANCE : TRACK_MISS_TOLERANCE
    if (miss <= maxMiss) {
      next.push({
        ...prev,
        miss,
        hits: prev.hits,
        locked: prev.locked && miss <= LOCKED_MISS_TOLERANCE,
        vx: (prev.vx || 0) * 0.88,
        vy: (prev.vy || 0) * 0.88,
        vw: (prev.vw || 0) * 0.88,
        vh: (prev.vh || 0) * 0.88,
      })
    }
  }
  return next
}

function visibleOverlayFraction(mapped) {
  if (!mapped) return 0
  const x1 = Math.max(0, mapped.left)
  const y1 = Math.max(0, mapped.top)
  const x2 = Math.min(100, mapped.left + mapped.width)
  const y2 = Math.min(100, mapped.top + mapped.height)
  const vis = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
  const area = Math.max(1e-6, mapped.width * mapped.height)
  return vis / area
}

function isMostlyOnScreen(mapped) {
  if (!mapped) return false
  if (mapped.width < 2 || mapped.height < 2) return false
  const cx = mapped.left + mapped.width / 2
  const cy = mapped.top + mapped.height / 2
  if (cx < 0 || cx > 100 || cy < 0 || cy > 100) return false
  return visibleOverlayFraction(mapped) >= 0.22
}

function isBoxOnModelScreen(box) {
  if (!box) return false
  const visW = Math.max(0, Math.min(MODEL_INPUT_SIZE, box.cx + box.w / 2) - Math.max(0, box.cx - box.w / 2))
  const visH = Math.max(0, Math.min(MODEL_INPUT_SIZE, box.cy + box.h / 2) - Math.max(0, box.cy - box.h / 2))
  return (visW * visH) / Math.max(1, boxArea(box)) >= 0.22
}

function lockedForOverlay(tracks) {
  return (tracks || []).filter((tr) => tr.locked && !(tr.miss > 0) && isBoxOnModelScreen(tr.display || tr.box))
}

function fallbackOverlay(tracks, now) {
  const locked = lockedForOverlay(tracks)
  if (locked.length) return { dets: locked, zoomHint: false }
  let best = null
  for (const tr of tracks || []) {
    if ((tr.miss || 0) > 0 || !isBoxOnModelScreen(tr.display || tr.box)) continue
    if (now - Number(tr.firstSeenAt || now) < POSSIBLE_MATCH_WAIT_MS) continue
    const live = Number(tr.confidence ?? 0)
    if (!best || live > Number(best.confidence ?? 0)) best = tr
  }
  if (!best) return { dets: [], zoomHint: false }
  const score = Number(best.bestScore ?? best.confidence ?? 0)
  if (score >= POSSIBLE_MATCH_SCORE) {
    return { dets: [{ ...best, possible: true, className: best.className }], zoomHint: false }
  }
  return { dets: [], zoomHint: true }
}

function catalogPhotoSrc(_idCode, imageUrl) {
  const value = typeof imageUrl === 'string' ? imageUrl.trim() : ''
  return value.startsWith('/') ? value : ''
}

function mapCatalogRow(row) {
  if (!row || typeof row !== 'object') return null
  const idCode = row.id_code || row.rd_code || ''
  return {
    rdCode: idCode,
    name: row.title || idCode,
    owner: row.owner_name || '',
    year: row.year_acquired || row.year || '',
    subtitle: row.subtitle || '',
    description: row.description || '',
    type: row.artifact_type || '',
    country: row.country_of_origin || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    imageUrl: catalogPhotoSrc(idCode, row.image_url || ''),
    modelUrl: catalogModelSrc(row.model_url || '', idCode),
  }
}

function catalogRecordFor(map, code) {
  const raw = String(code || '').trim().toUpperCase()
  if (!raw || !map) return null
  const tried = new Set()
  for (const item of [raw, ...accessionCodesFromLabel(raw)]) {
    for (const key of catalogCodeKeys(item)) {
      if (!key || tried.has(key)) continue
      tried.add(key)
      if (map.has(key)) return map.get(key) || null
    }
  }
  return null
}

async function fetchCatalogByCode(rdCode) {
  if (!rdCode) return null
  let doc
  try {
    doc = await loadCatalog()
  } catch {
    return null
  }
  const tried = new Set()
  for (const item of [String(rdCode).trim().toUpperCase(), ...accessionCodesFromLabel(rdCode)]) {
    for (const code of catalogCodeKeys(item)) {
      if (!code || tried.has(code)) continue
      tried.add(code)
      const row = findArtifact(doc, code)
      if (row) return mapCatalogRow(row)
    }
  }
  return null
}

async function warmCatalogMap(map) {
  try {
    const doc = await loadCatalog()
    for (const row of doc.artifacts) {
      const mapped = mapCatalogRow(row)
      const code = String(mapped?.rdCode || '').trim().toUpperCase()
      if (code && mapped) map.set(code, mapped)
    }
  } catch {
    /* Detection still uses the codes warmed before this failed. */
  }
}

function qs(sel, root) {
  return (root || document).querySelector(sel)
}

function setText(el, value) {
  if (el) el.textContent = value == null ? '' : String(value)
}

function reduceMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Fade catalog copy in place so the loading line does not pop. */
function setFadingText(el, value) {
  if (!el) return
  const next = value == null ? '' : String(value)
  if (el.dataset.fadeValue === next && el.textContent === next) return
  const had = (el.textContent || '').length > 0
  el.dataset.fadeValue = next
  if (!had || reduceMotion()) {
    el.style.transition = ''
    el.style.opacity = ''
    el.textContent = next
    return
  }
  el.style.transition = 'none'
  el.style.opacity = '0'
  el.textContent = next
  void el.offsetWidth
  el.style.transition = 'opacity .18s ease-out'
  el.style.opacity = '1'
}

function initScanPage() {
  const root = qs('#liveScan')
  if (!root) return

  const video = qs('#scanVideo', root)
  const overlay = qs('#scanOverlay', root)
  const zoomWrap = qs('.scan-video-zoom', root)
  const viewport = qs('#scanViewport', root)
  const zoomLayer = qs('#scanZoomLayer', root)
  const zoomBtn = qs('#scanZoomBtn', root)
  const frameHint = qs('#scanFrameHint', root)
  const monitorEl = qs('#scanMonitor', root)
  const monitorLabel = qs('#scanMonitorLabel', root)
  const tipEl = qs('#scanTip', root)
  const permPanel = qs('#scanPermission', root)
  const permTitle = qs('#scanPermTitle', root)
  const permSub = qs('#scanPermSub', root)
  const permBtn = qs('#scanPermBtn', root)
  const modelStatus = qs('#scanModelStatus', root)
  const bootEl = qs('#scanBoot', root)
  const bootLabel = qs('#scanBootLabel', root)
  const resultEl = qs('#scanResult', root)
  const modelHost = qs('#scanModelStage', root)
  const stageHint = qs('#scanStageHint', root)
  const infoSheet = qs('#scanInfoSheet', root)
  const backHomeBtn = qs('#scanBackHome')
  const titleRest = qs('.scan-title-rest', root)
  const titleCode = qs('.scan-title-code', root)
  const sheetToggle = qs('#scanSheetToggle', root)
  const infoCode = qs('#scanInfoCode', root)
  const infoPresident = qs('#scanInfoPresident', root)
  const infoPhoto = qs('#scanInfoPhoto', root)
  const infoOwner = qs('#scanInfoOwner', root)
  const infoName = qs('#scanInfoName', root)
  const infoYear = qs('#scanInfoYear', root)
  const infoDesc = qs('#scanInfoDesc', root)
  const infoHistory = qs('#scanInfoHistory', root)
  const relatedHost = qs('#scanRelated', root)
  const sheetInner = qs('.scan-sheet', infoSheet)
  const outlineNodes = new Map()
  const overlaySize = { w: 0, h: 0 }
  let modelStage = null
  let presentedKey = ''
  let presentGen = 0
  let leavingResult = false
  let leaveResultT = 0
  let lastTitleCode = ''
  let lastInferAt = 0
  let lastMonitorPaint = 0
  const RESULT_FADE_MS = 320
  const MONITOR_LIVE_MS = 520

  function refreshOverlaySize() {
    if (!overlay) return
    overlaySize.w = overlay.clientWidth
    overlaySize.h = overlay.clientHeight
  }
  refreshOverlaySize()
  if (overlay && typeof ResizeObserver !== 'undefined') {
    const overlayRo = new ResizeObserver(() => refreshOverlaySize())
    overlayRo.observe(overlay)
  }

  const state = {
    cameraState: 'requesting',
    /** i18n key for overlay body (re-resolved on langchange); not a frozen string. */
    cameraMessageKey: '',
    mode: 'SCANNING',
    stream: null,
    tracks: [],
    liveDetections: [],
    fastHint: false,
    knownClasses: new Set(),
    catalogByRd: new Map(),
    catalogMiss: new Set(),
    catalogPrefetch: new Set(),
    catalogWarmed: false,
    tipIndex: 0,
    previewZoom: 1,
    inferenceBusy: false,
    detectTimer: null,
    overlayRaf: null,
    lastOverlayTs: 0,
    loopCancelled: false,
    openRequestId: 0,
    cameraRequestId: 0,
    infoLoading: false,
    artifact: null,
    pinch: null,
    modelReady: false,
  }

  /** Soft → softer getUserMedia attempts (rear camera preferred, never exact deviceId). */
  const CAMERA_CONSTRAINTS = [
    { video: { facingMode: { ideal: 'environment' } }, audio: false },
    { video: { facingMode: { ideal: 'environment' } }, audio: false },
    { video: true, audio: false },
  ]

  const zoom = createScanZoom()
  const previewZoomRef = { current: 1 }
  const ZOOM_DIRECT_IDLE_MS = 120
  let zoomGesture = false
  let zoomDirectT = 0

  function beginZoomDirect() {
    root.classList.add('is-zoom-direct')
    window.clearTimeout(zoomDirectT)
    zoomDirectT = 0
  }

  function endZoomDirectNow() {
    window.clearTimeout(zoomDirectT)
    zoomDirectT = 0
    root.classList.remove('is-zoom-direct')
  }

  function endZoomDirectSoon() {
    window.clearTimeout(zoomDirectT)
    zoomDirectT = window.setTimeout(() => {
      root.classList.remove('is-zoom-direct')
      zoomDirectT = 0
    }, ZOOM_DIRECT_IDLE_MS)
  }

  function paintZoomChrome() {
    if (!zoomBtn) return
    const live = state.cameraState === 'granted' && state.mode === 'SCANNING'
    zoomBtn.hidden = !live
    const next = nextZoomStep(zoom.shown)
    const label = zoom.label
    zoomBtn.textContent = label
    zoomBtn.setAttribute(
      'aria-label',
      t('scan.zoom', 'Zoom {n}×. Tap for {next}×')
        .replace('{n}', label.replace('×', ''))
        .replace('{next}', String(next)),
    )
  }

  function applyZoomCss() {
    const level = zoom.shown
    previewZoomRef.current = level
    state.previewZoom = level
    root.style.setProperty('--scan-camera-zoom', level.toFixed(3))
    const scale = 'scale(' + level + ')'
    if (zoomWrap) zoomWrap.style.transform = scale
    if (overlay) overlay.style.transform = scale
    paintZoomChrome()
  }

  function setPreviewZoomLevel(nextZoom, opts) {
    const prev = previewZoomRef.current
    const ease = Boolean(opts && opts.ease) && !zoomGesture && !reduceMotion()
    if (ease && root.classList.contains('is-zoom-direct')) {
      endZoomDirectNow()
      void root.offsetWidth
    }
    zoom.apply(nextZoom)
    applyZoomCss()
    if (Math.abs(zoom.shown - prev) < 0.45) return
    state.tracks = []
    state.liveDetections = []
    if (state.fastHint) {
      state.fastHint = false
      paintFrameHint()
    }
    clearOutlines()
  }

  function stopStream() {
    if (state.stream) {
      state.stream.getTracks().forEach((tr) => {
        try { tr.stop() } catch { /* already ended */ }
      })
      state.stream = null
    }
    if (video) {
      try { video.pause() } catch { /* ignore */ }
      video.srcObject = null
    }
  }

  /** Fully release hardware before a new getUserMedia (avoids false NotReadableError). */
  async function releaseCamera() {
    stopInferenceLoop()
    stopStream()
    await new Promise((resolve) => window.setTimeout(resolve, 60))
  }

  async function openCameraWithFallback() {
    let lastErr
    for (let i = 0; i < CAMERA_CONSTRAINTS.length; i += 1) {
      try {
        return await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS[i])
      } catch (err) {
        lastErr = err
        const name = err?.name
        if (name === 'NotAllowedError' || name === 'SecurityError') throw err
        /* Soften constraints; brief pause after NotReadable so the driver can settle. */
        if (i < CAMERA_CONSTRAINTS.length - 1) {
          const pauseMs = (name === 'NotReadableError' || name === 'AbortError') ? 120 : 0
          if (pauseMs) await new Promise((resolve) => window.setTimeout(resolve, pauseMs))
        }
      }
    }
    throw lastErr
  }

  function classifyCameraError(err) {
    const name = err?.name || ''
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return { cameraState: 'denied', cameraMessageKey: 'scan.denied' }
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return { cameraState: 'unsupported', cameraMessageKey: 'scan.notFound' }
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return { cameraState: 'idle', cameraMessageKey: 'scan.inUse' }
    }
    /* AbortError is often a superseded/aborted request — not "in use". */
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return { cameraState: 'error', cameraMessageKey: 'scan.failed' }
    }
    return { cameraState: 'error', cameraMessageKey: 'scan.failed' }
  }

  function stopOverlayLoop() {
    if (state.overlayRaf) {
      window.cancelAnimationFrame(state.overlayRaf)
      state.overlayRaf = null
    }
    state.lastOverlayTs = 0
  }

  function clearDetectionWatchers() {
    state.inferenceBusy = false
    state.tracks = []
    state.liveDetections = []
    if (state.fastHint) {
      state.fastHint = false
      paintFrameHint()
    }
    stopOverlayLoop()
    if (state.detectTimer) {
      window.clearTimeout(state.detectTimer)
      state.detectTimer = null
    }
  }

  function renderPermission() {
    const granted = state.cameraState === 'granted'
    if (permPanel) permPanel.hidden = granted
    if (frameHint) frameHint.hidden = !(granted && state.mode === 'SCANNING')
    if (!granted && permTitle && permSub) {
      const msg = state.cameraMessageKey ? cameraMsg(state.cameraMessageKey) : ''
      if (state.cameraState === 'denied') {
        setText(permTitle, t('scan.needAccess', 'Camera access needed'))
        setText(permSub, msg || cameraMsg('scan.denied'))
      } else if (state.cameraState === 'unsupported') {
        setText(permTitle, t('scan.unavailable', 'Camera unavailable'))
        setText(permSub, msg || cameraMsg('scan.unsupported'))
      } else if (state.cameraState === 'requesting') {
        setText(permTitle, t('scan.enableTitle', 'Enable camera to scan'))
        setText(permSub, t('scan.enableHint', 'Tap “Enable Camera” to let your browser access the camera for Live Scan.'))
      } else {
        setText(permTitle, t('scan.enableTitle', 'Enable camera to scan'))
        setText(
          permSub,
          msg || t('scan.enableHint', 'Tap “Enable Camera” to let your browser access the camera for Live Scan.'),
        )
      }
    }
    if (permBtn) {
      const retryStates = state.cameraState === 'idle'
        || state.cameraState === 'error'
        || state.cameraState === 'denied'
      setText(
        permBtn,
        retryStates
          ? t('scan.retryBtn', 'Retry Camera')
          : t('scan.enableBtn', 'Enable Camera'),
      )
      permBtn.disabled = state.cameraState === 'requesting'
    }
    paintZoomChrome()
    paintScanMonitor()
  }

  function clearOutlines() {
    outlineNodes.forEach((btn) => {
      window.clearTimeout(btn._leaveT)
      btn.remove()
    })
    outlineNodes.clear()
    if (overlay) overlay.replaceChildren()
  }

  const bootShownAt = performance.now()
  let bootHideGen = 0
  function showScanBoot() {
    bootHideGen += 1
    document.body.classList.add('is-booting')
    if (!bootEl) return
    bootEl.hidden = false
    bootEl.classList.remove('is-done')
    if (bootLabel) setText(bootLabel, t('scan.loadingScanner', 'Loading live scanner'))
  }
  function hideScanBoot() {
    const gen = (bootHideGen += 1)
    const wait = Math.max(0, 1200 - (performance.now() - bootShownAt))
    window.setTimeout(() => {
      if (gen !== bootHideGen) return
      if (typeof window.slFinishLoadbar === 'function') window.slFinishLoadbar(bootEl)
      document.body.classList.remove('is-booting')
      if (state.cameraState === 'granted' && state.mode === 'SCANNING') startInferenceLoop()
      if (!bootEl || bootEl.classList.contains('is-done')) return
      bootEl.classList.add('is-done')
      window.setTimeout(() => {
        if (gen !== bootHideGen) return
        bootEl.hidden = true
      }, reduceMotion() ? 0 : 560)
    }, reduceMotion() ? 0 : wait)
  }

  function advanceDisplayBoxes(now) {
    const prevTs = state.lastOverlayTs || now
    const dt = Math.min(50, Math.max(0, now - prevTs))
    state.lastOverlayTs = now
    const reduced = reduceMotion()
    for (const tr of state.tracks) {
      if (!tr.box || tr.miss > 0) continue
      const pred = predictBox(tr, now)
      if (!tr.display) tr.display = copyBox(pred)
      const tau = reduced ? 1 : (tr.locked ? TRACK_TAU_LOCKED_MS : TRACK_TAU_FREE_MS)
      const alpha = 1 - Math.exp(-dt / Math.max(1, tau))
      const jump = Math.hypot(tr.display.cx - pred.cx, tr.display.cy - pred.cy)
      const span = Math.max(pred.w, pred.h, 8)
      tr.display = jump > span * 0.4 ? copyBox(pred) : lerpBox(tr.display, pred, alpha)
    }
  }

  function paintOutlineBox(btn, mapped, hostW, hostH) {
    const x = (mapped.left / 100) * hostW
    const y = (mapped.top / 100) * hostH
    const w = (mapped.width / 100) * hostW
    const h = (mapped.height / 100) * hostH
    btn.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
    btn.style.width = `${w.toFixed(2)}px`
    btn.style.height = `${h.toFixed(2)}px`
  }

  function renderOverlay() {
    if (!overlay || !video) return
    if (!(overlaySize.w > 0 && overlaySize.h > 0)) refreshOverlaySize()
    const hostW = overlaySize.w
    const hostH = overlaySize.h
    if (!(hostW > 0 && hostH > 0)) return
    const zoom = previewZoomRef.current
    const template = t('scan.detectedLabel', '{code} DETECTED!')
    const hint = t('scan.tapOutline', 'Tap to view')
    const seen = new Set()
    const reduce = reduceMotion()
    const sizeHint = { w: hostW, h: hostH }

    for (const det of state.liveDetections) {
      const mapped = mapModelBoxToOverlayPercent(det.display || det.box, video, overlay, zoom, sizeHint)
      const id = String(det.trackId || det.id || '')
      if (!id || !isMostlyOnScreen(mapped)) continue
      seen.add(id)
      let btn = outlineNodes.get(id)
      if (!btn || !btn.isConnected) {
        btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'scan-outline'
        btn.dataset.track = id
        btn.innerHTML = (
          '<span class="scan-outline__ring" aria-hidden="true"></span>' +
          '<span class="scan-outline__corners" aria-hidden="true"><i class="c c-tl"></i><i class="c c-tr"></i><i class="c c-bl"></i><i class="c c-br"></i></span>' +
          '<span class="scan-outline__banner"><span class="scan-outline__code"></span>' +
          '<span class="scan-outline__hint"></span></span>'
        )
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation()
          if (btn.classList.contains('is-unlisted') || btn.disabled) return
          const track = btn.dataset.track
          const found = state.liveDetections.find((d) => String(d.trackId || d.id) === track)
          if (found) openArtifactFromDetection(found.className, found.confidence)
        })
        overlay.appendChild(btn)
        outlineNodes.set(id, btn)
      }
      if (btn.classList.contains('is-leaving')) {
        window.clearTimeout(btn._leaveT)
        btn._leaveT = 0
        btn.classList.remove('is-leaving')
      }
      paintOutlineBox(btn, mapped, hostW, hostH)
      const code = det.className || 'Item'
      const unlisted = state.catalogWarmed && !catalogRecordFor(state.catalogByRd, code)
      const detectedLine = det.possible && !det.locked
        ? t('scan.possibleMatch', 'Possible match: {label}').replaceAll('{label}', code)
        : template.replaceAll('{code}', code)
      const missLine = t(
        'scan.notInCollection',
        "Recognized {label}! But it's not in the 3D collection. Try another item :)",
      ).replaceAll('{label}', code)
      btn.classList.toggle('is-unlisted', unlisted)
      btn.disabled = unlisted
      btn.setAttribute('aria-label', unlisted ? missLine : `${detectedLine} ${hint}`)
      const codeEl = btn.querySelector('.scan-outline__code')
      const hintEl = btn.querySelector('.scan-outline__hint')
      const bannerLine = unlisted ? missLine : detectedLine
      if (codeEl && codeEl.textContent !== bannerLine) codeEl.textContent = bannerLine
      if (hintEl) {
        const nextHint = unlisted ? '' : hint
        if (hintEl.textContent !== nextHint) hintEl.textContent = nextHint
      }
    }

    for (const [id, btn] of outlineNodes) {
      if (seen.has(id)) continue
      if (reduce) {
        window.clearTimeout(btn._leaveT)
        btn.remove()
        outlineNodes.delete(id)
        continue
      }
      if (btn.classList.contains('is-leaving')) continue
      btn.classList.add('is-leaving')
      const remove = (e) => {
        if (e && e.target !== btn) return
        if (!btn.classList.contains('is-leaving')) return
        btn.removeEventListener('transitionend', remove)
        window.clearTimeout(btn._leaveT)
        btn._leaveT = 0
        btn.remove()
        if (outlineNodes.get(id) === btn) outlineNodes.delete(id)
      }
      btn.addEventListener('transitionend', remove)
      btn._leaveT = window.setTimeout(remove, 200)
    }
  }

  function peekHeight() {
    if (!sheetInner) return 102
    const raw = getComputedStyle(sheetInner).getPropertyValue('--sheet-peek')
    const parsed = parseFloat(raw)
    return Number.isFinite(parsed) ? parsed * (raw.includes('rem') ? 16 : 1) : 102
  }

  function openHeight() {
    if (!sheetInner) return Math.round(window.innerHeight * 0.72)
    const raw = getComputedStyle(sheetInner).getPropertyValue('--sheet-open').trim()
    const probe = document.createElement('div')
    probe.style.cssText = `position:absolute;visibility:hidden;height:${raw || '72dvh'}`
    document.body.appendChild(probe)
    const h = probe.getBoundingClientRect().height
    probe.remove()
    return h || Math.round(window.innerHeight * 0.72)
  }

  function setSheetHeight(px, dragging) {
    if (!sheetInner) return
    if (dragging) sheetInner.classList.add('is-dragging')
    else sheetInner.classList.remove('is-dragging')
    if (px == null) {
      sheetInner.style.removeProperty('--sheet-h')
      return
    }
    sheetInner.style.setProperty('--sheet-h', `${Math.round(px)}px`)
  }

  function syncSheetToggle(expanded) {
    if (!sheetToggle) return
    sheetToggle.setAttribute('aria-expanded', expanded ? 'true' : 'false')
    sheetToggle.setAttribute(
      'aria-label',
      expanded
        ? t('scan.collapseDetails', 'Hide details')
        : t('scan.expandDetails', 'Show details'),
    )
    sheetToggle.setAttribute(
      'data-i-label',
      expanded ? 'scan.collapseDetails' : 'scan.expandDetails',
    )
  }

  let copyGen = 0
  function isUiCopy(value, code) {
    const s = String(value || '').trim()
    if (!s) return true
    const samples = [
      t('scan.loadingCatalogDetails', 'Loading catalog details…'),
      t('scan.unknownItem', 'Unknown item'),
      t('scan.noCatalog', 'No published catalog record for this item yet.'),
      t('scan.translating', 'Translating…'),
    ]
    if (samples.includes(s)) return true
    const forTpl = t('scan.noCatalogFor', 'No published catalog record for {code} yet.')
    if (forTpl.includes('{code}') && s === forTpl.replaceAll('{code}', code || '')) return true
    return false
  }

  async function fillResultCopy(artifact, loading) {
    const gen = (copyGen += 1)
    const info = artifact?.artifactInfo || {}
    const code = artifact?.label || info.code || ''
    const catalogTitle = loading ? '' : (info.name || info.subtitle || '')
    const rawTitle = loading
      ? t('scan.loadingCatalogDetails', 'Loading catalog details…')
      : (catalogTitle || code || t('scan.unknownItem', 'Unknown item'))
    const rawPres = loading ? '' : (info.president || '')
    const rawDesc = loading ? '' : (info.description || '')
    const rawHist = loading ? '' : (info.historical_context || '')
    const lang = currentLang()

    const paint = (title, president, desc, hist) => {
      if (gen !== copyGen) return
      setText(infoCode, code)
      setText(infoName, title)
      paintOwnerYear({
        t,
        owner: president,
        year: info.year || '',
        title: title,
        description: desc,
        presEl: infoPresident,
        yearEl: infoYear,
        photoEl: infoPhoto,
        wrapEl: infoOwner,
      })
      if (infoPresident && president) {
        infoPresident.textContent = localizePresidentName(president)
        infoPresident.hidden = false
      }
      const sameCopy = desc && title && desc.indexOf(title) === 0
      setFadingText(infoDesc, sameCopy ? '' : desc)
      const uniqueHist = hist && hist !== desc ? hist : ''
      setFadingText(infoHistory, uniqueHist)
      const histSection = qs('#scanHistorySection', root)
      if (histSection) histSection.hidden = !uniqueHist
      paintRelated(artifact)
      if (!loading && typeof window.slSpeakArtifact === 'function') {
        window.slSpeakArtifact(title, sameCopy ? desc : (infoDesc && infoDesc.textContent) || desc)
      }
    }

    const shownTitle = lang === 'en' || loading || !catalogTitle
      ? rawTitle
      : (cachedCatalogTranslation(catalogTitle) || catalogTitle)
    const shownDesc = lang === 'en' || loading ? rawDesc : (cachedCatalogTranslation(rawDesc) || rawDesc)
    const shownHist = lang === 'en' || loading ? rawHist : (cachedCatalogTranslation(rawHist) || rawHist)
    paint(shownTitle, localizePresidentName(rawPres), shownDesc, shownHist)
    if (lang === 'en' || loading) return
    const pair = await translateCatalogFields([catalogTitle, rawDesc, rawHist])
    if (gen !== copyGen) return
    paint(pair[0] || rawTitle, localizePresidentName(rawPres), pair[1] || rawDesc, pair[2] || rawHist)
  }

  function itemCode() {
    const info = state.artifact?.artifactInfo || {}
    return String(state.artifact?.label || info.code || '').trim()
  }

  function paintRelated(artifact) {
    const info = artifact?.artifactInfo || {}
    const code = String(artifact?.label || info.code || '').trim().toUpperCase()
    const source = {
      rdCode: code,
      name: info.name,
      owner: info.president,
      year: info.year,
      tags: info.tags,
      type: info.type,
      country: info.country,
      subtitle: info.subtitle,
    }
    const groups = relatedGroups(source, Array.from(state.catalogByRd.values()), t)
    const nextCodes = []
    groups.forEach((group) => {
      (group.items || []).forEach((item) => {
        if (nextCodes.length >= 3) return
        const next = String(item.code || '').trim().toUpperCase()
        if (next && !nextCodes.includes(next)) nextCodes.push(next)
      })
    })
    nextCodes.forEach((next) => {
      const src = catalogModelSrc('', next)
      if (src) prefetchCatalogModel(src)
    })
    renderRelatedSection(relatedHost, {
      t,
      code,
      createStage: createModelStage,
      groups,
      onOpen: openRelatedArtifact,
    })
  }

  async function openRelatedArtifact(nextCode) {
    const rdCode = String(nextCode || '').trim().toUpperCase()
    if (!rdCode || state.mode === 'SCANNING') return
    const reqId = (state.openRequestId += 1)
    const cached = catalogRecordFor(state.catalogByRd, rdCode)
    applyDetectionRecord(cached, 0, rdCode)
    collapseSheet()
    if (cached) return
    try {
      const mapped = await fetchCatalogByCode(rdCode)
      if (reqId !== state.openRequestId) return
      if (mapped) state.catalogByRd.set(rdCode, mapped)
      applyDetectionRecord(mapped, 0, rdCode)
      collapseSheet()
    } catch {
      if (reqId !== state.openRequestId) return
    }
  }

  function syncResultChrome() {
    const viewing = state.mode === 'VIEWING' || state.mode === 'INFO_OPEN' || leavingResult
    const liveCode = itemCode()
    if (liveCode) lastTitleCode = liveCode
    const code = liveCode || (leavingResult ? lastTitleCode : '')
    if (backHomeBtn) {
      backHomeBtn.setAttribute(
        'aria-label',
        viewing
          ? t('scan.exit', 'Back to live scan')
          : t('scan.backHome', 'Back to home'),
      )
      backHomeBtn.setAttribute('data-i-label', viewing ? 'scan.exit' : 'scan.backHome')
    }
    if (titleRest) titleRest.setAttribute('aria-hidden', viewing ? 'true' : 'false')
    if (titleCode) {
      titleCode.textContent = code ? `- ${code}` : ''
      titleCode.setAttribute('aria-hidden', viewing ? 'false' : 'true')
    }
  }

  function ensureModelStage() {
    if (modelStage || !modelHost) return modelStage
    modelStage = createModelStage(modelHost, { sparkles: false })
    return modelStage
  }

  function setStageHint(text) {
    if (!stageHint) return
    const next = text == null ? '' : String(text)
    if (!next) {
      stageHint.hidden = true
      setText(stageHint, '')
      return
    }
    setText(stageHint, next)
    stageHint.hidden = false
  }

  async function presentModel(info) {
    const stage = ensureModelStage()
    if (!stage) return
    const modelUrl = typeof info?.model_url === 'string' ? info.model_url.trim() : ''
    const key = modelUrl
    if (key && key === presentedKey) return
    const gen = (presentGen += 1)
    presentedKey = key
    if (!modelUrl) {
      await stage.show({})
      if (gen !== presentGen) return
      setStageHint(state.infoLoading ? t('scan.loadingModel', 'Loading scanner… {pct}%').replaceAll('{pct}', '0') : '')
      return
    }
    setStageHint(t('scan.loadingModel', 'Loading scanner… {pct}%').replaceAll('{pct}', '0'))
    await stage.show({
      modelUrl,
      onProgress(frac) {
        if (gen !== presentGen) return
        const pct = Math.round(Math.max(0, Math.min(1, Number(frac) || 0)) * 100)
        setStageHint(t('scan.loadingModel', 'Loading scanner… {pct}%').replaceAll('{pct}', String(pct)))
      },
    })
    if (gen !== presentGen) return
    setStageHint('')
  }

  function expandSheet() {
    if (state.mode !== 'VIEWING' && state.mode !== 'INFO_OPEN') return
    state.mode = 'INFO_OPEN'
    if (root) root.classList.add('is-sheet-open')
    setSheetHeight(openHeight(), false)
    syncSheetToggle(true)
    if (modelStage) modelStage.setExpanded(true)
  }

  function collapseSheet() {
    if (state.mode !== 'INFO_OPEN' && state.mode !== 'VIEWING') return
    state.mode = 'VIEWING'
    if (root) root.classList.remove('is-sheet-open')
    setSheetHeight(null, false)
    syncSheetToggle(false)
    if (modelStage) modelStage.setExpanded(false)
  }

  function showResultView(artifact, loading) {
    const opening = state.mode === 'SCANNING' || leavingResult
    if (leaveResultT) {
      window.clearTimeout(leaveResultT)
      leaveResultT = 0
    }
    leavingResult = false
    state.artifact = artifact
    state.infoLoading = loading
    state.mode = 'VIEWING'
    if (root) {
      root.classList.remove('is-leaving-result')
      root.classList.remove('is-sheet-open')
    }
    if (resultEl) resultEl.hidden = false
    if (infoSheet) infoSheet.hidden = false
    if (frameHint) frameHint.hidden = true
    if (video) video.pause()
    clearOutlines()
    state.liveDetections = []
    fillResultCopy(artifact, loading)
    syncResultChrome()
    paintZoomChrome()
    paintScanMonitor()
    setSheetHeight(null, false)
    syncSheetToggle(false)
    const reveal = () => {
      if (root) root.classList.add('is-result')
    }
    if (reduceMotion() || !opening) reveal()
    else {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(reveal)
      })
    }
    const stage = ensureModelStage()
    if (opening && stage) {
      presentModel(artifact?.artifactInfo || {})
      stage.setExpanded(false)
      stage.resize()
    } else if (stage && !loading) {
      presentModel(artifact?.artifactInfo || {})
    }
  }

  function finishLeaveResult() {
    leaveResultT = 0
    leavingResult = false
    if (root) {
      root.classList.remove('is-result')
      root.classList.remove('is-sheet-open')
      root.classList.remove('is-leaving-result')
    }
    syncResultChrome()
    paintZoomChrome()
    paintScanMonitor()
    if (resultEl) resultEl.hidden = true
    if (infoSheet) infoSheet.hidden = true
    if (modelStage) {
      modelStage.dispose()
      modelStage = null
    }
    startInferenceLoop()
  }

  function closeResult() {
    if (typeof window.slSpeakStop === 'function') window.slSpeakStop()
    if (state.mode === 'SCANNING' || leavingResult) return
    leavingResult = true
    state.openRequestId += 1
    state.infoLoading = false
    if (!lastTitleCode) lastTitleCode = itemCode()
    state.artifact = null
    state.mode = 'SCANNING'
    syncResultChrome()
    paintZoomChrome()
    presentedKey = ''
    presentGen += 1
    setStageHint('')
    if (frameHint && state.cameraState === 'granted') frameHint.hidden = false
    setSheetHeight(null, false)
    syncSheetToggle(false)
    if (video && state.stream) video.play().catch(() => {})
    if (reduceMotion() || !root) {
      finishLeaveResult()
      return
    }
    root.classList.add('is-leaving-result')
    root.classList.remove('is-result')
    root.classList.remove('is-sheet-open')
    leaveResultT = window.setTimeout(finishLeaveResult, RESULT_FADE_MS)
  }

  function applyDetectionRecord(record, prettyConf, rdCode) {
    const payload = record
      ? {
          label: rdCode || record.rdCode,
          confidence: prettyConf,
          artifactInfo: {
            name: record.name,
            subtitle: record.subtitle || '',
            president: record.owner,
            year: record.year,
            description: record.description || t('scan.noCatalog', 'No published catalog record for this item yet.'),
            historical_context: '',
            image_url: record.imageUrl || '',
            model_url: record.modelUrl || catalogModelSrc('', rdCode || record.rdCode),
            tags: record.tags || [],
            type: record.type || '',
            country: record.country || '',
          },
        }
      : {
          label: rdCode || '—',
          confidence: prettyConf,
          artifactInfo: {
            name: rdCode || t('scan.unknownItem', 'Unknown item'),
            subtitle: '',
            president: '',
            year: '',
            description: rdCode
              ? t('scan.noCatalogFor', `No published catalog record for ${rdCode} yet.`).replace('{code}', rdCode)
              : t('scan.noCatalog', 'No published catalog record for this item yet.'),
            historical_context: '',
            image_url: '',
            model_url: '',
          },
        }
    state.artifact = payload
    state.infoLoading = false
    fillResultCopy(payload, false)
    presentModel(payload.artifactInfo || {})
  }

  async function openArtifactFromDetection(detectedClass, confidence) {
    if (state.mode !== 'SCANNING' || state.infoLoading) return
    const prettyConf = typeof confidence === 'number' ? Math.round(confidence * 100) / 100 : 0
    const rdCode = typeof detectedClass === 'string' ? detectedClass.trim().toUpperCase() : ''
    const reqId = (state.openRequestId += 1)
    const cached = rdCode ? catalogRecordFor(state.catalogByRd, rdCode) : null
    stopInferenceLoop()
    showResultView({
      label: rdCode || '—',
      confidence: prettyConf,
      artifactInfo: {
        name: cached?.name || rdCode || '…',
        subtitle: cached?.subtitle || '',
        president: cached?.owner || '',
        year: cached?.year || '',
        description: cached
          ? (cached.description || '')
          : t('scan.loadingCatalogDetails', 'Loading catalog details…'),
        historical_context: '',
        image_url: cached?.imageUrl || '',
        model_url: cached?.modelUrl || catalogModelSrc('', rdCode),
        tags: cached?.tags || [],
        type: cached?.type || '',
        country: cached?.country || '',
      },
    }, !cached)

    try {
      let mapped = cached
      if (!mapped && rdCode) {
        mapped = await fetchCatalogByCode(rdCode)
        if (mapped) state.catalogByRd.set(rdCode, mapped)
      }
      if (reqId !== state.openRequestId) return
      applyDetectionRecord(mapped, prettyConf, rdCode)
    } catch {
      if (reqId !== state.openRequestId) return
      applyDetectionRecord(null, prettyConf, rdCode)
    }
  }

  async function requestCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      state.cameraState = 'unsupported'
      state.cameraMessageKey = 'scan.unsupported'
      renderPermission()
      return
    }

    const reqId = (state.cameraRequestId += 1)
    state.cameraState = 'requesting'
    state.cameraMessageKey = ''
    renderPermission()

    try {
      await releaseCamera()
      if (reqId !== state.cameraRequestId) return

      const stream = await openCameraWithFallback()
      if (reqId !== state.cameraRequestId) {
        stream.getTracks().forEach((tr) => {
          try { tr.stop() } catch { /* ignore */ }
        })
        return
      }

      state.stream = stream
      setPreviewZoomLevel(zoom.shown)
      if (video) {
        video.srcObject = stream
        video.play().catch(() => {})
      }
      state.cameraState = 'granted'
      state.cameraMessageKey = ''
      renderPermission()
      void warmCatalogMap(state.catalogByRd).then(() => {
        state.catalogWarmed = true
        renderOverlay()
        if (state.artifact) paintRelated(state.artifact)
      })
      startInferenceLoop()
    } catch (err) {
      if (reqId !== state.cameraRequestId) return
      stopStream()
      const mapped = classifyCameraError(err)
      state.cameraState = mapped.cameraState
      state.cameraMessageKey = mapped.cameraMessageKey
      renderPermission()
    }
  }

  function stopInferenceLoop() {
    state.loopCancelled = true
    clearDetectionWatchers()
    paintScanMonitor()
  }

  function visibleScanOutline() {
    return overlay?.querySelector('.scan-outline:not(.is-leaving)') || null
  }

  function scanMonitorPhase() {
    if (state.mode !== 'SCANNING' || state.cameraState !== 'granted') return 'off'
    if (modelStatus && !modelStatus.hidden && modelStatus.textContent) return 'off'
    if (!state.modelReady) return 'warming'
    if (visibleScanOutline()) return 'found'
    const tracks = state.tracks || []
    if (tracks.some((tr) => (tr.hits || 0) > 0 && !(tr.miss > 1))) return 'checking'
    return 'scanning'
  }

  function paintScanMonitor() {
    if (!monitorEl || !monitorLabel) return
    const phase = scanMonitorPhase()
    if (phase === 'off') {
      if (!monitorEl.hidden) monitorEl.hidden = true
      monitorEl.classList.remove('is-live', 'is-found')
      return
    }
    if (monitorEl.hidden) monitorEl.hidden = false
    const shown = (state.liveDetections || [])[0]
    const code = String(shown?.className || '').trim().toUpperCase()
    let next = t('scan.scanning', 'scanning…')
    if (phase === 'warming') next = t('scan.monitor.warming', 'starting…')
    else if (phase === 'checking') next = t('scan.monitor.checking', 'checking…')
    else if (phase === 'found') {
      next = t('scan.monitor.found', 'found {code}').replace('{code}', code || '—')
    }
    if (monitorLabel.textContent !== next) monitorLabel.textContent = next
    const live = state.inferenceBusy || (performance.now() - lastInferAt < MONITOR_LIVE_MS)
    monitorEl.classList.toggle('is-live', live && phase !== 'found')
    monitorEl.classList.toggle('is-found', phase === 'found')
  }

  const motionCanvas = document.createElement('canvas')
  motionCanvas.width = 32
  motionCanvas.height = 24
  let lastMotionSample = null

  function sceneMotion(videoEl) {
    if (!videoEl || videoEl.readyState < 2) return 255
    const ctx = motionCanvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return 255
    ctx.drawImage(videoEl, 0, 0, 32, 24)
    const data = ctx.getImageData(0, 0, 32, 24).data
    const luma = new Uint8Array(32 * 24)
    for (let i = 0; i < luma.length; i += 1) {
      const j = i * 4
      luma[i] = (data[j] + data[j + 1] + data[j + 2]) / 3
    }
    if (!lastMotionSample) {
      lastMotionSample = luma
      return 255
    }
    let acc = 0
    for (let i = 0; i < luma.length; i += 1) acc += Math.abs(luma[i] - lastMotionSample[i])
    lastMotionSample = luma
    return acc / luma.length
  }

  function nextInferenceGap(videoEl, locked) {
    if (locked) return TRACKING_GAP_MS
    const motion = sceneMotion(videoEl)
    if (motion > SCENE_CHANGE) return INFERENCE_GAP_MS
    return IDLE_GAP_MS
  }

  function prefetchLockedCatalog() {
    for (const tr of state.tracks) {
      const seen = String(tr.className || '').trim().toUpperCase()
      const cached = catalogRecordFor(state.catalogByRd, seen)
      if (seen && (tr.locked || Number(tr.confidence) >= MIN_LOCK_CONFIDENCE)) {
        const src = (cached && cached.modelUrl) || catalogModelSrc('', seen)
        if (src) prefetchCatalogModel(src)
      }
      if (!tr.locked) continue
      const code = String(tr.className || '').trim().toUpperCase()
      if (!code || catalogRecordFor(state.catalogByRd, code) || state.catalogMiss.has(code) || state.catalogPrefetch.has(code)) continue
      state.catalogPrefetch.add(code)
      fetchCatalogByCode(code).then((mapped) => {
        if (mapped) state.catalogByRd.set(code, mapped)
        else state.catalogMiss.add(code)
      }).catch(() => {
        /* Tap still looks the code up. A down API should not retry every frame. */
        state.catalogMiss.add(code)
      }).finally(() => {
        state.catalogPrefetch.delete(code)
      })
    }
  }

  function startInferenceLoop() {
    if (document.body.classList.contains('is-booting')) return
    stopInferenceLoop()
    state.loopCancelled = false
    state.tracks = []
    state.liveDetections = []
    lastMotionSample = null
    let cropPass = false
    if (state.cameraState !== 'granted' || state.mode !== 'SCANNING') return

    const scheduleNext = (delayMs = INFERENCE_GAP_MS) => {
      if (state.loopCancelled) return
      if (state.detectTimer) window.clearTimeout(state.detectTimer)
      state.detectTimer = window.setTimeout(() => {
        state.detectTimer = null
        void runInference()
      }, delayMs)
    }

    const tickOverlay = (now) => {
      if (state.loopCancelled) {
        state.overlayRaf = null
        return
      }
      state.overlayRaf = window.requestAnimationFrame(tickOverlay)
      if (state.mode !== 'SCANNING') return
      advanceDisplayBoxes(now)
      renderOverlay()
      if (now - lastMonitorPaint > 160) {
        lastMonitorPaint = now
        paintScanMonitor()
      }
    }
    state.overlayRaf = window.requestAnimationFrame(tickOverlay)

    const runInference = async () => {
      if (state.inferenceBusy || state.loopCancelled) return
      if (zoomGesture) {
        scheduleNext(32)
        return
      }
      if (!video) {
        scheduleNext()
        return
      }
      state.inferenceBusy = true
      let nextDelay = INFERENCE_GAP_MS
      try {
        if (!state.modelReady) {
          nextDelay = 120
          return
        }
        const capturedAt = performance.now()
        const zoom = previewZoomRef.current
        const runCrop = cropPass
        cropPass = !cropPass
        const pred = await classifyRdItemsFrame(video, { zoom })
        if (!pred) {
          state.tracks = smoothDetectionTracks(state.tracks, [], state.knownClasses, capturedAt)
          applyFallbackOverlay(capturedAt)
          nextDelay = nextInferenceGap(video, state.liveDetections.length > 0)
          return
        }
        let detections = pred.detections || []
        if (runCrop && !state.loopCancelled) {
          const cropPred = await classifyRdItemsFrame(video, {
            zoom,
            cropFrac: CENTER_CROP_FRAC,
            rejectFullFrame: false,
          })
          const size = MODEL_INPUT_SIZE
          const cropW = size * CENTER_CROP_FRAC
          const cropH = size * CENTER_CROP_FRAC
          const cropX = (size - cropW) / 2
          const cropY = (size - cropH) / 2
          const mapped = (cropPred?.detections || []).map((det) => ({
            ...det,
            box: {
              cx: cropX + det.box.cx * cropW / size,
              cy: cropY + det.box.cy * cropH / size,
              w: det.box.w * cropW / size,
              h: det.box.h * cropH / size,
            },
          }))
          detections = nmsDetections([...detections, ...mapped])
        }
        const top = detections[0]
        const yoloDetScores = pred.scoreKind === 'yolo-det'
        const topConf = Number(top?.confidence ?? pred.confidence ?? 0)
        const needsHandCheck = !yoloDetScores || topConf < HAND_REJECT_MAX_CONFIDENCE
        const frameSignals = needsHandCheck
          ? analyzeFrameSignals(video, zoom)
          : null
        const looksHandLike =
          frameSignals &&
          frameSignals.skinRatio >= HANDLIKE_SKIN_RATIO &&
          frameSignals.edgeDensity <= HANDLIKE_EDGE_DENSITY
        const handBlocks = Boolean(looksHandLike && topConf < HAND_REJECT_MAX_CONFIDENCE)
        const rawBoxes = handBlocks ? [] : detections
        state.tracks = smoothDetectionTracks(state.tracks, rawBoxes, state.knownClasses, capturedAt)
        applyFallbackOverlay(capturedAt)
        prefetchLockedCatalog()
        nextDelay = nextInferenceGap(video, state.liveDetections.length > 0)
      } catch {
        /* Keep scanning if one frame fails. */
      } finally {
        state.inferenceBusy = false
        lastInferAt = performance.now()
        advanceDisplayBoxes(lastInferAt)
        renderOverlay()
        paintScanMonitor()
        scheduleNext(nextDelay)
      }
    }

    lastInferAt = performance.now()
    void runInference()
    paintScanMonitor()
  }

  function pinchSpan(touches) {
    if (touches.length < 2) return 0
    const dx = touches[0].clientX - touches[1].clientX
    const dy = touches[0].clientY - touches[1].clientY
    return Math.hypot(dx, dy)
  }

  /* Bind UI — Retry fully releases then restarts via requestCamera. */
  if (permBtn) {
    permBtn.addEventListener('click', () => {
      void requestCamera()
    })
  }
  window.__slBackStack = window.__slBackStack || []
  window.__slBackStack.push(function () {
    if (state.mode !== 'VIEWING' && state.mode !== 'INFO_OPEN' && !leavingResult) return false
    if (!leavingResult) closeResult()
    return true
  })
  if (backHomeBtn) {
    backHomeBtn.addEventListener('click', (e) => {
      if (state.mode !== 'VIEWING' && state.mode !== 'INFO_OPEN') return
      e.preventDefault()
      e.stopImmediatePropagation()
      closeResult()
    }, true)
  }
  if (sheetToggle) {
    sheetToggle.addEventListener('click', (e) => {
      if (e.detail) return
      if (state.mode === 'INFO_OPEN') collapseSheet()
      else if (state.mode === 'VIEWING') expandSheet()
    })
  }

  if (zoomBtn) {
    zoomBtn.addEventListener('click', (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (state.cameraState !== 'granted' || state.mode !== 'SCANNING') return
      setPreviewZoomLevel(nextZoomStep(zoom.shown), { ease: true })
    })
  }
  if (zoomLayer) {
    zoomLayer.addEventListener('touchstart', (event) => {
      if (state.cameraState !== 'granted' || state.mode !== 'SCANNING' || event.touches.length < 2) return
      zoomGesture = true
      beginZoomDirect()
      state.pinch = { startSpan: pinchSpan(event.touches), startZoom: zoom.shown }
      event.preventDefault()
    }, { passive: false })
    zoomLayer.addEventListener('touchmove', (event) => {
      const pinch = state.pinch
      if (!pinch || event.touches.length < 2) return
      const span = pinchSpan(event.touches)
      if (!pinch.startSpan || span <= 0) return
      setPreviewZoomLevel(pinch.startZoom * (span / pinch.startSpan))
      event.preventDefault()
    }, { passive: false })
    zoomLayer.addEventListener('touchend', (event) => {
      if (event.touches.length < 2) {
        state.pinch = null
        zoomGesture = false
        endZoomDirectNow()
      }
    })
    zoomLayer.addEventListener('touchcancel', () => {
      state.pinch = null
      zoomGesture = false
      endZoomDirectNow()
    })
    zoomLayer.addEventListener('wheel', (event) => {
      if (state.cameraState !== 'granted' || state.mode !== 'SCANNING') return
      event.preventDefault()
      beginZoomDirect()
      setPreviewZoomLevel(zoom.shown * (1 - event.deltaY * 0.001))
      endZoomDirectSoon()
    }, { passive: false })
  }

  /* Pull the peek bar up to open details; pull down to return to the 3D view. */
  if (sheetInner) {
    let drag = null
    const peekEl = qs('.scan-sheet__peek', sheetInner)
    const onStart = (clientY) => {
      if (state.mode !== 'VIEWING' && state.mode !== 'INFO_OPEN') return
      drag = {
        startY: clientY,
        lastY: clientY,
        fromOpen: state.mode === 'INFO_OPEN',
        peek: peekHeight(),
        open: openHeight(),
        moved: 0,
      }
      const current = drag.fromOpen ? drag.open : drag.peek
      setSheetHeight(current, true)
    }
    const onMove = (clientY) => {
      if (!drag) return
      const dy = clientY - drag.startY
      drag.moved = Math.max(drag.moved, Math.abs(dy))
      drag.lastY = clientY
      const minH = drag.peek
      const maxH = drag.open
      const base = drag.fromOpen ? maxH : minH
      const next = Math.min(maxH, Math.max(minH, base - dy))
      setSheetHeight(next, true)
    }
    const onEnd = () => {
      if (!drag) return
      const info = drag
      drag = null
      const current = parseFloat(sheetInner.style.getPropertyValue('--sheet-h')) || (info.fromOpen ? info.open : info.peek)
      const span = Math.max(80, info.open - info.peek)
      const progress = (current - info.peek) / span
      const tap = info.moved < 12
      if (tap) {
        setSheetHeight(null, false)
        if (info.fromOpen) collapseSheet()
        else expandSheet()
        return
      }
      if (progress >= 0.42) expandSheet()
      else collapseSheet()
    }
    ;[sheetToggle, peekEl].forEach((el) => {
      if (!el) return
      el.addEventListener('touchstart', (e) => { if (e.touches[0]) onStart(e.touches[0].clientY) }, { passive: true })
      el.addEventListener('touchmove', (e) => { if (e.touches[0]) onMove(e.touches[0].clientY) }, { passive: true })
      el.addEventListener('touchend', (e) => { e.preventDefault(); onEnd() })
      el.addEventListener('mousedown', (e) => {
        onStart(e.clientY)
        const move = (ev) => onMove(ev.clientY)
        const up = () => {
          window.removeEventListener('mousemove', move)
          window.removeEventListener('mouseup', up)
          onEnd()
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', up)
      })
    })
  }

  function paintFrameHint() {
    if (!frameHint) return
    setText(
      frameHint,
      state.fastHint
        ? t('scan.zoomGlareHint', 'Zoom in ×1.5–×2 and avoid glare')
        : t('scan.point', 'Point at memorabilia — tap an outline for details'),
    )
  }

  function applyFallbackOverlay(now) {
    const fb = fallbackOverlay(state.tracks, now)
    state.liveDetections = fb.dets
    if (state.fastHint === fb.zoomHint) return
    state.fastHint = fb.zoomHint
    paintFrameHint()
  }

  function paintTip(index) {
    if (!tipEl) return
    const prefix = t('scan.tipPrefix', 'Tip:')
    const next = `${prefix} ${t(SCAN_TIP_KEYS[index] || 'scan.tip1', '')}`
    const changed = tipEl.textContent !== next
    tipEl.textContent = next
    if (!changed || reduceMotion()) return
    tipEl.style.animation = 'none'
    void tipEl.offsetWidth
    tipEl.style.animation = ''
  }

  window.setInterval(() => {
    if (state.mode !== 'SCANNING' || state.cameraState !== 'granted' || !tipEl) return
    state.tipIndex = (state.tipIndex + 1) % SCAN_TIP_KEYS.length
    paintTip(state.tipIndex)
  }, 3500)

  document.addEventListener('langchange', () => {
    /* Re-resolve permission / camera-error overlay from i18n keys (not frozen strings). */
    renderPermission()
    paintFrameHint()
    if (bootLabel) setText(bootLabel, t('scan.loadingScanner', 'Loading live scanner'))
    if (modelHost) {
      modelHost.setAttribute('aria-label', t('scan.viewer', 'Artifact 3D view. Drag to rotate, pinch to zoom.'))
    }
    syncResultChrome()
    if (state.mode === 'VIEWING' || state.mode === 'INFO_OPEN') {
      fillResultCopy(state.artifact, state.infoLoading)
    }
    syncSheetToggle(state.mode === 'INFO_OPEN')
    paintTip(state.tipIndex)
    paintScanMonitor()
    paintZoomChrome()
    renderOverlay()
  })

  paintFrameHint()
  paintTip(state.tipIndex)

  function onModelProgress(frac) {
    if (!bootLabel) return
    const pct = Math.round(Math.max(0, Math.min(1, Number(frac) || 0)) * 100)
    setText(bootLabel, t('scan.loadingModel', 'Loading scanner… {pct}%').replaceAll('{pct}', String(pct)))
  }

  function clearModelFailUi() {
    const fail = qs('#scanModelFail', root)
    if (fail) fail.remove()
    if (modelStatus) {
      modelStatus.hidden = true
      modelStatus.removeAttribute('title')
      modelStatus.replaceChildren()
      setText(modelStatus, '')
    }
  }

  function showModelLoadError(detail) {
    if (!modelStatus) return
    modelStatus.hidden = false
    modelStatus.removeAttribute('title')
    setText(modelStatus, t('scan.modelFailed', 'Could not load the recognition model.'))
    const fail = document.createElement('div')
    fail.id = 'scanModelFail'
    fail.className = 'scan-model-fail'
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.className = 'scan-model-retry'
    retry.textContent = t('scan.tryAgain', 'Try again')
    retry.addEventListener('click', () => {
      void loadScanner()
    })
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = t('scan.details', 'Details')
    const errEl = document.createElement('span')
    errEl.textContent = detail
    details.append(summary, errEl)
    fail.append(retry, details)
    modelStatus.after(fail)
  }

  async function loadScanner() {
    state.modelReady = false
    clearModelFailUi()
    showScanBoot()
    try {
      await preloadRdScanner(onModelProgress)
      const labels = await getRdModelClasses()
      state.knownClasses = new Set(labels)
      state.modelReady = true
      clearModelFailUi()
      hideScanBoot()
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err || 'unknown error')
      console.error('[Live Scan] model load failed', err)
      hideScanBoot()
      showModelLoadError(detail)
    }
  }

  void loadScanner()

  renderPermission()
  void warmCatalogMap(state.catalogByRd).then(() => {
    state.catalogWarmed = true
    renderOverlay()
    if (state.artifact) paintRelated(state.artifact)
  })
  void requestCamera()
  document.addEventListener('sl-scan-preview', (event) => {
    const code = event?.detail?.code
    if (code) void openArtifactFromDetection(String(code), 0.99)
  })

  function teardownCamera() {
    state.cameraRequestId += 1
    if (leaveResultT) {
      window.clearTimeout(leaveResultT)
      leaveResultT = 0
    }
    leavingResult = false
    stopInferenceLoop()
    stopStream()
    if (modelStage) {
      modelStage.dispose()
      modelStage = null
    }
  }

  window.addEventListener('pagehide', teardownCamera)
  window.addEventListener('beforeunload', teardownCamera)
  window.addEventListener('pageshow', (event) => {
    /* bfcache restore: tracks were stopped on pagehide — fully release then restart. */
    if (event.persisted) {
      state.cameraState = 'requesting'
      state.cameraMessageKey = ''
      renderPermission()
      void requestCamera()
    }
  })
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initScanPage)
} else {
  initScanPage()
}
