// Cabralflix: the text nav's entries, in the shape ui/components/nav/navEntries.js gives every nav style
// ({ key, view, label, route, data?, action?, badge?, slot }). No icons, so every style draws them as text. Home,
// Series, Movies, Netflix, Prime Video, Genres, Downloads, Search, then what the upstream bar keeps (messages, friends)
// and Settings last. The avatar (account) is the bar's own.
import $L from '../services/i18n.js'
import { NAV_ITEMS, NAV_VIEW } from './cabralflix.js'

// The web app keeps these labels in English. Upstream's tables translate "Home", "Movies" and so on for the rest of
// the app, so the nav looks them up under keys of its own, which only strings.fork.json may fill.
const navLabel = (label) => $L({ key: `cabralflix.nav.${label}`, value: label })

// `vis` is navVisibility()'s answer; its seerrReady says Seerr is there and Kids Mode is off.
export const textNavEntries = (vis) => {
  const entries = NAV_ITEMS.filter((it) => !it.seerr || vis.seerrReady).map((it) => ({
    key: it.key,
    view: it.view,
    label: navLabel(it.label),
    route: it.route,
    data: it.data,
  }))
  if (vis.showMessages) entries.push({ key: 'messages', label: $L('Messages'), action: 'messages', badge: vis.unreadCount })
  if (vis.showFriends) entries.push({ key: 'friends', label: $L('Friends'), action: 'friends', badge: vis.friendsBadge })
  entries.push({ key: 'settings', view: NAV_VIEW.settings, label: navLabel('Settings'), route: '/settings' })
  entries.forEach((e, i) => {
    e.slot = i + 1
  })
  return entries
}
