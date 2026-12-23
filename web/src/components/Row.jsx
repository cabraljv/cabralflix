import { For, Show, createSignal, onMount } from 'solid-js'
import Icon from './Icon.jsx'

// A titled row that scrolls sideways: the wheel, a touch swipe or the arrows page it a screen at a
// time. onNearEnd asks for more when the last few cards come into view.
export default function Row(props) {
  let track
  const [atStart, setAtStart] = createSignal(true)
  const [atEnd, setAtEnd] = createSignal(false)
  const update = () => {
    if (!track) return
    setAtStart(track.scrollLeft < 8)
    const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8
    setAtEnd(end)
    if (props.onNearEnd && track.scrollLeft + track.clientWidth * 2 >= track.scrollWidth) props.onNearEnd()
  }
  const page = (dir) => track && track.scrollBy({ left: dir * (track.clientWidth - 80), behavior: 'smooth' })
  onMount(() => setTimeout(update, 50))
  return (
    <section class="row">
      <Show when={props.title}>
        <h2 class="row-title">{props.title}</h2>
      </Show>
      <div class="row-body">
        <Show when={!atStart()}>
          <button class="row-arrow left" aria-label="Anteriores" onClick={() => page(-1)}>
            <Icon name="left" />
          </button>
        </Show>
        <div class="row-track" ref={track} onScroll={update}>
          <For each={props.items}>{(it) => props.children(it)}</For>
        </div>
        <Show when={!atEnd()}>
          <button class="row-arrow right" aria-label="Próximos" onClick={() => page(1)}>
            <Icon name="right" />
          </button>
        </Show>
      </div>
    </section>
  )
}
