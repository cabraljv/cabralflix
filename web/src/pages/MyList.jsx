import { For, Show, createResource } from 'solid-js'
import Card from '../components/Card.jsx'
import { loadMyList } from '../lib/mylist.js'

// Minha lista: the library's favorites and the catalog titles saved for later.
export default function MyList() {
  const [items] = createResource(loadMyList)
  return (
    <main class="page-top">
      <h1 class="page-title">Minha lista</h1>
      <Show when={!items.loading} fallback={<div class="spinner" />}>
        <Show when={items() && items().length} fallback={<p class="empty">Os títulos que você adicionar com o botão + aparecem aqui.</p>}>
          <div class="grid">
            <For each={items()}>{(c) => <Card card={c} />}</For>
          </div>
        </Show>
      </Show>
      <div style={{ height: '60px' }} />
    </main>
  )
}
