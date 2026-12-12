import { A } from '@solidjs/router'
import { Show, createResource } from 'solid-js'
import Icon from './Icon.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import { hrefOf, jfLogo, jfWide, tmdbImage } from '../lib/model.js'

// The big title at the top of a page: its art, logo or name, a line about it, and Play or More info.
export default function Billboard(props) {
  const c = () => props.card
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
      <section class="billboard">
        <div class="billboard-media">
          <Show when={art()}>
            <img src={art()} alt="" fetchpriority="high" />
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
          </div>
          <p class="billboard-overview">{(item() && item().Overview) || c().overview}</p>
          <div class="actions">
            <Show when={c().jellyfinId}>
              <A class="btn btn-primary" href={`/watch/${c().playId || c().jellyfinId}`}>
                <Icon name="play" /> Assistir
              </A>
            </Show>
            <A class="btn btn-gray" href={hrefOf(c())}>
              <Icon name="info" /> Mais informações
            </A>
          </div>
        </div>
      </section>
    </Show>
  )
}
