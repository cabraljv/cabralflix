// Cabralflix: what the Downloads page (spec §11.2) shows, worked out from limpeza.py's answer so the page only binds
// fields. Texts are English, as the web fork's, and go through `L` ($L on the page) when given. No imports beyond
// requestProgress.js, so checks run in node.
import { formatBytes } from './requestProgress.js'

const same = (s) => s

// The sort chips, Largest first (the default).
export const SORTS = [
  { id: 'size', label: 'Largest' },
  { id: 'added', label: 'Newest' },
  { id: 'title', label: 'A–Z' },
]

// An ISO date as the *arr and Jellyfin write it ("2024-05-01T12:34:56Z", "...56.1234567+00:00", "2024-05-01") in ms,
// or 0. Parsed by hand: Chrome 38's Date.parse refuses more than three fraction digits.
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i
export const isoTime = (iso) => {
  const m = ISO.exec(String(iso || '').trim())
  if (!m) return 0
  const n = (i) => (m[i] ? parseInt(m[i], 10) : 0)
  const ms = m[7] ? Math.floor(parseFloat('0.' + m[7]) * 1000) : 0
  if (!m[4] && !m[8]) return new Date(n(1), n(2) - 1, n(3)).getTime()
  if (!m[8]) return new Date(n(1), n(2) - 1, n(3), n(4), n(5), n(6), ms).getTime()
  let offset = 0
  if (m[8].toUpperCase() !== 'Z') {
    const digits = m[8].replace(':', '')
    offset = (parseInt(digits.slice(1, 3), 10) * 60 + parseInt(digits.slice(3, 5), 10)) * (digits.charAt(0) === '-' ? -1 : 1)
  }
  return Date.UTC(n(1), n(2) - 1, n(3), n(4), n(5), n(6), ms) - offset * 60000
}

const pad = (v) => (v < 10 ? '0' : '') + v
// yyyy-mm-dd of a time on the set's clock, or ''.
export const localDay = (ms) => {
  if (!ms) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const lower = (s) => String(s == null ? '' : s).toLowerCase()
const byTitle = (a, b) => {
  const x = lower(a.title)
  const y = lower(b.title)
  return x < y ? -1 : x > y ? 1 : 0
}

// The titles whose name has the filter in it, in the chip's order: size or date added from the top, or A to Z. Ties
// fall to A to Z, so the order holds from one load to the next (Chrome 38's sort isn't stable).
export const sortItems = (items, sort, filter) => {
  const q = lower(filter).trim()
  const list = (items || []).filter((it) => !q || lower(it.title).indexOf(q) !== -1)
  const cmp =
    sort === 'added'
      ? (a, b) => isoTime(b.added) - isoTime(a.added) || byTitle(a, b)
      : sort === 'title'
        ? (a, b) => byTitle(a, b) || (Number(a.id) || 0) - (Number(b.id) || 0)
        : (a, b) => (Number(b.size) || 0) - (Number(a.size) || 0) || byTitle(a, b)
  return list.sort(cmp)
}

// The disk card: three layers over the track (used, then the library over it) and the legend. The library's layer
// turns red over 90% used and orange over 75%, the theme's accent otherwise.
export const DISK_RED = '#ef5350ff'
export const DISK_ORANGE = '#ffa726ff'
export const diskModel = (disk, items, accent, L = same) => {
  const total = Number(disk && disk.total) || 0
  const used = Number(disk && disk.used) || 0
  const free = Number(disk && disk.free) || 0
  const library = (items || []).reduce((sum, it) => sum + (Number(it.size) || 0), 0)
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
  const usedFrac = total ? clamp(used / total) : 0
  const libFrac = total ? clamp(library / total) : 0
  const level = usedFrac > 0.9 ? 'red' : usedFrac > 0.75 ? 'orange' : 'accent'
  const other = Math.max(0, Math.min(used, used - library))
  return {
    free: formatBytes(free),
    of: L('free of {total}').replace('{total}', formatBytes(total)),
    usedFrac,
    libFrac,
    level,
    color: level === 'red' ? DISK_RED : level === 'orange' ? DISK_ORANGE : accent,
    legend: [
      { key: 'lib', text: L('Movies & series {size}').replace('{size}', formatBytes(library)) },
      { key: 'other', text: L('Everything else {size}').replace('{size}', formatBytes(other)) },
      { key: 'free', text: L('Free {size}').replace('{size}', formatBytes(free)) },
    ],
  }
}

// What a size reads: the bytes on disk, or "In the cloud · {total}" (dimmed) for files still in TorBox.
export const sizeText = (size, total, L = same) => {
  const s = Number(size) || 0
  const t = Number(total) || 0
  if (s === 0 && t > 0) return { text: L('In the cloud · {size}').replace('{size}', formatBytes(t)), cloud: true }
  return { text: formatBytes(s), cloud: s === 0 }
}

// "Title (year)" and "Movie · added 2024-05-01 · watched by Ana, Bia" (or "2 seasons").
export const itemTitle = (it) => (it.year ? `${it.title || ''} (${it.year})` : it.title || '')
export const itemSubtitle = (it, L = same) => {
  const parts = []
  if (it.kind === 'series') {
    const n = (it.seasons || []).length
    parts.push((n === 1 ? L('{n} season') : L('{n} seasons')).replace('{n}', n))
  } else parts.push(L('Movie'))
  const day = localDay(isoTime(it.added))
  if (day) parts.push(L('added {date}').replace('{date}', day))
  const names = (it.watched || []).map((w) => (w && typeof w === 'object' ? w.user : w)).filter(Boolean)
  if (names.length) parts.push(L('watched by {names}').replace('{names}', names.join(', ')))
  return parts.join(' · ')
}
export const seasonLabel = (s, L = same) =>
  L('Season {n}').replace('{n}', s.season) + ' · ' + (s.files === 1 ? L('{n} file') : L('{n} files')).replace('{n}', s.files || 0)

// What a delete names: the title, or "Title — Season 2".
export const deleteWhat = (it, season, L = same) => (season == null ? it.title || '' : `${it.title || ''} — ${L('Season {n}').replace('{n}', season)}`)
// The delete dialog's title and text.
export const deleteDialog = (it, season, L = same) => {
  const s = season == null ? null : (it.seasons || []).filter((x) => x.season === season)[0]
  const bytes = s ? s.size : it.size
  return {
    title: L('Delete "{what}"?').replace('{what}', deleteWhat(it, season, L)),
    message: L('Removes it from the server for everyone and frees about {size}. It can be requested again later.').replace(
      '{size}',
      formatBytes(bytes),
    ),
  }
}
export const deletedToast = (what, freed, L = same) =>
  L('Deleted {what} · {size} freed').replace('{what}', what).replace('{size}', formatBytes(freed))
export const deleteFailedToast = (what, error, L = same) => L('Could not delete {what}: {error}').replace('{what}', what).replace('{error}', error)

// The key of one delete, for the spinner in its button's place.
export const busyKey = (it, season) => `${it.kind}-${it.id}-${season == null ? '' : season}`

// The list as rows: each title, and under an open series its seasons. Each row has its y in the list and its
// height; `open` is a map of item keys.
export const itemKey = (it) => `${it.kind}-${it.id}`
export const listRows = (items, open, { itemH, seasonH, gap }) => {
  const rows = []
  let y = 0
  ;(items || []).forEach((it) => {
    const key = itemKey(it)
    rows.push({ key, kind: 'item', item: it, y, h: itemH })
    y += itemH
    if (it.kind === 'series' && open && open[key]) {
      ;(it.seasons || []).forEach((s) => {
        rows.push({ key: `${key}-s${s.season}`, kind: 'season', item: it, season: s, y, h: seasonH })
        y += seasonH
      })
    }
    y += gap
  })
  return { rows, height: Math.max(0, y - gap) }
}
// The rows that cross [top, bottom), as a [first, last] index range ([0, -1] for none).
export const visibleRange = (rows, top, bottom) => {
  let first = -1
  let last = -1
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    if (r.y + r.h <= top) continue
    if (r.y >= bottom) break
    if (first < 0) first = i
    last = i
  }
  return first < 0 ? [0, -1] : [first, last]
}
