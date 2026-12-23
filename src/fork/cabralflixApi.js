// Cabralflix: the homelab's own APIs, served by Traefik on the Jellyfin server's address (spec §0.1):
// - /Moonfin/Web/cabralflix-api/      status_api.py: where a request stands, and why it's stuck
// - /Moonfin/Web/cabralflix-storage/  limpeza.py: the server's disk, and deleting titles
// - /Moonfin/Web/cabralflix/recs.json the recommendations file, no auth
// The first two check the Jellyfin token sent as X-Jellyfin-Token.
import { getApiKey, getServerUrl } from '../services/jellyfinApi.js'
import { fetchWithTimeout } from '../utils/fetchTimeout.js'

export { isReady, isStuck, canStart, progressStep, remainingSeconds, formatEta, formatBytes } from './requestProgress.js'

const STATUS_API = '/Moonfin/Web/cabralflix-api'
const STORAGE_API = '/Moonfin/Web/cabralflix-storage'
const RECS_FILE = '/Moonfin/Web/cabralflix/recs.json'

const PROGRESS_TIMEOUT_MS = 15000
const REQUEST_TIMEOUT_MS = 30000
const STORAGE_TIMEOUT_MS = 3 * 60 * 1000
const RECS_TIMEOUT_MS = 8000
// Bazarr searching every provider for a subtitle (and syncing a title it doesn't know yet) can take a while.
const SUBTITLES_TIMEOUT_MS = 150000
// The first answer of the day is computed while the app waits (up to ~25 s on the server).
const RECS_API_TIMEOUT_MS = 30000

const base = () => String(getServerUrl() || '').replace(/\/+$/, '')

const readJson = async (response) => {
  try {
    return JSON.parse(await response.text())
  } catch (e) {
    return null
  }
}

// The answer's JSON, or an Error carrying the server's message (`message` from status_api, `error` from limpeza) and
// the HTTP status.
const call = async (path, { method = 'GET', body, timeout, auth = true } = {}) => {
  if (!base()) throw new Error('Not signed in')
  const headers = { Accept: 'application/json' }
  if (auth) headers['X-Jellyfin-Token'] = getApiKey() || ''
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetchWithTimeout(
    base() + path,
    { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined },
    timeout,
  )
  const data = await readJson(response)
  if (!response.ok) {
    const err = new Error((data && (data.message || data.error)) || `HTTP ${response.status}`)
    err.status = response.status
    throw err
  }
  return data
}

const titleQuery = (type, tmdbId) => `?type=${type === 'tv' ? 'tv' : 'movie'}&tmdbId=${encodeURIComponent(tmdbId)}`

// Where a request stands: { stage, detail, progress, etaSeconds, jellyfinId, episodesReady, episodesWanted, reason,
// episodes, playable, focus, notFound, fetchedAt },
// fetchedAt being Date.now() when it arrived. Null when the call failed or the API isn't there, so a poller keeps its
// last answer.
export const getProgress = async (type, tmdbId) => {
  try {
    const data = await call(`${STATUS_API}/progress${titleQuery(type, tmdbId)}`, { timeout: PROGRESS_TIMEOUT_MS })
    if (!data || typeof data !== 'object') return null
    return {
      stage: typeof data.stage === 'string' ? data.stage : '',
      detail: typeof data.detail === 'string' ? data.detail : '',
      progress: typeof data.progress === 'number' ? data.progress : null,
      etaSeconds: typeof data.etaSeconds === 'number' ? data.etaSeconds : null,
      jellyfinId: typeof data.jellyfinId === 'string' && data.jellyfinId ? data.jellyfinId : null,
      episodesReady: typeof data.episodesReady === 'number' ? data.episodesReady : 0,
      episodesWanted: typeof data.episodesWanted === 'number' ? data.episodesWanted : null,
      // Why a request is stuck: pending (awaiting approval), requestFailed, noRelease.
      reason: typeof data.reason === 'string' ? data.reason : '',
      // Series: every requested episode, { season, episode, title, airDate, state, progress, etaSeconds, detail,
      // jellyfinId }, state being ready, downloading, queued, stalled, failed, importing, blocked, searching,
      // notFound or unaired; the first one that can be played; the first one still missing, which leads the summary;
      // and how many weren't found.
      episodes: Array.isArray(data.episodes) ? data.episodes.filter((e) => e && typeof e === 'object') : [],
      playable: data.playable && typeof data.playable === 'object' && data.playable.jellyfinId ? data.playable : null,
      focus: data.focus && typeof data.focus === 'object' ? data.focus : null,
      notFound: typeof data.notFound === 'number' ? data.notFound : 0,
      // The language the title was requested in: 'dub' (Brazilian Portuguese dub), 'original', or null.
      language: data.language === 'dub' || data.language === 'original' ? data.language : null,
      fetchedAt: Date.now(),
    }
  } catch (e) {
    return null
  }
}

// What Radarr/Sonarr did with the request: { ageSeconds, lines }. ageSeconds is null when the request never reached
// them. Null when the call failed.
export const getRequestLog = async (type, tmdbId) => {
  try {
    const data = await call(`${STATUS_API}/request${titleQuery(type, tmdbId)}`, { timeout: REQUEST_TIMEOUT_MS })
    if (!data) return null
    return {
      ageSeconds: typeof data.ageSeconds === 'number' ? data.ageSeconds : null,
      lines: Array.isArray(data.lines) ? data.lines.map(String) : [],
    }
  } catch (e) {
    return null
  }
}

// Starts a new search for the title in Radarr/Sonarr: { ok, message }. A failed call says so in message.
export const retrySearch = async (type, tmdbId) => {
  try {
    const data = await call(`${STATUS_API}/request${titleQuery(type, tmdbId)}`, { method: 'POST', timeout: REQUEST_TIMEOUT_MS })
    return { ok: !!(data && data.ok), message: (data && data.message) || 'Search started.' }
  } catch (e) {
    return { ok: false, message: `Could not start a search: ${e.message}` }
  }
}

// The language a title is requested in (status_api.py language): 'dub' (only releases with Brazilian Portuguese
// audio, a profile of its own in Radarr/Sonarr) or 'original'.
const languageView = (data) => ({
  language: data && (data.language === 'dub' || data.language === 'original') ? data.language : null,
  // Radarr/Sonarr's name for it ("English", "Japanese"), when the title is there.
  originalLanguage: (data && typeof data.originalLanguage === 'string' && data.originalLanguage) || '',
  profiles: (data && data.profiles && typeof data.profiles === 'object' && data.profiles) || {},
})

// { language, originalLanguage, profiles: { dub, original } } of a title by its TMDB id. Null when the call failed.
export const getLanguage = async (type, tmdbId) => {
  try {
    return languageView(await call(`${STATUS_API}/language${titleQuery(type, tmdbId)}`, { timeout: PROGRESS_TIMEOUT_MS }))
  } catch (e) {
    return null
  }
}

// The same for a movie, series or episode in Jellyfin (the player picks the audio track by it). Null on failure.
export const getItemLanguage = async (itemId, timeout = 4000) => {
  try {
    return languageView(await call(`${STATUS_API}/language?itemId=${encodeURIComponent(itemId)}`, { timeout }))
  } catch (e) {
    return null
  }
}

// Asks for the title in `language`: a title already in Radarr/Sonarr gets that profile (and, with `search`, a new search
// for what's missing). { ok, profileId, inLibrary, changed, searched, message }; profileId is what the Seerr request
// carries for a title that isn't there yet.
export const setLanguage = async (type, tmdbId, language, { search = false } = {}) => {
  try {
    const data = await call(`${STATUS_API}/language${titleQuery(type, tmdbId)}`, { method: 'POST', body: { language, search }, timeout: REQUEST_TIMEOUT_MS })
    return {
      ok: !!(data && data.ok),
      profileId: data && typeof data.profileId === 'number' ? data.profileId : null,
      inLibrary: !!(data && data.inLibrary),
      changed: !!(data && data.changed),
      searched: !!(data && data.searched),
      message: (data && data.message) || '',
    }
  } catch (e) {
    return { ok: false, profileId: null, message: e.message }
  }
}

// Changing a movie's version (status_api.py releases/swap). The list runs an interactive search on Radarr, ~10 s.
const RELEASES_TIMEOUT_MS = 90000

// { supported, message, runtime, current: {title, quality, resolution, size, gbPerHour, group} | null, releases: [...] },
// each release { guid, indexerId, title, quality, resolution, size, gbPerHour, seeders, indexer, group }. Throws on
// failure, for the dialog's error.
export const getReleases = async (type, tmdbId) => {
  const data = await call(`${STATUS_API}/releases${titleQuery(type, tmdbId)}`, { timeout: RELEASES_TIMEOUT_MS })
  return {
    supported: !!(data && data.supported),
    message: (data && data.message) || '',
    runtime: (data && Number(data.runtime)) || 0,
    current: (data && data.current) || null,
    releases: data && Array.isArray(data.releases) ? data.releases : [],
  }
}

// Replaces the file with `release` ({ guid, indexerId }), or with whatever the server picks next when it's null:
// { ok, message }. A failed call says so in message.
export const swapVersion = async (type, tmdbId, release) => {
  const body = release ? { guid: release.guid, indexerId: release.indexerId } : {}
  try {
    const data = await call(`${STATUS_API}/swap${titleQuery(type, tmdbId)}`, { method: 'POST', body, timeout: REQUEST_TIMEOUT_MS })
    return { ok: !!(data && data.ok), message: (data && data.message) || '' }
  } catch (e) {
    return { ok: false, message: `Could not change the version: ${e.message}` }
  }
}

// What's on the server's disk: { disk: {total, used, free}, canDelete, items: [...] }, items as limpeza.py sends them
// (spec §11.1), with seasons and watched always arrays. Throws on failure, for the page's error and Retry.
export const getServerStorage = async () => {
  const data = await call(`${STORAGE_API}/library`, { timeout: STORAGE_TIMEOUT_MS })
  const d = (data && data.disk) || {}
  return {
    disk: { total: Number(d.total) || 0, used: Number(d.used) || 0, free: Number(d.free) || 0 },
    canDelete: !!(data && data.canDelete === true),
    items: (data && Array.isArray(data.items) ? data.items : []).map((it) => ({
      ...it,
      size: Number(it.size) || 0,
      total: Number(it.total) || 0,
      seasons: Array.isArray(it.seasons) ? it.seasons : [],
      watched: Array.isArray(it.watched) ? it.watched : [],
    })),
  }
}

// Deletes a movie or series (kind 'movie' | 'series', id the Radarr/Sonarr id), or one season of a series, everywhere.
// Resolves { title, freed, steps }; throws with the server's error (403 when not an administrator).
export const deleteFromServer = async ({ kind, id, season }) => {
  const body = { kind, id }
  if (season != null) body.season = season
  const data = await call(`${STORAGE_API}/delete`, { method: 'POST', body, timeout: STORAGE_TIMEOUT_MS })
  return {
    title: (data && data.title) || '',
    freed: (data && Number(data.freed)) || 0,
    steps: data && Array.isArray(data.steps) ? data.steps : [],
  }
}

// The recommendations: the homelab's recommender (status API /recs, per user, recomputed every few hours) with the
// Top 10 lists, else the old file. { movie, tv, all, fresh, providers, top10, history: { all, movie, tv } } of Seerr discover
// items; null when neither answers, and the rows they feed are left out.
const list = (v) => (Array.isArray(v) ? v : [])
export const getRecs = async () => {
  try {
    const data = await call(`${STATUS_API}/recs`, { timeout: RECS_API_TIMEOUT_MS })
    if (data && data.picks) {
      const p = data.picks
      return {
        movie: list(p.movie),
        tv: list(p.tv),
        all: list(p.all),
        fresh: list(data.fresh),
        // Recommended for You on each service's page, by TMDB watch provider id ("8" Netflix, "119" Prime Video...).
        providers: data.providers && typeof data.providers === 'object' ? data.providers : {},
        top10: data.top10 && typeof data.top10 === 'object' ? data.top10 : {},
        history: { all: [], movie: [], tv: [] },
      }
    }
  } catch (e) {
    void e
  }
  try {
    const data = await call(RECS_FILE, { timeout: RECS_TIMEOUT_MS, auth: false })
    if (!data || typeof data !== 'object') return null
    const h = data.history || {}
    return { movie: list(data.movie), tv: list(data.tv), top10: {}, fresh: [], providers: {}, history: { all: list(h.all), movie: list(h.movie), tv: list(h.tv) } }
  } catch (e) {
    return null
  }
}

// Subtitles through the homelab's Bazarr (status API /subtitles, see home/media/config/subtitles_api.py).
// subtitlesAuto asks Bazarr for the best subtitle in `language` ("pb" Brazilian Portuguese) for a Jellyfin item:
// { ok, message, refreshed } or { available: false, message } when Bazarr doesn't have the title.
export const subtitlesAuto = async (itemId, language = 'pb') => {
  try {
    return await call(`${STATUS_API}/subtitles/auto?itemId=${encodeURIComponent(itemId)}&language=${encodeURIComponent(language)}`, {
      method: 'POST',
      body: {},
      timeout: SUBTITLES_TIMEOUT_MS,
    })
  } catch (e) {
    return { ok: false, message: (e && e.message) || 'Bazarr não respondeu.' }
  }
}
