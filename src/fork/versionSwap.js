// Cabralflix: "Change version" on a library movie (status_api.py releases/swap). The dialog (VersionSwapDialog.jsx)
// lists what the server's profile accepts, "Automatic" first; its host (VersionSwapHost.jsx) is opened from Details
// through openVersionSwap(). No drawing here, so checks run in node.
import { formatBytes } from './requestProgress.js'

export const resolutionLabel = (res) => {
  const r = Number(res) || 0
  if (r >= 2160) return '4K'
  if (r > 0) return `${r}p`
  return ''
}

const perHour = (gb) => (typeof gb === 'number' && gb > 0 ? `${gb.toFixed(1)} GB/h` : '')
const join = (parts) => parts.filter(Boolean).join(' · ')

// "4K · Bluray-2160p · 13.5 GB · 6.2 GB/h"
const headline = (r) => join([resolutionLabel(r.resolution), r.quality, r.size ? formatBytes(r.size) : '', perHour(r.gbPerHour)])

// What's there now, for the line under the title.
export const currentLine = (current) => (current ? join([headline(current), current.group]) : '')

// The dialog's rows: Automatic first, then each release as { id, title, detail, release }.
export const versionRows = (answer) => {
  const releases = (answer && answer.releases) || []
  const rows = [
    {
      id: 'auto',
      title: 'Automatic',
      detail: 'Block this version and let the server pick the next best one',
      release: null,
    },
  ]
  releases.forEach((r, i) => {
    const seeders = typeof r.seeders === 'number' ? `${r.seeders} seeder${r.seeders === 1 ? '' : 's'}` : ''
    rows.push({ id: `r${i}`, title: headline(r), detail: join([r.group, seeders, r.title]), release: r })
  })
  return rows
}

// Whether Details offers the button: a library movie with a TMDB id, for a user who may delete it (the server checks
// too).
export const offersChangeVersion = (item, seerrOnly) =>
  !!item && !seerrOnly && item.Type === 'Movie' && !!item.CanDelete && !!(item.ProviderIds && item.ProviderIds.Tmdb)

// The host registers how it opens: opener({ type, tmdbId, title }, { onSwapped }) answers whether it opened.
let opener = null
export const setVersionSwapOpener = (fn) => {
  opener = fn
}
export const openVersionSwap = (target, options = {}) => !!(opener && target && opener(target, options))
