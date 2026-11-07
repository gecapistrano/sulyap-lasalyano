import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { previousView, recordView } from './kg-item-nav.mjs'

assert.deepEqual(recordView([], 'rd244'), ['RD244'])
assert.deepEqual(recordView(['RD322'], 'RD244'), ['RD322', 'RD244'])
assert.deepEqual(recordView(['RD322'], 'rd322'), ['RD322'])

const popped = previousView(['RD322', 'RD244'])
assert.equal(popped.code, 'RD322')
assert.deepEqual(popped.stack, ['RD322'])
assert.equal(previousView(['RD322']).code, '')

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const html = readFileSync(join(root, 'knowledge-graph.html'), 'utf8')
assert.match(html, /id="kgItemClose"/)
assert.match(html, /class="kg-back-arrow"/)
assert.match(html, /id="kgPresOverlay"/)
assert.match(html, /id="kgPresFrame"/)

const presHtml = readFileSync(join(root, 'president.html'), 'utf8')
assert.match(presHtml, /pres-embed/)
assert.match(presHtml, /13-presidents\.css\?v=/)

const sheet = readFileSync(join(root, 'scripts/kg-item-sheet.js'), 'utf8')
assert.match(sheet, /previousView/)
assert.match(sheet, /kgItemClose/)
assert.match(sheet, /modelStage\.dispose/)
assert.match(sheet, /fromHistory/)
assert.match(sheet, /if \(!open\) showOverlay\(\);\s*else collapse\(\)/)
assert.match(sheet, /src === shownUrl && modelStage/)
assert.match(sheet, /catalog-translate\.mjs/)
assert.match(sheet, /translateCatalogFields/)
assert.match(sheet, /addEventListener\('langchange'/)

const scan = readFileSync(join(root, 'scripts/13-scan.js'), 'utf8')
assert.match(scan, /function openRelatedArtifact/)
assert.match(scan, /collapseSheet\(\)/)
assert.doesNotMatch(scan, /if \(stayOpen\) expandSheet\(\)/)
assert.match(scan, /translateCatalogFields/)
assert.match(scan, /from '\.\/catalog-translate\.mjs/)
assert.doesNotMatch(scan, /async function translateCatalogText/)

const presidents = readFileSync(join(root, 'scripts/16-presidents.js'), 'utf8')
assert.match(presidents, /scrollTop = 0/)
assert.match(presidents, /embed=1/)
assert.match(presidents, /from '\.\/catalog-translate\.mjs/)
assert.doesNotMatch(presidents, /function translateCatalogText/)
assert.match(presidents, /slSpeakPresident/)
assert.match(presidents, /queuePresidentSpeak/)
assert.match(presidents, /presidentBioTranslation/)
assert.match(presidents, /historyHeading/)
assert.match(presidents, /referencesHeading/)
assert.match(presidents, /addEventListener\('langchange'/)
assert.doesNotMatch(presidents, /cached \|\| source/)
assert.match(sheet, /kgPresFrame/)
assert.match(sheet, /is-pres-window-open/)
assert.match(sheet, /stopPresFrameSpeak/)

const presCss = readFileSync(join(root, 'styles/13-presidents.css'), 'utf8')
assert.match(presCss, /\.pres-embed/)
assert.match(readFileSync(join(root, 'styles/12-kg.css'), 'utf8'), /\.kg-pres-overlay/)

console.log('ok')
