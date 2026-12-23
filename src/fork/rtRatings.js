// Cabralflix: a title's Rotten Tomatoes scores, read through Seerr once per title and kept for the session.
// rtRatings('movie' | 'tv', tmdbId) answers { critics, criticsRating, audience, audienceRating, url } with the scores
// as numbers 0-100 (null when RT has none), or null when Seerr doesn't know the title on RT.
import * as seerrApi from '../services/seerrApi.js'

const cache = new Map()

const score = (v) => (typeof v === 'number' && v >= 0 ? Math.round(v) : null)

export const toRt = (r) => {
  if (!r || typeof r !== 'object') return null
  const critics = score(r.criticsScore)
  const audience = score(r.audienceScore)
  if (critics == null && audience == null) return null
  return { critics, criticsRating: r.criticsRating || '', audience, audienceRating: r.audienceRating || '', url: r.url || '' }
}

export const rtRatings = (type, tmdbId) => {
  const id = Number(tmdbId)
  if (!id || (type !== 'movie' && type !== 'tv')) return Promise.resolve(null)
  const key = `${type}:${id}`
  if (!cache.has(key)) {
    const read = type === 'tv' ? seerrApi.getTvRatings(id) : seerrApi.getMovieRatings(id)
    cache.set(
      key,
      Promise.resolve(read)
        .then(toRt)
        .catch(() => {
          cache.delete(key) // a failed read is tried again next time
          return null
        }),
    )
  }
  return cache.get(key)
}

// The type and TMDB id of a title as the TV app holds it: a Seerr card's normalized item or a Jellyfin item.
export const rtTarget = (it) => {
  if (!it) return null
  const raw = it._seerrRaw
  if (raw && raw.mediaId) return { type: raw.mediaType === 'tv' ? 'tv' : 'movie', tmdb: raw.mediaId }
  if (it._seerrMediaId != null) return { type: it._seerrMediaType === 'tv' ? 'tv' : 'movie', tmdb: it._seerrMediaId }
  const tmdb = it.ProviderIds && Number(it.ProviderIds.Tmdb || it.ProviderIds.tmdb)
  if (!tmdb) return null
  return { type: it.Type === 'Movie' ? 'movie' : it.Type === 'Series' ? 'tv' : null, tmdb }
}

// Fills a title's CriticRating from Rotten Tomatoes when the server has none: answers the score or null.
export const rtCritics = (it) => {
  const t = rtTarget(it)
  if (!t || !t.type || (it && it.CriticRating != null)) return Promise.resolve(null)
  return rtRatings(t.type, t.tmdb).then((r) => (r && r.critics != null ? r.critics : null))
}

// Whether a critics score is fresh (60% or more), as RT draws its tomato.
export const isFresh = (critics) => critics != null && critics >= 60
