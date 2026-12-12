// "Minha lista": Jellyfin's favorites for titles in the library, Seerr's watchlist for titles still in
// the catalog. Cards, the preview, the title page and the My List page share this state, so a toggle
// in one shows in the others.
import { createSignal } from 'solid-js'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import * as seerrApi from '@shared/services/seerrApi.js'
import { libraryCard, seerrCard } from './model.js'
import { toast } from '../components/Toast.jsx'

const [overrides, setOverrides] = createSignal({})
const keyOf = (c) => (c.jellyfinId ? `jf:${c.jellyfinId}` : `${c.mediaType}:${c.tmdbId}`)

// Whether a card is on the list: what this session set, else what the server said.
export const onMyList = (c) => {
  if (!c) return false
  const o = overrides()[keyOf(c)]
  if (o !== undefined) return o
  if (c.raw && c.raw.UserData && c.jellyfinId) return !!c.raw.UserData.IsFavorite
  return !!(c.raw && c.raw.onUserWatchlist)
}

export const toggleMyList = async (c) => {
  const on = !onMyList(c)
  setOverrides({ ...overrides(), [keyOf(c)]: on })
  try {
    if (c.jellyfinId) await jellyfinApi.api.setFavorite(c.jellyfinId, on)
    else if (on) await seerrApi.addToWatchlist(c.tmdbId, c.mediaType)
    else await seerrApi.removeFromWatchlist(c.tmdbId, c.mediaType)
    toast(on ? 'Adicionado à Minha lista' : 'Removido da Minha lista')
  } catch (e) {
    setOverrides({ ...overrides(), [keyOf(c)]: !on })
    toast('Não deu para mudar a Minha lista')
  }
}

// The whole list, library favorites first, then what's waiting in the catalog.
export const loadMyList = async () => {
  const [fav, watch] = await Promise.all([
    jellyfinApi.api
      .getItems({ IsFavorite: true, Recursive: true, IncludeItemTypes: 'Movie,Series', SortBy: 'DateCreated', SortOrder: 'Descending', Fields: 'Overview,ProductionYear' })
      .catch(() => null),
    seerrApi.getWatchlist(1).catch(() => null),
  ])
  const lib = ((fav && fav.Items) || []).map(libraryCard)
  const have = new Set(lib.map((c) => String(c.raw.ProviderIds && c.raw.ProviderIds.Tmdb)))
  const cat = ((watch && watch.results) || [])
    .filter((x) => !have.has(String(x.id)))
    .map((x) => {
      const c = seerrCard({ ...x, onUserWatchlist: true })
      return c
    })
  return lib.concat(cat).filter((c) => onMyList(c))
}
