// Cabralflix: reads the rows a plan of fork/rowsModel.js asks for (Home, Movies/Series, a network, a genre), ported
// from seerr_discover_view_model.dart and cabralflix_home_rows.dart of the web fork. loadSpec(spec, ctx) answers the
// rows one spec turns into, in order: most specs are one row, and seeds, sliders, genreRows and networkGenres are
// several. A row is
//   { key, title, type, tileType?, items, page, totalPages, more? }
// type 'media' holds Seerr results, 'library' Jellyfin items (Continue Watching) and 'tile' the tiles of a Seerr tile
// row (tileType 'shortcut' | 'genre' | 'studio' | 'network'). more(page) reads one more page of a paged row and
// answers { items, totalPages }. A row with nothing in it is left out.
import $L from '../services/i18n.js'
import * as seerrApi from '../services/seerrApi.js'
import { api as jellyfin } from '../services/jellyfinApi.js'
import hydrateRequestMediaItems, { hydrateRecentlyAddedItems, hydrateWatchlistItems } from '../utils/seerrHydration.js'
import { MOVIE_STUDIOS, STREAMING_NETWORKS, pickShortcutBackdrops, seerrShortcuts } from '../utils/seerrHomeRows.js'
import { isSupportedSlider, loadDiscoverSliders, loadSliderPage } from '../utils/seerrSliders.js'
import { shuffled } from '../utils/shuffled.js'
import { getRecs } from './cabralflixApi.js'
import { GENRES } from './genreCatalog.js'
import { isoDay } from './posterOverlay.js'
import { matchProvider, resolveWatchRegion } from './seerrDiscover.js'
import {
  RECS_CONCURRENCY,
  SEED_COUNT,
  composePage,
  dedupe,
  genreBackdrops,
  discoverParams,
  filterItems,
  genreRowsFor,
  mediaTypeOf,
  networkGenreRows,
  pickSeeds,
  recsLists,
  totalPagesOf,
  wellRated,
  withFreshStatus,
} from './rowsModel.js'

const ROW_LIMIT = 20
const EMPTY = { results: [], totalPages: 1 }

// Runs fn over list, `limit` at a time, answering the results in order.
export const mapLimit = async (list, limit, fn) => {
  const out = new Array(list.length)
  let next = 0
  const worker = async () => {
    while (next < list.length) {
      const i = next++
      out[i] = await fn(list[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker))
  return out
}

const quiet = (p, fallback) => Promise.resolve(p).catch(() => fallback)

// What every spec of one page shares, read once: recs.json, the genre sliders, the Seerr account and the region.
export const createContext = (today = isoDay(new Date())) => {
  const memo = {}
  const once = (k, fn) => memo[k] || (memo[k] = fn())
  return {
    today,
    recs: () => once('recs', () => getRecs()),
    movieGenres: () => once('mg', () => quiet(seerrApi.getGenreSliderMovies(), [])),
    tvGenres: () => once('tg', () => quiet(seerrApi.getGenreSliderTv(), [])),
    user: () => once('user', () => quiet(seerrApi.getUser(), null)),
    region: () => once('region', () => quiet(resolveWatchRegion(seerrApi), null)),
  }
}

const tr = (title) => (title ? $L(title) : '')

// A Top 10 list's title, in English like the other rows (the web translates them). The Netflix list is the official
// one when it has a week, else (the official file didn't download) what's trending that's on Netflix. A service's
// list of today (prov_<provider>_tv|movie) is named after the network's page.
const top10Title = (list, l, name) => {
  const m = /^prov_\d+_(tv|movie)$/.exec(list)
  if (m && name) return `Top 10 ${m[1] === 'tv' ? 'Series' : 'Movies'} Today on ${name}`
  return ({
    today: 'Top 10 Today',
    netflix_tv: l.week ? 'Top 10 Netflix Series in Brazil' : 'Trending on Netflix',
    netflix_movie: 'Top 10 Netflix Movies in Brazil',
    prime: 'Trending on Prime Video',
  })[list] || l.title || ''
}

// ----- discover -----

const discoverPage = async (spec, page) => {
  const [movieRes, tvRes] = await Promise.all([
    spec.movie ? quiet(seerrApi.discoverFiltered('movie', discoverParams(spec.movie, page)), null) : null,
    spec.tv ? quiet(seerrApi.discoverFiltered('tv', discoverParams(spec.tv, page)), null) : null,
  ])
  return { items: composePage(spec, movieRes, tvRes), totalPages: totalPagesOf(movieRes, tvRes) }
}

const discoverRow = async (spec) => {
  const first = await discoverPage(spec, 1)
  if (spec.minItems && first.items.length < spec.minItems) return null
  return {
    key: spec.key,
    title: tr(spec.title),
    type: 'media',
    items: first.items,
    page: 1,
    totalPages: first.totalPages,
    more: (page) => discoverPage(spec, page),
  }
}

// ----- Seerr's own lists -----

const LISTS = {
  trending: (page) => seerrApi.trending(page),
  upcomingMovies: (page) => seerrApi.upcomingMovies(page),
  upcomingTv: (page) => seerrApi.upcomingTv(page),
}

const listRow = async (spec) => {
  const read = async (page) => {
    const res = (await quiet(LISTS[spec.fetch](page), null)) || EMPTY
    return { items: filterItems(spec.filter, res.results), totalPages: totalPagesOf(res) }
  }
  const first = await read(1)
  return { key: spec.key, title: tr(spec.title), type: 'media', items: first.items, page: 1, totalPages: first.totalPages, more: read }
}

// ----- recs.json -----

// A recs.json title with the library's state read again, since the file is written once a day.
const freshStatus = async (raw) => {
  const type = mediaTypeOf(raw)
  return withFreshStatus(raw, await quiet(type === 'movie' ? seerrApi.getMovie(raw.id) : seerrApi.getTv(raw.id), null))
}

const recsRow = async (spec, ctx) => {
  const recs = await ctx.recs()
  const lists = recsLists(recs, spec.category || null, spec.provider != null ? spec.provider : null)
  const list =
    spec.kind === 'picks'
      ? lists.picks
      : spec.kind === 'fresh'
        ? ((recs && recs.fresh) || []).filter((r) => !spec.category || mediaTypeOf(r) === spec.category)
        : lists.history
  const items = spec.kind !== 'history' ? await mapLimit(list.slice(0, ROW_LIMIT * 2), RECS_CONCURRENCY, freshStatus) : list
  return { key: spec.key, title: tr(spec.title), type: 'media', items: filterItems(spec.filter, items).slice(0, ROW_LIMIT * 2), page: 1, totalPages: 1 }
}

// ----- Jellyfin: Continue Watching and the seeds -----

const resumeRow = async (spec) => {
  const res = await quiet(jellyfin.getResumeItems(ROW_LIMIT), null)
  const want = spec.category === 'movie' ? 'Movie' : spec.category === 'tv' ? 'Episode' : null
  const items = ((res && res.Items) || []).filter((it) => it && (!want || it.Type === want))
  return { key: spec.key, title: tr(spec.title), type: 'library', items, page: 1, totalPages: 1 }
}

const tmdbOf = (item) => {
  const ids = (item && item.ProviderIds) || {}
  const n = Number(ids.Tmdb || ids.tmdb)
  return n > 0 ? n : null
}

// What the user watched last, as pickSeeds() entries: in progress first, then played, newest first.
const watchedEntries = async (category) => {
  const types = [category !== 'tv' ? 'Movie' : null, category !== 'movie' ? 'Episode' : null].filter(Boolean).join(',')
  const read = (filter) =>
    quiet(
      jellyfin.getItems({
        IncludeItemTypes: types,
        Filters: filter,
        Recursive: true,
        SortBy: 'DatePlayed',
        SortOrder: 'Descending',
        Limit: 30,
        Fields: 'ProviderIds',
        EnableTotalRecordCount: false,
      }),
      null,
    ).then((r) => (r && r.Items) || [])
  const played = (await read('IsResumable')).concat(await read('IsPlayed'))
  // An episode stands for its series, whose TMDB id is read from the series itself (only for the few that are used).
  const series = {}
  const entries = []
  for (const it of played) {
    const episode = it.Type === 'Episode'
    const key = episode ? it.SeriesId : it.Id
    if (!key) continue
    entries.push({ key, episode, item: it })
  }
  const out = []
  const seen = {}
  for (const e of entries) {
    if (out.length >= SEED_COUNT * 2 || seen[e.key]) continue
    seen[e.key] = true
    let source = e.item
    if (e.episode) source = series[e.key] || (series[e.key] = await quiet(jellyfin.getItem(e.key), null))
    if (!source) continue
    out.push({ key: e.key, tmdbId: tmdbOf(source), kind: e.episode ? 'tv' : 'movie', title: source.Name || '' })
  }
  return out
}

const seedRows = async (spec) => {
  const seeds = pickSeeds(await watchedEntries(spec.category || null))
  const rows = await Promise.all(
    seeds.map(async (seed, i) => {
      const res = await quiet(
        seed.kind === 'tv' ? seerrApi.getTvRecommendations(seed.tmdbId) : seerrApi.getMovieRecommendations(seed.tmdbId),
        null,
      )
      const items = filterItems(
        spec.filter,
        ((res && res.results) || []).map((r) => (r && !r.mediaType ? { ...r, mediaType: seed.kind } : r)).filter(wellRated),
      )
      return {
        key: `${spec.key}-${i}`,
        title: $L('Because You Watched {title}').replace('{title}', seed.title),
        type: 'media',
        items,
        page: 1,
        totalPages: 1,
      }
    }),
  )
  return rows
}

// ----- Seerr rows by id: shortcuts, watchlist, tiles -----

const requestToItem = (request) => {
  const media = request.media || {}
  return {
    id: media.tmdbId != null ? media.tmdbId : media.id,
    mediaType: request.type || media.mediaType,
    title: media.title || media.name,
    name: media.name || media.title,
    overview: media.overview,
    releaseDate: media.releaseDate,
    firstAirDate: media.firstAirDate,
    posterPath: media.posterPath,
    backdropPath: media.backdropPath,
    voteAverage: media.voteAverage,
    mediaInfo: media,
    _requestId: request.id,
  }
}

const requestsRow = async (spec, ctx) => {
  const user = await ctx.user()
  const { PERMISSIONS, hasPermission } = seerrApi
  const perms = user && user.permissions
  const all = hasPermission(perms, PERMISSIONS.MANAGE_REQUESTS) || hasPermission(perms, PERMISSIONS.REQUEST_VIEW)
  if (!all && !(user && user.id)) return null
  const res = (await quiet(seerrApi.getRecentRequests(all ? null : user.id, 15), null)) || EMPTY
  const hydrated = await quiet(hydrateRequestMediaItems((res.results || []).filter((r) => r && r.media && r.media.tmdbId)), [])
  return { key: spec.key, title: tr(spec.title), type: 'media', items: filterItems(spec.filter, hydrated.map(requestToItem)), page: 1, totalPages: 1 }
}

const tileRow = (spec, tileType, items) => ({ key: spec.key, title: tr(spec.title), type: 'tile', tileType, items, page: 1, totalPages: 1 })

const seerrRow = async (spec, ctx) => {
  switch (spec.id) {
    case 'shortcuts': {
      const shortcuts = seerrShortcuts().filter((sc) => sc.key !== 'discover')
      const trending = (await quiet(seerrApi.trending(1), null)) || EMPTY
      const backdrops = pickShortcutBackdrops(shortcuts, shuffled(filterItems('catalog', trending.results)))
      return tileRow(spec, 'shortcut', shortcuts.map((sc) => ({ key: sc.key, name: sc.name(), backdrop: backdrops[sc.key] })))
    }
    case 'yourWatchlist': {
      const read = async (page) => {
        const res = (await quiet(seerrApi.getWatchlist(page), null)) || EMPTY
        return { items: filterItems(spec.filter, await quiet(hydrateWatchlistItems(res.results || []), [])), totalPages: totalPagesOf(res) }
      }
      const first = await read(1)
      return { key: spec.key, title: tr(spec.title), type: 'media', items: first.items, page: 1, totalPages: first.totalPages, more: read }
    }
    case 'recentlyAdded': {
      const res = (await quiet(seerrApi.getRecentlyAdded(ROW_LIMIT), null)) || EMPTY
      return {
        key: spec.key,
        title: tr(spec.title),
        type: 'media',
        items: filterItems(spec.filter, await quiet(hydrateRecentlyAddedItems(res.results || []), [])),
        page: 1,
        totalPages: 1,
      }
    }
    case 'genreMovies':
      return tileRow(spec, 'genre', (await ctx.movieGenres()).map((g) => ({ ...g, mediaType: 'movie' })))
    case 'genreTv':
      return tileRow(spec, 'genre', (await ctx.tvGenres()).map((g) => ({ ...g, mediaType: 'tv' })))
    case 'studios':
      return tileRow(spec, 'studio', MOVIE_STUDIOS)
    case 'networks':
      return tileRow(spec, 'network', STREAMING_NETWORKS)
    default:
      return null
  }
}

const sliderRows = async (spec) => {
  let sliders = []
  try {
    sliders = (await loadDiscoverSliders({ force: true })).filter(isSupportedSlider)
  } catch (e) {
    return []
  }
  return mapLimit(sliders, 2, async (slider) => {
    const read = async (page) => {
      const res = (await quiet(loadSliderPage(slider, page), null)) || EMPTY
      return { items: filterItems(spec.filter, res.results), totalPages: totalPagesOf(res) }
    }
    const first = await read(1)
    return { key: `${spec.key}-${slider.id}`, title: slider.title, type: 'media', items: first.items, page: 1, totalPages: first.totalPages, more: read }
  })
}

// ----- many rows from one spec -----

const manyDiscover = (specs) => mapLimit(specs, 3, discoverRow)

const genreRows = async (spec, ctx) => manyDiscover(genreRowsFor(spec.media, spec.media === 'tv' ? await ctx.tvGenres() : await ctx.movieGenres()))

const networkGenresRows = async (spec, ctx) => {
  const [tv, movie] = await Promise.all([ctx.tvGenres(), ctx.movieGenres()])
  return manyDiscover(networkGenreRows(spec, tv, movie))
}

// The Genres page (spec §7.1): the fork's genres as tiles, GENRES_PER_ROW to a row, each on the first backdrop of its
// film and series genres not yet taken by an earlier tile.
export const GENRES_PER_ROW = 5
const genreCatalogRows = async (spec, ctx) => {
  const [movie, tv] = await Promise.all([ctx.movieGenres(), ctx.tvGenres()])
  const paths = genreBackdrops(GENRES, movie, tv)
  const tiles = GENRES.map((g, i) => ({
    id: g.movieId != null ? g.movieId : g.tvId,
    name: g.name,
    mediaType: g.movieId != null ? 'movie' : 'tv',
    backdrops: paths[i] ? [paths[i]] : [],
    _genreKey: g.key,
  }))
  const rows = []
  for (let i = 0; i < tiles.length; i += GENRES_PER_ROW) {
    rows.push(tileRow({ key: `${spec.key}-${i / GENRES_PER_ROW}`, title: i ? '' : spec.title }, 'genre', tiles.slice(i, i + GENRES_PER_ROW)))
  }
  return rows
}

// The watch provider standing for a network in the region, for networkPlan(). Null when TMDB has none.
export const networkProvider = async (name, ctx) => {
  const region = await ctx.region()
  const providers = await quiet(seerrApi.getWatchProviders('tv', region), [])
  return { provider: matchProvider(name, providers), region }
}

// The rows one spec turns into, with nothing empty.
export const loadSpec = async (spec, ctx) => {
  let rows
  try {
    switch (spec.kind) {
      case 'discover':
        rows = [await discoverRow(spec)]
        break
      case 'list':
        rows = [await listRow(spec)]
        break
      case 'top10': {
        const recs = await ctx.recs()
        const l = recs && recs.top10 && recs.top10[spec.list]
        rows = l && l.items ? [{ key: spec.key, title: tr(top10Title(spec.list, l, spec.name)), type: 'media', ranked: true, items: filterItems(spec.filter, l.items).slice(0, 10), page: 1, totalPages: 1 }] : []
        break
      }
      case 'picks':
      case 'fresh':
      case 'history':
        rows = [await recsRow(spec, ctx)]
        break
      case 'resume':
        rows = [await resumeRow(spec)]
        break
      case 'seeds':
        rows = await seedRows(spec)
        break
      case 'requests':
        rows = [await requestsRow(spec, ctx)]
        break
      case 'seerr':
        rows = [await seerrRow(spec, ctx)]
        break
      case 'sliders':
        rows = await sliderRows(spec)
        break
      case 'genreRows':
        rows = await genreRows(spec, ctx)
        break
      case 'networkGenres':
        rows = await networkGenresRows(spec, ctx)
        break
      case 'genreCatalog':
        rows = await genreCatalogRows(spec, ctx)
        break
      default:
        rows = []
    }
  } catch (e) {
    console.error(`[cabralflix] row ${spec.key} failed`, e)
    rows = []
  }
  return (rows || []).filter((r) => r && r.items && r.items.length)
}

// A row's next page, with what it already has left out. Answers the new items (maybe none) and whether more remain.
export const loadMore = async (row) => {
  if (!row.more || row.page >= row.totalPages) return { items: [], page: row.page, hasMore: false }
  const page = row.page + 1
  const res = await row.more(page)
  const seen = {}
  dedupe(seen, row.items)
  return { items: dedupe(seen, res.items), page, hasMore: page < (res.totalPages || 1) }
}
