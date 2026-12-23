// What the pages show, built from the shared logic's answers: Seerr titles, Jellyfin items and the
// rows the TV app's plans load (fork/rowsSource.js).
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import * as seerrApi from '@shared/services/seerrApi.js'
import { normalizeMediaItem } from '@shared/utils/seerrHomeRows.js'
import { posterOverlay } from '@shared/fork/posterOverlay.js'
import { seerrGenreBackdrop } from '@shared/utils/seerrGenreArt.js'
import { bandText, genrePt, shortcutPt } from './i18n.js'

export const TICKS = 10000000

const server = () => String(jellyfinApi.getServerUrl() || '').replace(/\/+$/, '')

// A Jellyfin image, sized for where it shows.
export const jfImage = (id, type, { width = 640, tag, index } = {}) => {
  if (!id) return ''
  const q = [`maxWidth=${width}`, 'quality=85']
  if (tag) q.push(`tag=${encodeURIComponent(tag)}`)
  return `${server()}/Items/${id}/Images/${type}${index != null ? '/' + index : ''}?${q.join('&')}`
}

export const tmdbImage = (path, size = 'w780') => (path ? seerrApi.getImageUrl(path, size) || '' : '')

// A Jellyfin item's wide art: its own backdrop, else its series', else a thumb or the primary.
export const jfWide = (it, width = 780) => {
  if (!it) return ''
  if (it.BackdropImageTags && it.BackdropImageTags.length) return jfImage(it.Id, 'Backdrop', { width, tag: it.BackdropImageTags[0] })
  if (it.ParentBackdropItemId && it.ParentBackdropImageTags && it.ParentBackdropImageTags.length)
    return jfImage(it.ParentBackdropItemId, 'Backdrop', { width, tag: it.ParentBackdropImageTags[0] })
  if (it.ImageTags && it.ImageTags.Thumb) return jfImage(it.Id, 'Thumb', { width, tag: it.ImageTags.Thumb })
  if (it.ParentThumbItemId && it.ParentThumbImageTag) return jfImage(it.ParentThumbItemId, 'Thumb', { width, tag: it.ParentThumbImageTag })
  if (it.ImageTags && it.ImageTags.Primary) return jfImage(it.Id, 'Primary', { width, tag: it.ImageTags.Primary })
  return ''
}
export const jfLogo = (it, width = 600) => {
  if (!it) return ''
  if (it.ImageTags && it.ImageTags.Logo) return jfImage(it.Id, 'Logo', { width, tag: it.ImageTags.Logo })
  if (it.ParentLogoItemId && it.ParentLogoImageTag) return jfImage(it.ParentLogoItemId, 'Logo', { width, tag: it.ParentLogoImageTag })
  return ''
}

export const mediaTypeOf = (raw) => {
  const t = raw && (raw.mediaType || raw.media_type)
  if (t === 'movie' || t === 'tv') return t
  return raw && (raw.title != null || raw.releaseDate != null) ? 'movie' : 'tv'
}
const yearOf = (d) => (d ? String(d).slice(0, 4) : '')
export const libraryIdOf = (mediaInfo) => (mediaInfo && (mediaInfo.jellyfinMediaId || mediaInfo.jellyfinMediaId4k)) || ''

// Where a title opens: its Jellyfin page when the library has it, else its catalog page.
export const hrefOf = (card) => {
  if (!card) return '/'
  if (card.jellyfinId) return `/item/${card.jellyfinId}`
  if (card.tmdbId) return `/title/${card.mediaType}/${card.tmdbId}`
  return '/'
}

// A Seerr title's card.
export const seerrCard = (raw) => {
  const type = mediaTypeOf(raw)
  const normalized = normalizeMediaItem({ ...raw, mediaType: type })
  const band = posterOverlay(normalized)
  return {
    key: `${type}-${raw.id}`,
    title: raw.title || raw.name || '',
    sub: [yearOf(raw.releaseDate || raw.firstAirDate || raw.release_date || raw.first_air_date), type === 'tv' ? 'Série' : 'Filme'].filter(Boolean).join(' · '),
    year: yearOf(raw.releaseDate || raw.firstAirDate || raw.release_date || raw.first_air_date),
    image: tmdbImage(raw.backdropPath || raw.backdrop_path, 'w780') || tmdbImage(raw.posterPath || raw.poster_path, 'w500'),
    poster: tmdbImage(raw.posterPath || raw.poster_path, 'w342'),
    mediaType: type,
    tmdbId: raw.id,
    jellyfinId: libraryIdOf(raw.mediaInfo),
    status: raw.mediaInfo && raw.mediaInfo.status,
    band: band && { label: bandText(band.text), color: band.fill, ink: band.ink, progress: band.progress },
    overview: raw.overview || '',
    raw,
  }
}

// A Jellyfin item's card. Continue Watching shows the series over the episode, with its progress.
export const libraryCard = (it) => {
  const episode = it.Type === 'Episode'
  const ud = it.UserData || {}
  return {
    key: `jf-${it.Id}`,
    title: (episode && it.SeriesName) || it.Name || '',
    sub:
      episode && it.ParentIndexNumber != null
        ? `T${it.ParentIndexNumber}:E${it.IndexNumber} ${it.Name || ''}`
        : [it.ProductionYear, it.Type === 'Series' ? 'Série' : 'Filme'].filter(Boolean).join(' · '),
    year: it.ProductionYear ? String(it.ProductionYear) : '',
    image: jfWide(it),
    mediaType: it.Type === 'Movie' ? 'movie' : 'tv',
    jellyfinId: episode ? it.SeriesId || it.Id : it.Id,
    playId: it.Id,
    progress: ud.PlayedPercentage ? ud.PlayedPercentage / 100 : 0,
    overview: it.Overview || '',
    raw: it,
  }
}

// A genre, studio or shortcut tile of a tile row.
export const tileCard = (row, it) => {
  if (row.tileType === 'genre') {
    const art = seerrGenreBackdrop(it.id, it.backdrops)
    return { key: `g${it.id}`, kind: 'genre', name: genrePt(it.name), image: art ? tmdbImage(art.path, art.size) : '', genreId: it.id, raw: it }
  }
  if (row.tileType === 'shortcut') return { key: it.key, kind: 'shortcut', name: shortcutPt(it.name), image: it.backdrop ? tmdbImage(it.backdrop) : '', raw: it }
  return { key: `l${it.id}`, kind: 'logo', name: it.name, logo: it.logo ? tmdbImage('/' + it.logo, 'w780_filter(duotone,ffffff,bababa)') : '', entryId: it.id, raw: it }
}

// TMDB genres that fill catalog rows with things nobody here watches: talk shows, news and soaps.
export const NOISE_GENRES = [10767, 10763, 10766]
const genreIds = (raw) => (raw && (raw.genreIds || raw.genre_ids)) || []
export const isNoise = (raw) => genreIds(raw).some((g) => NOISE_GENRES.indexOf(g) >= 0)
// A whole row about one of those genres ("Séries de Talk") is dropped.
export const isNoiseRow = (row) => new RegExp(`-(tvg|mvg|genre|g)-(${NOISE_GENRES.join('|')})($|-)`).test(String(row.key || '')) || /\b(News|Talk|Soap) (Series|Movies)$/.test(String(row.title || ''))
// Reality shows can stay in rows but don't headline a page.
export const heroWorthy = (raw) => !isNoise(raw) && genreIds(raw).indexOf(10764) < 0

export const cardsOf = (row) => {
  if (row.type === 'tile')
    return row.items
      .filter((it) => !(row.tileType === 'shortcut' && it.key === 'issues') && !(row.tileType === 'genre' && NOISE_GENRES.indexOf(Number(it.id)) >= 0))
      .map((it) => tileCard(row, it))
  if (row.type === 'library') return row.items.map(libraryCard)
  return row.items.filter((it) => !isNoise(it)).map(seerrCard)
}

export const runtimeText = (ticksOrMinutes, minutes = false) => {
  const m = Math.round(minutes ? ticksOrMinutes : ticksOrMinutes / TICKS / 60)
  if (!m) return ''
  const h = Math.floor(m / 60)
  return h ? `${h}h ${m % 60}min` : `${m}min`
}

export const clock = (sec) => {
  if (!isFinite(sec) || sec < 0) sec = 0
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.floor(sec % 60)
  const two = (n) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}
