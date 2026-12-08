import { Match, Switch, createSignal, onCleanup, onMount } from 'solid-js'
import Home from '../pages/Home.jsx'
import RowsPage from './RowsPage.jsx'
import Spinner from '../ui/components/Spinner.jsx'
import { checkSeerr, seerrState } from '../state/seerr.js'
import { isKidsMode } from '../utils/kidsMode.js'
import * as settings from '../state/settings.js'
import { NAV_VIEW, SEERR_HOME } from './cabralflix.js'
import { homePlan } from './rowsModel.js'

// Cabralflix: Home is Seerr's catalog in rows (spec §2, RowsPage with homePlan()), and the library's own Home only
// without Seerr or in Kids Mode. Route /home in place of pages/Home.jsx.
export default function CfHome(props) {
  const wantsSeerr = () => SEERR_HOME && !isKidsMode(settings.all())
  const known = seerrState()
  const [mode, setMode] = createSignal(!wantsSeerr() ? 'library' : known.available ? 'seerr' : 'checking')
  let alive = true
  onCleanup(() => (alive = false))
  onMount(() => {
    if (mode() !== 'checking') return
    checkSeerr(true).then(
      (s) => alive && setMode(s && s.available ? 'seerr' : 'library'),
      () => alive && setMode('library'),
    )
  })
  return (
    <Switch>
      <Match when={mode() === 'seerr'}>
        <RowsPage page={props.page} navView={NAV_VIEW.home} plan={homePlan} />
      </Match>
      <Match when={mode() === 'library'}>
        <Home {...props} />
      </Match>
      <Match when={mode() === 'checking'}>
        <view width={1920} height={1080} color="#101010ff">
          <Spinner x={924} y={504} size={72} />
        </view>
      </Match>
    </Switch>
  )
}
