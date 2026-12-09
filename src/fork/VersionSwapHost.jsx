import { Show, createSignal, onCleanup } from 'solid-js'
import { activeElement } from '@solidtv/solid'
import VersionSwapDialog from './VersionSwapDialog.jsx'
import { setVersionSwapOpener } from './versionSwap.js'
import { focusActivePage } from '../state/pages.js'

// Cabralflix: draws "Change version" (VersionSwapDialog.jsx) over everything when fork/versionSwap.js opens it, and
// gives focus back to what had it when it closes. App mounts one, beside the request help's host.
export default function VersionSwapHost() {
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
  setVersionSwapOpener((target, options) => {
    back = activeElement()
    setOpen({ target, held: options.held !== false, onSwapped: options.onSwapped })
    if (node && node.setFocus) node.setFocus()
    return true
  })
  onCleanup(() => setVersionSwapOpener(null))
  return (
    <view>
      <Show when={open()} keyed>
        {(o) => <VersionSwapDialog ref={(n) => (node = n)} target={o.target} held={o.held} onSwapped={o.onSwapped} onClose={close} />}
      </Show>
    </view>
  )
}
