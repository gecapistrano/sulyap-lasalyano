import assert from 'node:assert/strict'
import { sanitizeTranslation } from './catalog-translate.mjs'

const source = 'Paperweight, designed with horse (cream) and gold chain'
const junk = 'Paperweight, dinisenyo na may kabayo (cream) at gintong chain\nEmail: admin@redavantgarde.com'
assert.equal(
  sanitizeTranslation(source, junk),
  'Paperweight, dinisenyo na may kabayo (cream) at gintong chain',
)
assert.equal(sanitizeTranslation(source, 'Email: admin@redavantgarde.com'), '')
assert.equal(sanitizeTranslation(source, 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS'), '')
console.log('ok')
