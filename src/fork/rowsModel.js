// Cabralflix: which rows the Seerr Home, the Movies/Series pages, the network pages and the genre pages show, and how
// their items are filtered, ported from seerr_discover_view_model.dart and cabralflix_home_rows.dart of the web fork
// (spec §2, §3, §4, §7.3). Pure: a row is a plan ("spec") that fork/rowsSource.js reads, so the order and the queries
// are checked in node (rowsModel.check.mjs).
//
// A spec is { key, title, kind, filter, ... }. kind:
// - 'resume'    Continue Watching from Jellyfin (category filters it by kind)
// - 'picks'     Recommended for You from the recommender (status API /recs, else recs.json)
// - 'fresh'     New Releases for You: what came out lately that fits the profile (same source)
// - 'top10'     a ranked Top 10 list from the same answer (spec.list names it)
// - 'history'   History from recs.json
// - 'seeds'     up to SEED_COUNT "Because You Watched {title}" rows
// - 'discover'  discover/movies and/or discover/tv: media 'movie' | 'tv' | 'both', with `movie` and `tv` params
// - 'list'      one of Seerr's own lists (fetch: trending, upcomingMovies, upcomingTv)
// - 'requests'  Seerr's recent requests
// - 'seerr'     an upstream Home Seerr row read by id (shortcuts, genre/studio/network tiles, the watchlist)
// - 'sliders'   the admin's discover sliders, each as a row
// - 'genreRows' a row per genre of discover/genreslider/<media> (Movies/Series pages)
// - 'networkGenres' the network page's "{genre} Series" and "{genre} Movies" rows
// filter: 'home' leaves out what's available, blocklisted or adult; 'catalog' only blocklisted and adult; 'none' keeps
// everything.
import { HIDE_RECENTLY_ADDED } from './cabralflix.js'
import { KIDS_GENRE_IDS, KIDS_TV_GENRE, MIN_ROW_ITEMS, genreMedia, movieGenreName, subgenreMedia, subgenresOf } from './genreCatalog.js'

// TMDB serves 500 pages at most.
export const MAX_PAGES = 500
// "Because You Watched" rows, and how many titles recs.json's statuses are read again at once.
export const SEED_COUNT = 3
export const RECS_CONCURRENCY = 4

// ----- items -----

export const mediaTypeOf = (raw) => {
  if (!raw) return ''
  const t = raw.mediaType || raw.media_type
  if (t === 'movie' || t === 'tv') return t
  return raw.title != null || raw.releaseDate != null ? 'movie' : 'tv'
}
export const itemKey = (raw) => `${mediaTypeOf(raw)}:${raw && raw.id}`
const statusOf = (raw) => raw && raw.mediaInfo && raw.mediaInfo.status
export const isAvailable = (raw) => statusOf(raw) === 4 || statusOf(raw) === 5
export const isBlocklisted = (raw) => statusOf(raw) === 6

// A recs.json title with Seerr's current state over the file's (written once a day). `details` is Seerr's answer for
// the title, or null when the call failed, which keeps the file's state. Seerr leaves mediaInfo out for a title it holds
// nothing on, such as one whose request was deleted, so a missing mediaInfo clears the file's.
export const withFreshStatus = (raw, details) => {
  const type = mediaTypeOf(raw)
  return details ? { ...raw, mediaType: type, mediaInfo: details.mediaInfo || null } : { ...raw, mediaType: type }
}

// Adult titles stay off, going by TMDB's flag or these words (as pages/Seerr/seerrModels.js does).
const NSFW_PATTERNS = [
  /\bsex\b/i,
  /sexual/i,
  /\bporn\b/i,
  /erotic/i,
  /\bnude\b/i,
  /nudity/i,
  /\bxxx\b/i,
  /adult film/i,
  /prostitute/i,
  /stripper/i,
  /\bescort\b/i,
  /seduction/i,
  /\baffair\b/i,
  /threesome/i,
  /\borgy\b/i,
  /kinky/i,
  /fetish/i,
  /\bbdsm\b/i,
  /dominatrix/i,
]
export const isNsfw = (raw) =>
  !!(raw && raw.adult) || NSFW_PATTERNS.some((p) => p.test(`${(raw && (raw.title || raw.name)) || ''} ${(raw && raw.overview) || ''}`))

// Whether a raw Seerr result stays in a row under its filter.
export const keeps = (filter, raw) => {
  if (!raw || filter === 'none') return !!raw
  if (isBlocklisted(raw) || isNsfw(raw)) return false
  return filter === 'home' ? !isAvailable(raw) : true
}
// A premiere, making-of or behind-the-scenes special of a film: the same film again in trending rows
// ("Avengers: Doomsday World Premiere" beside the film itself). Out of every row.
const SPECIAL = /\b(world premiere|premiere|pr[eé]-?estreia|making of|behind the scenes|bastidores)\b/i
export const isSpecial = (raw) =>
  !!raw && [raw.title, raw.name, raw.originalTitle, raw.originalName].some((t) => t && SPECIAL.test(t))

export const filterItems = (filter, list) => (list || []).filter((raw) => keeps(filter, raw) && !isSpecial(raw))

// "Because You Watched": TMDB's recommendations that are well liked.
export const wellRated = (raw) => (Number(raw && raw.voteCount) || 0) >= 100 && (Number(raw && raw.voteAverage) || 0) >= 6

// a[0], b[0], a[1], b[1], ...
export const interleave = (a, b) => {
  const out = []
  const x = a || []
  const y = b || []
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (i < x.length) out.push(x[i])
    if (i < y.length) out.push(y[i])
  }
  return out
}

// The items of `list` not yet in `seen` (a plain object of itemKey), which takes them in.
export const dedupe = (seen, list) =>
  (list || []).filter((raw) => {
    const k = itemKey(raw)
    if (seen[k]) return false
    seen[k] = true
    return true
  })

export const totalPagesOf = (...answers) =>
  Math.min(MAX_PAGES, Math.max(1, ...answers.map((r) => (r && Number(r.totalPages)) || 0)))

// The items one page of a discover spec brings, from the film and series answers (null when not asked or failed):
// tagged with their media type, interleaved film then series for 'both', the Kids series left out when the spec says
// so, then filtered.
export const composePage = (spec, movieRes, tvRes) => {
  const tag = (res, type) => ((res && res.results) || []).map((r) => (r && !r.mediaType ? { ...r, mediaType: type } : r))
  const movies = tag(movieRes, 'movie')
  const series = tag(tvRes, 'tv')
  let items = spec.media === 'movie' ? movies : spec.media === 'tv' ? series : interleave(movies, series)
  if (spec.dropKidsTv) items = items.filter((r) => !(mediaTypeOf(r) === 'tv' && (r.genreIds || []).indexOf(KIDS_TV_GENRE) >= 0))
  return filterItems(spec.filter, items)
}

// ----- recs.json -----

// The picks and the history recs.json holds for Home (category null) or the Movies/Series page, or the picks for one
// service's page (provider, a TMDB watch provider id).
export const recsLists = (recs, category, provider) => {
  if (!recs) return { picks: [], history: [] }
  if (provider != null) return { picks: (recs.providers && recs.providers[String(provider)]) || [], history: [] }
  const h = recs.history || {}
  if (category === 'movie') return { picks: recs.movie || [], history: h.movie || [] }
  if (category === 'tv') return { picks: recs.tv || [], history: h.tv || [] }
  return { picks: recs.all && recs.all.length ? recs.all : interleave(recs.tv || [], recs.movie || []), history: h.all || [] }
}

// The seeds behind "Because You Watched": `entries` are { key, tmdbId, kind, title } in watch order (resumable first),
// a series' episodes sharing the series' key. The first `count` distinct keys with a TMDB id.
export const pickSeeds = (entries, count = SEED_COUNT) => {
  const seen = {}
  const out = []
  ;(entries || []).forEach((e) => {
    if (!e || out.length >= count || seen[e.key]) return
    seen[e.key] = true
    if (e.tmdbId) out.push(e)
  })
  return out
}

// ----- plans -----

const discover = (key, title, media, movie, tv, extra) => ({ key, title, kind: 'discover', filter: 'catalog', media, movie, tv, ...extra })

// Home (spec §2.2): Continue Watching, the recs, the configured Seerr rows before Trending, Because You Watched, Trending
// and the rest with the admin's sliders, then Top Rated. Labels in English, as the web shows them.
export const homePlan = () => {
  const plan = [
    { key: 'cf-resume', title: 'Continue Watching', kind: 'resume', filter: 'none' },
    // No Recent Requests row: the requests have their own page (and the Requests pill).
    { key: 'cf-top10', kind: 'top10', list: 'today', filter: 'catalog' },
    // The recommender leaves out what was watched; what's in the library unwatched stays (it plays right away).
    { key: 'cf-picks', title: 'Recommended for You', kind: 'picks', filter: 'catalog' },
    { key: 'cf-history', title: 'History', kind: 'history', filter: 'none' },
    { key: 'cf-shortcuts', title: 'Browse', kind: 'seerr', id: 'shortcuts', tiles: true, filter: 'none' },
    { key: 'cf-watchlist', title: 'Your Watchlist', kind: 'seerr', id: 'yourWatchlist', filter: 'home' },
  ]
  if (!HIDE_RECENTLY_ADDED) plan.push({ key: 'cf-recently-added', title: 'Recently Added', kind: 'seerr', id: 'recentlyAdded', filter: 'home' })
  plan.push(
    { key: 'cf-fresh', title: 'New Releases for You', kind: 'fresh', filter: 'catalog' },
    { key: 'cf-seeds', kind: 'seeds', filter: 'home' },
    { key: 'cf-trending', title: 'Trending', kind: 'list', fetch: 'trending', filter: 'home' },
    discover('cf-popular-movies', 'Popular Movies', 'movie', {}, null, { filter: 'home' }),
    { key: 'cf-movie-genres', title: 'Movie Genres', kind: 'seerr', id: 'genreMovies', tiles: true, filter: 'none' },
    { key: 'cf-upcoming-movies', title: 'Upcoming Movies', kind: 'list', fetch: 'upcomingMovies', filter: 'home' },
    { key: 'cf-studios', title: 'Studios', kind: 'seerr', id: 'studios', tiles: true, filter: 'none' },
    discover('cf-popular-tv', 'Popular Series', 'tv', null, {}, { filter: 'home' }),
    { key: 'cf-series-genres', title: 'Series Genres', kind: 'seerr', id: 'genreTv', tiles: true, filter: 'none' },
    { key: 'cf-upcoming-tv', title: 'Upcoming Series', kind: 'list', fetch: 'upcomingTv', filter: 'home' },
    { key: 'cf-networks', title: 'Networks', kind: 'seerr', id: 'networks', tiles: true, filter: 'none' },
    { key: 'cf-sliders', kind: 'sliders', filter: 'home' },
    discover('cf-top-movies', 'Top Rated Movies', 'movie', { sortBy: 'vote_average.desc', voteCountGte: 3000 }, null, { filter: 'home' }),
    discover('cf-top-tv', 'Top Rated TV', 'tv', null, { sortBy: 'vote_average.desc', voteCountGte: 1000 }, { filter: 'home' }),
  )
  return plan
}

// The Movies (mt 'movie') or Series ('tv') page (spec §3). `today` is yyyy-mm-dd.
export const categoryPlan = (mt, today) => {
  const tv = mt === 'tv'
  const q = (params) => (tv ? [null, params] : [params, null])
  const d = (key, title, params) => discover(key, title, mt, ...q(params))
  return [
    { key: `cf-${mt}-resume`, title: 'Continue Watching', kind: 'resume', category: mt, filter: 'none' },
    { key: `cf-${mt}-picks`, title: 'Recommended for You', kind: 'picks', category: mt, filter: 'catalog' },
    { key: `cf-${mt}-fresh`, title: 'New Releases for You', kind: 'fresh', category: mt, filter: 'catalog' },
    d(`cf-${mt}-popular`, tv ? 'Popular Series' : 'Popular Movies', {}),
    { key: `cf-${mt}-seeds`, kind: 'seeds', category: mt, filter: 'home' },
    { key: `cf-${mt}-history`, title: 'History', kind: 'history', category: mt, filter: 'none' },
    d(
      `cf-${mt}-new`,
      'New Releases',
      tv
        ? { firstAirDateLte: today, voteCountGte: 50, sortBy: 'first_air_date.desc' }
        : { primaryReleaseDateLte: today, voteCountGte: 100, sortBy: 'primary_release_date.desc' },
    ),
    d(`cf-${mt}-top`, tv ? 'Top Rated TV' : 'Top Rated Movies', { sortBy: 'vote_average.desc', voteCountGte: tv ? 1000 : 3000 }),
    { key: `cf-${mt}-genres`, kind: 'genreRows', media: mt, filter: 'catalog' },
  ]
}
// The hero of the Movies/Series and network pages comes from their Popular row.
export const categoryHeroKey = (mt) => `cf-${mt}-popular`

// The genre rows of the Movies/Series page, one per genre Seerr's genre slider lists, in its order.
export const genreRowsFor = (mt, genres) =>
  (genres || [])
    .filter((g) => g && g.id != null)
    .map((g) => discover(`cf-${mt}-genre-${g.id}`, String(g.name || ''), mt, mt === 'movie' ? { genre: g.id } : null, mt === 'tv' ? { genre: g.id } : null))

// A network's page (spec §4). `provider` is the watch provider id or null, `region` its region.
export const networkPlan = ({ id, name, provider, region, today }) => {
  const p = provider ? { watchProviders: provider, watchRegion: region } : null
  const k = (s) => `cf-net-${id}-${s}`
  const rows = []
  // With a watch provider: the recommender's Top 10 of today on that service (series, films) and Recommended for You
  // within its catalog, both by the provider id (lists it has none for come back empty and are left out). Without
  // one, the old lists: Netflix's official weekly Top 10, the trending on Prime Video. The id comes as a number on
  // the web and as the route's text on the TV.
  if (provider) {
    rows.push(
      { key: k('top10-tv'), kind: 'top10', list: `prov_${provider}_tv`, name, filter: 'catalog' },
      { key: k('top10-movie'), kind: 'top10', list: `prov_${provider}_movie`, name, filter: 'catalog' },
      { key: k('picks'), title: `Recommended for You on ${name}`, kind: 'picks', provider, filter: 'catalog' },
    )
  } else if (Number(id) === 213) {
    rows.push({ key: k('top10-tv'), kind: 'top10', list: 'netflix_tv', filter: 'catalog' }, { key: k('top10-movie'), kind: 'top10', list: 'netflix_movie', filter: 'catalog' })
  } else if (Number(id) === 1024) {
    rows.push({ key: k('top10'), kind: 'top10', list: 'prime', filter: 'catalog' })
  }
  rows.push(discover(k('popular'), `Popular on ${name}`, 'tv', null, p ? { ...p } : { network: id }))
  if (p) rows.push(discover(k('originals'), `${name} Originals`, 'tv', null, { network: id, sortBy: 'popularity.desc' }))
  rows.push(
    discover(k('new'), 'New Releases', 'tv', null, { network: id, sortBy: 'first_air_date.desc', firstAirDateLte: today, voteCountGte: 5 }),
  )
  if (p) rows.push(discover(k('movies'), `Movies on ${name}`, 'movie', { ...p, voteCountGte: 50 }, null))
  rows.push(
    discover(
      k('top-tv'),
      'Top Rated TV',
      'tv',
      null,
      p ? { ...p, sortBy: 'vote_average.desc', voteCountGte: 300 } : { network: id, sortBy: 'vote_average.desc', voteCountGte: 100 },
    ),
  )
  if (p) rows.push(discover(k('top-movies'), 'Top Rated Movies', 'movie', { ...p, sortBy: 'vote_average.desc', voteCountGte: 500 }, null))
  rows.push({ key: k('genres'), kind: 'networkGenres', id, name, provider, region, filter: 'catalog' })
  return rows
}
export const networkHeroKey = (id) => `cf-net-${id}-popular`

// The "{genre} Series" and "{genre} Movies" rows, series then film in turn. Films only with a provider.
export const networkGenreRows = ({ id, provider, region }, tvGenres, movieGenres) => {
  const p = provider ? { watchProviders: provider, watchRegion: region } : null
  const series = (tvGenres || [])
    .filter((g) => g && g.id != null)
    .map((g) => discover(`cf-net-${id}-tvg-${g.id}`, `${g.name} Series`, 'tv', null, p ? { genre: g.id, ...p } : { genre: g.id, network: id }))
  const films = p
    ? (movieGenres || [])
        .filter((g) => g && g.id != null)
        .map((g) => discover(`cf-net-${id}-mvg-${g.id}`, `${g.name} Movies`, 'movie', { genre: g.id, ...p, voteCountGte: 20 }, null))
    : []
  return interleave(series, films)
}

// A genre's page (spec §7.3), Portuguese titles as the web shows them. Rows with fewer than MIN_ROW_ITEMS on their first
// page are left out, and outside the kids' genres Kids series are too.
export const genrePlan = (g, today) => {
  const hasMovie = g.movieId != null
  const hasTv = g.tvId != null
  const kids = KIDS_GENRE_IDS.indexOf(g.movieId) >= 0 || KIDS_GENRE_IDS.indexOf(g.tvId) >= 0
  const extra = { minItems: MIN_ROW_ITEMS, dropKidsTv: !kids }
  const k = (s) => `cf-genre-${g.key}-${s}`
  // The query of one media for this genre: `votes` [film, series], newest sorts by release, keyword adds a subgenre.
  const row = (key, title, media, { sortBy, votes, newest = false, keyword, movieGenre } = {}) => {
    const movie =
      media !== 'tv' && hasMovie
        ? {
            sortBy: newest ? 'primary_release_date.desc' : sortBy,
            genre: movieGenre || g.movieId,
            keywords: keyword,
            voteCountGte: votes[0],
            primaryReleaseDateLte: newest ? today : undefined,
          }
        : null
    const tv =
      media !== 'movie' && hasTv
        ? {
            sortBy: newest ? 'first_air_date.desc' : sortBy,
            genre: g.tvId,
            keywords: keyword,
            voteCountGte: votes[1],
            firstAirDateLte: newest ? today : undefined,
          }
        : null
    const m = movie && tv ? 'both' : movie ? 'movie' : 'tv'
    return discover(key, title, m, movie, tv, extra)
  }
  const both = genreMedia(g)
  const rows = [row(k('trending'), `Em alta em ${g.name}`, both, { sortBy: 'popularity.desc', votes: [50, 20] })]
  if (hasMovie) rows.push(row(k('movies'), `Filmes de ${g.name}`, 'movie', { votes: [200, 0] }))
  if (hasTv) rows.push(row(k('series'), `Séries de ${g.name}`, 'tv', { votes: [0, 50] }))
  rows.push(row(k('new'), 'Lançamentos', both, { newest: true, votes: [20, 5] }))
  subgenresOf(g).forEach((s) => {
    const media = subgenreMedia(g, s)
    if (media) rows.push(row(k(`sub-${s.key}`), s.title, media, { keyword: s.keyword, votes: [20, 5] }))
  })
  if (hasMovie) rows.push(row(k('acclaimed'), 'Aclamados pela crítica', 'movie', { sortBy: 'vote_average.desc', votes: [1500, 0] }))
  if (hasTv) rows.push(row(k('acclaimed-tv'), 'Séries aclamadas', 'tv', { sortBy: 'vote_average.desc', votes: [0, 500] }))
  if (hasMovie) {
    ;(g.mixes || []).forEach((mix) => {
      rows.push(row(k(`mix-${mix}`), `${g.name} + ${movieGenreName(mix)}`, 'movie', { movieGenre: `${g.movieId},${mix}`, votes: [100, 0] }))
    })
  }
  return rows
}

// Where a genre page's All opens: the Seerr browse grid on the film genre, or the series one when there's none.
export const genreAllRoute = (g) => {
  const tv = g.movieId == null
  return [`/seerr/browse/genre/${tv ? 'tv' : 'movie'}/${tv ? g.tvId : g.movieId}`, { name: g.name }]
}

// Discover params with nothing unset, for seerrApi.discoverFiltered.
export const discoverParams = (params, page) => {
  const out = { page }
  Object.keys(params || {}).forEach((k) => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') out[k] = params[k]
  })
  return out
}

// The first item with a backdrop (a card item's _externalBackdropUrl) in the row under `key`, or in the first row with
// one when `key` is null.
export const heroItem = (rows, key) => {
  const list = (rows || []).filter((r) => r && !r.isPlaceholder && (key ? r.key === key : !r.isTileRow))
  for (let i = 0; i < list.length; i++) {
    const it = (list[i].items || []).find((x) => x && x._externalBackdropUrl)
    if (it) return it
    if (!key) return null
  }
  return null
}

// The tiles the genre catalog shows (spec §7.1): each genre's backdrop is the first of its film and series genres'
// slider backdrops not yet taken by an earlier card. `movieSlider`/`tvSlider` are discover/genreslider answers.
export const genreBackdrops = (genres, movieSlider, tvSlider) => {
  const byId = (list) => {
    const out = {}
    ;(list || []).forEach((x) => {
      if (x && x.id != null) out[x.id] = x.backdrops || []
    })
    return out
  }
  const movies = byId(movieSlider)
  const series = byId(tvSlider)
  const used = {}
  return genres.map((g) => {
    const pool = (movies[g.movieId] || []).concat(series[g.tvId] || [])
    const path = pool.find((p) => p && !used[p]) || null
    if (path) used[path] = true
    return path
  })
}
