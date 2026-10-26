export function isUsableTranslation(source, translated) {
  const src = String(source || '').trim()
  const out = String(translated || '').trim()
  if (!out) return false
  if (/MYMEMORY|QUERY LENGTH|USAGE LIMIT|PLEASE SELECT TWO DISTINCT/i.test(out)) return false
  if (/https?:\/\/|\bwww\./i.test(out) && !/https?:\/\/|\bwww\./i.test(src)) return false
  if (/\b[\w.+-]+@[\w.-]+\.\w{2,}\b/.test(out) && !/@/.test(src)) return false
  if (/\+\d{1,3}[\s.-]?\(?\d/.test(out) && !/\+\d/.test(src)) return false
  return true
}

export function sanitizeTranslation(source, translated) {
  let out = String(translated || '').trim()
  if (!out) return ''
  out = out.replace(/(?:^|\s)Email:\s*[\w.+-]+@[\w.-]+\.\w{2,}/gi, '')
  out = out.replace(/\bMYMEMORY WARNING:[\s\S]*/i, '')
  out = out.trim()
  return isUsableTranslation(source, out) ? out : ''
}
