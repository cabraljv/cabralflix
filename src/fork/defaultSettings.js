// Cabralflix: the fork's defaults, laid over upstream's in context/defaultSettings.js. A profile synced from the server
// still overrides them (state/settingsSync.js), so what the fork must always do is read from fork/cabralflix.js in the
// code instead (the nav reads TEXT_NAVBAR, not these).
import { SHOW_CALENDAR, SHOW_MEDIA_BAR, SHOW_SHUFFLE } from './cabralflix.js'

export const forkDefaultSettings = {
  showShuffleButton: SHOW_SHUFFLE,
  showCalendarButton: SHOW_CALENDAR,
  // Home is the Seerr catalog, so no separate Seerr button.
  showSeerrButton: false,
  showSyncPlayButton: false,
  showLiveTvButton: false,
  showFavoritesButton: false,
  // The text nav is a top bar.
  navbarPosition: 'top',
  featuredBarStyle: SHOW_MEDIA_BAR ? 'moonfin' : 'off',
  seerrBadgeStyle: 'banner',
}
