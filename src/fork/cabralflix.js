// Cabralflix: the fork's switches and fixed data, mirroring lib/cabralflix.dart of the web fork. Upstream files only
// read these, so a merge from Moonfin touches as little fork code as possible. No imports, so checks run in node.

export const APP_TITLE = 'Cabralflix'

// Shuffle leaves every nav.
export const SHOW_SHUFFLE = false
// No Sonarr/Radarr calendar.
export const SHOW_CALENDAR = false
// Home is Seerr's catalog, so there is no separate Seerr button.
export const SEERR_HOME = true
// No media bar (hero) on the library home.
export const SHOW_MEDIA_BAR = false
// A title in the library always gets the "available" banner, whatever the badge setting says.
export const FORCE_AVAILABLE_BADGE = true
// Posters on the Seerr home ("modern" cards) are this much taller.
export const POSTER_SCALE = 1.9
// Cards of the full grid (Movies/Series/"All") are this much wider.
export const GRID_SCALE = 1.7
// No Recently Added row on the Seerr home.
export const HIDE_RECENTLY_ADDED = true
// A network opens as a page of rows rather than a flat grid.
export const NETWORK_ROWS = true
// Region of the watch providers when Seerr names none.
export const WATCH_REGION = 'BR'
// More Like This is TMDB's recommendations through Seerr.
export const TMDB_MORE_LIKE_THIS = true
// A series is always requested one season at a time, never "all".
export const REQUEST_BY_SEASON = true
// Every title opens on the Netflix-style details page (v10), whatever detailScreenStyle says or the server syncs.
export const NETFLIX_DETAILS = true
// The Netflix-style text nav replaces the icon nav.
export const TEXT_NAVBAR = true
// The first-run setup wizard. Off on the TV: what it asks (nav position, media bar, home rows, details style) is
// what the switches above already decide, so its answers would change nothing. Settings can still run it.
export const SETUP_WIZARD = false
// Settings as the web fork has it (fc900e2, c1d04e2): no live preview, the list takes the width, and no Appearance
// category, Kids Mode or Parental Controls.
export const SETTINGS_PREVIEW = false
export const SETTINGS_HIDDEN_CATEGORIES = ['appearance']
export const SETTINGS_HIDDEN_ROWS = ['family', 'kidsMode', 'parentalControls']

// TMDB network ids of the networks the nav opens.
export const NETWORKS = {
  netflix: { id: 213, name: 'Netflix' },
  prime: { id: 1024, name: 'Prime Video' },
}

// The nav section (store.navSection) each fork page marks, so the nav highlights its item.
export const NAV_VIEW = {
  home: 'home',
  series: 'cf-series',
  movies: 'cf-movies',
  genres: 'cf-genres',
  downloads: 'cf-downloads',
  search: 'search',
  settings: 'settings',
}
export const categoryNavView = (mediaType) => (mediaType === 'tv' ? NAV_VIEW.series : NAV_VIEW.movies)
export const networkNavView = (id) => `cf-network-${id}`

// Routes of the fork pages.
export const categoryRoute = (mediaType) => `/cf/category/${mediaType === 'tv' ? 'tv' : 'movie'}`
export const networkRoute = (id) => `/cf/network/${id}`
export const genreRoute = (key) => `/cf/genre/${encodeURIComponent(key)}`
export const GENRES_ROUTE = '/cf/genres'
export const DOWNLOADS_ROUTE = '/cf/downloads'

// The text nav, in order. `label` is the English text the nav passes through $L, `data` goes with the route,
// and `seerr` items need Seerr available and Kids Mode off.
export const NAV_ITEMS = [
  { key: 'home', view: NAV_VIEW.home, label: 'Home', route: '/home' },
  { key: 'series', view: NAV_VIEW.series, label: 'Series', route: categoryRoute('tv'), seerr: true },
  { key: 'movies', view: NAV_VIEW.movies, label: 'Movies', route: categoryRoute('movie'), seerr: true },
  {
    key: 'netflix',
    view: networkNavView(NETWORKS.netflix.id),
    label: NETWORKS.netflix.name,
    route: networkRoute(NETWORKS.netflix.id),
    data: { name: NETWORKS.netflix.name },
    seerr: true,
  },
  {
    key: 'prime',
    view: networkNavView(NETWORKS.prime.id),
    label: NETWORKS.prime.name,
    route: networkRoute(NETWORKS.prime.id),
    data: { name: NETWORKS.prime.name },
    seerr: true,
  },
  { key: 'genres', view: NAV_VIEW.genres, label: 'Genres', route: GENRES_ROUTE },
  { key: 'downloads', view: NAV_VIEW.downloads, label: 'Downloads', route: DOWNLOADS_ROUTE },
  { key: 'search', view: NAV_VIEW.search, label: 'Search', route: '/search' },
]
// Subtitles always look the way Subtitle Settings say: ASS is drawn as plain text with those settings (not its own
// styles), the automatic pick takes a text track over an image one (PGS/VobSub, whose look is baked in), and an image
// track is swapped for a text track in the same language when there is one.
export const NORMALIZE_SUBTITLES = true
// The subtitle language when the profile names none (Bazarr fetches pt-BR and English).
export const DEFAULT_SUBTITLE_LANGUAGE = 'por'
// The details page as core has it on the web, made for a remote: no nav bar, only a Back button at the top; the
// actions as labeled pills (Play/Resume white, the rest gray, the focused one white) with the rarely used ones behind
// More; the title's trailer playing muted behind the page; and recommendations before the cast.
export const DETAIL_BACK_BUTTON = true
export const DETAIL_LABELED_ACTIONS = true
export const DETAIL_ACTIONS_VISIBLE = 5
export const DETAIL_ACTIONS_FIRST = ['seerrRequest', 'seerrCancel', 'seerrRequest4k', 'seerrCancel4k', 'trailer', 'favorite', 'watched', 'personalRating']
export const DETAIL_TRAILER = true
export const DETAIL_TABS_FIRST = ['seasons', 'cfSeasons', 'episodes', 'similar', 'collection']
// What the app calls Seerr on screen (its tab on Details, Search's filter): household members don't know "Seerr".
export const SEERR_LABEL = 'Catalog'
// A movie in the library offers no Request or Cancel Request (Seerr's state lags the library by up to a minute).
export const LIBRARY_MOVIE_NO_REQUEST = true
// No update checks against Moonfin's GitHub releases (the fork's TV app is installed by hand).
export const NO_UPDATE_CHECK = true
