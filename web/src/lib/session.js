// Who's signed in, shared with the TV app's logic: state/auth.js saves the server and token the same
// way, so a browser that signed in once stays signed in.
import { createSignal } from 'solid-js'
import * as auth from '@shared/state/auth.js'
import { loadSettings } from '@shared/state/settings.js'
import { initStorage } from '@shared/services/storage.js'
import { getStore } from '@shared/state/store.js'
import { checkSeerr } from '@shared/state/seerr.js'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'

const [user, setUser] = createSignal(null)
const [ready, setReady] = createSignal(false)
export { user, ready }

// The Jellyfin the page talks to. Deployed, it's behind the page's own host at /jf (one origin,
// so it works over the public HTTPS address too). In development the saved server is used.
export const defaultServer = () => (import.meta.env.DEV ? 'http://jellyfin.home.arpa' : `${location.origin}/jf`)

export const boot = async () => {
  try {
    await initStorage()
    await loadSettings()
    await jellyfinApi.initDeviceId()
    if (await auth.restore()) {
      setUser(getStore().user)
      checkSeerr().catch(() => {})
    }
  } catch (e) {
    console.error('[session] restore failed', e)
  }
  setReady(true)
}

const signedIn = () => {
  setUser(getStore().user)
  checkSeerr(true).catch(() => {})
}

export const signIn = async (username, password) => {
  await auth.login(defaultServer(), username, password)
  signedIn()
}

// Quick Connect: start() answers the code to show; wait() resolves once it's approved elsewhere.
export const quickConnect = async () => {
  jellyfinApi.setServer(defaultServer())
  const started = await jellyfinApi.api.initiateQuickConnect()
  let stopped = false
  const wait = async () => {
    while (!stopped) {
      await new Promise((r) => setTimeout(r, 2500))
      if (stopped) return false
      const state = await jellyfinApi.api.getQuickConnectState(started.Secret).catch(() => null)
      if (state && state.Authenticated) {
        await auth.completeQuickConnect(defaultServer(), started.Secret)
        signedIn()
        return true
      }
    }
    return false
  }
  return { code: started.Code, wait, stop: () => (stopped = true) }
}

export const signOut = async () => {
  await auth.logout().catch(() => {})
  setUser(null)
}
