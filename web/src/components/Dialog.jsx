import { Show, onCleanup, onMount } from 'solid-js'
import { Portal } from 'solid-js/web'

// A modal over the page: Escape or a click outside closes it.
export default function Dialog(props) {
  const onKey = (e) => e.key === 'Escape' && props.onClose && props.onClose()
  onMount(() => {
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
  })
  onCleanup(() => {
    window.removeEventListener('keydown', onKey)
    document.body.style.overflow = ''
  })
  return (
    <Portal>
      <div class="backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose && props.onClose()}>
        <div class="dialog" classList={{ wide: !!props.wide }} role="dialog" aria-modal="true" aria-label={props.title}>
          <Show when={props.title}>
            <h2>{props.title}</h2>
          </Show>
          {props.children}
        </div>
      </div>
    </Portal>
  )
}
