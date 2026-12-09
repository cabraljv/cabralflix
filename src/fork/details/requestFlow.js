// Cabralflix: the rules of the fork's request flow on a details page (spec §5), ported from
// seerr_request_dialog.dart, seerr_media_detail_view_model.dart and request_progress_panel.dart of the web fork:
// which request goes out in one click, when a page follows a request's progress, and what the primary button and
// the progress panel say. Imports nothing that draws, so checks run in node.
import $L from '../../services/i18n.js'
import { NETFLIX_DETAILS, REQUEST_BY_SEASON } from '../cabralflix.js'
import { formatEta, isReady, isStuck, progressStep, remainingSeconds } from '../requestProgress.js'
import { nextSeasonToRequest, unavailableOrRequestedSeasons } from '../seerrDiscover.js'

// The Netflix-style details page's style id, next to upstream's v1..v9.
export const NETFLIX_STYLE = 'v10'

// The details style the fork draws: the Netflix page whatever the setting or the server's profile says.
export const forkDetailStyle = (style) => (NETFLIX_DETAILS ? NETFLIX_STYLE : style)

// Seerr's codes, as in utils/seerrStatus.js.
const MEDIA_PENDING = 2
const MEDIA_PROCESSING = 3
const MEDIA_AVAILABLE = 5
const REQUEST_PENDING = 1
const REQUEST_APPROVED = 2

const isContinuing = (status) => {
  const v = String(status || '')
    .trim()
    .toLowerCase()
  return v !== '' && v !== 'ended' && v !== 'canceled'
}

// The season numbers above 0 a series has: TMDB's list, or 1..numberOfSeasons when that's empty.
export const seriesSeasonNumbers = (details) => {
  const reported = ((details && details.seasons) || [])
    .map((s) => s && s.seasonNumber)
    .filter((n) => typeof n === 'number' && n > 0)
    .sort((a, b) => a - b)
  if (reported.length) return reported
  const out = []
  for (let i = 1; i <= ((details && details.numberOfSeasons) || 0); i++) out.push(i)
  return out
}

// The season a series request without seasons asks for (spec §5.2), or null when every season is taken.
export const nextSeasonFor = (details, is4k = false) => nextSeasonToRequest(details, unavailableOrRequestedSeasons(details, is4k))

// The request a Request button sends without its sheet, or null when the sheet should open (spec §5.1). `action`
// is the button (seerrRequest or seerrRequest4k), `overlay` the page's Seerr overlay and `needsMatch` whether
// Sonarr has to be asked for the series first. A sheet with a quality switch to pick from always opens; otherwise
// a movie goes at once, and so does a series with exactly one season, none of it taken and no more to come.
// Returns { is4k, seasons } (seasons null for a movie).
export const oneClickRequest = ({ action, overlay, needsMatch = false }) => {
  const o = overlay || {}
  const d = o.details
  if (!o.isActive || !d || o.mediaId == null) return null
  if (action !== 'seerrRequest' && action !== 'seerrRequest4k') return null
  let is4k = action === 'seerrRequest4k'
  if (o.seerrOnly) {
    // One control covers both tracks there, and the sheet has a switch when both are open.
    if (o.canRequestHd && o.canRequest4k) return null
    if (!o.canRequestHd && !o.canRequest4k) return null
    is4k = !o.canRequestHd
  } else if (is4k ? !o.offersRequest4k : !o.offersRequest) return null
  if (o.mediaType !== 'tv') return { is4k, seasons: null }
  if (needsMatch || isContinuing(d.status)) return null
  const seasons = seriesSeasonNumbers(d)
  if (seasons.length !== 1 || unavailableOrRequestedSeasons(d, is4k).length) return null
  return { is4k, seasons: [seasons[0]] }
}

// The seasons a series request from the sheet sends. The fork never sends "all": a request for every season, or
// for none, asks for the next season instead, and null means there's nothing left to ask for.
export const requestSeasons = (details, seasons, allSeasons, is4k = false) => {
  const picked = !allSeasons && Array.isArray(seasons) ? seasons.slice().sort((a, b) => a - b) : []
  if (picked.length || !REQUEST_BY_SEASON) return picked.length ? picked : allSeasons ? 'all' : null
  const next = nextSeasonFor(details, is4k)
  return next == null ? null : [next]
}

// Whether the page follows the request's progress on the homelab's status API (spec §5.3): a title Seerr knows,
// not waiting on an approval, not wholly in the library, and on its way or asked for.
export const shouldTrackProgress = (overlay) => {
  const o = overlay || {}
  const d = o.details
  if (!o.isActive || !d || !o.mediaId) return false
  const media = d.mediaInfo || {}
  if (media.status === MEDIA_AVAILABLE || media.status === MEDIA_PENDING) return false
  const hd = (media.requests || []).filter((r) => r && !r.is4k)
  const inFlight =
    media.status === MEDIA_PROCESSING ||
    (Array.isArray(media.downloadStatus) && media.downloadStatus.length > 0) ||
    (media.seasons || []).some((s) => s && s.status === MEDIA_PROCESSING)
  const asked = hd.some((r) => r.status === REQUEST_PENDING || r.status === REQUEST_APPROVED)
  return inFlight || asked
}

// Whether the title waits on an approval, which the primary button says when nothing plays.
export const awaitsApproval = (overlay) => {
  const media = (overlay && overlay.details && overlay.details.mediaInfo) || {}
  return media.status === MEDIA_PENDING
}

const ICONS = {
  search: 'icons/search.webp',
  searchOff: 'icons/search_off.webp',
  event: 'icons/event_busy_rounded.webp',
  download: 'icons/downloadRounded.webp',
  add: 'icons/library_add.webp',
  play: 'icons/d/play.webp',
}

// The primary button while the title is on its way: { label, icon }, the label carrying the ETA left at `now`.
export const progressButton = (p, now = Date.now()) => {
  if (!p) return null
  const left = remainingSeconds(p, now)
  const eta = left != null ? ` · ${formatEta(left)}` : ''
  switch (p.stage) {
    case 'sending':
    case 'searching':
      return { label: `${$L('Searching…')}${eta}`, icon: ICONS.search }
    case 'notFound':
      return { label: $L('Not found yet'), icon: ICONS.searchOff }
    case 'unreleased':
      return { label: $L('Not released yet'), icon: ICONS.event }
    case 'downloading':
      return {
        label:
          (typeof p.progress === 'number' ? $L('Downloading {percent}%').replace('{percent}', Math.floor(p.progress * 100)) : $L('Downloading…')) +
          eta,
        icon: ICONS.download,
      }
    case 'importing':
      return { label: `${$L('Almost ready…')}${eta}`, icon: ICONS.add }
    case 'ready':
      return { label: $L('Ready to play'), icon: ICONS.play }
    default:
      return { label: `${$L('Preparing…')}${eta}`, icon: ICONS.search }
  }
}

export const STEP_LABELS = ['Searching', 'Downloading', 'Adding', 'Ready']

// What the progress panel under the buttons shows (spec §5.3): the stepper's step, its title and subtitle, the
// bar (hidden, or determinate with a value) and the buttons a stuck or unreleased request offers. `warn` paints it
// amber.
export const progressPanel = (p, now = Date.now()) => {
  if (!p) return null
  const ready = p.stage === 'ready'
  const stuck = isStuck(p)
  const unreleased = p.stage === 'unreleased'
  const left = remainingSeconds(p, now)
  const detail = p.detail || ''
  let title
  if (ready) title = $L('Ready to play')
  else if (left != null) title = $L('Ready to play in {eta}').replace('{eta}', formatEta(left))
  else title = detail || progressButton(p, now).label
  const sub = []
  if (detail && detail !== title) sub.push(detail)
  if (typeof p.episodesWanted === 'number' && p.episodesWanted > 0) {
    sub.push($L('{ready}/{wanted} episodes ready').replace('{ready}', p.episodesReady || 0).replace('{wanted}', p.episodesWanted))
  }
  const determinate = p.stage === 'downloading' && typeof p.progress === 'number'
  return {
    step: progressStep(p),
    ready,
    title,
    subtitle: sub.join(' · '),
    bar: stuck || ready ? null : { determinate, value: determinate ? Math.max(0, Math.min(1, p.progress)) : 0 },
    buttons: stuck ? ['retry', 'why'] : unreleased ? ['why'] : [],
    warn: stuck || unreleased,
  }
}

// Whether a progress answer lets the page switch to the library's item.
export { isReady }

const TICKS_PER_MINUTE = 600000000

// The resume bar under the title, like "53 of 101m": { fraction, text }, for the title itself or a series' next
// episode. Null with nothing to resume.
export const resumeBar = (item, nextUp) => {
  const target = item && item.Type === 'Series' ? nextUp : item
  const ud = (target && target.UserData) || {}
  const runtime = target && target.RunTimeTicks
  const position = ud.PlaybackPositionTicks
  if (!target || ud.Played || !(runtime > 0) || !(position > 0) || position >= runtime) return null
  return {
    fraction: position / runtime,
    text: $L('{done} of {total}m')
      .replace('{done}', Math.round(position / TICKS_PER_MINUTE))
      .replace('{total}', Math.round(runtime / TICKS_PER_MINUTE)),
  }
}

// An episode's line under its series' logo: "S1:E3  Name".
export const episodeLine = (item) => {
  if (!item || item.Type !== 'Episode') return ''
  const code = item.ParentIndexNumber != null && item.IndexNumber != null ? `S${item.ParentIndexNumber}:E${item.IndexNumber}` : ''
  return [code, item.Name || ''].filter(Boolean).join('  ')
}

// The progress panel's box on a TV page: its width, paddings and the height its rows add up to, so the page can
// lay out what follows it before it draws.
export const PANEL = { w: 600, pad: 16, stepsH: 26, titleH: 30, subH: 26, barH: 6, hintH: 26 }
export const panelHeight = (panel, { hint = true } = {}) => {
  if (!panel) return 0
  let h = PANEL.pad + PANEL.stepsH + 10 + PANEL.titleH
  if (panel.subtitle) h += 2 + PANEL.subH
  if (panel.bar) h += 12 + PANEL.barH
  if (panel.warn && hint) h += 8 + PANEL.hintH
  return h + PANEL.pad
}

// The action row while the title is on its way (spec §5.3). On a Seerr-only page with no Request left to offer, a
// primary button that says where the request stands, and opens what is happening, leads the row. Where Request or
// Play leads instead, a stuck or unreleased request gets a "What is happening" button right after them.
const LEADS = ['resume', 'play', 'seerrRequest', 'seerrRequest4k']
export const withProgressButton = (buttons, p, { seerrOnly, now = Date.now() } = {}) => {
  if (!p || isReady(p)) return buttons
  const requestLeads = buttons.some((b) => b.id === 'seerrRequest' || b.id === 'seerrRequest4k')
  if (seerrOnly && !requestLeads) {
    const pb = progressButton(p, now)
    return [{ id: 'cfProgress', icon: pb.icon, label: pb.label, primary: true }].concat(buttons)
  }
  if (!isStuck(p) && p.stage !== 'unreleased') return buttons
  let at = 0
  while (at < buttons.length && LEADS.indexOf(buttons[at].id) >= 0) at++
  const help = { id: 'cfProgress', icon: 'icons/d/menu_info.webp', label: $L('What is happening') }
  return buttons.slice(0, at).concat([help], buttons.slice(at))
}
