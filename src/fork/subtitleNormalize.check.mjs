// Self-check for subtitle normalization: node src/fork/subtitleNormalize.check.mjs
import assert from 'node:assert/strict'
import { isImageSubtitle, textFirst, textTwin } from './subtitleNormalize.js'

const srt = { index: 0, codec: 'subrip', language: 'pt-br', isExternal: true, isImageBased: false }
const pgsPor = { index: 10, codec: 'PGSSUB', language: 'por', isImageBased: true }
const pgsEng = { index: 3, codec: 'PGSSUB', language: 'eng', isImageBased: true }
const assPor = { index: 2, codec: 'ass', language: 'por', isExternal: false }
const all = [srt, pgsEng, pgsPor]

assert.equal(isImageSubtitle(pgsPor), true)
assert.equal(isImageSubtitle({ codec: 'dvdsub' }), true)
assert.equal(isImageSubtitle(srt), false)
assert.equal(isImageSubtitle(null), false)

// Portuguese image track -> Bazarr's pt-BR file; text stays; no English text -> English image stays.
assert.equal(textTwin(pgsPor, all), srt)
assert.equal(textTwin(srt, all), srt)
assert.equal(textTwin(pgsEng, all), pgsEng)
// An external text track beats an embedded one.
assert.equal(textTwin(pgsPor, [assPor, srt, pgsPor]), srt)
assert.equal(textTwin(pgsPor, [assPor, pgsPor]), assPor)
// A forced image track only takes a forced text one.
assert.equal(textTwin({ ...pgsPor, isForced: true }, all).index, 10)
assert.equal(textTwin(null, all), null)

assert.deepEqual(textFirst([pgsEng, srt, pgsPor, assPor]).map((x) => x.index), [0, 2, 3, 10])

console.log('subtitleNormalize ok')
