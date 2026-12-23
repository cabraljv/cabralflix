// Fire TV and Xbox spoke to a native shell through a bridge. Cabralflix runs on webOS and in the
// browser, which have none, so this resolves with null.
export const loadShellBridge = () => Promise.resolve(null);
