import { Dynamic } from '@solidtv/solid'
import { Show } from 'solid-js'
import { setNavHandle } from '../../app/focus.js'
import TextNavBar from '../../fork/TextNavBar.jsx'

// Cabralflix draws only its text nav.
const STYLES = { cabralflix: TextNavBar }

// `show` is App's chrome rule, and `hidden` fades the nav while a full-screen trailer plays. App
// focuses it through the handle, which hands focus to the style on screen.
export default function NavBar(props) {
  let style
  const kind = () => 'cabralflix'
  const handle = {
    available: () => !!props.show && !!style,
    focus: () => style && style.setFocus(),
  }
  setNavHandle(handle)
  if (props.ref) props.ref(handle)
  // A container of its own, so the nav keeps its place under the overlays when it shows after sign-in.
  return (
    <view>
      <Show when={props.show}>
        <Show when={kind()} keyed>
          {(k) => <Dynamic component={STYLES[k]} ref={(n) => (style = n)} hidden={props.hidden} />}
        </Show>
      </Show>
    </view>
  )
}
