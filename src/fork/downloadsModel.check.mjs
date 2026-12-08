// Self-check for the Downloads page model: node src/fork/downloadsModel.check.mjs
import assert from 'node:assert/strict'
import {
  SORTS,
  isoTime,
  localDay,
  sortItems,
  diskModel,
  DISK_RED,
  DISK_ORANGE,
  sizeText,
  itemTitle,
  itemSubtitle,
  seasonLabel,
  deleteWhat,
  deleteDialog,
  deletedToast,
  deleteFailedToast,
  busyKey,
  listRows,
  visibleRange,
} from './downloadsModel.js'

assert.deepEqual(
  SORTS.map((s) => s.label),
  ['Largest', 'Newest', 'A–Z'],
)

// Dates: zone, fractions past three digits, offsets and bare days.
assert.equal(isoTime('2024-05-01T12:00:00Z'), Date.UTC(2024, 4, 1, 12))
assert.equal(isoTime('2024-05-01T12:00:00.1234567+00:00'), Date.UTC(2024, 4, 1, 12, 0, 0, 123))
assert.equal(isoTime('2024-05-01T12:00:00-03:00'), Date.UTC(2024, 4, 1, 15))
assert.equal(isoTime('2024-05-01'), new Date(2024, 4, 1).getTime())
assert.equal(isoTime(''), 0)
assert.equal(isoTime(null), 0)
assert.equal(isoTime('yesterday'), 0)
assert.equal(localDay(new Date(2024, 0, 9, 10).getTime()), '2024-01-09')
assert.equal(localDay(0), '')

const items = [
  { kind: 'movie', id: 1, title: 'beta', size: 5e9, total: 5e9, added: '2024-01-01T00:00:00Z' },
  { kind: 'series', id: 2, title: 'Alpha', size: 9e9, total: 9e9, added: '2024-03-01T00:00:00Z', seasons: [] },
  { kind: 'movie', id: 3, title: 'Gamma', size: 0, total: 2e9, added: '2024-02-01T00:00:00Z' },
  { kind: 'movie', id: 4, title: 'Delta', size: 5e9, total: 5e9 },
]
const titles = (list) => list.map((i) => i.title)
// Largest by default (ties A to Z), Newest (no date last), A to Z ignoring case.
assert.deepEqual(titles(sortItems(items, 'size')), ['Alpha', 'beta', 'Delta', 'Gamma'])
assert.deepEqual(titles(sortItems(items, 'added')), ['Alpha', 'Gamma', 'beta', 'Delta'])
assert.deepEqual(titles(sortItems(items, 'title')), ['Alpha', 'beta', 'Delta', 'Gamma'])
// The filter matches inside the title, any case; the source list is left as it was.
assert.deepEqual(titles(sortItems(items, 'size', ' ET')), ['beta'])
assert.deepEqual(titles(sortItems(items, 'size', 'zzz')), [])
assert.equal(items[0].title, 'beta')

// The disk card: fractions, legend and alert colors.
const ok = diskModel({ total: 1e12, used: 5e11, free: 5e11 }, items, '#00a4dcff')
assert.equal(ok.usedFrac, 0.5)
assert.equal(ok.libFrac, 0.019)
assert.equal(ok.level, 'accent')
assert.equal(ok.color, '#00a4dcff')
assert.equal(ok.free, '500 GB')
assert.equal(ok.of, 'free of 1.0 TB')
assert.deepEqual(
  ok.legend.map((l) => l.text),
  ['Movies & series 19.0 GB', 'Everything else 481 GB', 'Free 500 GB'],
)
assert.equal(diskModel({ total: 100, used: 80, free: 20 }, [], 'a').color, DISK_ORANGE)
assert.equal(diskModel({ total: 100, used: 75, free: 25 }, [], 'a').level, 'accent')
assert.equal(diskModel({ total: 100, used: 91, free: 9 }, [], 'a').color, DISK_RED)
// No disk at all: empty bar, nothing negative.
const none = diskModel({}, [{ size: 10 }], 'a')
assert.equal(none.usedFrac, 0)
assert.equal(none.libFrac, 0)
assert.equal(none.legend[1].text, 'Everything else 0 B')
// A library bigger than the reading of used (cloud links) caps at the track.
assert.equal(diskModel({ total: 100, used: 50, free: 50 }, [{ size: 500 }], 'a').libFrac, 1)

// Sizes: on disk, in the cloud, nothing.
assert.deepEqual(sizeText(5e9, 5e9), { text: '5.0 GB', cloud: false })
assert.deepEqual(sizeText(0, 2e9), { text: 'In the cloud · 2.0 GB', cloud: true })
assert.deepEqual(sizeText(0, 0), { text: '0 B', cloud: true })

// Titles and subtitles.
assert.equal(itemTitle({ title: 'Dune', year: 2021 }), 'Dune (2021)')
assert.equal(itemTitle({ title: 'Dune' }), 'Dune')
const day = localDay(isoTime('2024-05-01T12:00:00Z'))
assert.equal(
  itemSubtitle({ kind: 'movie', added: '2024-05-01T12:00:00Z', watched: [{ user: 'Ana' }, { user: 'Bia' }] }),
  `Movie · added ${day} · watched by Ana, Bia`,
)
assert.equal(itemSubtitle({ kind: 'series', seasons: [{ season: 1 }] }), '1 season')
assert.equal(itemSubtitle({ kind: 'series', seasons: [{ season: 1 }, { season: 2 }], watched: [] }), '2 seasons')
assert.equal(seasonLabel({ season: 2, files: 1 }), 'Season 2 · 1 file')
assert.equal(seasonLabel({ season: 3, files: 10 }), 'Season 3 · 10 files')
// $L goes over each English text.
assert.equal(itemSubtitle({ kind: 'movie' }, (s) => (s === 'Movie' ? 'Filme' : s)), 'Filme')

// Delete texts.
const show = { kind: 'series', id: 7, title: 'Dark', size: 3e9, seasons: [{ season: 2, size: 1e9 }] }
assert.equal(deleteWhat(show), 'Dark')
assert.equal(deleteWhat(show, 2), 'Dark — Season 2')
assert.deepEqual(deleteDialog(show), {
  title: 'Delete "Dark"?',
  message: 'Removes it from the server for everyone and frees about 3.0 GB. It can be requested again later.',
})
assert.equal(deleteDialog(show, 2).title, 'Delete "Dark — Season 2"?')
assert.equal(deleteDialog(show, 2).message.indexOf('about 1.0 GB') > 0, true)
assert.equal(deletedToast('Dark', 3e9), 'Deleted Dark · 3.0 GB freed')
assert.equal(deleteFailedToast('Dark', 'boom'), 'Could not delete Dark: boom')
assert.equal(busyKey(show), 'series-7-')
assert.equal(busyKey(show, 2), 'series-7-2')

// Rows: an open series lists its seasons right under it.
const layout = { itemH: 100, seasonH: 50, gap: 10 }
const series = { kind: 'series', id: 1, title: 'S', seasons: [{ season: 1 }, { season: 2 }] }
const film = { kind: 'movie', id: 2, title: 'M' }
const closed = listRows([series, film], {}, layout)
assert.deepEqual(
  closed.rows.map((r) => [r.key, r.y]),
  [
    ['series-1', 0],
    ['movie-2', 110],
  ],
)
assert.equal(closed.height, 210)
const opened = listRows([series, film], { 'series-1': true }, layout)
assert.deepEqual(
  opened.rows.map((r) => [r.key, r.kind, r.y]),
  [
    ['series-1', 'item', 0],
    ['series-1-s1', 'season', 100],
    ['series-1-s2', 'season', 150],
    ['movie-2', 'item', 210],
  ],
)
assert.equal(opened.height, 310)
assert.equal(listRows([], {}, layout).height, 0)
// Only the rows on screen are built.
assert.deepEqual(visibleRange(opened.rows, 120, 200), [1, 2])
assert.deepEqual(visibleRange(opened.rows, 0, 1000), [0, 3])
assert.deepEqual(visibleRange(opened.rows, 2000, 3000), [0, -1])
assert.deepEqual(visibleRange([], 0, 100), [0, -1])

console.log('downloadsModel ok')
