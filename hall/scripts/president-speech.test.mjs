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
assert.match(themeSrc, /\\bHno\\\.\?/)
assert.match(themeSrc, /Hermano/)
assert.match(themeSrc, /Kapatid/)
assert.match(themeSrc, /修士/)
assert.match(themeSrc, /settings\.voiceMissing/)
assert.match(themeSrc, /referencesHeading/)
assert.match(themeSrc, /historyHeading|infoHeading/)
assert.match(presidentsSrc, /references:\s*refs/)
assert.match(presidentsSrc, /historyHeading/)
assert.match(presidentsSrc, /presidentBioTranslation/)
assert.match(presidentsSrc, /langchange/)

const normalize = extractFn(themeSrc, 'speakNormalize')
const split = extractFn(themeSrc, 'splitSpeakSentences')

assert.equal(normalize('Br. Andrew Gonzalez FSC', 'en'), 'Brother Andrew Gonzalez FSC')
assert.equal(normalize('Br. Andrew Gonzalez FSC', 'es'), 'Hermano Andrew Gonzalez FSC')
assert.equal(normalize('Hno. Rafael Donato', 'es'), 'Hermano Rafael Donato')
assert.equal(normalize('Br Sockie', 'en'), 'Brother Sockie')
assert.equal(normalize('Br. Sockie', 'fil'), 'Kapatid Sockie')
assert.equal(normalize('Br. Sockie', 'zh'), '修士 Sockie')
assert.equal(normalize('St. La Salle', 'en'), 'Saint La Salle')
assert.match(normalize('Ph.D. in Linguistics', 'en'), /Ph\.D\./)

assert.deepEqual(split('One sentence. Two sentence! Three?'), [
  'One sentence.',
  'Two sentence!',
  'Three?',
])

const catalog = JSON.parse(readFileSync(join(hall, 'public/data/catalog.json'), 'utf8'))
for (const row of catalog.presidents) {
  assert.ok(split(row.biography).length >= 1, row.name)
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

speakChunks([
  { text: 'Name' },
  { text: 'Nick' },
  { text: 'Years' },
  { text: 'Information' },
  { text: 'Bio one.' },
  { text: 'Bio two.' },
  { text: 'References' },
  ...gonzalez.references.map((r) => ({ text: r })),
])
assert.equal(uttered.length, 7 + gonzalez.references.length)
stopSpeak()
const frozen = uttered.length
speakNext(speakWatch - 1)
assert.equal(uttered.length, frozen, 'stale callbacks must not continue after cancel')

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
