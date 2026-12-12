import { useParams, useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js'
import Billboard from '../components/Billboard.jsx'
import Card, { Tile } from '../components/Card.jsx'
import Row from '../components/Row.jsx'
import { categoryPlan, genrePlan, homePlan, networkPlan } from '@shared/fork/rowsModel.js'
import { createContext, loadMore, loadSpec, mapLimit, networkProvider } from '@shared/fork/rowsSource.js'
import { genreByKey, genreByTmdb } from '@shared/fork/genreCatalog.js'
import { checkSeerr } from '@shared/state/seerr.js'
import { isoDay } from '@shared/fork/posterOverlay.js'
import { cardsOf } from '../lib/model.js'

// The rows the TV app's plans describe (fork/rowsModel.js), loaded the same way (fork/rowsSource.js).
const LIVE = ['requests', 'resume']
const LIVE_MS = 20000

const plans = {
  home: () => homePlan(),
  tv: () => categoryPlan('tv', isoDay(new Date())),
  movie: () => categoryPlan('movie', isoDay(new Date())),
  genres: () => [{ key: 'cf-genres', title: '', kind: 'genreCatalog', filter: 'none' }],
  genre: (p) => {
    const g = genreByKey(p.key)
    return g ? genrePlan(g, isoDay(new Date())) : []
  },
  network: async (p, q) => {
    const id = Number(p.id)
    const name = q.name || (id === 213 ? 'Netflix' : id === 1024 ? 'Prime Video' : 'Network')
    const { provider, region } = await networkProvider(name, createContext())
    return networkPlan({ id, name, provider, region, today: isoDay(new Date()) })
  },
}

const titles = { tv: 'Series', movie: 'Movies', genres: 'Genres' }

// Where a tile opens.
const tileHref = (row, t) => {
  if (t.kind === 'shortcut') return t.key === 'requests' || t.key === 'issues' ? '/requests' : t.key === 'series' ? '/series' : t.key === 'movies' ? '/movies' : '/'
  if (t.kind === 'genre') {
    const it = t.raw || {}
    if (it._genreKey) return `/genre/${encodeURIComponent(it._genreKey)}`
    const tv = it.mediaType === 'tv'
    const g = genreByTmdb(t.genreId, tv)
    return g ? `/genre/${encodeURIComponent(g.key)}` : `/browse/genre/${tv ? 'tv' : 'movie'}/${t.genreId}?name=${encodeURIComponent(t.name)}`
  }
  if (row.tileType === 'studio') return `/browse/studio/movie/${t.entryId}?name=${encodeURIComponent(t.name || '')}`
  return `/network/${t.entryId}?name=${encodeURIComponent(t.name || '')}`
}

export default function Rows(props) {
  const params = useParams()
  const [query] = useSearchParams()
  const [slots, setSlots] = createSignal([])
  const [pending, setPending] = createSignal(true)
  const [seerrOff, setSeerrOff] = createSignal(false)
  const [, bump] = createSignal(0)
  const my = { alive: true, plan: null, got: null, more: {} }
  onCleanup(() => {
    my.alive = false
    clearInterval(my.timer)
  })

  const rows = createMemo(() => {
    bump()
    const out = []
    slots().forEach((list) => (list || []).forEach((row) => out.push({ row, cards: cardsOf(row) })))
    return out
  })
  const hero = createMemo(() => {
    for (const r of rows()) {
      if (r.row.type === 'tile' || r.row.type === 'library') continue
      const c = r.cards.find((x) => x.image && x.overview)
      if (c) return c
    }
    return null
  })
  const pageTitle = () => (props.plan === 'network' ? query.name : props.plan === 'genre' ? (genreByKey(params.key) || {}).name : titles[props.plan])

  const load = async () => {
    const seerr = await checkSeerr().catch(() => null)
    if (!my.alive) return
    if (!seerr || !seerr.available) {
      setSeerrOff(true)
      setPending(false)
      return
    }
    const plan = (await plans[props.plan](params, query)) || []
    const ctx = createContext()
    const got = new Array(plan.length).fill(null)
    my.plan = plan
    my.got = got
    await mapLimit(plan, 3, async (spec, i) => {
      const loaded = await loadSpec(spec, ctx)
      if (!my.alive) return
      got[i] = loaded
      setSlots(got.slice())
    })
    if (!my.alive) return
    setPending(false)
    my.timer = setInterval(refreshLive, LIVE_MS)
  }
  // The rows that move on their own (requests, Continue Watching) are read again while the page shows.
  const refreshLive = async () => {
    if (document.hidden || !my.plan) return
    const ctx = createContext()
    await Promise.all(
      my.plan.map(async (spec, i) => {
        if (LIVE.indexOf(spec.kind) < 0) return
        const fresh = await loadSpec(spec, ctx)
        if (my.alive && fresh && fresh.some((r) => r.items && r.items.length)) my.got[i] = fresh
      }),
    )
    if (my.alive) setSlots(my.got.slice())
  }
  const more = async (row) => {
    if (!row.more || my.more[row.key] || row.page >= row.totalPages) return
    my.more[row.key] = true
    try {
      const next = await loadMore(row)
      if (my.alive && next.items.length) row.items = row.items.concat(next.items)
      row.page = next.page
      if (!next.hasMore) row.totalPages = row.page
      bump((n) => n + 1)
    } catch (e) {
      console.error('[rows] more', e)
    }
    my.more[row.key] = false
  }
  onMount(load)

  const withHero = () => props.plan !== 'genres'
  return (
    <main>
      <Show when={withHero() && hero()} fallback={<div class="page-top" />}>
        <Billboard card={hero()} />
      </Show>
      <div class="rows">
        <Show when={pageTitle() && !(withHero() && hero())}>
          <h1 class="page-title">{pageTitle()}</h1>
        </Show>
        <For each={rows()}>
          {(r) =>
            r.row.type === 'tile' ? (
              <Row title={r.row.title} items={r.cards}>
                {(t) => <Tile card={t} href={tileHref(r.row, t)} />}
              </Row>
            ) : (
              <Row title={r.row.title} items={r.cards} onNearEnd={() => more(r.row)}>
                {(c) => <Card card={c} />}
              </Row>
            )
          }
        </For>
        <Show when={pending() && !rows().length}>
          <div class="spinner" />
        </Show>
        <Show when={seerrOff()}>
          <p class="empty">The catalog (Seerr) is not available right now.</p>
        </Show>
      </div>
    </main>
  )
}
