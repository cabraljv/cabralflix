// Cabralflix: the live strip along the bottom of a requested title's poster on the Requests page (live_request_badge.dart
// of the web fork). It follows the request on the homelab's status API: stage, percent and time left, green once the
// title can be played. Pure, so its check runs in node (liveRequestBadge.check.mjs).
import { isReady, isStuck } from './requestProgress.js'
import { progressButton } from './details/requestFlow.js'

const APPROVED = 2
const AVAILABLE = 5

export const LIVE_FILLS = {
  ready: '#16a34af2',
  warn: '#d97706f2',
  busy: '#2563ebf2',
}

// { type, tmdbId } to follow for a Seerr request, or null: only an approved HD request whose title isn't in the
// library yet.
export const liveBadgeTarget = (request) => {
  const r = request || {}
  const media = r.media || {}
  const tmdbId = media.tmdbId
  if (tmdbId == null || r.is4k || r.status !== APPROVED || media.status === AVAILABLE) return null
  return { type: r.type === 'tv' ? 'tv' : 'movie', tmdbId }
}

// What the strip shows for a status API answer at `now`: { label, icon, fill, bar }, bar being null (no line), a
// fraction (downloading) or 'busy' (a line that moves without a value). Null before the first answer.
export const liveBadge = (p, now = Date.now()) => {
  if (!p) return null
  const ready = isReady(p)
  const b = progressButton(p, now) || { label: '', icon: '' }
  const fill = ready ? LIVE_FILLS.ready : p.stage === 'notFound' || p.stage === 'unreleased' ? LIVE_FILLS.warn : LIVE_FILLS.busy
  let bar = null
  if (!ready && !isStuck(p) && p.stage !== 'unreleased') {
    bar = p.stage === 'downloading' && typeof p.progress === 'number' ? Math.max(0, Math.min(1, p.progress)) : 'busy'
  }
  return { label: ready ? 'READY TO PLAY' : b.label.toUpperCase(), icon: b.icon, fill, bar }
}
