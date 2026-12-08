// Self-check for the fork's details page rules: node src/fork/details/details.check.mjs
import assert from 'node:assert/strict'
import {
  NETFLIX_STYLE,
  awaitsApproval,
  episodeLine,
  forkDetailStyle,
  nextSeasonFor,
  oneClickRequest,
  panelHeight,
  progressButton,
  progressPanel,
  requestSeasons,
  resumeBar,
  shouldTrackProgress,
  withProgressButton,
} from './requestFlow.js'
import {
  episodeCount,
  episodeMeta,
  episodesBySeason,
  formatAirDate,
  gridColumns,
  gridMove,
  initialSeason,
  libraryEpisodeText,
  seasonAction,
  seasonNumbers,
  seasonStatuses,
  tmdbEpisodeText,
} from './seasons.js'
import { shouldReloadEpisodes } from './episodesReload.js'
import { moreLikeThis } from './moreLikeThis.js'

// The fork always draws the Netflix page.
assert.equal(forkDetailStyle('v9'), NETFLIX_STYLE)
assert.equal(forkDetailStyle('v8'), NETFLIX_STYLE)

// One-click requests.
const movie = { isActive: true, mediaType: 'movie', mediaId: 1, details: { mediaInfo: {} }, offersRequest: true }
assert.deepEqual(oneClickRequest({ action: 'seerrRequest', overlay: movie }), { is4k: false, seasons: null })
assert.deepEqual(oneClickRequest({ action: 'seerrRequest4k', overlay: { ...movie, offersRequest4k: true } }), { is4k: true, seasons: null })
assert.equal(oneClickRequest({ action: 'seerrRequest4k', overlay: movie }), null, '4K not offered')
assert.equal(oneClickRequest({ action: 'seerrCancel', overlay: movie }), null)
// A Seerr-only title with both tracks open has a quality switch, so the sheet opens.
const only = { ...movie, seerrOnly: true, canRequestHd: true, canRequest4k: true }
assert.equal(oneClickRequest({ action: 'seerrRequest', overlay: only }), null)
assert.deepEqual(oneClickRequest({ action: 'seerrRequest', overlay: { ...only, canRequestHd: false } }), { is4k: true, seasons: null })
assert.deepEqual(oneClickRequest({ action: 'seerrRequest', overlay: { ...only, canRequest4k: false } }), { is4k: false, seasons: null })
// A series: one season, nothing taken, ended.
const tv = (details) => ({ isActive: true, mediaType: 'tv', mediaId: 9, offersRequest: true, details })
const oneSeason = { status: 'Ended', seasons: [{ seasonNumber: 0 }, { seasonNumber: 1 }], mediaInfo: {} }
assert.deepEqual(oneClickRequest({ action: 'seerrRequest', overlay: tv(oneSeason) }), { is4k: false, seasons: [1] })
assert.equal(oneClickRequest({ action: 'seerrRequest', overlay: tv(oneSeason), needsMatch: true }), null, 'Sonarr match first')
assert.equal(oneClickRequest({ action: 'seerrRequest', overlay: tv({ ...oneSeason, status: 'Returning Series' }) }), null, 'continuing')
assert.equal(oneClickRequest({ action: 'seerrRequest', overlay: tv({ ...oneSeason, seasons: [{ seasonNumber: 1 }, { seasonNumber: 2 }] }) }), null)
assert.equal(
  oneClickRequest({ action: 'seerrRequest', overlay: tv({ ...oneSeason, mediaInfo: { requests: [{ status: 1, seasons: [{ seasonNumber: 1 }] }] } }) }),
  null,
  'already requested',
)
assert.deepEqual(oneClickRequest({ action: 'seerrRequest', overlay: tv({ status: 'Ended', seasons: [], numberOfSeasons: 1 }) }), { is4k: false, seasons: [1] })

// Series always by season.
const three = { seasons: [1, 2, 3].map((n) => ({ seasonNumber: n })), mediaInfo: { seasons: [{ seasonNumber: 1, status: 5 }] } }
assert.equal(nextSeasonFor(three), 2)
assert.deepEqual(requestSeasons(three, [], true), [2], 'all becomes the next season')
assert.deepEqual(requestSeasons(three, [], false), [2], 'none becomes the next season')
assert.deepEqual(requestSeasons(three, [3, 2], false), [2, 3])
assert.equal(requestSeasons({ ...three, mediaInfo: { seasons: [1, 2, 3].map((n) => ({ seasonNumber: n, status: 5 })) } }, [], true), null)

// Tracking.
const overlay = (mediaInfo) => ({ isActive: true, mediaId: 5, details: { mediaInfo } })
assert.equal(shouldTrackProgress(overlay({ status: 3 })), true, 'processing')
assert.equal(shouldTrackProgress(overlay({ status: 2, requests: [{ status: 1 }] })), false, 'awaiting approval')
assert.equal(shouldTrackProgress(overlay({ status: 5, requests: [{ status: 2 }] })), false, 'available')
assert.equal(shouldTrackProgress(overlay({ status: 4, requests: [{ status: 2 }] })), true, 'partly, more asked')
assert.equal(shouldTrackProgress(overlay({ status: 4 })), false, 'partly, nothing asked')
assert.equal(shouldTrackProgress(overlay({ status: 4, seasons: [{ seasonNumber: 2, status: 3 }] })), true, 'a season on its way')
assert.equal(shouldTrackProgress(overlay({ requests: [{ status: 2, is4k: true }] })), false, '4K only')
assert.equal(shouldTrackProgress(overlay({})), false)
assert.equal(shouldTrackProgress({ isActive: false }), false)
assert.equal(awaitsApproval(overlay({ status: 2 })), true)

// The primary button by stage.
const at = 1000000
const p = (stage, extra) => ({ stage, detail: '', progress: null, etaSeconds: null, fetchedAt: at, ...extra })
assert.deepEqual(progressButton(p('searching'), at), { label: 'Searching…', icon: 'icons/search.webp' })
assert.equal(progressButton(p('sending', { etaSeconds: 170 }), at).label, 'Searching… · ~3 min')
assert.deepEqual(progressButton(p('notFound'), at), { label: 'Not found yet', icon: 'icons/search_off.webp' })
assert.equal(progressButton(p('unreleased'), at).label, 'Not released yet')
assert.equal(progressButton(p('downloading', { progress: 0.537 }), at).label, 'Downloading 53%')
assert.equal(progressButton(p('downloading'), at).label, 'Downloading…')
assert.equal(progressButton(p('downloading', { progress: 0.5, etaSeconds: 600 }), at + 60000).label, 'Downloading 50% · ~9 min', 'ETA counts down')
assert.equal(progressButton(p('downloading', { progress: 0.5, etaSeconds: 30 }), at + 60000).label, 'Downloading 50%', 'a spent ETA goes')
assert.equal(progressButton(p('importing'), at).icon, 'icons/add_rounded.webp')
assert.equal(progressButton(p('ready'), at).label, 'Ready to play')
assert.equal(progressButton(p('weird'), at).label, 'Preparing…')
assert.equal(progressButton(null), null)

// The panel.
const panel = progressPanel(p('downloading', { progress: 0.25, etaSeconds: 120, detail: '1.2 GB of 4 GB', episodesReady: 2, episodesWanted: 8 }), at)
assert.equal(panel.step, 1)
assert.equal(panel.title, 'Ready to play in ~2 min')
assert.equal(panel.subtitle, '1.2 GB of 4 GB · 2/8 episodes ready')
assert.deepEqual(panel.bar, { determinate: true, value: 0.25 })
assert.deepEqual(panel.buttons, [])
const stuck = progressPanel(p('notFound', { detail: 'No release found' }), at)
assert.equal(stuck.title, 'No release found')
assert.equal(stuck.subtitle, '')
assert.equal(stuck.bar, null)
assert.deepEqual(stuck.buttons, ['retry', 'why'])
assert.equal(stuck.warn, true)
assert.deepEqual(progressPanel(p('unreleased'), at).buttons, ['why'])
assert.deepEqual(progressPanel(p('searching'), at).bar, { determinate: false, value: 0 })
assert.equal(progressPanel(p('searching'), at).title, 'Searching…', 'no detail falls back to the label')
const ready = progressPanel(p('ready', { jellyfinId: 'x' }), at)
assert.equal(ready.title, 'Ready to play')
assert.equal(ready.step, 3)
assert.equal(ready.bar, null)

// Resume bar and episode line.
const ticks = (min) => min * 600000000
assert.deepEqual(resumeBar({ Type: 'Movie', RunTimeTicks: ticks(101), UserData: { PlaybackPositionTicks: ticks(53) } }), {
  fraction: 53 / 101,
  text: '53 of 101m',
})
assert.equal(resumeBar({ Type: 'Movie', RunTimeTicks: ticks(101), UserData: {} }), null)
assert.equal(resumeBar({ Type: 'Series' }, null), null)
assert.equal(resumeBar({ Type: 'Series' }, { RunTimeTicks: ticks(40), UserData: { PlaybackPositionTicks: ticks(10) } }).text, '10 of 40m')
assert.equal(episodeLine({ Type: 'Episode', ParentIndexNumber: 1, IndexNumber: 3, Name: 'Pilot' }), 'S1:E3  Pilot')
assert.equal(episodeLine({ Type: 'Movie' }), '')

// Seasons.
const lib = episodesBySeason([
  { ParentIndexNumber: 2, IndexNumber: 2 },
  { ParentIndexNumber: 2, IndexNumber: 1 },
  { ParentIndexNumber: 0, IndexNumber: 1 },
])
assert.deepEqual([...lib.keys()], [2])
assert.deepEqual(lib.get(2).map((e) => e.IndexNumber), [1, 2])
const seerrTv = { seasons: [{ seasonNumber: 0 }, { seasonNumber: 1 }, { seasonNumber: 3 }], numberOfSeasons: 3 }
assert.deepEqual(seasonNumbers(seerrTv, lib), [1, 2, 3])
assert.deepEqual(seasonNumbers({ numberOfSeasons: 2 }, new Map()), [1, 2])
const statuses = seasonStatuses({
  mediaInfo: { seasons: [{ seasonNumber: 1, status: 5 }, { seasonNumber: 4, status: 1 }], requests: [{ status: 1, seasons: [{ seasonNumber: 3 }] }, { status: 2, seasons: [{ seasonNumber: 1 }, { seasonNumber: 2 }] }] },
})
assert.equal(statuses.get(1), 5)
assert.equal(statuses.get(2), 3)
assert.equal(statuses.get(3), 2)
assert.equal(statuses.has(4), false)
assert.equal(initialSeason([1, 2, 3], lib, statuses), 2, 'the first with episodes')
assert.equal(initialSeason([1, 2, 3], new Map(), new Map([[3, 2]])), 3, 'the first with a status')
assert.equal(initialSeason([1, 2, 3], new Map(), new Map()), 1)
assert.equal(initialSeason([], new Map(), new Map()), null)

// Season chip or button.
assert.equal(seasonAction({ season: 1, hasEpisodes: true, status: undefined, canRequest: true }).label, 'On the server')
assert.equal(seasonAction({ season: 1, hasEpisodes: true, status: 4, canRequest: true }).label, 'Partly on the server')
assert.equal(seasonAction({ season: 1, hasEpisodes: false, status: 5 }).tone, 'green')
assert.equal(seasonAction({ season: 1, hasEpisodes: false, status: 3 }).label, 'Downloading')
assert.equal(seasonAction({ season: 1, hasEpisodes: false, status: 2 }).label, 'Requested')
assert.deepEqual(seasonAction({ season: 4, hasEpisodes: false, status: undefined, canRequest: true }), { kind: 'request', label: '+ Request Season 4' })
assert.equal(seasonAction({ season: 4, hasEpisodes: false, canRequest: false }), null)
assert.equal(episodeCount(1), '1 episode')
assert.equal(episodeCount(8), '8 episodes')

// Grid.
assert.equal(gridColumns(1760), 4)
assert.equal(gridColumns(1300), 4)
assert.equal(gridColumns(1000), 3)
assert.equal(gridColumns(600), 2)
assert.equal(gridColumns(400), 1)
assert.equal(gridMove(0, 'left', 10, 4), -1)
assert.equal(gridMove(0, 'right', 10, 4), 1)
assert.equal(gridMove(3, 'right', 10, 4), -1)
assert.equal(gridMove(9, 'right', 10, 4), -1)
assert.equal(gridMove(2, 'up', 10, 4), -1)
assert.equal(gridMove(6, 'up', 10, 4), 2)
assert.equal(gridMove(2, 'down', 10, 4), 6)
assert.equal(gridMove(7, 'down', 10, 4), 9, 'into a short last row')
assert.equal(gridMove(9, 'down', 10, 4), -1)
assert.equal(gridMove(4, 'down', 8, 4), -1)

// Card text.
assert.equal(formatAirDate('2024-03-05'), 'Mar 5, 2024')
assert.equal(formatAirDate('2019-12-31T00:00:00.0000000Z'), 'Dec 31, 2019')
assert.equal(formatAirDate(''), '')
assert.equal(episodeMeta(52, '2024-03-05'), '52min   Mar 5, 2024')
assert.equal(episodeMeta(0, null), '')
assert.deepEqual(libraryEpisodeText({ IndexNumber: 3, Name: 'Ep', RunTimeTicks: ticks(45), PremiereDate: '2020-01-02T00:00:00Z' }), {
  title: '3. Ep',
  overview: '',
  meta: '45min   Jan 2, 2020',
})
assert.equal(tmdbEpisodeText({ episodeNumber: 1, name: 'Pilot', runtime: 60, airDate: '2021-07-01' }).meta, '60min   Jul 1, 2021')

// Episodes reload.
const loaded = { playListsLoaded: true, seriesEpisodes: [{}], episodes: [{}] }
assert.equal(shouldReloadEpisodes({ item: { Type: 'Series' }, lists: loaded, progress: null }), false)
assert.equal(shouldReloadEpisodes({ item: { Type: 'Series' }, lists: loaded, progress: { stage: 'downloading' } }), true, 'arriving')
assert.equal(shouldReloadEpisodes({ item: { Type: 'Series' }, lists: loaded, progress: { stage: 'ready', jellyfinId: 'a' } }), false)
assert.equal(shouldReloadEpisodes({ item: { Type: 'Series' }, lists: { ...loaded, seriesEpisodes: [] }, progress: null }), true, 'empty')
assert.equal(shouldReloadEpisodes({ item: { Type: 'Episode' }, lists: { ...loaded, episodes: [] }, progress: null }), true)
assert.equal(shouldReloadEpisodes({ item: { Type: 'Movie' }, lists: { ...loaded, seriesEpisodes: [] }, progress: { stage: 'searching' } }), false)
assert.equal(shouldReloadEpisodes({ item: { Type: 'Series' }, lists: { playListsLoaded: false }, progress: null }), false, 'first load not in')

// More Like This.
const mltLib = [{ Id: 'j' }]
const mltSeerr = { isActive: true, pieces: { chips: true, recommendations: true, similar: true }, recommendationCards: [{ Id: 'r' }], similarCards: [{ Id: 's' }] }
const mlt = moreLikeThis(mltLib, mltSeerr)
assert.deepEqual(mlt.similar, [{ Id: 'r' }], 'recommendations first')
assert.equal(mlt.seerr.pieces.recommendations, false)
assert.equal(mlt.seerr.pieces.similar, false)
assert.equal(mlt.seerr.pieces.chips, true)
assert.equal(mlt.seerr.hasTabContent, true)
assert.equal(mltSeerr.pieces.recommendations, true, 'the overlay itself is left alone')
assert.deepEqual(moreLikeThis(mltLib, { ...mltSeerr, recommendationCards: [] }).similar, [{ Id: 's' }], 'then similar')
const mltNone = { ...mltSeerr, recommendationCards: [], similarCards: [] }
assert.deepEqual(moreLikeThis(mltLib, mltNone).similar, mltLib, 'then the library')
assert.equal(moreLikeThis(mltLib, mltNone).seerr, mltNone)
assert.deepEqual(moreLikeThis(mltLib, { isActive: false }).similar, mltLib)
assert.deepEqual(moreLikeThis(null, null).similar, [])

console.log('details checks passed')

// The panel's height and the primary button on a TV page.
assert.equal(panelHeight(null), 0)
assert.equal(panelHeight(progressPanel(p('notFound'), at)), 16 + 26 + 10 + 30 + 8 + 26 + 16, 'stuck: no bar, a hint')
assert.ok(panelHeight(progressPanel(p('downloading', { progress: 0.2, detail: 'x' }), at)) > panelHeight(progressPanel(p('notFound'), at)) - 26)
const row = [{ id: 'seerrCancel' }, { id: 'trailer' }]
assert.deepEqual(withProgressButton(row, p('downloading', { progress: 0.5 }), { seerrOnly: true, now: at }).map((b) => b.id), ['cfProgress', 'seerrCancel', 'trailer'])
assert.equal(withProgressButton(row, p('downloading'), { seerrOnly: false, now: at }), row, 'a library page keeps Play')
assert.equal(withProgressButton([{ id: 'seerrRequest' }], p('searching'), { seerrOnly: true, now: at }).length, 1, 'Request still leads')
const ids = (b) => b.map((x) => x.id)
assert.deepEqual(ids(withProgressButton([{ id: 'seerrRequest' }, { id: 'trailer' }], p('notFound'), { seerrOnly: true, now: at })), ['seerrRequest', 'cfProgress', 'trailer'], 'stuck behind Request: help follows it')
assert.deepEqual(ids(withProgressButton([{ id: 'resume' }, { id: 'play' }, { id: 'watched' }], p('unreleased'), { seerrOnly: false, now: at })), ['resume', 'play', 'cfProgress', 'watched'])
assert.equal(withProgressButton(row, { stage: 'ready', jellyfinId: 'a' }, { seerrOnly: true, now: at }), row)
