import { Show, createSignal, onCleanup } from 'solid-js'
import { activeElement } from '@solidtv/solid'
import RequestHelpDialog from './RequestHelpDialog.jsx'
import { setHelpOpener } from './requestHelp.js'
import { focusActivePage } from '../state/pages.js'

// Cabralflix: draws "What is happening" (RequestHelpDialog.jsx) over everything when fork/requestHelp.js opens it, and
// gives focus back to what had it when it closes. App mounts one, beside the card menu's host.
export default function RequestHelpHost() {
  const [open, setOpen] = createSignal(null)
  let node = null
  let back = null
  const close = () => {
    const el = back
    back = null
    setOpen(null)
    if (el && el.parent && el.setFocus) el.setFocus()
    else focusActivePage()
  }
  setHelpOpener((target, { held }) => {
    back = activeElement()
    setOpen({ target, held: !!held })
    if (node && node.setFocus) node.setFocus()
    return true
  })
  onCleanup(() => setHelpOpener(null))
  return (
    <view>
      <Show when={open()} keyed>
        {(o) => <RequestHelpDialog ref={(n) => (node = n)} target={o.target} held={o.held} onClose={close} />}
      </Show>
    </view>
  )
}
