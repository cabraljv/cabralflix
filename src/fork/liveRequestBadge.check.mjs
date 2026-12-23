// Self-check for the live strip on Requests posters: node scripts/checks.mjs
import assert from 'node:assert/strict'
import { LIVE_FILLS, liveBadge, liveBadgeTarget } from './liveRequestBadge.js'

// Followed: an approved HD request not yet in the library.
assert.deepEqual(liveBadgeTarget({ type: 'movie', status: 2, media: { tmdbId: 7, status: 3 } }), { type: 'movie', tmdbId: 7 })
assert.deepEqual(liveBadgeTarget({ type: 'tv', status: 2, media: { tmdbId: 9, status: 4 } }), { type: 'tv', tmdbId: 9 })
assert.equal(liveBadgeTarget({ type: 'movie', status: 1, media: { tmdbId: 7, status: 2 } }), null) // awaiting approval
assert.equal(liveBadgeTarget({ type: 'movie', status: 2, is4k: true, media: { tmdbId: 7 } }), null)
assert.equal(liveBadgeTarget({ type: 'movie', status: 2, media: { tmdbId: 7, status: 5 } }), null) // available
assert.equal(liveBadgeTarget({ type: 'movie', status: 2, media: {} }), null)
assert.equal(liveBadgeTarget(null), null)

const now = 1_000_000
assert.equal(liveBadge(null), null)

// Downloading: percent and time left, a bar with the value.
const dl = liveBadge({ stage: 'downloading', progress: 0.426, etaSeconds: 180, fetchedAt: now }, now)
assert.equal(dl.label, 'DOWNLOADING 42% · ~3 MIN')
assert.equal(dl.fill, LIVE_FILLS.busy)
assert.equal(dl.bar, 0.426)

// Searching: a moving line, the ETA counting down from when the answer came.
const s = liveBadge({ stage: 'searching', etaSeconds: 40, fetchedAt: now }, now + 10_000)
assert.equal(s.label, 'SEARCHING… · ~30 S')
assert.equal(s.bar, 'busy')

// Stuck or unreleased: amber, no line.
assert.equal(liveBadge({ stage: 'notFound' }, now).fill, LIVE_FILLS.warn)
assert.equal(liveBadge({ stage: 'notFound' }, now).bar, null)
assert.equal(liveBadge({ stage: 'unreleased' }, now).label, 'NOT RELEASED YET')
assert.equal(liveBadge({ stage: 'unreleased' }, now).bar, null)

// Ready with a library id: green.
const r = liveBadge({ stage: 'ready', jellyfinId: 'abc' }, now)
assert.deepEqual([r.label, r.fill, r.bar], ['READY TO PLAY', LIVE_FILLS.ready, null])
console.log('liveRequestBadge checks passed')
