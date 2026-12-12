import { A } from '@solidjs/router'
import { Show } from 'solid-js'
import { hrefOf } from '../lib/model.js'

// A title's card: wide art, its name over a shade, the request band on top and the watched bar.
export default function Card(props) {
  const c = () => props.card
  return (
    <A href={props.href || hrefOf(c())} class="card" classList={{ poster: !!props.poster }} title={c().title}>
      <Show when={props.poster ? c().poster || c().image : c().image} fallback={<span class="card-fallback">{(c().title || '?').charAt(0)}</span>}>
        <img src={props.poster ? c().poster || c().image : c().image} alt="" loading="lazy" decoding="async" />
      </Show>
      <span class="card-shade" />
      <Show when={c().band}>
        <span class="band" style={{ background: c().band.color, color: c().band.ink }}>
          {c().band.label}
        </span>
      </Show>
      <span class="card-title">
        {c().title}
        <Show when={c().sub}>
          <span class="card-sub">{c().sub}</span>
        </Show>
      </span>
      <Show when={c().progress > 0}>
        <span class="progress">
          <i style={{ width: `${Math.min(100, c().progress * 100)}%` }} />
        </span>
      </Show>
    </A>
  )
}

// A genre, studio or shortcut tile.
export const Tile = (props) => {
  const t = () => props.card
  return (
    <A href={props.href} class="card tile" title={t().name}>
      <Show when={t().image}>
        <img src={t().image} alt="" loading="lazy" />
      </Show>
      <Show when={t().logo} fallback={<span class="tile-name">{String(t().name || '').toUpperCase()}</span>}>
        <img class="tile-logo" src={t().logo} alt={t().name} loading="lazy" />
      </Show>
    </A>
  )
}
