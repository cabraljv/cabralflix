// Self-check for the fork's Seerr helpers and genre catalog: node src/fork/seerrDiscover.check.mjs
import assert from 'node:assert/strict'
import {
  providerKey,
  matchProvider,
  resolveWatchRegion,
  resetWatchRegion,
  findNetworkProvider,
  unavailableOrRequestedSeasons,
  nextSeasonToRequest,
} from './seerrDiscover.js'
import { GENRES, SUBGENRES, genreByKey, genreByTmdb, movieGenreName, genreMedia, subgenreMedia, subgenresOf } from './genreCatalog.js'

// Names reduce to [a-z0-9] with + as plus.
assert.equal(providerKey('Apple TV+'), 'appletvplus')
assert.equal(providerKey('Prime Video'), 'primevideo')
assert.equal(providerKey(null), '')

const providers = [
  { id: 1, name: 'Netflix Standard with Ads' },
  { id: 2, name: 'Netflix basic with Ads' },
  { id: 8, name: 'Netflix' },
  { id: 2100, name: 'Amazon Prime Video with Ads' },
  { id: 119, name: 'Amazon Prime Video' },
  { id: 9, name: 'Amazon Prime Video Channel' },
  { id: 350, name: 'Apple TV+' },
  { id: 1899, name: 'HBO Max' },
]
// Exact wins, ad tiers and channels never count.
assert.equal(matchProvider('Netflix', providers), 8)
// Otherwise one name holding the other.
assert.equal(matchProvider('Prime Video', providers), 119)
assert.equal(matchProvider('HBO', providers), 1899)
assert.equal(matchProvider('Apple TV+', providers), 350)
// A broadcast channel has none, and too short a name never matches.
assert.equal(matchProvider('Globo', providers), null)
assert.equal(matchProvider('TV', providers), null)
assert.equal(matchProvider('Netflix', null), null)

// Region: the user's, else the public one, else BR; kept once found.
const api = (me, pub) => ({
  calls: 0,
  async getUser() {
    this.calls++
    if (me instanceof Error) throw me
    return me
  },
  async getPublicSettings() {
    if (pub instanceof Error) throw pub
    return pub
  },
  async getWatchProviders(type, region) {
    assert.equal(type, 'tv')
    if (region !== 'US') throw new Error('down')
    return providers
  },
})
resetWatchRegion()
assert.equal(await resolveWatchRegion(api({ streamingRegion: 'US' }, { streamingRegion: 'PT' })), 'US')
resetWatchRegion()
assert.equal(await resolveWatchRegion(api({ streamingRegion: '' }, { streamingRegion: 'PT' })), 'PT')
resetWatchRegion()
assert.equal(await resolveWatchRegion(api(new Error('x'), new Error('y'))), 'BR')
const cached = api({ streamingRegion: 'US' }, null)
assert.equal(await resolveWatchRegion(cached), 'BR')
assert.equal(cached.calls, 0)
resetWatchRegion()

assert.equal(await findNetworkProvider(api(), 'Prime Video', 'US'), 119)
assert.equal(await findNetworkProvider(api(), 'Prime Video', 'BR'), null)

// Seasons taken: in the library (4, 5) or in an open request of the same quality track.
const tv = {
  numberOfSeasons: 4,
  seasons: [{ seasonNumber: 0 }, { seasonNumber: 2 }, { seasonNumber: 1 }, { seasonNumber: 3 }, { seasonNumber: 4 }],
  mediaInfo: {
    seasons: [
      { seasonNumber: 1, status: 5, status4k: 1 },
      { seasonNumber: 2, status: 3, status4k: 1 },
    ],
    requests: [
      { status: 2, is4k: false, seasons: [{ seasonNumber: 2 }] },
      { status: 3, is4k: false, seasons: [{ seasonNumber: 3 }] },
      { status: 5, is4k: false, seasons: [{ seasonNumber: 4 }] },
      { status: 1, is4k: true, seasons: [{ seasonNumber: 3 }] },
    ],
  },
}
assert.deepEqual(unavailableOrRequestedSeasons(tv), [1, 2])
assert.deepEqual(unavailableOrRequestedSeasons(tv, true), [3])
assert.deepEqual(unavailableOrRequestedSeasons(null), [])

// The next season: the lowest above 0 not taken, from the season list or 1..numberOfSeasons.
assert.equal(nextSeasonToRequest(tv, unavailableOrRequestedSeasons(tv)), 3)
assert.equal(nextSeasonToRequest(tv, new Set([1, 2, 3])), 4)
assert.equal(nextSeasonToRequest(tv, [1, 2, 3, 4]), null)
assert.equal(nextSeasonToRequest({ seasons: [], numberOfSeasons: 2 }, [1]), 2)
assert.equal(nextSeasonToRequest({ seasons: [{ seasonNumber: 0 }], numberOfSeasons: 0 }, []), null)
assert.equal(nextSeasonToRequest({ seasons: [{ seasonNumber: 1 }] }, null), 1)

// The genre catalog: 20 genres in page order, every subgenre known.
assert.equal(GENRES.length, 20)
assert.deepEqual(
  GENRES.map((g) => g.key),
  [
    '28',
    '12',
    '16',
    '35',
    '80',
    '99',
    '18',
    '10751',
    '14',
    '878',
    '27',
    '53',
    '9648',
    '10749',
    '36',
    '10752',
    '10402',
    '37',
    'tv-10762',
    'tv-10764',
  ],
)
GENRES.forEach((g) => g.subgenres.forEach((k) => assert.ok(SUBGENRES[k], `${g.key} ${k}`)))
assert.equal(Object.keys(SUBGENRES).length, 50)
assert.equal(genreByKey('878').name, 'Ficção científica')
assert.equal(genreByKey(27).tvId, null)
assert.equal(genreByKey('nope'), null)
assert.equal(genreByTmdb(10759, true).key, '28')
assert.equal(genreByTmdb('12', false).key, '12')
assert.equal(movieGenreName(35), 'Comédia')
assert.equal(genreMedia(genreByKey('27')), 'movie')
assert.equal(genreMedia(genreByKey('tv-10764')), 'tv')
assert.equal(genreMedia(genreByKey('35')), 'both')
assert.equal(subgenreMedia(genreByKey('27'), SUBGENRES.zombies), 'movie')
assert.equal(subgenreMedia(genreByKey('27'), SUBGENRES.sitcom), null)
assert.equal(subgenreMedia(genreByKey('35'), SUBGENRES.sitcom), 'tv')
assert.equal(subgenreMedia(genreByKey('tv-10762'), SUBGENRES.heist), null)
assert.deepEqual(
  subgenresOf(genreByKey('16')).map((s) => s.keyword),
  [210024, 9715, 2343, 818],
)

console.log('seerrDiscover ok')
