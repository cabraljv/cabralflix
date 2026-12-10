
const SERVER_KEYS = ['_serverId', '_serverName', '_serverUrl', '_serverUserId', '_serverAccessToken', '_serverType']

// The server an item from another server came from, or null for the signed-in one's. Details reads
// the item, its images and its children through it.
export const serverOf = (item) => {
  if (!item || !item._serverUrl || !item._serverAccessToken) return null
  const server = {}
  SERVER_KEYS.forEach((k) => {
    if (item[k] !== undefined) server[k] = item[k]
  })
  return server
}

// What comes from `item`'s server keeps that server, so its cards draw and open there too. Lists of
// items, and entries holding `items`, are tagged one level down.
export const withServer = (item, value) => {
  const tags = serverOf(item)
  if (!tags) return value
  const tag = (v) => {
    if (Array.isArray(v)) return v.map(tag)
    if (!v || typeof v !== 'object') return v
    if (v.Id) return { ...v, ...tags }
    return Array.isArray(v.items) ? { ...v, items: tag(v.items) } : v
  }
  return tag(value)
}

// What a page opening `item` on Details passes along.
export const detailsData = (item) => {
  const server = serverOf(item)
  return server ? { server } : {}
}

// Where a library opens. Cabralflix has movies and shows only, so every library opens as a grid.
export const routeForLibrary = (lib) => `/library/${lib.Id}`

// Where a card opens, by item type. Returns [path, data].
export const routeForItem = (item) => {
  if (!item) return ['/home', {}]
  switch (item.Type) {
    case 'Person':
      return [`/person/${item.Id}`, {}]
    case 'CollectionFolder':
    case 'UserView':
      return [routeForLibrary(item), {}]
    case 'Folder':
      return [`/library/${item.Id}`, {}]
    default:
      return [`/details/${item.Id}`, detailsData(item)]
  }
}

// For Play on a card's menu, Default Action Play and a Smart Hub tile: a title opens its page with
// autoPlay, which starts it there, so Back from the player lands on that page. Whatever has no page
// opens as a pick would.
export const playRoute = (item) => {
  const [path, data] = routeForItem(item)
  return /^\/details\//.test(path) ? [path, { ...data, autoPlay: true }] : [path, data]
}
