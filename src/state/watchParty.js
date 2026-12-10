// Cabralflix has no Watch Parties or SyncPlay. The player still asks, so this answers that nobody
// is ever in a group: local presses act at once and nothing holds the start.
export const state = () => ({ group: null, groups: [], playQueue: [], queueItem: null, inGroup: false, attachedItemId: null, party: {} })
export const subscribe = () => () => {}
export const start = () => {}
export const inPartyOrGroup = () => false
export const isInGroup = () => false
export const holdsStart = () => false
export const attach = () => {}
export const detach = () => {}
// false: the press wasn't taken by a group, so the player does it itself.
export const notifyLocal = () => false
