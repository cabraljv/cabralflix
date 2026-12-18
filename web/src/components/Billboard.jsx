import { A, useLocation } from '@solidjs/router'
import { For, Show, createResource, createSignal, onCleanup } from 'solid-js'
import Icon from './Icon.jsx'
import RtScore from './RtScore.jsx'
import { tmdbOf } from './Preview.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import { jfLogo, jfWide, tmdbImage } from '../lib/model.js'
import { detailsKey, notePush, withDetails } from '../lib/overlay.js'

const ROTATE_MS = 9000

// The big title at the top of a page: its art, logo or name, a line about it, and Play or More info.
// Given several, it turns to the next every few seconds, with dots to pick one, and holds still while
// the pointer is on it.
export default function Billboard(props) {
  const loc = useLocation()
  const list = () => props.cards || (props.card ? [props.card] : [])
  const [at, setAt] = createSignal(0)
  const [held, setHeld] = createSignal(false)
  const c = () => list()[at() % Math.max(1, list().length)]
  const timer = setInterval(() => {
    if (!held() && !document.hidden && list().length > 1) setAt((at() + 1) % list().length)
  }, ROTATE_MS)
  onCleanup(() => clearInterval(timer))
  // A title the library has gets its Jellyfin art and logo.
  const [item] = createResource(
    () => c() && c().jellyfinId,
    (id) => jellyfinApi.api.getItem(id).catch(() => null),
  )
  const art = () => (item() && jfWide(item(), 1920)) || tmdbImage(c().raw && (c().raw.backdropPath || c().raw.backdrop_path), 'original') || c().image
  const logo = () => item() && jfLogo(item())
  const meta = () =>
    [
      c().year,
      c().mediaType === 'tv' ? 'Série' : 'Filme',
      c().raw && (c().raw.voteAverage || c().raw.vote_average) ? `★ ${Number(c().raw.voteAverage || c().raw.vote_average).toFixed(1)}` : '',
    ].filter(Boolean)
  return (
    <Show when={c()}>
      <section class="billboard inset" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
        <div class="billboard-media">
          <Show when={art()} keyed>
            <img class="hero-img" src={art()} alt="" fetchpriority="high" />
          </Show>
        </div>
        <div class="billboard-info">
          <Show when={logo()} fallback={<h1 class="billboard-title">{c().title}</h1>}>
            <img class="billboard-logo" src={logo()} alt={c().title} />
          </Show>
          <div class="billboard-meta">
            {meta().map((m) => (
              <span>{m}</span>
            ))}
            <RtScore type={c().mediaType} tmdb={tmdbOf(c())} />
          </div>
          <p class="billboard-overview">{(item() && item().Overview) || c().overview}</p>
          <div class="actions">
            <Show when={c().jellyfinId}>
              <A class="btn btn-primary" href={`/watch/${c().playId || c().jellyfinId}`}>
                <Icon name="play" /> Assistir
              </A>
            </Show>
            <A class="btn btn-gray" href={withDetails(loc, detailsKey(c()))} noScroll onClick={() => notePush()}>
              <Icon name="info" /> <span class="long-label">Mais informações</span><span class="short-label">Detalhes</span>
            </A>
          </div>
        </div>
        <Show when={list().length > 1}>
          <div class="hero-dots">
            <For each={list()}>
              {(_, i) => <button classList={{ on: i() === at() % list().length }} aria-label={`Destaque ${i() + 1}`} onClick={() => setAt(i())} />}
            </For>
          </div>
        </Show>
      </section>
    </Show>
  )
}
