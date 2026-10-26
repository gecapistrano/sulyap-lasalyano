const ZOOM_STEPS = [1, 2, 3]
const ZOOM_MIN = 1
const ZOOM_MAX = 3
export const ZOOM_MS = 320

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

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3
}

export function createScanZoom() {
  let shown = 1
  let target = 1
  let from = 1
  let animStart = 0
  let buttonJump = false

  function apply(nextZoom, opts) {
    const next = clampScanZoom(nextZoom)
    const fromButton = Boolean(opts && opts.fromButton)
    const immediate = Boolean(opts && opts.immediate) || !fromButton
    target = next
    buttonJump = fromButton && !immediate
    if (immediate) {
      shown = next
      from = next
      buttonJump = false
      animStart = 0
      return
    }
    from = shown
    animStart = 0
  }

  function tick(now) {
    if (animStart === 0 && shown === target) return
    const t = Math.min(1, Number(now) / ZOOM_MS)
    shown = from + (target - from) * easeOutCubic(t)
    if (t >= 1) {
      shown = target
      buttonJump = false
    }
  }

  return {
    apply,
    tick,
    get shown() { return shown },
    get target() { return target },
    get label() { return zoomLabel(buttonJump ? target : shown) },
  }
}
