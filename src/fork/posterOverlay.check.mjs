// Self-check for the poster overlays of the fork's Seerr cards: node src/fork/posterOverlay.check.mjs
import assert from 'node:assert/strict'
import { OVERLAY_COLORS, brDate, forcedAvailable, helpDelayMs, helpTarget, isoDay, posterOverlay, releaseDateOf } from './posterOverlay.js'

const TODAY = '2026-12-06'
const title = (mediaInfo, extra = {}) => ({
  Id: 'seerr-movie-1',
  Name: 'Dune',
  _seerr: true,
  _seerrType: 'item',
  _seerrMediaType: 'movie',
  _seerrRaw: { mediaId: 1, mediaType: 'movie' },
  mediaInfo,
  ...extra,
})
const dl = (status, size, sizeLeft, id = 'a') => ({ downloadId: id, status, size, sizeLeft })

assert.equal(isoDay(new Date(2026, 0, 5)), '2026-01-05')
assert.equal(brDate('2027-03-09'), '09/03/2027')
assert.equal(brDate('bad'), '')
assert.equal(releaseDateOf({ firstAirDate: '2026-01-01' }), '2026-01-01')
assert.equal(releaseDateOf({ _releaseDate: '2025-02-02', releaseDate: '2026-01-01' }), '2025-02-02')

// Library items and tiles get nothing.
assert.equal(posterOverlay({ Id: 'x', Type: 'Movie', mediaInfo: { status: 2 } }, TODAY), null)
assert.equal(posterOverlay(title({ status: 2 }, { _seerrType: 'genre' }), TODAY), null)
assert.equal(posterOverlay(title({ status: 2 }, { _resolvedFromExternal: true }), TODAY), null)
assert.equal(posterOverlay(null, TODAY), null)

// 1. Available or partly: no band, the banner is forced.
assert.equal(posterOverlay(title({ status: 5 }, { _releaseDate: '2030-01-01' }), TODAY), null)
assert.equal(posterOverlay(title({ status: 4 }), TODAY), null)
assert.equal(forcedAvailable(title({ status: 5 })), 5)
assert.equal(forcedAvailable(title({ status: 4 }, { _external: true, _seerr: false })), 4)
assert.equal(forcedAvailable(title({ status: 3 })), null)
assert.equal(forcedAvailable({ Type: 'Movie', mediaInfo: { status: 5 } }), null)

// 2. A future release beats the request's state.
let o = posterOverlay(title({ status: 2 }, { _releaseDate: '2027-03-09' }), TODAY)
assert.deepEqual([o.kind, o.text, o.fill, o.ink], ['soon', 'SOON · 09/03/2027', OVERLAY_COLORS.amber, '#000000ff'])
assert.equal(posterOverlay(title({}, { _releaseDate: TODAY }), TODAY), null)
assert.equal(posterOverlay(title({}, { _releaseDate: '2026-12-07' }), TODAY).kind, 'soon')

// 3. The request's state.
o = posterOverlay(title({ status: 2 }), TODAY)
assert.deepEqual([o.text, o.fill, o.ink], ['AWAITING APPROVAL', OVERLAY_COLORS.amber, '#ffffffff'])
o = posterOverlay(title({ status: 3 }), TODAY)
assert.deepEqual([o.text, o.fill, o.searching], ['SEARCHING…', OVERLAY_COLORS.gray, true])
o = posterOverlay(title({ status: 3, downloadStatus: [] }), TODAY)
assert.equal(o.kind, 'searching')
o = posterOverlay(title({ status: 3, downloadStatus: [dl('downloading', 100, 75)] }), TODAY)
assert.deepEqual([o.text, o.fill, o.progress, o.searching], ['DOWNLOADING 25%', OVERLAY_COLORS.blue, 0.25, false])
// Weighted by size.
o = posterOverlay(title({ status: 3, downloadStatus: [dl('downloading', 300, 0, 'a'), dl('downloading', 100, 100, 'b')] }), TODAY)
assert.equal(o.text, 'DOWNLOADING 75%')
o = posterOverlay(title({ status: 3, downloadStatus: [dl('queued', 100, 100)] }), TODAY)
assert.deepEqual([o.text, o.fill, o.progress], ['QUEUED', OVERLAY_COLORS.gray, null])
o = posterOverlay(title({ status: 3, downloadStatus: [dl('paused', 100, 50)] }), TODAY)
assert.deepEqual([o.text, o.fill, o.progress], ['PAUSED 50%', OVERLAY_COLORS.gray, 0.5])
o = posterOverlay(title({ status: 3, downloadStatus: [dl('warning', 100, 90)] }), TODAY)
assert.deepEqual([o.text, o.fill], ['STALLED 10%', OVERLAY_COLORS.red])
o = posterOverlay(title({ status: 3, downloadStatus: [dl('completed', 100, 0)] }), TODAY)
assert.deepEqual([o.text, o.fill, o.progress], ['IMPORTING', OVERLAY_COLORS.blue, null])
o = posterOverlay(title({ status: 3, downloadStatus: [{ ...dl('completed', 100, 0), trackedDownloadState: 'importBlocked' }] }), TODAY)
assert.deepEqual([o.text, o.fill], ['IMPORT BLOCKED', OVERLAY_COLORS.red])
o = posterOverlay(title({ status: 3, downloadStatus: [dl('failed', 100, 50)] }), TODAY)
assert.deepEqual([o.text, o.fill], ['FAILED', OVERLAY_COLORS.red])
// Unknown, deleted, blocklisted: nothing.
assert.equal(posterOverlay(title({ status: 1 }), TODAY), null)
assert.equal(posterOverlay(title({ status: 7 }), TODAY), null)
assert.equal(posterOverlay(title(undefined), TODAY), null)

// The help is due at once with no age or past 3 minutes, else when it gets there.
assert.equal(helpDelayMs(null), 0)
assert.equal(helpDelayMs(180), 0)
assert.equal(helpDelayMs(500), 0)
assert.equal(helpDelayMs(120), 60000)
assert.equal(helpDelayMs(0), 180000)
assert.deepEqual(helpTarget(title({ status: 3 })), { type: 'movie', tmdbId: 1, title: 'Dune' })
assert.equal(helpTarget({ Name: 'x' }), null)

console.log('posterOverlay ok')
