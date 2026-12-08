// Cabralflix: the "Why? / Retry" help of a request stuck searching (spec §5.5, request_help_button.dart of the web fork).
// A SEARCHING… poster asks the status API how old the request is, and once it has searched for HELP_AFTER_S (or never
// reached Radarr/Sonarr) the poster offers the help: on a TV, a hint on the band and a long press (or the menu key) on
// the card opening the "What is happening" dialog (RequestHelpDialog.jsx, drawn by RequestHelpHost.jsx).
import { createSignal } from 'solid-js'
import { getRequestLog } from './cabralflixApi.js'
import { helpDelayMs, helpTarget, posterOverlay } from './posterOverlay.js'

export { HELP_AFTER_S, helpDelayMs } from './posterOverlay.js'
const RETRY_MS = 60 * 1000

const entries = {}

// Whether the help is due for a title ({ type, tmdbId }), as a signal. The first poster asking reads the API, and the
// answer is shared by every poster of the title. Not due yet: it turns due when the time comes. A failed read tries
// again in a minute.
export const helpDue = (target) => {
  if (!target) return () => false
  const key = `${target.type}:${target.tmdbId}`
  let e = entries[key]
  if (e) return e.due
  const [due, setDue] = createSignal(false)
  e = entries[key] = { due }
  const ask = () =>
    getRequestLog(target.type, target.tmdbId).then((log) => {
      if (!log) return setTimeout(ask, RETRY_MS)
      const wait = helpDelayMs(log.ageSeconds)
      if (!wait) setDue(true)
      else setTimeout(() => setDue(true), wait)
    })
  ask()
  return due
}

// The dialog's host registers how it opens: opener({ type, tmdbId, title }, { held }) answers whether it opened.
let opener = null
export const setHelpOpener = (fn) => {
  opener = fn
}

// Opens "What is happening" for a title. `held` says a held OK opened it, so its repeats are dropped.
export const openRequestHelp = (target, { held = false } = {}) => !!(opener && target && opener(target, { held }))

// The long press (or menu key) on a SEARCHING… card opens the help instead of the card menu. False for any other card,
// so the menu goes on as before.
export const openHelpForItem = (item, options = {}) => {
  const band = posterOverlay(item)
  if (!band || !band.searching) return false
  return openRequestHelp(helpTarget(item), { held: options.held !== false })
}
