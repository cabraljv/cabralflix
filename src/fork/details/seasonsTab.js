// Cabralflix: the Seasons tab of a series that is only in Seerr (cabralflix_seasons_section.dart of the web fork,
// spec §9), in the Modern page's tab cells: a pill per season with the picked one lit, then the picked season's
// status, or its own Request pill, and TMDB's episodes of that season as episode rows. Pill ids start with "cfs:"
// (cfs:s3 picks season 3, cfs:request asks for the picked season, cfs:chip is only the status).
import $L from '../../services/i18n.js'
import { initialSeason, seasonAction, seasonNumbers, seasonStatuses } from './seasons.js'

const PILL_H = 37
const GAP = 12
const TICKS_PER_MINUTE = 600000000

// What the tab shows for the overlay of a Seerr-only series, or null for anything else. `state` is the page's
// { n, eps: Map(season → TMDB episodes), loading: Set } and keeps the picked season between paints; `load(n)` is
// called once for a season whose episodes aren't read yet.
export const seasonsTabData = (overlay, state, load) => {
  const o = overlay || {}
  const d = o.details
  if (o.mediaType !== 'tv' || !d) return null
  const numbers = seasonNumbers(d, null)
  if (!numbers.length) return null
  const statuses = seasonStatuses(d)
  if (state.n == null || numbers.indexOf(state.n) < 0) state.n = initialSeason(numbers, null, statuses)
  const n = state.n
  const canRequest = o.seerrOnly ? !!(o.canRequestHd || o.canRequest4k) : !!(o.offersRequest || o.offersRequest4k)
  const action = seasonAction({ season: n, hasEpisodes: false, status: statuses.get(n), canRequest })
  if (!state.eps.has(n) && !state.loading.has(n)) {
    state.loading.add(n)
    load(n)
  }
  return { numbers, selected: n, action, episodes: state.eps.get(n) || null }
}

// A TMDB episode as the library item an episode row draws: number, name, overview, runtime and its still.
export const tmdbEpisodeItem = (ep, season, stillUrl) => ({
  Id: `cftmdb-${season}-${ep.episodeNumber}`,
  Type: 'Episode',
  Name: ep.name || '',
  IndexNumber: ep.episodeNumber,
  ParentIndexNumber: season,
  Overview: ep.overview || '',
  RunTimeTicks: ep.runtime > 0 ? ep.runtime * TICKS_PER_MINUTE : 0,
  PremiereDate: ep.airDate || null,
  ImageTags: ep.stillPath ? { Primary: 'tmdb' } : null,
  PrimaryImageAspectRatio: 16 / 9,
  _cfTmdb: true,
  _still: ep.stillPath ? stillUrl(ep.stillPath) : '',
})

// The tab's cells and height. `rows(items)` lays out episode rows (the Modern tab's own), `measure` is
// { textWidth, fontFor } and `stillUrl(path)` a TMDB still's address.
export const seasonsTabCells = (data, width, rows, measure, stillUrl) => {
  const pills = []
  let x = 0
  let y = 16
  let row = 0
  const pill = (id, label, active) => {
    const w = 2 + 36 + measure.textWidth(label, 16, 'medium')
    if (x > 0 && x + w > width) {
      x = 0
      y += PILL_H + GAP
      row++
    }
    pills.push({ k: `cfs-${id}`, kind: 'pill', id: `cfs:${id}`, idx: pills.length, x, y, w, h: PILL_H, row, label, font: measure.fontFor(label, 'medium'), active, badge: '', badgeX: 0, badgeW: 0 })
    x += w + GAP
  }
  data.numbers.forEach((n) => pill(`s${n}`, $L('Season {number}').replace('{number}', n), n === data.selected))
  if (data.action) {
    x += GAP
    if (data.action.kind === 'request') pill('request', data.action.label, true)
    else pill('chip', `● ${data.action.label}`, false)
  }
  const top = y + PILL_H + 24
  const items = (data.episodes || []).map((ep) => tmdbEpisodeItem(ep, data.selected, stillUrl))
  const cells = rows(items)
  cells.forEach((c) => {
    c.idx += pills.length
    c.row += row + 1
    c.y += top
    c.k = `cfs-${c.k}`
    c.thumb = c.item._still
  })
  const last = cells[cells.length - 1]
  return { cells: pills.concat(cells), height: last ? last.y + last.h : top }
}
