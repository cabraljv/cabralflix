// node src/fork/rtRatings.check.mjs
import assert from 'node:assert/strict'
const { toRt, isFresh } = await import('./rtRatings.js').catch(async () => {
  // seerrApi pulls browser-only modules; the pure parts are checked on their own.
  const src = (await import('node:fs')).readFileSync(new URL('./rtRatings.js', import.meta.url), 'utf8')
  const body = src.replace(/^import .*$/m, '').replace(/export const rtRatings[\s\S]*?\n}\n/, '')
  return import('data:text/javascript,' + encodeURIComponent(body))
})
assert.equal(toRt(null), null)
assert.equal(toRt({ criticsScore: -1, audienceScore: undefined }), null)
assert.deepEqual(toRt({ criticsScore: 100, criticsRating: 'Certified Fresh', audienceScore: 92, audienceRating: 'Upright', url: 'u' }), {
  critics: 100, criticsRating: 'Certified Fresh', audience: 92, audienceRating: 'Upright', url: 'u',
})
assert.deepEqual(toRt({ audienceScore: 70.4 }), { critics: null, criticsRating: '', audience: 70, audienceRating: '', url: '' })
assert.equal(isFresh(60), true)
assert.equal(isFresh(59), false)
assert.equal(isFresh(null), false)
console.log('rtRatings checks passed')
