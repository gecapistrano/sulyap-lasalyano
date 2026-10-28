export function recordView(stack, code) {
  const next = String(code || '').trim().toUpperCase()
  if (!next) return stack
  const list = Array.isArray(stack) ? stack : []
  if (list[list.length - 1] === next) return list
  return list.concat([next])
}

export function previousView(stack) {
  const list = Array.isArray(stack) ? stack : []
  if (list.length < 2) return { stack: [], code: '' }
  const next = list.slice(0, -1)
  return { stack: next, code: next[next.length - 1] || '' }
}
