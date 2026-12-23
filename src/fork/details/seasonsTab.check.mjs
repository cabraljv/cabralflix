// Self-check for the Seasons tab of a Seerr-only series: node src/fork/details/seasonsTab.check.mjs
import assert from 'node:assert/strict'
import { seasonsTabCells, seasonsTabData, tmdbEpisodeItem } from './seasonsTab.js'

const details = { seasons: [{ seasonNumber: 0 }, { seasonNumber: 1 }, { seasonNumber: 2 }], mediaInfo: { seasons: [{ seasonNumber: 2, status: 3 }] } }
const overlay = { mediaType: 'tv', mediaId: 7, seerrOnly: true, canRequestHd: true, details }
const loads = []
const state = { n: null, eps: new Map(), loading: new Set() }
let data = seasonsTabData(overlay, state, (n) => loads.push(n))
assert.deepEqual(data.numbers, [1, 2], 'specials left out')
assert.equal(data.selected, 2, 'opens on the season Seerr knows about')
assert.equal(data.action.kind, 'chip', 'downloading season shows its status')
assert.deepEqual(loads, [2])
seasonsTabData(overlay, state, (n) => loads.push(n))
assert.deepEqual(loads, [2], 'a season is read once')
state.n = 1
data = seasonsTabData(overlay, state, () => {})
assert.equal(data.action.kind, 'request')
assert.equal(seasonsTabData({ ...overlay, mediaType: 'movie' }, state, () => {}), null)

const ep = tmdbEpisodeItem({ episodeNumber: 3, name: 'Three', runtime: 22, stillPath: '/s.jpg' }, 1, (p) => `img${p}`)
assert.equal(ep.Id, 'cftmdb-1-3')
assert.equal(ep._still, 'img/s.jpg')
assert.equal(ep.RunTimeTicks, 22 * 600000000)

// Pills wrap at the width and the episode rows go under them, numbered after them.
const measure = { textWidth: (s) => s.length * 8, fontFor: () => 'roboto' }
const rows = (items) => items.map((item, i) => ({ k: `e${i}`, kind: 'episode', idx: i, row: i, y: i * 100, h: 90, item }))
const many = { numbers: [1, 2, 3, 4, 5, 6], selected: 1, action: { kind: 'request', label: '+ Request Season 1' }, episodes: [{ episodeNumber: 1 }, { episodeNumber: 2 }] }
const out = seasonsTabCells(many, 400, rows, measure, (p) => p)
const pills = out.cells.filter((c) => c.kind === 'pill')
const eps = out.cells.filter((c) => c.kind === 'episode')
assert.equal(pills.length, 7)
assert.ok(pills[pills.length - 1].row > 0, 'pills wrap')
assert.equal(eps[0].idx, 7)
assert.equal(eps[0].row, pills[pills.length - 1].row + 1)
assert.ok(eps[0].y > pills[pills.length - 1].y)
assert.equal(pills.find((p) => p.active && p.id === 'cfs:s1').label, 'Season 1')
console.log('seasonsTab checks passed')
