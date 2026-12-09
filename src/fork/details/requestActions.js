// Cabralflix: what a details page does about a request (spec §5): the one-click request, a season's own request
// from the season selector, and following the request's progress on the homelab's status API.
import $L from '../../services/i18n.js'
import { createSignal } from 'solid-js'
import * as seerrApi from '../../services/seerrApi.js'
import { toast } from '../../state/store.js'
import { needsSeriesMatch } from '../../ui/components/seerr/SeerrDialogModels.js'
import { getProgress, isReady } from '../cabralflixApi.js'
import { oneClickRequest, shouldTrackProgress } from './requestFlow.js'

export const POLL_MS = 3000

const errorText = (e) => (e && e.message) || $L('Request failed')
const sending = {}

// Sends the request a Request button stands for when it needs no sheet, and says whether it did. onDone() runs
// once Seerr took it, for the page to read its overlay again.
export const sendOneClick = (action, overlay, onDone) => {
  const o = overlay || {}
  const plan = oneClickRequest({ action, overlay: o, needsMatch: o.mediaType === 'tv' && needsSeriesMatch(o.details) })
  if (!plan) return false
  const key = `${o.mediaType}:${o.mediaId}`
  if (sending[key]) return true
  sending[key] = true
  const req = plan.seasons ? seerrApi.requestTv(o.mediaId, { is4k: plan.is4k, seasons: plan.seasons }) : seerrApi.requestMovie(o.mediaId, { is4k: plan.is4k })
  req.then(
    () => {
      sending[key] = false
      toast($L('Requested'))
      if (onDone) onDone()
    },
    (e) => {
      sending[key] = false
      toast(errorText(e))
    },
  )
  return true
}

// Requests one season of the overlay's series, on HD unless only 4K is open to this viewer. Resolves whether
// Seerr took it, having said so in a toast.
export const requestSeason = async (overlay, n) => {
  const o = overlay || {}
  const is4k = o.seerrOnly ? !o.canRequestHd && !!o.canRequest4k : !o.offersRequest && !!o.offersRequest4k
  try {
    await seerrApi.requestTv(o.mediaId, { is4k, seasons: [n] })
    toast($L('Season {number} requested').replace('{number}', n))
    return true
  } catch (e) {
    toast($L('Could not request season {number}: {error}').replace('{number}', n).replace('{error}', errorText(e)))
    return false
  }
}

// Follows a title's request on the status API: one call at a time every 3 s, waiting while isPaused() (the app
// or the page hidden), and stopping once the title is ready, which onReady(progress) hears. A failed call keeps
// the last answer. progress() is a signal of the last answer, or null.
export const createRequestTracker = ({ isPaused, onReady }) => {
  const [progress, setProgress] = createSignal(null)
  let target = null
  let timer = null
  let busy = false
  let gen = 0
  // The title that came out ready, which isn't followed again while Seerr catches up (it takes up to a minute).
  let done = null
  // A title followed whatever Seerr says (a version swap: Seerr still calls it available).
  let forced = null

  const schedule = (ms) => {
    clearTimeout(timer)
    timer = setTimeout(tick, ms)
  }
  const tick = async () => {
    timer = null
    if (!target || busy) return
    if (isPaused()) return schedule(POLL_MS)
    const id = gen
    const t = target
    busy = true
    const p = await getProgress(t.type, t.tmdbId)
    if (id !== gen) return
    busy = false
    if (p) setProgress(p)
    if (p && isReady(p)) {
      done = t.key
      forced = null
      target = null
      if (onReady) onReady(p)
      return
    }
    schedule(POLL_MS)
  }
  const stop = () => {
    gen++
    clearTimeout(timer)
    timer = null
    target = null
    busy = false
    done = null
    forced = null
    setProgress(null)
  }

  return {
    progress,
    // Follows the overlay's title when the rules say so, and stops otherwise. The same title keeps its poll, and a
    // title that came out ready stays so.
    sync(overlay) {
      const key = overlay ? `${overlay.mediaType}:${overlay.mediaId}` : ''
      if (key === done || (forced && forced === key)) return
      if (!shouldTrackProgress(overlay)) return stop()
      if (target && target.key === key) return
      stop()
      target = { key, type: overlay.mediaType, tmdbId: overlay.mediaId }
      tick()
    },
    // Follows a title until it's ready, whatever Seerr says of it (after a version swap).
    follow(type, tmdbId) {
      stop()
      const key = `${type}:${tmdbId}`
      forced = key
      target = { key, type, tmdbId }
      tick()
    },
    // Asks now, after a retry, rather than at the next tick.
    pollNow() {
      if (!target || busy) return
      clearTimeout(timer)
      tick()
    },
    stop,
  }
}
