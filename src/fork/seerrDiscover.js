// Cabralflix: helpers for the fork's Seerr pages, ported from seerr_discover_view_model.dart and
// seerr_media_detail_view_model.dart of the web fork. The calls take the Seerr API as an argument (pass
// `import * as seerrApi from '../services/seerrApi.js'`), so this file imports nothing and checks run in node.
import { WATCH_REGION } from './cabralflix.js'

// A provider or network name reduced for comparing: lower case, "+" as "plus", only [a-z0-9] kept.
export const providerKey = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/\+/g, 'plus')
    .replace(/[^a-z0-9]/g, '')

// The watch provider id standing for a network, or null. TMDB names networks and streaming services apart ("Prime
// Video" against "Amazon Prime Video", "HBO" against "HBO Max"), so an exact name wins and otherwise one name holding
// the other does (both at least 3 long). Add-on channels and ad tiers are left out, being the same catalog under
// another id.
export const matchProvider = (networkName, providers) => {
  const want = providerKey(networkName)
  if (want.length < 3 || !Array.isArray(providers)) return null
  const list = providers.filter((p) => p && p.id != null && !/channel|withads/.test(providerKey(p.name)))
  const exact = list.find((p) => providerKey(p.name) === want)
  if (exact) return exact.id
  const near = list.find((p) => {
    const name = providerKey(p.name)
    return name.length >= 3 && (name.indexOf(want) >= 0 || want.indexOf(name) >= 0)
  })
  return near ? near.id : null
}

let regionCache = null

// The region for watch providers: the Seerr user's streamingRegion, else Seerr's public one, else WATCH_REGION.
// Kept for the session once found; resetWatchRegion() forgets it (a server or user switch).
export const resolveWatchRegion = async (api) => {
  if (regionCache) return regionCache
  const pick = (v) => (typeof v === 'string' && v ? v : null)
  let region = null
  try {
    const me = await api.getUser()
    region = pick(me && me.streamingRegion)
  } catch (e) {
    region = null
  }
  if (!region) {
    try {
      const pub = await api.getPublicSettings()
      region = pick(pub && pub.streamingRegion)
    } catch (e) {
      region = null
    }
  }
  regionCache = region || WATCH_REGION
  return regionCache
}
export const resetWatchRegion = () => {
  regionCache = null
}

// The tv watch provider id for a network name in a region, or null (a broadcast channel, or the call failed).
export const findNetworkProvider = async (api, networkName, region) => {
  try {
    return matchProvider(networkName, await api.getWatchProviders('tv', region))
  } catch (e) {
    return null
  }
}

// Seerr's codes, as in utils/seerrStatus.js.
const AVAILABLE = [4, 5]
const CLOSED_REQUEST = [3, 4, 5] // declined, failed, completed

// Seasons a request may not ask for on this quality track: already in the library (fully or partly) or covered by an
// open request. A completed request isn't one, since the season may have been removed since. Sorted numbers.
export const unavailableOrRequestedSeasons = (tv, is4k = false) => {
  const media = (tv && tv.mediaInfo) || {}
  const taken = []
  const add = (n) => {
    if (typeof n === 'number' && taken.indexOf(n) < 0) taken.push(n)
  }
  ;(media.seasons || []).forEach((s) => {
    if (AVAILABLE.indexOf(is4k ? s.status4k : s.status) >= 0) add(s.seasonNumber)
  })
  ;(media.requests || []).forEach((r) => {
    if (!r || !!r.is4k !== !!is4k || CLOSED_REQUEST.indexOf(r.status) >= 0) return
    ;(r.seasons || []).forEach((s) => add(s.seasonNumber))
  })
  return taken.sort((a, b) => a - b)
}

// The season a series request asks for, since the fork never sends "all": the lowest season above 0 (from tv.seasons,
// or 1..numberOfSeasons when that's empty) not in `taken` (an array or Set of numbers). Null when there's none.
export const nextSeasonToRequest = (tv, taken) => {
  const has = (n) => (taken ? (typeof taken.has === 'function' ? taken.has(n) : taken.indexOf(n) >= 0) : false)
  const reported = ((tv && tv.seasons) || [])
    .map((s) => s && s.seasonNumber)
    .filter((n) => typeof n === 'number' && n > 0)
    .sort((a, b) => a - b)
  let numbers = reported
  if (!numbers.length) {
    numbers = []
    for (let i = 1; i <= ((tv && tv.numberOfSeasons) || 0); i++) numbers.push(i)
  }
  for (let i = 0; i < numbers.length; i++) if (!has(numbers[i])) return numbers[i]
  return null
}
