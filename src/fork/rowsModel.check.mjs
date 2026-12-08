// Self-check for recs.json statuses read again from Seerr: node src/fork/rowsModel.check.mjs
import assert from 'node:assert/strict'
import { withFreshStatus } from './rowsModel.js'

const stale = { id: 1119449, title: 'Good Luck, Have Fun, Don\'t Die', mediaInfo: { status: 3, status4k: 1 } }

// Seerr answered without mediaInfo (the request was deleted): the file's "processing" goes away.
assert.equal(withFreshStatus(stale, { id: 1119449, title: 'x' }).mediaInfo, null)
// Seerr answered with mediaInfo: it wins.
assert.deepEqual(withFreshStatus(stale, { mediaInfo: { status: 4 } }).mediaInfo, { status: 4 })
// Seerr's call failed: the file's state stays.
assert.deepEqual(withFreshStatus(stale, null).mediaInfo, { status: 3, status4k: 1 })
assert.equal(withFreshStatus(stale, null).mediaType, 'movie')
console.log('rowsModel checks passed')
