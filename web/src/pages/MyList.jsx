import { For, Show, createResource } from 'solid-js'
import Card from '../components/Card.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import { libraryCard } from '../lib/model.js'

// My List: every title marked with the My List button.
export default function MyList() {
  const [items] = createResource(async () => {
    const res = await jellyfinApi.api.getItems({ IsFavorite: true, Recursive: true, IncludeItemTypes: 'Movie,Series', SortBy: 'DateCreated', SortOrder: 'Descending', Fields: 'Overview,ProductionYear' })
    return ((res && res.Items) || []).map(libraryCard)
  })
  return (
    <main class="page-top">
      <h1 class="page-title">Minha lista</h1>
      <Show when={!items.loading} fallback={<div class="spinner" />}>
        <Show when={items() && items().length} fallback={<p class="empty">Os títulos que você adicionar com o botão + na página deles aparecem aqui.</p>}>
          <div class="grid">
            <For each={items()}>{(c) => <Card card={c} />}</For>
          </div>
        </Show>
      </Show>
      <div style={{ height: '60px' }} />
    </main>
  )
}
