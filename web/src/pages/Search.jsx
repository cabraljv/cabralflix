import { useSearchParams } from '@solidjs/router'
import { For, Show, createSignal, onCleanup, onMount } from 'solid-js'
import Card from '../components/Card.jsx'
import Icon from '../components/Icon.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import * as seerrApi from '@shared/services/seerrApi.js'
import { libraryCard, seerrCard } from '../lib/model.js'

const NSFW = /\b(sex|porn|erotic|nude|xxx|hentai)\b/i
const keepCatalog = (x) => (x.mediaType === 'movie' || x.mediaType === 'tv') && !x.adult && !NSFW.test(`${x.title || x.name || ''} ${x.overview || ''}`)

// Search: the library first, then what can be requested from the catalog.
export default function Search() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = createSignal(params.q || '')
  const [library, setLibrary] = createSignal([])
  const [catalog, setCatalog] = createSignal([])
  const [busy, setBusy] = createSignal(false)
  let input
  let timer
  let seq = 0
  onCleanup(() => clearTimeout(timer))

  const run = async (text) => {
    const mine = ++seq
    const term = text.trim()
    setParams({ q: term || undefined }, { replace: true })
    if (term.length < 2) {
      setLibrary([])
      setCatalog([])
      return
    }
    setBusy(true)
    const [lib, cat] = await Promise.all([
      jellyfinApi.api.search(term, 60, ['Movie', 'Series']).catch(() => null),
      seerrApi.search(term).catch(() => null),
    ])
    if (mine !== seq) return
    const libItems = ((lib && lib.Items) || []).filter((x) => x.Type === 'Movie' || x.Type === 'Series')
    setLibrary(libItems.map(libraryCard))
    // What the library has shows once, from the library.
    const have = new Set(libItems.map((x) => x.ProviderIds && x.ProviderIds.Tmdb).filter(Boolean).map(String))
    setCatalog(((cat && cat.results) || []).filter(keepCatalog).filter((x) => !have.has(String(x.id))).map(seerrCard))
    setBusy(false)
  }
  const onInput = (e) => {
    setQ(e.currentTarget.value)
    clearTimeout(timer)
    timer = setTimeout(() => run(q()), 300)
  }
  onMount(() => {
    input.focus()
    if (q()) run(q())
  })

  return (
    <main class="page-top">
      <label class="search-bar">
        <Icon name="search" />
        <input ref={input} value={q()} onInput={onInput} placeholder="Títulos, pessoas, gêneros" aria-label="Buscar" />
        <Show when={q()}>
          <button
            aria-label="Limpar"
            onClick={() => {
              setQ('')
              run('')
              input.focus()
            }}
          >
            <Icon name="close" />
          </button>
        </Show>
      </label>
      <Show when={library().length}>
        <h2 class="row-title">Na sua biblioteca</h2>
        <div class="grid" style={{ 'margin-bottom': '32px' }}>
          <For each={library()}>{(c) => <Card card={c} />}</For>
        </div>
      </Show>
      <Show when={catalog().length}>
        <h2 class="row-title">Disponíveis para pedir</h2>
        <div class="grid">
          <For each={catalog()}>{(c) => <Card card={c} />}</For>
        </div>
      </Show>
      <Show when={busy() && !library().length && !catalog().length}>
        <div class="spinner" />
      </Show>
      <Show when={!busy() && q().trim().length >= 2 && !library().length && !catalog().length}>
        <p class="empty">Nada encontrado para "{q().trim()}".</p>
      </Show>
      <div style={{ height: '60px' }} />
    </main>
  )
}
