import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const hall = join(dirname(fileURLToPath(import.meta.url)), '..')
const themeSrc = readFileSync(join(hall, 'scripts/06-theme.js'), 'utf8')
const presidentsSrc = readFileSync(join(hall, 'scripts/16-presidents.js'), 'utf8')

assert.match(themeSrc, /speakQueue/)
assert.match(themeSrc, /function speakChunks/)
assert.match(themeSrc, /function speakNext/)
assert.match(themeSrc, /function buildPresidentSpeakChunks/)
assert.match(themeSrc, /speakWatch \+= 1/)
assert.match(themeSrc, /function waitForVoices/)
assert.match(themeSrc, /function voicesList/)
assert.match(themeSrc, /voiceschanged/)
assert.match(themeSrc, /clearVoiceWait/)
assert.match(themeSrc, /voiceMissingSticky/)
assert.match(themeSrc, /showVoiceFallback/)
assert.match(themeSrc, /settings\.voiceFallback/)
assert.match(themeSrc, /u\.lang = voice\.lang/)
assert.match(themeSrc, /langVoice/)
assert.match(themeSrc, /forceFallback/)
assert.match(themeSrc, /voices\[i\]\.default/)
assert.match(themeSrc, /normalized:\s*true/)
assert.match(themeSrc, /\\bHno\\\.\?/)
assert.match(themeSrc, /Hermano/)
assert.match(themeSrc, /Brother/)
assert.match(themeSrc, /修士/)
assert.match(themeSrc, /F S C/)
assert.match(themeSrc, /E D D/)
assert.match(themeSrc, /Doctora/)
assert.match(themeSrc, /settings\.voiceMissing/)
assert.match(themeSrc, /referencesHeading/)
assert.match(themeSrc, /historyHeading|infoHeading/)
assert.match(themeSrc, /speechLangTag/)
assert.match(themeSrc, /fil-PH/)
assert.match(themeSrc, /zh-CN/)
assert.match(themeSrc, /window\.slSpeakArtifact\s*=\s*speakArtifact/)
assert.match(themeSrc, /window\.slSpeakStop\s*=\s*stopSpeak/)
assert.match(themeSrc, /function speakArtifact\(title,\s*desc\)/)
assert.doesNotMatch(themeSrc, /speakQueue = \[\];\s*utterance = null;\s*hideSpeakChrome\(\);\s*showVoiceMissing/)
assert.match(presidentsSrc, /references:\s*refs/)
assert.match(presidentsSrc, /historyHeading/)
assert.match(presidentsSrc, /presidentBioTranslation/)
assert.match(presidentsSrc, /langchange/)
assert.match(presidentsSrc, /pres\.years/)
assert.match(presidentsSrc, /pres\.nickname/)
assert.match(presidentsSrc, /paintHistory\(currentPresident\.biography/)
assert.match(presidentsSrc, /headingName\(currentPresident\)/)
assert.match(presidentsSrc, /slSpeakStop/)
assert.match(
  presidentsSrc,
  /addEventListener\('langchange'[\s\S]*paintHistory\(currentPresident\.biography[\s\S]*true\)/,
)

const normalize = extractFn(themeSrc, 'speakNormalize')
const split = extractFn(themeSrc, 'splitSpeakSentences')
const speechLangTag = extractFn(themeSrc, 'speechLangTag')
const buildPresidentSpeakChunks = extractFn(themeSrc, 'buildPresidentSpeakChunks', {
  speechLangTag,
  splitSpeakSentences: split,
  speakNormalize: normalize,
  window: { pmLang: () => 'en' },
})

assert.equal(speechLangTag('fil'), 'fil-PH')
assert.equal(speechLangTag('tl'), 'fil-PH')
assert.equal(speechLangTag('zh'), 'zh-CN')
assert.equal(speechLangTag('zh-Hans'), 'zh-CN')
assert.equal(speechLangTag('es'), 'es-ES')
assert.equal(speechLangTag('en'), 'en-US')

assert.equal(normalize('Br. Andrew Gonzalez FSC', 'en'), 'Brother Andrew Gonzalez F S C')
assert.equal(normalize('Br. Andrew Gonzalez FSC', 'es'), 'Hermano Andrew Gonzalez F S C')
assert.equal(normalize('Hno. Rafael Donato', 'es'), 'Hermano Rafael Donato')
assert.equal(normalize('Br Sockie', 'en'), 'Brother Sockie')
assert.equal(normalize('Br. Sockie', 'fil'), 'Brother Sockie')
assert.equal(normalize('Br. Sockie', 'zh'), '修士 Sockie')
assert.equal(normalize('Dra. Carmelita Quebengco', 'es'), 'Doctora Carmelita Quebengco')
assert.equal(normalize('Dr. Carmelita Quebengco EdD', 'en'), 'Doctor Carmelita Quebengco E D D')
assert.equal(normalize('St. La Salle', 'en'), 'Saint La Salle')
assert.match(normalize('Ph.D. in Linguistics', 'en'), /Ph\.D\./)
assert.match(normalize('Br. Iñigo R. Riola', 'en'), /Brother Iñigo R\. Riola/)

assert.deepEqual(split('One sentence. Two sentence! Three?'), [
  'One sentence.',
  'Two sentence!',
  'Three?',
])
assert.deepEqual(split(normalize('Br. Andrew B. Gonzalez FSC', 'en')), [
  'Brother Andrew B. Gonzalez F S C',
])
assert.deepEqual(split('earned his Ph.D. in Linguistics at Berkeley.'), [
  'earned his Ph.D. in Linguistics at Berkeley.',
])
assert.equal(split(normalize('Br. Andrew B. Gonzalez FSC. He served.', 'en')).length, 2)

const catalog = JSON.parse(readFileSync(join(hall, 'public/data/catalog.json'), 'utf8'))
for (const row of catalog.presidents) {
  assert.ok(split(normalize(row.biography, 'en')).length >= 1, row.name)
  assert.ok((row.references || []).length >= 1, row.name)
}

const gonzalez = catalog.presidents.find((p) => /Gonzalez/i.test(p.name))
assert.equal(gonzalez.references.length, 5)

const langCases = [
  {
    lang: 'en',
    tag: 'en-US',
    nick: 'Nickname Andy',
    years: 'Years of presidency 1987-1991; 1994-1998',
    info: 'Information',
    refsHeading: 'References',
  },
  {
    lang: 'fil',
    tag: 'fil-PH',
    nick: 'Palayaw Andy',
    years: 'Mga Taon ng Pagkapangulo 1987-1991; 1994-1998',
    info: 'Impormasyon',
    refsHeading: 'Mga Sanggunian',
  },
  {
    lang: 'es',
    tag: 'es-ES',
    nick: 'Apodo Andy',
    years: 'Años de presidencia 1987-1991; 1994-1998',
    info: 'Información',
    refsHeading: 'Referencias',
  },
  {
    lang: 'zh',
    tag: 'zh-CN',
    nick: '昵称 Andy',
    years: '校长任期 1987-1991; 1994-1998',
    info: '简介',
    refsHeading: '参考文献',
  },
]

for (const L of langCases) {
  const chunks = buildPresidentSpeakChunks({
    name: 'Br. Andrew B. Gonzalez FSC',
    nickname: L.nick,
    years: L.years,
    historyHeading: L.info,
    bio: 'First sentence. Second sentence.',
    referencesHeading: L.refsHeading,
    references: gonzalez.references,
    lang: L.lang,
  })
  const texts = chunks.map((c) => c.text)
  const nameSpoken = normalize('Br. Andrew B. Gonzalez FSC', L.tag)
  assert.equal(texts[0], nameSpoken, L.lang + ' name first')
  assert.equal(texts[1], L.nick, L.lang + ' nickname second')
  assert.equal(texts[2], L.years, L.lang + ' years third')
  assert.equal(texts[3], L.info, L.lang + ' information heading fourth')
  assert.ok(texts.includes('First sentence.'), L.lang + ' bio sentences')
  assert.ok(texts.includes('Second sentence.'), L.lang + ' bio sentences')
  const infoAt = texts.indexOf(L.info)
  const firstBioAt = texts.indexOf('First sentence.')
  const secondBioAt = texts.indexOf('Second sentence.')
  const refsAt = texts.indexOf(L.refsHeading)
  assert.ok(infoAt === 3, L.lang + ' information heading position')
  assert.ok(firstBioAt > infoAt && secondBioAt === firstBioAt + 1, L.lang + ' bio after information')
  assert.ok(refsAt === secondBioAt + 1, L.lang + ' references after information body')
  assert.ok(refsAt + 1 < texts.length, L.lang + ' has reference lines')
  const joinedRefs = texts.slice(refsAt + 1).join(' ')
  for (const ref of gonzalez.references) {
    const needle = normalize(ref, 'en-US').replace(/\s+/g, ' ').trim()
    assert.ok(joinedRefs.includes(needle.split('.')[0]), L.lang + ' keeps reference content in order')
  }
  assert.ok(
    chunks.slice(0, refsAt + 1).every((c) => c.lang === L.tag),
    L.lang + ' UI chunks use selected language tag',
  )
  assert.ok(
    chunks.slice(refsAt + 1).every((c) => c.lang === 'en-US'),
    L.lang + ' reference lines stay English',
  )
}

let speakWatch = 0
let queue = []
let uttered = []
function stopSpeak() {
  speakWatch += 1
  queue = []
}
function speakNext(watch) {
  if (watch !== speakWatch) return
  if (!queue.length) return
  const chunk = queue.shift()
  uttered.push(chunk)
  speakNext(watch)
}
function speakChunks(chunks) {
  stopSpeak()
  queue = chunks.slice()
  speakNext(speakWatch)
}

const labeled = [
  { text: 'Brother Andrew B. Gonzalez F S C', lang: 'en-US' },
  { text: 'Nickname Andy', lang: 'en-US' },
  { text: 'Years of presidency 1987-1991; 1994-1998', lang: 'en-US' },
  { text: 'Information', lang: 'en-US' },
  { text: 'Bio one.', lang: 'en-US' },
  { text: 'Bio two.', lang: 'en-US' },
  { text: 'References', lang: 'en-US' },
  ...gonzalez.references.map((r) => ({ text: r, lang: 'en-US' })),
]
speakChunks(labeled)
assert.equal(uttered.length, 7 + gonzalez.references.length)
assert.equal(uttered[0].text, 'Brother Andrew B. Gonzalez F S C')
assert.equal(uttered[1].text, 'Nickname Andy')
assert.equal(uttered[2].text, 'Years of presidency 1987-1991; 1994-1998')
assert.equal(uttered[3].text, 'Information')
assert.equal(uttered[6].text, 'References')
stopSpeak()
const frozen = uttered.length
speakNext(speakWatch - 1)
assert.equal(uttered.length, frozen, 'stale callbacks must not continue after cancel')

uttered = []
let voices = []
let missingShown = []
let fallbackShown = []
let delayedResumed = false
let statusHiddenWhileMissing = false
let voiceMissingSticky = false
let stopVisible = false
let skipped = []
function pickVoice(preferred, strict) {
  const prefer = String(preferred || '').toLowerCase().replace('_', '-')
  const keys = [prefer, prefer.split('-')[0]]
  if (prefer.indexOf('fil') === 0 || prefer.indexOf('tl') === 0) {
    keys.push('fil-ph', 'fil', 'tl-ph', 'tl')
  }
  if (prefer.indexOf('es') === 0) keys.push('es-es', 'es')
  if (prefer.indexOf('zh') === 0) keys.push('zh-cn', 'zh')
  const hit = voices.find((v) => {
    const vl = String(v.lang || '').toLowerCase().replace('_', '-')
    return keys.some((k) => k && (vl === k || vl.indexOf(k + '-') === 0))
  })
  if (hit) return hit
  if (strict) return null
  const def = voices.find((v) => v.default)
  if (def) return def
  return voices.find((v) => String(v.lang || '').toLowerCase().indexOf('en') === 0) || voices[0] || null
}
function showVoiceMissing(lang) {
  missingShown.push(lang)
  voiceMissingSticky = true
}
function showVoiceFallback(lang) {
  fallbackShown.push(lang)
  voiceMissingSticky = true
}
function hideVoiceStatus() {
  if (voiceMissingSticky) return
  statusHiddenWhileMissing = true
}
function speakNextWithFallback(watch, opts = {}) {
  if (watch !== speakWatch) return
  if (!queue.length) return
  if (!voices.length) {
    delayedResumed = false
    return
  }
  const chunk = queue.shift()
  const prefer = chunk.lang
  const forceFallback = !!chunk.forceFallback
  const langVoice = (!forceFallback && prefer) ? pickVoice(prefer, true) : null
  const voice = langVoice || pickVoice(prefer, false)
  if (prefer && !langVoice && voice) {
    if (!voiceMissingSticky) showVoiceFallback(prefer)
  } else if (!prefer || langVoice) {
    hideVoiceStatus()
  }
  if (prefer && !voice) {
    if (!voiceMissingSticky) showVoiceFallback(prefer)
    // never skip — speak with browser default lang tag
  }
  if (opts.failLangs && opts.failLangs.includes(prefer) && !forceFallback) {
    skipped.push(chunk.text)
    queue.unshift({
      text: chunk.text,
      lang: prefer,
      forceFallback: true,
      retried: true,
    })
    speakNextWithFallback(watch, opts)
    return
  }
  stopVisible = true
  uttered.push({
    text: chunk.text,
    requestLang: prefer,
    lang: (voice && voice.lang) || 'en-US',
    voice: voice && voice.lang,
  })
  speakNextWithFallback(watch, opts)
}
function onVoicesChanged(watch) {
  if (watch !== speakWatch) return
  if (!voices.length) return
  if (queue.length) {
    delayedResumed = true
    speakNextWithFallback(speakWatch)
  }
}

speakWatch += 1
const waitWatch = speakWatch
queue = [
  { text: 'Nombre', lang: 'es-ES' },
  { text: 'Bio.', lang: 'es-ES' },
  { text: 'Ref one', lang: 'en-US' },
]
speakNextWithFallback(speakWatch)
assert.equal(uttered.length, 0, 'must wait when voices are still loading')
assert.equal(missingShown.length, 0, 'empty voice list is not a missing-language notice')
assert.equal(fallbackShown.length, 0)
voices = [{ lang: 'es-ES' }, { lang: 'en-US' }]
onVoicesChanged(waitWatch)
assert.equal(delayedResumed, true)
assert.equal(uttered.length, 3)
assert.deepEqual(
  uttered.map((u) => u.requestLang),
  ['es-ES', 'es-ES', 'en-US'],
)
assert.deepEqual(
  uttered.map((u) => u.lang),
  ['es-ES', 'es-ES', 'en-US'],
)
assert.equal(uttered[0].text, 'Nombre', 'late voices must start at item 1')

speakWatch += 1
const cancelledWatch = speakWatch - 1
queue = [{ text: 'Stale', lang: 'es-ES' }]
voices = [{ lang: 'es-ES' }]
delayedResumed = false
onVoicesChanged(cancelledWatch)
assert.equal(delayedResumed, false, 'cancelled readings must not resume on later voiceschanged')
assert.equal(queue.length, 1)

for (const L of langCases) {
  const presidentQueue = buildPresidentSpeakChunks({
    name: 'Br. Andrew B. Gonzalez FSC',
    nickname: L.nick,
    years: L.years,
    historyHeading: L.info,
    bio: 'Talambuhay isa.',
    referencesHeading: L.refsHeading,
    references: ['Ref A', 'Ref B'],
    lang: L.lang,
  })

  speakWatch += 1
  queue = presidentQueue.map((c) => ({ ...c }))
  uttered = []
  missingShown = []
  fallbackShown = []
  statusHiddenWhileMissing = false
  voiceMissingSticky = false
  stopVisible = false
  voices = [{ lang: 'en-US', default: true }]
  speakNextWithFallback(speakWatch)
  assert.equal(uttered[0].text, normalize('Br. Andrew B. Gonzalez FSC', L.tag), L.lang + ' order without installed voice')
  assert.equal(uttered[1].text, L.nick)
  assert.equal(uttered[2].text, L.years)
  assert.equal(uttered[3].text, L.info)
  assert.equal(uttered[4].text, 'Talambuhay isa.')
  assert.equal(uttered[5].text, L.refsHeading)
  assert.deepEqual(uttered.slice(6).map((u) => u.text), ['Ref A', 'Ref B'])
  if (L.lang === 'en') {
    assert.deepEqual(fallbackShown, [])
  } else {
    assert.deepEqual(fallbackShown, [L.tag])
    assert.equal(statusHiddenWhileMissing, false, L.lang + ' fallback note stays')
  }
  assert.equal(stopVisible, true, L.lang + ' Stop remains')

  speakWatch += 1
  queue = presidentQueue.map((c) => ({ ...c }))
  uttered = []
  fallbackShown = []
  missingShown = []
  voiceMissingSticky = false
  voices = [{ lang: L.tag }, { lang: 'en-US', default: true }]
  speakNextWithFallback(speakWatch)
  assert.deepEqual(fallbackShown, [])
  assert.equal(uttered[0].lang, L.tag)
  assert.equal(uttered[uttered.length - 1].lang, 'en-US')
  assert.deepEqual(
    uttered.map((u) => u.text),
    presidentQueue.map((c) => c.text),
    L.lang + ' order with installed voice',
  )
}

speakWatch += 1
queue = [
  { text: 'Buong pangalan', lang: 'fil-PH' },
  { text: 'Palayaw Nick', lang: 'fil-PH' },
  { text: 'Impormasyon', lang: 'fil-PH' },
  { text: 'Unang pangungusap.', lang: 'fil-PH' },
  { text: 'Mga Sanggunian', lang: 'fil-PH' },
  { text: 'Ref', lang: 'en-US' },
]
uttered = []
skipped = []
fallbackShown = []
voices = [{ lang: 'fil-PH' }, { lang: 'en-US', default: true }]
speakNextWithFallback(speakWatch, { failLangs: ['fil-PH'] })
assert.deepEqual(
  uttered.map((u) => u.text),
  ['Buong pangalan', 'Palayaw Nick', 'Impormasyon', 'Unang pangungusap.', 'Mga Sanggunian', 'Ref'],
  'failed preferred voice must retry with fallback instead of jumping to references',
)
assert.ok(skipped.length >= 1)

speakWatch += 1
queue = [{ text: 'Impormasyon', lang: 'fil-PH' }]
uttered = []
fallbackShown = []
voices = [{ lang: 'tl-PH' }, { lang: 'en-US' }]
speakNextWithFallback(speakWatch)
assert.deepEqual(fallbackShown, [])
assert.equal(uttered[0].lang, 'tl-PH')

speakWatch += 1
queue = []
uttered = []
const restartLang = 'zh-CN'
speakChunks([
  { text: '修士 Sockie', lang: restartLang },
  { text: '昵称 Sockie', lang: restartLang },
  { text: '简介', lang: restartLang },
  { text: '参考文献', lang: restartLang },
  { text: 'English ref', lang: 'en-US' },
])
assert.deepEqual(
  uttered.map((u) => u.lang || restartLang),
  [restartLang, restartLang, restartLang, restartLang, 'en-US'],
)
assert.match(themeSrc, /speakNormalize\(s,\s*tag\)|speakNormalize\(text,\s*prefer\)/)
assert.match(themeSrc, /setTimeout\(function\(\)\{\s*if\(watch !== speakWatch\) return;\s*speakNext\(watch\);/)

speakWatch += 1
const lateWatch = speakWatch
queue = buildPresidentSpeakChunks({
  name: 'Nombre',
  nickname: 'Apodo X',
  years: 'Años 2000',
  historyHeading: 'Información',
  bio: 'Bio.',
  referencesHeading: 'Referencias',
  references: ['Ref'],
  lang: 'es',
})
uttered = []
voices = []
speakNextWithFallback(lateWatch)
assert.equal(uttered.length, 0)
await delay(10)
voices = [{ lang: 'en-US', default: true }]
onVoicesChanged(lateWatch)
assert.equal(uttered[0].text, 'Nombre')
assert.equal(uttered[1].text, 'Apodo X')
assert.equal(uttered[2].text, 'Años 2000')
assert.equal(uttered[3].text, 'Información')
assert.equal(uttered[4].text, 'Bio.')
assert.equal(uttered[5].text, 'Referencias')
assert.equal(uttered[6].text, 'Ref')

console.log('ok')

function extractFn(src, name, scope = {}) {
  const re = new RegExp(`function ${name}\\([^)]*\\)\\{`)
  const start = src.search(re)
  assert.ok(start >= 0, name)
  let i = src.indexOf('{', start)
  let depth = 0
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) {
        const body = src.slice(start, i + 1)
        const keys = Object.keys(scope)
        // eslint-disable-next-line no-new-func
        return new Function(...keys, `return (${body});`)(...keys.map((k) => scope[k]))
      }
    }
  }
  throw new Error('unclosed ' + name)
}
