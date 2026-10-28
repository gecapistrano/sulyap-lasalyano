import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const html = readFileSync(join(root, 'index.html'), 'utf8')

assert.match(html, /<a class="btn btn-primary" href="scan.html">/)
assert.match(
  html,
  /<a class="btn btn-primary" href="knowledge-graph.html">/,
  'Knowledge Graph CTA must be a primary button like Scan',
)
assert.match(html, /data-i="cta.kgWhat"/)
assert.match(html, /href="#about-knowledge-graph"/)
assert.match(html, /id="about-knowledge-graph"/)

console.log('ok')
