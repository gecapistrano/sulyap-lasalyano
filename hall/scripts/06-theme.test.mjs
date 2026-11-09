import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const hall = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => readFileSync(join(hall, rel), 'utf8')

const theme = read('scripts/06-theme.js')
assert.match(theme, /sl-settings/)
assert.match(theme, /theme:\s*['"]system['"]/)
assert.match(theme, /['"]Settings['"],\s*['"]aria-label['"]/)
assert.match(theme, /Reset settings/)
assert.match(theme, /settingsReadAloud/)
assert.match(theme, /settingsPwa/)
assert.match(theme, /I18N_ENABLED/)
assert.match(theme, /langDropdown|settings-lang-btn/)
assert.match(theme, /settings\.lang\.en/)
assert.match(theme, /role:\s*['"]listbox['"]/)
assert.match(theme, /data-text/)
assert.match(theme, /data-theme/)
assert.match(theme, /TEXT_STEPS/)
assert.match(theme, /type:\s*['"]range['"]/)
assert.match(theme, /role:\s*['"]switch['"]/)
assert.match(theme, /textScale/)
assert.match(theme, /prefers-color-scheme:\s*dark/)
assert.match(theme, /slSpeakPresident/)
assert.match(theme, /slSpeakOn/)
assert.match(theme, /slSpeakStart/)
assert.match(theme, /voicesBound/)
assert.match(theme, /speakQueue/)
assert.match(theme, /speakChunks/)
assert.match(theme, /Hermano/)
assert.match(theme, /settings\.voiceMissing/)
assert.match(theme, /settings\.voiceFallback/)
assert.match(theme, /showVoiceFallback/)
assert.match(theme, /\\bBr\\\.\(\?=\\s\|\$\)/)
assert.match(theme, /not-allowed/)
assert.match(theme, /pickVoice\([^\n]+strict/)
assert.doesNotMatch(theme, /removeItem\(['"]pm-theme['"]\)/)
assert.doesNotMatch(theme, /HemisphereLight|studioPaint|MeshStandardMaterial/)
assert.doesNotMatch(theme, /radios\(['"]sl-text['"]/)
assert.doesNotMatch(theme, /radios\(['"]sl-voice['"]/)
assert.doesNotMatch(theme, /radios\(['"]sl-lang['"]/)

const tokens = read('styles/01-tokens.css')
assert.match(tokens, /\[data-theme="dark"\]/)
assert.match(tokens, /\[data-text="large"\]/)
assert.match(tokens, /--sl-text/)
assert.match(tokens, /html\[data-text="large"\]\s*\{[^}]*font-size:\s*125%/)
assert.match(tokens, /:root\{[^}]*--card:#F7F4EF/)
assert.match(tokens, /\[data-theme="dark"\]\{[^}]*--card:#122018/)
assert.match(tokens, /\[data-theme="dark"\]\{[^}]*--ink:var\(--brand-ivory\)/)
assert.match(tokens, /:root\{[^}]*--ink:#1A241E/)

const i18n = read('scripts/02-i18n.js')
assert.match(i18n, /window\.I18N_ENABLED\s*=\s*I18N_ENABLED/)
assert.match(i18n, /var I18N_ENABLED = true/)

const pwa = read('scripts/18-pwa.js')
assert.match(pwa, /settingsPwa/)
assert.match(pwa, /sl-settings-ready/)
assert.doesNotMatch(pwa, /\.site-footer \.f-tile/)

const stage = read('scripts/scan/model-stage.js')
assert.match(stage, /HemisphereLight\(0xf7f4ef, 0x8a8680, 0\.78\)/)
assert.match(stage, /AmbientLight\(0xffffff, 0\.82\)/)
assert.match(stage, /function studioPaint/)

const pages = [
  'index.html',
  'scan.html',
  'knowledge-graph.html',
  'president.html',
  '404.html',
  'curator.html',
]
for (const page of pages) {
  const html = read(page)
  assert.match(html, /scripts\/06-theme\.js/, page)
  assert.doesNotMatch(html, /defer[^>]*06-theme\.js/, page)
  assert.doesNotMatch(html, /localStorage\.removeItem\(['"]pm-theme['"]\)/, page)
}

const index = read('index.html')
assert.match(index, /06-theme\.js[\s\S]*01-tokens\.css/)

const kg = read('scripts/15-kg-graph.js')
assert.match(kg, /sl-settings/)
assert.doesNotMatch(kg, /localStorage\.setItem\(DARK_KEY/)

console.log('ok')
