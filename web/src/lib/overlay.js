// Netflix-style title details: a card opens its title over the page it's on (?t= in the address),
// so closing it lands back where you were, scroll and all.
import { createSignal } from 'solid-js'

// "item:<jellyfinId>" for the library, "movie:<tmdbId>" / "tv:<tmdbId>" for the catalog.
export const detailsKey = (c) => (c.jellyfinId ? `item:${c.jellyfinId}` : c.tmdbId ? `${c.mediaType}:${c.tmdbId}` : '')

// The same page with ?t= set (or cleared), keeping its other parameters.
export const withDetails = (loc, key) => {
  const q = new URLSearchParams(loc.search)
  if (key) q.set('t', key)
  else q.delete('t')
  const s = q.toString()
  return `${loc.pathname}${s ? '?' + s : ''}`
}

// How many overlays this tab opened by pushing an address, so closing goes back instead of
// leaving a ?t= entry behind.
const [pushes, setPushes] = createSignal(0)
// `from`: the element the title was opened from (a card, the preview); the details grow out of its place.
let origin = null
export const notePush = (from) => {
  origin = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null
  setPushes(pushes() + 1)
}
export const takeOrigin = () => {
  const o = origin
  origin = null
  return o
}
export const takePush = () => {
  if (pushes() <= 0) return false
  setPushes(pushes() - 1)
  return true
}
