// Cabralflix: a series' episodes are read again while it's arriving (spec §10, minimalist_episodes_section.dart of
// the web fork), so episodes show up on the page as they land. No drawing here, so checks run in node.
import { isReady } from '../requestProgress.js'

export const EPISODES_RELOAD_MS = 20000

// Whether a tick reads the episodes again: on a series or episode page from the library, once its first load is
// in, while its request's progress says it isn't ready, or while its list is still empty.
export const shouldReloadEpisodes = ({ item, lists, progress }) => {
  if (!item || (item.Type !== 'Series' && item.Type !== 'Episode') || !lists || !lists.playListsLoaded) return false
  if (progress && !isReady(progress)) return true
  const list = item.Type === 'Series' ? lists.seriesEpisodes : lists.episodes
  return !(list && list.length)
}

// The lists to patch in, read again from the server: a series' seasons, all its episodes and next up, or an
// episode's season and its series' episodes. Lists that failed to load are left out. `keep` filters a response's
// items (parental controls).
export const refreshSeriesEpisodes = async (api, item, keep) => {
  const series = item.Type === 'Series'
  const seriesId = series ? item.Id : item.SeriesId
  if (!seriesId) return {}
  const seasonId = series ? null : item.SeasonId || item.ParentId
  const [seasons, all, season, nextUp] = await Promise.all([
    series ? api.getSeasons(seriesId).catch(() => null) : null,
    api.getEpisodes(seriesId).catch(() => null),
    !series && seasonId ? api.getEpisodes(seriesId, seasonId).catch(() => null) : null,
    series ? api.getNextUp(1, seriesId).catch(() => null) : null,
  ])
  const patch = {}
  if (seasons) patch.seasons = keep(seasons)
  if (all) patch.seriesEpisodes = keep(all)
  if (season) patch.episodes = keep(season)
  if (nextUp && nextUp.Items && nextUp.Items.length) patch.nextUp = nextUp.Items
  return patch
}
