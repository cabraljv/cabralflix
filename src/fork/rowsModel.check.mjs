// Self-check for recs.json statuses read again from Seerr: node src/fork/rowsModel.check.mjs
import assert from 'node:assert/strict'
import { filterItems, isSpecial, networkPlan, recsLists, withFreshStatus } from './rowsModel.js'

const stale = { id: 1119449, title: 'Good Luck, Have Fun, Don\'t Die', mediaInfo: { status: 3, status4k: 1 } }

// Seerr answered without mediaInfo (the request was deleted): the file's "processing" goes away.
assert.equal(withFreshStatus(stale, { id: 1119449, title: 'x' }).mediaInfo, null)
// Seerr answered with mediaInfo: it wins.
assert.deepEqual(withFreshStatus(stale, { mediaInfo: { status: 4 } }).mediaInfo, { status: 4 })
// Seerr's call failed: the file's state stays.
assert.deepEqual(withFreshStatus(stale, null).mediaInfo, { status: 3, status4k: 1 })
assert.equal(withFreshStatus(stale, null).mediaType, 'movie')

// A service's page: today's Top 10 (series, films) and its own picks, by the watch provider id.
const net = networkPlan({ id: 213, name: 'Netflix', provider: 8, region: 'BR', today: '2026-12-18' })
assert.deepEqual(net.slice(0, 3).map((r) => [r.kind, r.list || r.provider]), [['top10', 'prov_8_tv'], ['top10', 'prov_8_movie'], ['picks', 8]])
assert.equal(net[2].title, 'Recommended for You on Netflix')
// Without a provider, Netflix keeps the official weekly lists and Prime Video its trending list.
assert.deepEqual(networkPlan({ id: '213', name: 'Netflix', provider: null, region: 'BR', today: '2026-12-18' }).filter((r) => r.kind === 'top10').map((r) => r.list), ['netflix_tv', 'netflix_movie'])
assert.deepEqual(networkPlan({ id: 1024, name: 'Prime Video', provider: null, region: 'BR', today: '2026-12-18' }).filter((r) => r.kind === 'top10').map((r) => r.list), ['prime'])
// The picks of one service, by id as text or number; none when the recommender has none for it.
const recs = { all: [{ id: 1 }], providers: { 8: [{ id: 2 }] } }
assert.deepEqual(recsLists(recs, null, 8).picks, [{ id: 2 }])
assert.deepEqual(recsLists(recs, null, '119').picks, [])
assert.deepEqual(recsLists(recs, null).picks, [{ id: 1 }])
// A premiere special of a film is left out of every row; the film stays.
assert.equal(isSpecial({ title: 'Avengers: Doomsday World Premiere' }), true)
assert.equal(isSpecial({ title: 'Vingadores: Doutor Destino', originalTitle: 'Avengers: Doomsday' }), false)
assert.deepEqual(filterItems('none', [{ id: 1, title: 'Vingadores: Doutor Destino' }, { id: 2, title: 'x', originalTitle: 'Avengers: Doomsday World Premiere' }]).map((r) => r.id), [1])
console.log('rowsModel checks passed')
