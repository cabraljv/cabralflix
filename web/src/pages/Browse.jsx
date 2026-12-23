import { useParams, useSearchParams } from '@solidjs/router'
import { For, Show, createEffect, createSignal, on, onCleanup } from 'solid-js'
import Card from '../components/Card.jsx'
import * as seerrApi from '@shared/services/seerrApi.js'
import { seerrCard } from '../lib/model.js'

// A catalog grid: a genre's or a studio's or a network's titles, more as the page scrolls.
export default function Browse() {
  const params = useParams()
  const [query] = useSearchParams()
  const [cards, setCards] = createSignal([])
  const [busy, setBusy] = createSignal(false)
  const my = { page: 0, total: 1, seq: 0 }
  let sentinel
  let observer

  const more = async () => {
    if (busy() || my.page >= my.total) return
    setBusy(true)
    const mine = my.seq
    const page = my.page + 1
    const filters = { page, sortBy: 'popularity.desc' }
    if (params.kind === 'genre') filters.genre = params.id
    else if (params.kind === 'studio') filters.studio = params.id
    else if (params.kind === 'network') filters.network = params.id
    const res = await seerrApi.discoverFiltered(params.type === 'tv' ? 'tv' : 'movie', filters).catch(() => null)
    if (mine !== my.seq) return
    my.page = page
    my.total = (res && res.totalPages) || page
    const seen = new Set(cards().map((c) => c.key))
    const add = ((res && res.results) || []).filter((x) => !x.adult).map((x) => seerrCard({ ...x, mediaType: params.type })).filter((c) => !seen.has(c.key))
    setCards(cards().concat(add))
    setBusy(false)
    // On a tall window one page may not reach the bottom, and the observer only fires on a change,
    // so the next page loads while the end of the grid is still in sight.
    requestAnimationFrame(() => {
      if (sentinel && mine === my.seq && sentinel.getBoundingClientRect().top < window.innerHeight + 600) more()
    })
  }
  createEffect(
    on(
      () => [params.kind, params.type, params.id],
      () => {
        my.seq++
        my.page = 0
        my.total = 1
        setCards([])
        setBusy(false)
        more()
      },
    ),
  )
  const watch = (el) => {
    observer = new IntersectionObserver((e) => e[0].isIntersecting && more(), { rootMargin: '600px' })
    observer.observe(el)
  }
  onCleanup(() => observer && observer.disconnect())

  return (
    <main class="page-top">
      <h1 class="page-title">{query.name || 'Explorar'}</h1>
      <div class="grid">
        <For each={cards()}>{(c) => <Card card={c} />}</For>
      </div>
      <Show when={busy()}>
        <div class="spinner" />
      </Show>
      <div ref={(el) => ((sentinel = el), watch(el))} style={{ height: '1px' }} />
      <div style={{ height: '60px' }} />
    </main>
  )
}
