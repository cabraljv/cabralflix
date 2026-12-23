// Cabralflix: the rules of the season selector on the Netflix-style details page (spec §9), ported from
// cabralflix_seasons_section.dart of the web fork: which seasons it lists, which it opens on, what each season's
// chip or button says and how many columns the episode grid takes. No drawing here, so checks run in node.
import $L from '../../services/i18n.js'
import { seriesSeasonNumbers } from './requestFlow.js'

// Seerr's codes, as in utils/seerrStatus.js.
const PENDING = 2
const PROCESSING = 3
const PARTIAL = 4
const AVAILABLE = 5
const REQUEST_PENDING = 1
const REQUEST_APPROVED = 2

// The library's episodes by season number (above 0), each season's in episode order.
export const episodesBySeason = (episodes) => {
  const out = new Map()
  ;(episodes || []).forEach((ep) => {
    const n = ep && ep.ParentIndexNumber
    if (typeof n !== 'number' || n <= 0) return
    if (!out.has(n)) out.set(n, [])
    out.get(n).push(ep)
  })
  out.forEach((list) => list.sort((a, b) => (a.IndexNumber || 0) - (b.IndexNumber || 0)))
  return out
}

// The seasons to pick from: Seerr's and the library's together, else 1..numberOfSeasons. Sorted.
export const seasonNumbers = (details, bySeason) => {
  const out = []
  const add = (n) => {
    if (typeof n === 'number' && n > 0 && out.indexOf(n) < 0) out.push(n)
  }
  ;((details && details.seasons) || []).forEach((s) => add(s && s.seasonNumber))
  if (bySeason) bySeason.forEach((_, n) => add(n))
  if (!out.length) seriesSeasonNumbers(details).forEach(add)
  return out.sort((a, b) => a - b)
}

// Each season's HD status in Seerr: what mediaInfo.seasons says, else what an open request makes it (awaiting
// approval, or on its way once approved).
export const seasonStatuses = (details) => {
  const out = new Map()
  const media = (details && details.mediaInfo) || {}
  ;(media.seasons || []).forEach((s) => {
    if (s && typeof s.seasonNumber === 'number' && s.status > 1) out.set(s.seasonNumber, s.status)
  })
  ;(media.requests || []).forEach((r) => {
    if (!r || r.is4k || (r.status !== REQUEST_PENDING && r.status !== REQUEST_APPROVED)) return
    ;(r.seasons || []).forEach((s) => {
      if (s && !out.has(s.seasonNumber)) out.set(s.seasonNumber, r.status === REQUEST_PENDING ? PENDING : PROCESSING)
    })
  })
  return out
}

// The season the selector opens on: the first with episodes in the library, else the first Seerr has a status
// for, else the first.
export const initialSeason = (numbers, bySeason, statuses) => {
  if (!numbers || !numbers.length) return null
  const withEpisodes = numbers.find((n) => bySeason && bySeason.has(n) && bySeason.get(n).length)
  if (withEpisodes != null) return withEpisodes
  const withStatus = numbers.find((n) => statuses && statuses.has(n))
  return withStatus != null ? withStatus : numbers[0]
}

export const CHIP_COLORS = { green: '#46d369ff', amber: '#f59e0bff', blue: '#40c4ffff' }

// What sits beside the selector for the picked season: a status chip { kind: 'chip', tone, label, icon }, the
// request button { kind: 'request', label }, or null.
export const seasonAction = ({ season, hasEpisodes, status, canRequest }) => {
  const chip = (tone, label, icon) => ({ kind: 'chip', tone, color: CHIP_COLORS[tone], label: $L(label), icon })
  if ((hasEpisodes && status !== PARTIAL) || status === AVAILABLE) return chip('green', 'On the server', 'icons/check.webp')
  if (status === PARTIAL) return chip('amber', 'Partly on the server', 'icons/downloadRounded.webp')
  if (status === PROCESSING) return chip('blue', 'Downloading', 'icons/downloadRounded.webp')
  if (status === PENDING) return chip('amber', 'Requested', 'icons/scheduleRounded.webp')
  if (canRequest) return { kind: 'request', label: $L('+ Request Season {number}').replace('{number}', season) }
  return null
}

// "1 episode", "8 episodes".
export const episodeCount = (n) => (n === 1 ? $L('1 episode') : $L('{count} episodes').replace('{count}', n))

// Columns of the episode grid for its width: 4 from 1300, 3 from 900, 2 from 560, else 1.
export const gridColumns = (width) => (width >= 1300 ? 4 : width >= 900 ? 3 : width >= 560 ? 2 : 1)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "Mar 5, 2024" from an ISO date or date-time, read as written (no time zone shift). Empty when unreadable.
export const formatAirDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  if (!m) return ''
  const month = Number(m[2])
  if (month < 1 || month > 12) return ''
  return `${MONTHS[month - 1]} ${Number(m[3])}, ${m[1]}`
}

// An episode card's meta line: "{min}min   {Mon d, yyyy}", either part left out when unknown.
export const episodeMeta = (minutes, date) => {
  const parts = []
  if (minutes > 0) parts.push(`${Math.round(minutes)}min`)
  const day = formatAirDate(date)
  if (day) parts.push(day)
  return parts.join('   ')
}

// A library episode's card text: { title, overview, meta }.
export const libraryEpisodeText = (ep) => ({
  title: `${ep.IndexNumber != null ? `${ep.IndexNumber}. ` : ''}${ep.Name || ''}`,
  overview: ep.Overview || '',
  meta: episodeMeta(ep.RunTimeTicks ? ep.RunTimeTicks / 600000000 : 0, ep.PremiereDate),
})

// A TMDB episode's card text (GET tv/{id}/season/{n}): { title, overview, meta }.
export const tmdbEpisodeText = (ep) => ({
  title: `${ep.episodeNumber != null ? `${ep.episodeNumber}. ` : ''}${ep.name || ''}`,
  overview: ep.overview || '',
  meta: episodeMeta(ep.runtime || 0, ep.airDate),
})

// Moving in a grid of `count` cells and `cols` columns: the cell a press goes to, or -1 when it leaves the grid
// (Up off the first row, Down off the last, Left off a row's first cell, Right off its last).
export const gridMove = (i, dir, count, cols) => {
  const col = i % cols
  if (dir === 'left') return col > 0 ? i - 1 : -1
  if (dir === 'right') return col < cols - 1 && i + 1 < count ? i + 1 : -1
  if (dir === 'up') return i - cols >= 0 ? i - cols : -1
  if (dir === 'down') {
    if (i + cols < count) return i + cols
    // A short last row takes Down from the row above it on its last cell.
    const lastRowStart = count - (count % cols || cols)
    return i < lastRowStart ? count - 1 : -1
  }
  return -1
}
