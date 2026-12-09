// Cabralflix: what a Seerr poster shows along its bottom edge (spec §2.4), ported from _overlays in
// seerr_discover_screen.dart, UnreleasedBadge and RequestStatusOverlay of the web fork. The decision is pure, so the
// cards and their check share it. In order:
// 1. available (4) or partly available (5): no band; the card's own "available" banner shows (FORCE_AVAILABLE_BADGE);
// 2. a release date in the future: the amber SOON · dd/mm/yyyy band;
// 3. else the request's state from mediaInfo (status 2 pending, 3 processing with mediaInfo.downloadStatus).
// `searching` marks SEARCHING…, which can add the Why? / Retry help (fork/requestHelp.js).
import { DOWNLOAD_STATE, getDownloadSummary } from '../utils/seerrStatus.js'

export const OVERLAY_COLORS = {
  amber: '#f59e0bf2',
  gray: '#475569f2',
  blue: '#e50914f2',
  red: '#dc2626f2',
}
const WHITE = '#ffffffff'
const BLACK = '#000000ff'

const AVAILABLE = [4, 5]
const PENDING = 2
const PROCESSING = 3

// The ISO day (yyyy-mm-dd) of a Date in local time.
export const isoDay = (d) => {
  const pad = (n) => (n < 10 ? '0' : '') + n
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// "dd/mm/yyyy" from an ISO date, or '' when it isn't one.
export const brDate = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

// The title's release (film) or first air date (series), as ISO text, from a raw Seerr result or a card item.
export const releaseDateOf = (it) => {
  if (!it) return ''
  const d = it._releaseDate || it.releaseDate || it.firstAirDate || it.release_date || it.first_air_date || ''
  return typeof d === 'string' ? d : ''
}

const band = (kind, text, fill, extra) => ({ kind, text, fill, ink: WHITE, progress: null, searching: false, ...extra })

// The band for a Seerr title, or null. `today` is the ISO day to compare release dates with (defaults to now). Items
// that aren't Seerr titles (library items, tiles) get none.
export const posterOverlay = (it, today = isoDay(new Date())) => {
  if (!it) return null
  const isTitle = (it._seerr || it._external) && (!it._seerrType || it._seerrType === 'item') && !it._resolvedFromExternal
  if (!isTitle) return null
  const media = it.mediaInfo || {}
  const status = media.status
  if (AVAILABLE.indexOf(status) >= 0) return null
  const release = releaseDateOf(it).slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(release) && release > today) {
    return band('soon', `SOON · ${brDate(release)}`, OVERLAY_COLORS.amber, { ink: BLACK })
  }
  if (status === PENDING) return band('pending', 'AWAITING APPROVAL', OVERLAY_COLORS.amber)
  if (status !== PROCESSING) return null
  const summary = getDownloadSummary(media.downloadStatus)
  if (!summary) return band('searching', 'SEARCHING…', OVERLAY_COLORS.gray, { searching: true })
  const pct = Math.round(summary.fraction * 100)
  switch (summary.state) {
    case DOWNLOAD_STATE.DOWNLOADING:
      return band('downloading', `DOWNLOADING ${pct}%`, OVERLAY_COLORS.blue, { progress: summary.fraction })
    case DOWNLOAD_STATE.QUEUED:
      return band('queued', 'QUEUED', OVERLAY_COLORS.gray)
    case DOWNLOAD_STATE.PAUSED:
      return band('paused', `PAUSED ${pct}%`, OVERLAY_COLORS.gray, { progress: summary.fraction })
    case DOWNLOAD_STATE.STALLED:
      return band('stalled', `STALLED ${pct}%`, OVERLAY_COLORS.red, { progress: summary.fraction })
    case DOWNLOAD_STATE.WAITING_FOR_IMPORT:
      return band('importing', 'IMPORTING', OVERLAY_COLORS.blue)
    case DOWNLOAD_STATE.IMPORT_BLOCKED:
      return band('importBlocked', 'IMPORT BLOCKED', OVERLAY_COLORS.red)
    case DOWNLOAD_STATE.FAILED:
      return band('failed', 'FAILED', OVERLAY_COLORS.red)
    default:
      return band('searching', 'SEARCHING…', OVERLAY_COLORS.gray, { searching: true })
  }
}

// Whether a card's "available" banner is forced on whatever the badge setting says: a Seerr title (or an outside list
// title) whose media is available or partly available.
export const forcedAvailable = (it) => {
  if (!it || !(it._seerr || it._external) || it._resolvedFromExternal) return null
  if (it._seerrType && it._seerrType !== 'item') return null
  const status = it.mediaInfo && it.mediaInfo.status
  return AVAILABLE.indexOf(status) >= 0 ? status : null
}

// A SEARCHING… request offers "Why? / Retry" once it has searched this long, or at once when it never reached
// Radarr/Sonarr (the status API's ageSeconds null).
export const HELP_AFTER_S = 180

// How long until a request of this age is due for the help: 0 when due now, else milliseconds.
export const helpDelayMs = (ageSeconds) =>
  ageSeconds == null || ageSeconds >= HELP_AFTER_S ? 0 : Math.ceil((HELP_AFTER_S - ageSeconds) * 1000)

// The title and type the help dialog and the status API need, from a card item: { type, tmdbId, title }, or null.
export const helpTarget = (it) => {
  const raw = (it && it._seerrRaw) || {}
  const type = raw.mediaType || (it && it._seerrMediaType)
  const tmdbId = raw.mediaId
  if (!tmdbId || (type !== 'movie' && type !== 'tv')) return null
  return { type, tmdbId, title: (it && it.Name) || '' }
}
