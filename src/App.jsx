import $L from './services/i18n.js'
import { Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, untrack } from 'solid-js'
import { activeElement } from '@solidtv/solid'
import { useFocusManager } from '@solidtv/solid/primitives'
import { HashRouter } from '@solidtv/solid/primitives/router'
import { Route } from '@solidjs/router'
import NavBar from './ui/components/NavBar.jsx'
import Toast from './ui/components/Toast.jsx'
import Dialog from './ui/components/Dialog.jsx'
import AccountMenu from './ui/components/shell/AccountMenu.jsx'
import ServerMessages from './ui/components/shell/ServerMessages.jsx'
import UpdateNotification from './ui/components/shell/UpdateNotification.jsx'
import TimesUp from './ui/components/shell/TimesUp.jsx'
import NoConnection, { ConnectionBanner } from './ui/components/shell/NoConnection.jsx'
import NotificationToast from './ui/components/shell/NotificationToast.jsx'
import Screensaver from './ui/components/shell/Screensaver.jsx'
import ItemMenuHost from './ui/components/modals/ItemMenuHost.jsx'
import RequestHelpHost from './fork/RequestHelpHost.jsx'
import VersionSwapHost from './fork/VersionSwapHost.jsx'
import { PageStack, isInside } from './app/PageStack.jsx'
import { KEY_MAP } from './app/keys.js'
import { current, router, setRouterHooks } from './app/router.js'
import { focusNav } from './app/focus.js'
import { focusActivePage } from './state/pages.js'
import { Details } from './routes.js'
import * as auth from './state/auth.js'
import * as settings from './state/settings.js'
import { getStore, toast } from './state/store.js'
import { flushSettingsPush } from './state/settingsSync.js'
import { shell, setShellApp } from './state/shell/shellState.js'
import { startIdle, wake } from './state/shell/idle.js'
import { markPopupsRead, pendingPopups } from './state/shell/messages.js'
import { startConnection } from './state/shell/connection.js'
import { releaseVideos, startLifecycle } from './state/shell/lifecycle.js'
import { dismissUpdate, scheduleUpdateCheck } from './state/shell/update.js'
import { requestExit } from './state/shell/exit.js'
import { checkSeerr } from './state/seerr.js'
import { loadSavedThemes, theme } from './ui/theme.js'
import { getPlatform } from './platform.js'
import { activateApp, exitApp } from './utils/appLifecycle.js'
import { setupPlatformLifecycle } from './services/video.js'
import { recheckAccess } from './state/shell/access.js'
import { afterHomeReady } from './utils/homeReady.js'
import { isKidsMode } from './utils/kidsMode.js'
import * as remoteControl from './services/remoteControl.js'
import { offerRemoteSearch } from './pages/Search/remoteSearch.js'

// The page behind the canvas is painted in the theme's background, which shows wherever the canvas
// is clear. The Tizen player clears it, since AVPlay draws under the whole page.
const cssColor = (c) => {
  const ch = (i) => parseInt(c.slice(i, i + 2), 16)
  return `rgba(${ch(1)}, ${ch(3)}, ${ch(5)}, ${(c.length > 7 ? ch(7) : 255) / 255})`
}
const paintPage = (css) => {
  document.documentElement.style.background = css
  document.body.style.background = css
}

// The screens before Home, which draw no nav bar and never get the screensaver.
const GATE_ROUTES = ['/', '/login', '/pin']
const NO_NAV = /^\/(library|genre|genres|favorites|player|trailer|seerr\/browse)(\/|$)/
// Kids Mode refuses these however they're reached, from a home row or a search result too.
const KIDS_BLOCKED = /^\/(seerr|cf\/category|cf\/network)/
// While Time's up shows, Back and the arrows reach nothing behind it.
const SWALLOW = { 8: 1, 27: 1, 461: 1, 10009: 1, 37: 1, 38: 1, 39: 1, 40: 1 }
// The screensaver stays built through its 1s fade out.
const SAVER_FADE_MS = 1000

// Each overlay sits in a container of its own, so it keeps its place in the draw order whenever it
// mounts. Plain modules reach the shell through shellApp() (state/shell/shellState.js).
const Shell = (props) => {
  const store = getStore()
  let exitRef
  let timesUpRef
  const routePath = createMemo(() => router.state.path || '/')
  const [overlay, setOverlay] = createSignal('')
  const [saverBuilt, setSaverBuilt] = createSignal(false)
  const [notes, setNotes] = createSignal({ streamNote: null, remoteNote: null })
  const refs = {}
  let toNav = false
  let fresh = false

  // No nav over the sign-in gates, the player, the game screens or the pages that bring their own
  // header. A trailer only fades it, through store.navVisible.
  const chrome = createMemo(() => store.authenticated && GATE_ROUTES.indexOf(routePath()) < 0 && !NO_NAV.test(routePath()))
  const pageBackground = createMemo(() => {
    const t = theme()
    const playing = routePath().indexOf('/player') === 0
    // The bars around the picture are black, whatever the theme.
    if (playing) return getPlatform() === 'tizen' ? 'transparent' : '#000'
    return cssColor(t.background)
  })
  createEffect(on(pageBackground, paintPage))
  let saverTimer = null
  createEffect(
    on(
      () => shell.saver,
      (on) => {
        clearTimeout(saverTimer)
        if (on) setSaverBuilt(true)
        else saverTimer = setTimeout(() => setSaverBuilt(false), SAVER_FADE_MS)
      },
      { defer: true },
    ),
  )
  onCleanup(() => clearTimeout(saverTimer))

  // A gate, a dialog or Time's up is on screen. The screensaver keeps its own list (state/shell/idle.js).
  const shellBusy = () => GATE_ROUTES.indexOf(routePath()) >= 0 || !!overlay() || shell.timesUp
  const restoreFocus = () => {
    if (shell.timesUp && timesUpRef) timesUpRef.setFocus()
    else if (refs[overlay()]) refs[overlay()].setFocus()
    else if (toNav && chrome() && focusNav()) return
    else focusActivePage()
  }
  const openOverlay = (name, nav) => {
    toNav = !!nav
    setOverlay(name)
  }
  const closeOverlay = () => {
    setOverlay('')
    if (!app.maybeUpdate()) restoreFocus()
  }
  const setNote = (slot, note) => setNotes({ ...untrack(notes), [slot]: note || null })

  // The newly signed-in account goes through the gates from the startup screen, since Home can't
  // be navigated to from Home itself.
  const resumeAs = () => router.to('/', { resume: true }, { inHistory: false })

  const app = {
    $router: router,
    get overlay() {
      return overlay()
    },
    closeOverlay,
    freshStart() {
      fresh = true
    },
    openExit() {
      openOverlay('exit', false)
      if (!exitRef) return
      exitRef.select('cancel')
      exitRef.setFocus()
    },
    onDialog(id) {
      if (overlay() === 'exit' && id === 'exit') {
        releaseVideos()
        exitApp()
      } else closeOverlay()
    },
    openAccount() {
      openOverlay('account', true)
    },
    openMessages(nav = true) {
      openOverlay('messages', nav)
    },
    maybeUpdate() {
      if (!shell.update || overlay() || shell.timesUp || !store.authenticated || GATE_ROUTES.indexOf(routePath()) >= 0) return false
      openOverlay('update', false)
      return true
    },
    // The version counts as seen once closed, so the panel isn't offered again on the way out.
    onUpdateClose() {
      setOverlay('')
      restoreFocus()
      dismissUpdate()
    },
    // Messages the admin set to open the window do, once Home is up and nothing else is.
    maybePopup() {
      if (!pendingPopups().length || shellBusy() || routePath() !== '/home') return
      markPopupsRead()
      app.openMessages(false)
    },
    async onAccountMenu(action, account) {
      closeOverlay()
      if (action === 'close') return
      if (action === 'addUser' || action === 'addServer') return router.to('/login', { mode: action }, { inHistory: false })
      await flushSettingsPush()
      if (action === 'switch') {
        if (await auth.switchUser(account.serverId, account.userId)) return resumeAs()
        toast($L('That account needs to sign in again.'))
      } else if (action === 'signOut') {
        // logout moves to the next saved account when there is one.
        await auth.logout()
        if (store.authenticated) return resumeAs()
      }
      router.to('/login', {}, { inHistory: false })
    },
    onTimesUp() {
      setOverlay('')
      if (routePath().indexOf('/player') === 0) router.to('/home')
    },
    // The account stays saved, so it can be picked again once its hours are back.
    onTimesUpSwitch() {
      auth.leaveSession()
      router.to('/login', {}, { inHistory: false })
    },
    // The connection check found the session gone, so the account signs in again.
    sessionExpired() {
      auth.leaveSession()
      router.to('/login', {}, { inHistory: false })
    },
    // The notification banners: one each for Seerr's stream and a message sent from another client,
    // at the top right.
    showRemoteMessage(text, header) {
      setNote('remoteNote', { key: Date.now(), title: (header && header.trim()) || $L('Remote message'), body: text })
    },
    // The player closed because an admin ended its Silo session, so the screen it returns to says why.
    showEndedOnServer() {
      setNote('remoteNote', { key: Date.now(), title: $L('Playback was ended on the Silo server.') })
    },
    // shortcut: there's no Seerr settings stream (state/seerr.js), so nothing calls this. Call it with
    // the stream's seerrNotification events once there is one.
    showStreamNotification(event) {
      const title = event && typeof event.title === 'string' ? event.title : ''
      const body = event && typeof event.body === 'string' ? event.body : ''
      if (title || body) setNote('streamNote', { key: Date.now(), title, body })
    },
    onNoteDone(slot) {
      setNote(slot, null)
    },
  }
  setShellApp(app)

  setRouterHooks({
    async beforeEach(to) {
      if (KIDS_BLOCKED.test(to.path) && isKidsMode(settings.all())) return '/home'
    },
    afterEach(to) {
      if (to.path === '/home') {
        // The previous account's pages, kept alive in the back history, go once Home shows for the next.
        if (fresh) {
          fresh = false
          router.clearHistory()
        }
        // A Silo sign-in with several household profiles asks who's watching once Home is up, which
        // is after setup and any PIN.
        if (auth.takeHouseholdPick()) app.openAccount()
        else app.maybePopup()
      }
    },
  })

  // Seerr is checked again for each user and settings change.
  createEffect(on([() => store.user, settings.all], () => checkSeerr()))
  const updateGate = createMemo(() => store.authenticated && settings.get('updateNotificationsEnabled') !== false)
  createEffect(on(updateGate, () => scheduleUpdateCheck(), { defer: true }))
  createEffect(
    on(
      () => shell.timesUp,
      (on) => {
        if (on) timesUpRef && timesUpRef.setFocus()
        else restoreFocus()
      },
      { defer: true },
    ),
  )
  createEffect(
    on(
      () => shell.offline,
      (on) => !on && restoreFocus(),
      { defer: true },
    ),
  )

  // Details loads in the background once Home has shown and the remote has been still a moment.
  // Compiling it holds the main thread on webOS for a second or two, which a key press would wait out.
  let keyAt = 0
  const preloadDetails = () => {
    if (GATE_ROUTES.indexOf(routePath()) < 0 && Date.now() - keyAt > 1500) {
      Details.preload().catch((e) => console.warn('[app] details preload', e))
      return
    }
    setTimeout(preloadDetails, 1000)
  }
  // Ahead of the focus manager, so the key that wakes the screensaver goes no further. While Time's
  // up shows, a page that opened under it may have taken focus, so it takes it back first.
  const onKey = (e) => {
    keyAt = Date.now()
    if (shell.timesUp && timesUpRef && !isInside(activeElement(), timesUpRef)) timesUpRef.setFocus()
    if (wake() || (shell.timesUp && SWALLOW[e.keyCode])) {
      e.preventDefault()
      e.stopPropagation()
    }
  }
  onMount(() => {
    loadSavedThemes()
    window.addEventListener('keydown', onKey, true)
    afterHomeReady().then(preloadDetails)
    startIdle()
    startConnection()
    // A Smart Hub tile's title opens once someone is past the gates.
    startLifecycle(() => store.authenticated && !!store.user && !shell.timesUp && GATE_ROUTES.indexOf(routePath()) < 0)
    scheduleUpdateCheck()
    remoteControl.setAppControls({
      current: {
        wakeScreensaver: wake,
        notifyInteraction: wake,
        showMessage: (text, header) => app.showRemoteMessage(text, header),
        goHome: () => {
          if (!store.authenticated || shellBusy()) return
          store.navSection = 'home'
          router.to('/home')
        },
        // A phone's search: Search takes it from offerRemoteSearch, or hears it when already open.
        goToSearch: (search) => {
          wake()
          if (!store.authenticated || shellBusy()) return search.close()
          offerRemoteSearch(search)
          store.navSection = 'search'
          router.to('/search')
        },
        // shortcut: playing and queueing sent from another client do nothing. Wire these to the
        // player and audioPlayer to support remote play.
        playItems() {},
        queueItems() {},
      },
    })
    router.to('/')
  })
  onCleanup(() => window.removeEventListener('keydown', onKey, true))
  // webOS holds an app relaunched with handlesRelaunch in the background until it activates, and the
  // Xbox and Vega hosts send their remotes' keys and network changes through the same setup.
  // shortcut: a sign-in PIN isn't asked for again on relaunch. Add it with the PIN gate.
  onCleanup(
    setupPlatformLifecycle(() => {
      try {
        recheckAccess()
      } finally {
        activateApp()
      }
    }),
  )

  // What no page or nav handled. Back goes back, and asks to exit where there's nowhere to go.
  const onBack = () => {
    if (routePath() === '/home' || !router.back()) requestExit()
    return true
  }
  const keep = (name) => (n) => (refs[name] = n)
  return (
    <view
      width={1920}
      height={1080}
      onBack={onBack}
    >
      {props.children}
      <NavBar show={chrome()} hidden={!store.navVisible} />
      <view id="overNav" width={1920} height={1080} />
      <view>
        <Show when={overlay() === 'account'}>
          <AccountMenu ref={keep('account')} onAccountMenu={app.onAccountMenu} />
        </Show>
      </view>
      <view>
        <Show when={overlay() === 'messages'}>
          <ServerMessages ref={keep('messages')} onClose={closeOverlay} />
        </Show>
      </view>
      <view>
        <Show when={overlay() === 'exit'}>
          <Dialog
            ref={(n) => (exitRef = refs.exit = n)}
            variant="exit"
            title={$L('Exit Moonfin?')}
            message={$L('Are you sure you want to exit?')}
            buttons={[
              { id: 'cancel', label: $L('Cancel') },
              { id: 'exit', label: $L('Exit'), primary: true },
            ]}
            onDialog={app.onDialog}
          />
        </Show>
      </view>
      <view>
        <Show when={overlay() === 'update'}>
          <UpdateNotification ref={keep('update')} onUpdateClose={app.onUpdateClose} />
        </Show>
      </view>
      <ConnectionBanner show={shell.connection !== 'connected' && store.authenticated} />
      <view>
        <Show when={shell.timesUp}>
          <TimesUp ref={(n) => (timesUpRef = n)} onTimesUpSwitch={app.onTimesUpSwitch} />
        </Show>
      </view>
      <view>
        <Show when={shell.offline}>
          <NoConnection />
        </Show>
      </view>
      <ItemMenuHost />
      <RequestHelpHost />
      <VersionSwapHost />
      <Toast />
      <NotificationToast lane="streamNote" note={notes().streamNote} onNoteDone={app.onNoteDone} />
      <NotificationToast lane="remoteNote" note={notes().remoteNote} onNoteDone={app.onNoteDone} />
      <view>
        <Show when={shell.saver || saverBuilt()}>
          <Screensaver visible={shell.saver} />
        </Show>
      </view>
    </view>
  )
}

export default function App() {
  useFocusManager(KEY_MAP)
  return (
    <HashRouter root={Shell}>
      <Route path="*all" component={PageStack} />
    </HashRouter>
  )
}
