import { useParams, useSearchParams } from '@solidjs/router'
import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js'
import Billboard from '../components/Billboard.jsx'
import Card, { Tile } from '../components/Card.jsx'
import Row from '../components/Row.jsx'
import TopTen from '../components/TopTen.jsx'
import { categoryPlan, genrePlan, homePlan, networkPlan } from '@shared/fork/rowsModel.js'
import { createContext, loadMore, loadSpec, mapLimit, networkProvider } from '@shared/fork/rowsSource.js'
import { genreByKey, genreByTmdb } from '@shared/fork/genreCatalog.js'
import { checkSeerr } from '@shared/state/seerr.js'
import { isoDay } from '@shared/fork/posterOverlay.js'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import { cardsOf, heroWorthy, isNoiseRow, libraryCard } from '../lib/model.js'
import { rowTitle } from '../lib/i18n.js'
import { loadMyList } from '../lib/mylist.js'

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

const titles = { tv: 'Séries', movie: 'Filmes', genres: 'Gêneros' }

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
  const [myList, setMyList] = createSignal([])
  const [latest, setLatest] = createSignal([])
  // Home's own reads (My List, the newest in the library): the rows and the billboard wait for them, so
  // neither pops in over what's on screen. Other pages have none.
  const [listDone, setListDone] = createSignal(props.plan !== 'home')
  const [latestDone, setLatestDone] = createSignal(props.plan !== 'home')
  const [, bump] = createSignal(0)
  const my = { alive: true, plan: null, got: null, more: {} }
  onCleanup(() => {
    my.alive = false
    clearInterval(my.timer)
  })

  // One entry per row, kept for the row's life (so the browser never draws a row again just because
  // another one arrived); its cards are a signal that "load more" updates.
  const entries = new WeakMap()
  const entryOf = (row) => {
    let c = entries.get(row)
    if (!c) {
      const [cards, setCards] = createSignal(cardsOf(row))
      c = { items: row.items, set: setCards, e: { row, cards } }
      entries.set(row, c)
    } else if (c.items !== row.items) {
      c.items = row.items
      c.set(cardsOf(row))
    }
    return c.e
  }
  // The rows shown: the plan's in order, each only once every row above it has arrived, so a late row
  // never lands above the ones already on screen and pushes them down.
  const rows = createMemo(() => {
    bump()
    const out = []
    if (!listDone()) return out
    for (const list of slots()) {
      if (list == null) break
      list.forEach((row) => !isNoiseRow(row) && out.push(entryOf(row)))
    }
    return out
  })
  // Rows still on their way: placeholders hold their place under the ones shown.
  const waiting = () => pending() && (!slots().length || slots().some((x) => x == null) || !listDone())
  // The billboard's titles: on Home the newest in the library first (they have Assistir), then the
  // first good-looking title of each row, five at most.
  const heroes = createMemo(() => {
    const out = []
    const seen = new Set()
    const add = (c) => {
      if (!c || !c.image || !c.overview || seen.has(c.key) || out.length >= 5) return
      seen.add(c.key)
      out.push(c)
    }
    latest()
      .slice(0, 2)
      .forEach(add)
    for (const r of rows()) {
      if (r.row.type === 'tile' || r.row.type === 'library') continue
      add(r.cards().find((x) => x.image && x.overview && heroWorthy(x.raw) && !seen.has(x.key)))
    }
    return out
  })
  const hero = () => heroes()[0]
  const pageTitle = () => (props.plan === 'network' ? query.name : props.plan === 'genre' ? (genreByKey(params.key) || {}).name : titles[props.plan])

  // My List: the titles marked as favorites, a row on Home under Continue Watching.
  const loadPersonal = async () => {
    if (props.plan !== 'home') return
    const list = await loadMyList().catch(() => [])
    if (!my.alive) return
    setMyList(list)
    setListDone(true)
    const got = await jellyfinApi.api
      .getLatestItems({ IncludeItemTypes: 'Movie,Series', Limit: 24, Fields: 'Overview,ProductionYear', EnableImageTypes: 'Primary,Backdrop,Thumb,Logo' })
      .catch(() => null)
    if (!my.alive) return
    setLatest((Array.isArray(got) ? got : (got && got.Items) || []).map(libraryCard))
    setLatestDone(true)
  }
  const load = async () => {
    loadPersonal()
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
    setSlots(got.slice())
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
      if (my.alive && next.items.length) {
        row.items = row.items.concat(next.items)
        entryOf(row)
      }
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
  // The billboard's place is held from the start; its titles are chosen once the library's newest and
  // the first row are in, so it doesn't change title as the page fills.
  const heroReady = () => latestDone() && (rows().length > 0 || !pending())
  const heroShown = () => withHero() && heroReady() && !!hero()
  return (
    <main>
      <Show when={withHero() && !heroReady()}>
        <div class="billboard inset hero-skeleton" aria-hidden="true" />
      </Show>
      <Show when={heroShown()} fallback={<Show when={!withHero() || heroReady()}><div class="page-top" /></Show>}>
        <Billboard cards={heroes()} />
      </Show>
      <div class="rows">
        <Show when={pageTitle() && (!withHero() || (heroReady() && !hero()))}>
          <h1 class="page-title">{pageTitle()}</h1>
        </Show>
        <For each={rows()}>
          {(r, i) => (
            <>
              {r.row.type === 'tile' && props.plan === 'genres' ? (
                <section class="row">
                  <Show when={r.row.title}>
                    <h2 class="row-title">{rowTitle(r.row.title)}</h2>
                  </Show>
                  <div class="grid">
                    <For each={r.cards()}>{(t) => <Tile card={t} href={tileHref(r.row, t)} />}</For>
                  </div>
                </section>
              ) : r.row.ranked ? (
                <TopTen title={rowTitle(r.row.title)} items={r.cards().map((c, n) => ({ ...c, rank: n + 1 }))} />
              ) : r.row.type === 'tile' ? (
              <Row title={rowTitle(r.row.title)} items={r.cards()}>
                {(t) => <Tile card={t} href={tileHref(r.row, t)} />}
              </Row>
            ) : (
              <Row title={rowTitle(r.row.title)} items={r.cards()} onNearEnd={() => more(r.row)}>
                {(c) => <Card card={c} />}
              </Row>
            )}
              <Show when={i() === 0 && myList().length}>
                <Row title="Minha lista" items={myList()}>
                  {(c) => <Card card={c} />}
                </Row>
              </Show>
            </>
          )}
        </For>
        <Show when={waiting()}>
          <For each={[0, 1, 2]}>
            {() => (
              <section class="row skeleton-row" aria-hidden="true">
                <div class="skel-title" />
                <div class="row-track">
                  <For each={[0, 1, 2, 3, 4, 5, 6]}>{() => <div class="skeleton" />}</For>
                </div>
              </section>
            )}
          </For>
        </Show>
        <Show when={seerrOff()}>
          <p class="empty">O catálogo (Seerr) está fora do ar agora.</p>
        </Show>
      </div>
    </main>
  )
}
