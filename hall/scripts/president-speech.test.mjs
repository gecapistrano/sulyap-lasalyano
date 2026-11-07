import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const hall = join(dirname(fileURLToPath(import.meta.url)), '..')
const themeSrc = readFileSync(join(hall, 'scripts/06-theme.js'), 'utf8')
const presidentsSrc = readFileSync(join(hall, 'scripts/16-presidents.js'), 'utf8')

assert.match(themeSrc, /speakQueue/)
assert.match(themeSrc, /function speakChunks/)
assert.match(themeSrc, /function speakNext/)
assert.match(themeSrc, /speakWatch \+= 1/)
assert.match(themeSrc, /function waitForVoices/)
assert.match(themeSrc, /function voicesList/)
assert.match(themeSrc, /voiceschanged/)
assert.match(themeSrc, /clearVoiceWait/)
assert.match(themeSrc, /voiceMissingSticky/)
assert.match(themeSrc, /u\.lang = prefer/)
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
let delayedResumed = false
let statusHiddenWhileMissing = false
let voiceMissingSticky = false
function pickVoice(preferred, strict) {
  const keys = [String(preferred || '').toLowerCase(), String(preferred || '').toLowerCase().split('-')[0]]
  const hit = voices.find((v) => keys.some((k) => String(v.lang || '').toLowerCase().indexOf(k) === 0))
  if (hit) return hit
  return strict ? null : voices[0] || null
}
function showVoiceMissing(lang) {
  missingShown.push(lang)
  voiceMissingSticky = true
}
function hideVoiceStatus() {
  if (voiceMissingSticky) return
  statusHiddenWhileMissing = true
}
function speakNextStrict(watch) {
  if (watch !== speakWatch) return
  if (!queue.length) return
  if (!voices.length) {
    delayedResumed = false
    return
  }
  const chunk = queue.shift()
  const voice = pickVoice(chunk.lang, true)
  if (!voice) {
    showVoiceMissing(chunk.lang)
    speakNextStrict(watch)
    return
  }
  hideVoiceStatus()
  uttered.push({ text: chunk.text, lang: chunk.lang, voice: voice.lang })
  speakNextStrict(watch)
}
function onVoicesChanged(watch) {
  if (watch !== speakWatch) return
  if (!voices.length) return
  if (queue.length) {
    delayedResumed = true
    speakNextStrict(speakWatch)
  }
}

speakWatch += 1
const waitWatch = speakWatch
queue = [
  { text: 'Nombre', lang: 'es-ES' },
  { text: 'Bio.', lang: 'es-ES' },
  { text: 'Ref one', lang: 'en-US' },
]
speakNextStrict(speakWatch)
assert.equal(uttered.length, 0, 'must wait when voices are still loading')
assert.equal(missingShown.length, 0, 'empty voice list is not a missing-language notice')
voices = [{ lang: 'es-ES' }, { lang: 'en-US' }]
onVoicesChanged(waitWatch)
assert.equal(delayedResumed, true)
assert.equal(uttered.length, 3)
assert.deepEqual(
  uttered.map((u) => u.lang),
  ['es-ES', 'es-ES', 'en-US'],
)

speakWatch += 1
const cancelledWatch = speakWatch - 1
queue = [{ text: 'Stale', lang: 'es-ES' }]
voices = [{ lang: 'es-ES' }]
delayedResumed = false
onVoicesChanged(cancelledWatch)
assert.equal(delayedResumed, false, 'cancelled readings must not resume on later voiceschanged')
assert.equal(queue.length, 1)

speakWatch += 1
queue = [{ text: 'Impormasyon', lang: 'fil-PH' }, { text: 'Ref', lang: 'en-US' }]
uttered = []
missingShown = []
statusHiddenWhileMissing = false
voiceMissingSticky = false
voices = [{ lang: 'en-US' }]
speakNextStrict(speakWatch)
assert.deepEqual(missingShown, ['fil-PH'])
assert.equal(statusHiddenWhileMissing, false, 'English refs must not clear missing-language notice')
assert.deepEqual(
  uttered.map((u) => u.text),
  ['Ref'],
)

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

console.log('ok')

function extractFn(src, name) {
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
        return new Function(`return (${body});`)()
      }
    }
  }
  throw new Error('unclosed ' + name)
}
