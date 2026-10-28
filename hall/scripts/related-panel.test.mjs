import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RELATED_LIMIT, catalogItem, headingForTag, relatedGroups, tagsForItem } from './related-panel.js'

assert.equal(RELATED_LIMIT, 3)

const source = {
  code: 'RD322',
  title: 'Dark horse',
  owner: 'Br. Rafael S. Donato, FSC',
  year: '2024',
}
const catalog = [
  source,
  { code: 'RD317', title: 'Poster', owner: 'Br. Rafael S. Donato, FSC', year: '2024' },
  { code: 'RD318', title: 'Walnut horse', owner: 'Br. Rafael S. Donato, FSC', year: '2024' },
  { code: 'RD319', title: 'Cave wood', owner: 'Br. Rafael S. Donato, FSC', year: '2024' },
  { code: 'RD320', title: 'Medal', owner: 'Br. Rafael S. Donato, FSC', year: '2024' },
  { code: 'RD244', title: 'Brown horse', owner: 'Br. Rafael S. Donato, FSC', year: '2024' },
]

function codesOf(list) {
  return list.flatMap((group) => (group.items || []).map((item) => item.code))
}

const groups = relatedGroups(source, catalog)
assert.ok(groups.length >= 1)
assert.ok(groups.every((g) => g.items.length >= 1 && g.items.length <= 3))
assert.ok(groups.every((g) => g.items.every((item) => item.owner)))
assert.ok(
  groups.every((g) => g.items.every((item) => item.modelUrl)),
  'related tiles require a GLB',
)
assert.equal(codesOf(groups).includes('RD317'), false)
const modeled = groups.find((g) => g.items.some((item) => item.code === 'RD244'))
assert.ok(modeled, 'vendored RD244 is kept')
assert.equal(modeled.items[0].code, 'RD244')
assert.match(modeled.items[0].modelUrl, /RD244/)
assert.equal(new Set(codesOf(groups)).size, codesOf(groups).length, 'each related code in one category')

const uniqSource = {
  code: 'RD322',
  title: 'Dark horse',
  owner: 'Br. Rafael S. Donato, FSC',
  year: '2024',
  type: 'trophy',
}
const uniqCatalog = [
  uniqSource,
  { code: 'RD246', title: 'Knight trophy', owner: 'Br. Rafael S. Donato, FSC', year: '1990', type: 'trophy' },
  { code: 'RD244', title: 'Brown horse', owner: 'Br. Rafael S. Donato, FSC', year: '1990' },
  { code: 'RD301', title: 'Bust', owner: 'Br. Rafael S. Donato, FSC', year: '1990' },
  { code: 'RD155', title: 'Framed', owner: 'Br. Rafael S. Donato, FSC', year: '1990' },
]
const uniq = relatedGroups(uniqSource, uniqCatalog)
const trophy = uniq.find((g) => g.tag && g.tag.kind === 'type')
const owner = uniq.find((g) => g.tag && g.tag.kind === 'owner')
assert.ok(trophy, 'trophy group exists')
assert.ok(owner, 'owner group exists')
assert.deepEqual(trophy.items.map((item) => item.code), ['RD246'])
assert.equal(owner.items.some((item) => item.code === 'RD246'), false)
assert.equal(new Set(codesOf(uniq)).size, codesOf(uniq).length)

const mixedSource = {
  code: 'RD322',
  title: 'Dark horse',
  owner: 'Br. Rafael S. Donato, FSC',
  year: '2024',
  type: 'trophy',
}
const mixedCatalog = [
  mixedSource,
  { code: 'RD317', title: 'Poster', owner: 'Br. Rafael S. Donato, FSC', year: '2024' },
  { code: 'RD318', title: 'Walnut', owner: 'Br. Rafael S. Donato, FSC', year: '2024' },
  { code: 'RD246', title: 'Knight trophy', owner: 'Br. Rafael S. Donato, FSC', year: '1990', type: 'trophy' },
]
const mixed = relatedGroups(mixedSource, mixedCatalog)
assert.ok(mixed.length >= 1, 'GLB-related groups remain')
assert.equal(codesOf(mixed).includes('RD317'), false)
assert.equal(codesOf(mixed).includes('RD318'), false)
assert.ok(mixed.some((g) => g.items.some((item) => item.code === 'RD246')))
assert.ok(
  mixed.every((g) => g.items.every((item) => item.modelUrl)),
  'related tags list only items with a GLB',
)

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'related-panel.js'), 'utf8')
assert.match(src, /sheet-related__stage/)
assert.match(src, /sheet-related__president/)
assert.match(src, /createStage/)

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../styles/14-sheet-related.css'),
  'utf8',
)
assert.match(css, /\.sheet-related__stage/)
assert.match(css, /aspect-ratio\s*:\s*1/)
assert.doesNotMatch(src, /stages\.length < RELATED_LIMIT/)
assert.match(src, /IntersectionObserver/)
assert.match(src, /ResizeObserver/)
assert.match(src, /_relatedStages\.push\(stage\)/)
assert.match(src, /snapPainted/)
assert.match(src, /_relatedPreviewInflight < 1/)

const stageSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'scan/model-stage.js'),
  'utf8',
)
assert.match(stageSrc, /if \(preview\)/)
assert.match(stageSrc, /preserveDrawingBuffer:\s*preview/)
assert.match(stageSrc, /parseGltf\(buf,\s*preview\)/)
assert.doesNotMatch(
  css,
  /\.sheet-related__item span\{[^}]*text-overflow:ellipsis/,
)

const presidents = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '16-presidents.js'),
  'utf8',
)
assert.match(presidents, /compareModelFirst/)

const graphNode = {
  code: 'RD204',
  title: 'Founding Plaque',
  type: 'artifact',
  category: '',
  owner: 'Br. Rafael S. Donato FSC',
  year: '1987',
}
assert.equal(catalogItem(graphNode).type, '')
assert.equal(tagsForItem(graphNode).some((tag) => tag.kind === 'type' && tag.label === 'artifact'), false)
assert.ok(tagsForItem(graphNode).some((tag) => tag.kind === 'type' && tag.label === 'plaque'))
assert.doesNotMatch(headingForTag({ kind: 'type', label: 'artifact' }), /An artifact/i)
assert.equal(headingForTag({ kind: 'type', label: 'plaque' }), 'Same kind (plaque)')
assert.equal(headingForTag({ kind: 'year', label: '1991' }), 'Same year (1991)')
assert.match(headingForTag({ kind: 'owner', label: 'Br. Rafael S. Donato FSC' }), /Same president/)
assert.equal(headingForTag({ kind: 'country', label: 'Japan' }), 'Same origin (Japan)')
assert.equal(headingForTag({ kind: 'theme', label: 'horses' }), 'Same subject (horses)')
assert.equal(headingForTag({ kind: 'material', label: 'ceramic' }), 'Same material (ceramic)')

const horseRow = {
  code: 'RD336',
  title: 'Paperweight, designed with horse (cream) and gold chain',
  description: 'Ceramic horse figure.',
  owner: 'Br. Rafael S. Donato FSC',
  year: '1991',
  subtitle: 'Scanner catalog entry',
  tags: [{ kind: 'theme', label: 'Scanner catalog entry' }],
}
const horseTags = tagsForItem(horseRow)
assert.ok(horseTags.some((tag) => tag.kind === 'theme' && tag.label === 'horses'))
assert.ok(horseTags.some((tag) => tag.kind === 'material' && tag.label === 'ceramic'))
assert.ok(horseTags.some((tag) => tag.kind === 'type' && tag.label === 'paperweight'))
assert.equal(horseTags.some((tag) => /scanner catalog/i.test(tag.label)), false)
assert.ok(tagsForItem({ code: 'AB001', title: 'Founding Plaque' }).some((tag) => tag.kind === 'type' && tag.label === 'plaque'))
assert.ok(tagsForItem({ code: 'RD200', title: 'Wooden kalesa souvenir' }).some((tag) => tag.kind === 'theme' && tag.label === 'kalesa'))
assert.ok(tagsForItem({ code: 'RD200', title: 'Wooden kalesa souvenir' }).some((tag) => tag.kind === 'material' && tag.label === 'wood'))
assert.equal(
  tagsForItem({
    code: 'RD001',
    title: 'Clock',
    subtitle: "Presidents' Memorabilia Collection",
  }).some((tag) => /memorabilia collection/i.test(tag.label)),
  false,
)

const horseGroups = relatedGroups(horseRow, [
  horseRow,
  { code: 'RD244', title: 'Miniature horse (brown)', owner: 'Another president', year: '1980' },
  { code: 'RD246', title: 'Bust of horses from Engracia Family', owner: 'Another president', year: '1980' },
])
const horseTheme = horseGroups.find((g) => g.tag && g.tag.kind === 'theme' && g.tag.label === 'horses')
assert.ok(horseTheme, 'horses subject group exists')
assert.ok(horseTheme.items.some((item) => item.code === 'RD244'))

console.log('ok')
