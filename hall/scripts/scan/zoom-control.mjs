const ZOOM_STEPS = [1, 2, 3]
const ZOOM_MIN = 1
const ZOOM_MAX = 3

export function clampScanZoom(z) {
  const n = Number(z)
  if (!Number.isFinite(n)) return ZOOM_MIN
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, n))
}

export function nextZoomStep(z) {
  const t = clampScanZoom(z)
  if (t < 1.95) return 2
  if (t < 2.95) return 3
  return 1
}

export function zoomLabel(z) {
  const t = clampScanZoom(z)
  for (const step of ZOOM_STEPS) {
    if (Math.abs(t - step) < 0.08) return `×${step}`
  }
  return `×${t.toFixed(1)}`
}

export function createScanZoom() {
  let shown = 1

  function apply(nextZoom) {
    shown = clampScanZoom(nextZoom)
  }

  return {
    apply,
    tick() {},
    get shown() { return shown },
    get target() { return shown },
    get label() { return zoomLabel(shown) },
  }
}
