import $L from '../services/i18n.js'
import { For, Show, batch, createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js'
import Spinner from '../ui/components/Spinner.jsx'
import SeerrMediaRow, { CORE_GAP } from '../ui/components/seerr/SeerrMediaRow.jsx'
import DiscoverRow from '../pages/Seerr/DiscoverRow.jsx'
import SeerrPill from '../ui/components/seerr/SeerrPill.jsx'
import { SCRIM, cachedRequestsBadge, discoverSizes, placePills, readRequestsBadge, tileCards } from '../pages/Seerr/Discover.jsx'
import { openSeerrItem, openSeerrShortcut } from '../pages/Seerr/seerrModels.js'
import { posterMarks } from '../ui/components/seerr/look.js'
import { modernCard } from '../ui/components/home/cards.js'
import { modernCardMetrics, homeRowSpacing } from '../ui/components/home/modernCardLayout.js'
import { keyed } from '../ui/components/library/pageKit.js'
import { fontFor, uiFont, cssShift } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { tier } from '../ui/tier.js'
import { getPlatform } from '../platform.js'
import { focusNav } from '../app/focus.js'
import { router } from '../app/router.js'
import { getStore } from '../state/store.js'
import { routeForItem } from '../state/libraryRoutes.js'
import * as settings from '../state/settings.js'
import { checkSeerr, seerrState } from '../state/seerr.js'
import * as seerrApi from '../services/seerrApi.js'
import { isMdblistEnabled } from '../services/mdblistApi.js'
import { normalizeMediaItem } from '../utils/seerrHomeRows.js'
import { posterOverlay } from './posterOverlay.js'
import { genreByTmdb } from './genreCatalog.js'
import { genreRoute, networkRoute } from './cabralflix.js'
import { createContext, loadMore, loadSpec, mapLimit } from './rowsSource.js'

// Cabralflix: a page of rows like the web fork's Seerr pages (Home, Movies/Series, a network, a genre), drawn the way
// Seerr Discover draws its own: Modern poster rows (SeerrMediaRow) and tile rows (DiscoverRow) over the focused
// title's backdrop. Props:
//   page      PageStack's handle
//   plan      () => specs of fork/rowsModel.js, or a Promise of them (a network page reads its provider first)
//   navView   the nav section the page marks
//   title     a heading over the rows (network and genre pages)
// The rows load in the plan's order, a few at a time, and show as they arrive. Up from the first row goes to the
// Search and Requests pills at the top right (as on Seerr Discover and the web fork's pages), then to the nav. Back
// on a scrolled page goes to the first row first. The requests and Continue Watching rows are read again every 20 s
// while the page shows, and as it comes back, so a request's band keeps up.
const LOAD_CONCURRENCY = 3
const ROWS_TOP = 212
const TITLE_ROOM = 84
const INSET = 134
const PILLS_TOP = 139
const LIVE_ROWS = ['requests', 'resume']
const LIVE_MS = 20000

const withHidden = (card, name, value) => Object.defineProperty(card, name, { value, enumerable: false, writable: true })

// A Seerr title's card, with Home's card model for the art and the overview, and the fork's band.
const seerrCard = (item, i, s, posterW) => {
  const normalized = normalizeMediaItem(item)
  if (item._requestId != null) normalized.Id = `seerr-request-${item._requestId}`
  const m = modernCard(normalized, i, { s, rowKey: 'discover' })
  const title = normalized.Name || ''
  const sub = (m.focusLines && m.focusLines[0]) || ''
  const card = {
    key: item._requestId != null ? `request-${item._requestId}` : `${normalized._seerrMediaType}-${item.id}`,
    idx: i,
    x: i * (posterW + CORE_GAP),
    title,
    titleFont: fontFor(title, 'bold'),
    subtitle: sub,
    subtitleFont: fontFor(sub),
    initial: title.charAt(0),
    image: m.rest,
    wide: m.wide,
    overview: m.overview,
    overviewFont: m.overviewFont,
    marks: posterMarks(normalized._seerrMediaType, item.mediaInfo && item.mediaInfo.status, posterW, s),
    band: posterOverlay(normalized),
  }
  withHidden(card, 'raw', normalized)
  return withHidden(card, 'item', item)
}

// A Jellyfin title's card (Continue Watching): the series' name over an episode's S1:E2.
const libraryCard = (item, i, s, posterW) => {
  const m = modernCard(item, i, { s, rowKey: 'resume' })
  const episode = item.Type === 'Episode'
  const title = (episode && item.SeriesName) || item.Name || ''
  const sub =
    episode && item.ParentIndexNumber != null && item.IndexNumber != null
      ? `S${item.ParentIndexNumber}:E${item.IndexNumber}`
      : item.ProductionYear
        ? String(item.ProductionYear)
        : ''
  const card = {
    key: `lib-${item.Id}`,
    idx: i,
    x: i * (posterW + CORE_GAP),
    title,
    titleFont: fontFor(title, 'bold'),
    subtitle: sub,
    subtitleFont: fontFor(sub),
    initial: title.charAt(0),
    image: m.rest,
    wide: m.wide,
    overview: m.overview,
    overviewFont: m.overviewFont,
    marks: {},
  }
  withHidden(card, 'raw', item)
  return withHidden(card, 'item', item)
}

// A Top 10 card: its place drawn big beside it, so the cards stand further apart to make room for the numeral.
const rankedCard = (card, n, posterW) => {
  const room = Math.round(posterW * 0.62)
  card.x = n * (posterW + CORE_GAP + room) + room
  card.rank = n + 1
  card.rankW = room
  return card
}

// DiscoverRow's tile config for a row of ours.
const tileConfig = (row) => ({ id: row.key, type: row.tileType === 'genre' ? 'genre' : row.tileType === 'shortcut' ? 'shortcut' : 'logo' })

export default function RowsPage(props) {
  const store = getStore()
  const [slots, setSlots] = createSignal([])
  const [pending, setPending] = createSignal(true)
  const [rowIndex, setRowIndex] = createSignal(0)
  const [grows, setGrows] = createSignal({})
  const [backdrop, setBackdrop] = createSignal('')
  const [more, setMore] = createSignal({})
  const [zone, setZone] = createSignal('rows')
  const [pillCur, setPillCur] = createSignal(0)
  const [navAway, setNavAway] = createSignal(false)
  const [badge, setBadge] = createSignal(cachedRequestsBadge())
  const my = { curs: {}, backdropTimer: null, liveTimer: null, alive: true, started: false, focused: false, plan: null, got: null }
  const rowNodes = {}
  let root
  onCleanup(() => {
    my.alive = false
    clearTimeout(my.backdropTimer)
    clearInterval(my.liveTimer)
  })

  const s = () => settings.all()
  const t = () => theme()
  const rowsTop = () => ROWS_TOP + (props.title ? TITLE_ROOM : 0)
  const sizes = createMemo(() => discoverSizes(s().homeRowsPosterSize, s().cardFocusZoom !== false))
  const spacing = createMemo(() => {
    const st = s()
    return { media: homeRowSpacing(st) || 0, tile: homeRowSpacing({ ...st, homeRowsStyle: 'v1' }) }
  })
  const look = createMemo(() => {
    const platform = getPlatform()
    const st = s()
    const m = modernCardMetrics({ posterSize: st.homeRowsPosterSize })
    return {
      inset: INSET,
      titleSize: platform === 'webos' ? 29 : platform === 'tizen' ? 26 : 28,
      itemsBottom: platform === 'tizen' ? 20 : 24,
      openMs: tier.legacy ? 0 : { extraSlow: 450, slow: 300, medium: 180, fast: 90 }[st.modernCardTransitionSpeed] || 0,
      focus: t().focus,
      leftNav: false,
      posterW: m.cardWidth,
      posterH: m.imageHeight,
      openW: m.expandedWidth,
      mdb: isMdblistEnabled(st),
    }
  })
  const tileLook = createMemo(() => ({ inset: INSET, sizes: sizes(), leftNav: false, focus: t().focus, zoom: s().cardFocusZoom !== false }))

  // Each row's cards, built again only when its items or the look change.
  const built = {}
  const cardsFor = (row) => {
    const sig = `${JSON.stringify(sizes())}|${look().posterW}`
    const was = built[row.key]
    if (was && was.items === row.items && was.sig === sig) return was.cards
    const st = s()
    const w = look().posterW
    const cards =
      row.type === 'tile'
        ? tileCards(tileConfig(row), row.items, sizes())
        : row.type === 'library'
          ? row.items.map((it, n) => libraryCard(it, n, st, w))
          : row.ranked
            ? row.items.map((it, n) => rankedCard(seerrCard(it, n, st, w), n, w))
            : row.items.map((it, n) => seerrCard(it, n, st, w))
    built[row.key] = { items: row.items, sig, cards }
    return cards
  }
  const rows = createMemo(() => {
    const out = []
    const sz = sizes()
    slots().forEach((list) =>
      (list || []).forEach((row) => {
        const kind = row.type === 'tile' ? 'tile' : 'modern'
        const r = { key: row.key, i: out.length, kind, title: row.title, source: row, cards: cardsFor(row) }
        if (kind === 'modern') {
          r.h = 40 + 10 + sz.posterHeight + 89 + look().itemsBottom
          r.gap = spacing().media
        } else {
          r.h = 49 + sz.tileHeight + 17
          r.gap = spacing().tile
        }
        out.push(r)
      }),
    )
    return out
  })
  const ys = createMemo(() => {
    let y = 0
    const g = grows()
    return rows().map((r) => {
      const at = y
      y += r.h + (g[r.key] || 0) + r.gap
      return at
    })
  })
  const listH = () => {
    const r = rows()
    const n = r.length
    if (!n) return 0
    const last = r[n - 1]
    return ys()[n - 1] + last.h + (grows()[last.key] || 0) + last.gap + 53
  }
  const listScroll = () => {
    if (!rows()[rowIndex()] || rowIndex() === 0) return 0
    return Math.max(0, Math.min(ys()[rowIndex()], listH() - (1080 - rowsTop())))
  }
  const shownRows = createMemo(() => {
    const top = listScroll() - 1080
    const bottom = listScroll() + 2160
    return rows().filter((r) => ys()[r.i] + r.h > top && ys()[r.i] < bottom)
  })
  const list = keyed(shownRows, (r) => `${r.kind}|${r.key}`)

  const pills = createMemo(() => placePills(badge()))
  const showPills = () => seerrState().available && rows().length > 0
  const openPill = (id) => {
    // Search opens on All, so titles already in the library show first.
    if (id === 'search') router.to('/search')
    else router.to('/seerr/requests', { tab: 'requests' })
  }
  const loadBadge = () =>
    readRequestsBadge(seerrApi.getUser().catch(() => null)).then((n) => my.alive && setBadge(n))

  const zoneNode = () => {
    if (zone() === 'pills') return null
    const row = rows()[rowIndex()]
    return (row && rowNodes[row.key]) || null
  }
  const focusZone = () => {
    const el = zoneNode()
    if (el) el.setFocus()
    else if (root) root.setFocus()
  }

  const load = async () => {
    if (my.started) return
    my.started = true
    const seerr = await checkSeerr(!seerrState().available)
    if (!my.alive) return
    if (!seerr.available) {
      setPending(false)
      return
    }
    loadBadge()
    const plan = (await props.plan()) || []
    if (!my.alive) return
    const ctx = createContext()
    const got = new Array(plan.length).fill(null)
    my.plan = plan
    my.got = got
    await mapLimit(plan, LOAD_CONCURRENCY, async (spec, i) => {
      const loaded = await loadSpec(spec, ctx)
      if (!my.alive) return
      got[i] = loaded
      setSlots(got.slice())
      // Focus goes to the plan's first row with something in it, once every row before it has loaded, so a row
      // arriving late never lands above the one focused.
      const waiting = got.findIndex((g) => g === null)
      const first = got.findIndex((g) => g && g.length)
      if (!my.focused && first >= 0 && (waiting < 0 || first < waiting) && (!props.page || props.page.active())) {
        my.focused = true
        setTimeout(() => my.alive && focusZone(), 0)
      }
    })
    if (!my.alive) return
    setPending(false)
    if (!props.page || props.page.active()) startLive()
  }
  const startLive = () => {
    clearInterval(my.liveTimer)
    my.liveTimer = setInterval(() => !document.hidden && refreshLive(), LIVE_MS)
  }

  // The rows that move on their own (requests, Continue Watching) read again. A read that comes back empty keeps
  // what's there, so a failed call doesn't wipe a row.
  const refreshLive = async () => {
    if (!my.plan || !my.got || my.refreshing) return
    my.refreshing = true
    const ctx = createContext()
    await Promise.all(
      my.plan.map(async (spec, i) => {
        if (LIVE_ROWS.indexOf(spec.kind) < 0) return
        const fresh = await loadSpec(spec, ctx)
        if (!my.alive || !fresh || !fresh.length || !fresh.some((r) => r && r.items && r.items.length)) return
        my.got[i] = fresh
      }),
    )
    my.refreshing = false
    if (my.alive) setSlots(my.got.slice())
  }

  const onRowMore = async (i) => {
    const r = rows()[i]
    if (!r || !r.source.more || more()[r.key]) return
    const row = r.source
    if (row.page >= row.totalPages) return
    setMore({ ...more(), [r.key]: true })
    try {
      const next = await loadMore(row)
      if (my.alive && next.items.length) {
        row.items = row.items.concat(next.items)
        setSlots(slots().slice())
      }
      row.page = next.page
      if (!next.hasMore) row.totalPages = row.page
    } catch (e) {
      console.error(`[cabralflix] more for ${r.key} failed`, e)
    }
    if (my.alive) setMore({ ...more(), [r.key]: false })
  }
  const onRowGrow = (i, h) => {
    const r = rows()[i]
    if (!r || (grows()[r.key] || 0) === h) return
    setGrows({ ...grows(), [r.key]: h })
  }
  // A row loading above the focused one moves it down, and the focus follows it.
  createEffect(
    on(rows, (list) => {
      if (!my.focusKey) return
      const at = list.findIndex((r) => r.key === my.focusKey)
      if (at >= 0 && at !== rowIndex()) setRowIndex(at)
    }),
  )
  const onRowFocus = (i, card) => {
    if (zone() !== 'rows') setZone('rows')
    setRowIndex(i)
    const row = rows()[i]
    if (row) my.focusKey = row.key
    if (row) my.curs[row.key] = card.idx
    if (!row || row.kind === 'tile') return
    const item = card.item
    clearTimeout(my.backdropTimer)
    my.backdropTimer = setTimeout(() => {
      if (row.source.type === 'library') {
        setBackdrop((card.wide && card.wide) || '')
        return
      }
      const path = item && (item.backdrop_path || item.backdropPath)
      if (path) setBackdrop(seerrApi.getImageUrl(path, 'w1280'))
    }, 150)
  }
  const onRowSelect = (i, card) => {
    const row = rows()[i]
    if (!row) return
    const src = row.source
    if (src.type === 'library') {
      const [path, data] = routeForItem(card.item)
      return router.to(path, data)
    }
    if (src.type !== 'tile') return openSeerrItem(router, card.item)
    if (card.kind === 'shortcut') return openSeerrShortcut(router, card.shortcut)
    if (card.kind === 'genre') {
      const it = src.items[card.idx] || {}
      if (it._genreKey) return router.to(genreRoute(it._genreKey))
      const tv = it.mediaType === 'tv'
      const g = genreByTmdb(card.genreId, tv)
      if (g) return router.to(genreRoute(g.key))
      return router.to(`/seerr/browse/genre/${tv ? 'tv' : 'movie'}/${card.genreId}`, { name: card.genreName })
    }
    if (src.tileType === 'studio') return router.to(`/seerr/browse/studio/movie/${card.entryId}`, { name: card.entryName })
    return router.to(networkRoute(card.entryId), { name: card.entryName })
  }

  createEffect(
    on(
      () => !props.page || props.page.active(),
      (a) => {
        if (a && props.navView) store.navSection = props.navView
        clearInterval(my.liveTimer)
        my.liveTimer = null
        if (!a || !my.got) return
        // Back from a title's page: its request may have moved.
        refreshLive()
        loadBadge()
        startLive()
      },
    ),
  )
  onMount(() => {
    if (props.navView) store.navSection = props.navView
    focusZone()
    load()
  })

  const backdropSrc = () => (s().showHomeBackdrop !== false ? backdrop() : '')
  const empty = () => !pending() && !rows().length
  const titleFont = uiFont('bold')
  const noticeFont = uiFont()
  return (
    <view
      ref={root}
      width={1920}
      height={1080}
      color="#101010ff"
      linearGradient={SCRIM}
      forwardFocus={() => {
        setNavAway(false)
        const el = zoneNode()
        if (!el) return false
        el.setFocus()
        return true
      }}
      onUp={() => {
        if (zone() === 'pills') {
          // The pill stops drawing focused while the nav has it.
          setNavAway(true)
          return focusNav()
        }
        if (rowIndex() > 0) {
          setRowIndex(rowIndex() - 1)
          focusZone()
          return true
        }
        // The pills sit between the rows and the nav, and Up lands on Requests.
        if (showPills()) {
          batch(() => {
            setZone('pills')
            setPillCur(pills().length - 1)
          })
          focusZone()
          return true
        }
        return focusNav()
      }}
      onDown={() => {
        if (zone() === 'pills') {
          batch(() => {
            setZone('rows')
            setRowIndex(0)
          })
          focusZone()
        } else if (rowIndex() < rows().length - 1) {
          setRowIndex(rowIndex() + 1)
          focusZone()
        }
        return true
      }}
      onLeft={() => {
        if (zone() === 'pills' && pillCur() > 0) setPillCur(pillCur() - 1)
        return true
      }}
      onRight={() => {
        if (zone() === 'pills' && pillCur() < pills().length - 1) setPillCur(pillCur() + 1)
        return true
      }}
      onEnter={() => {
        if (zone() === 'pills' && showPills()) openPill(pills()[pillCur()].id)
        return true
      }}
      onBack={() => {
        if (zone() === 'pills') {
          batch(() => {
            setZone('rows')
            setRowIndex(0)
          })
          focusZone()
          return true
        }
        if (rowIndex() > 0) {
          batch(() => setRowIndex(0))
          focusZone()
          return true
        }
        return false
      }}
    >
      <view width={1920} height={1080}>
        <Show when={backdropSrc()}>
          <view width={1920} height={1080} src={backdropSrc()} textureOptions={{ resizeMode: { type: 'cover' } }} linearGradient={SCRIM} />
        </Show>
      </view>
      <view>
        <Show when={props.title}>
          <text x={INSET} y={ROWS_TOP - 4 + cssShift(52)} fontFamily={titleFont} fontSize={52} lineHeight={62} maxWidth={1650} maxLines={1} color="#ffffffff">
            {props.title}
          </text>
        </Show>
      </view>
      <view y={rowsTop()} width={1920} height={1080 - rowsTop()} clipping>
        <view y={-listScroll()} width={1920} height={Math.max(1080, listH())}>
          <For each={list.keys()}>
            {(k) => {
              const r = list.item(k)
              const key = r().key
              let mine
              const keep = (n) => (mine = rowNodes[key] = n)
              onCleanup(() => rowNodes[key] === mine && delete rowNodes[key])
              return r().kind === 'modern' ? (
                <SeerrMediaRow
                  ref={keep}
                  startIndex={my.curs[key] || 0}
                  y={ys()[r().i] || 0}
                  row={r()}
                  rowIndex={r().i}
                  look={look()}
                  onRowFocus={onRowFocus}
                  onRowSelect={onRowSelect}
                  onRowMore={onRowMore}
                  onRowGrow={onRowGrow}
                />
              ) : (
                <DiscoverRow
                  ref={keep}
                  startIndex={my.curs[key] || 0}
                  y={ys()[r().i] || 0}
                  row={{ ...r(), loading: false }}
                  rowIndex={r().i}
                  look={tileLook()}
                  onRowFocus={onRowFocus}
                  onRowSelect={onRowSelect}
                  onRowMore={() => {}}
                />
              )
            }}
          </For>
        </view>
      </view>
      <view>
        <Show when={showPills()}>
          <For each={pills()}>
            {(p) => (
              <SeerrPill
                x={p.x}
                y={PILLS_TOP}
                label={p.label}
                icon={p.icon}
                badge={p.badge}
                focused={zone() === 'pills' && !navAway() && pillCur() === p.i}
                ring={t().focus}
              />
            )}
          </For>
        </Show>
      </view>
      <view>
        <Show when={pending() && !rows().length}>
          <Spinner x={924} y={504} size={72} />
        </Show>
      </view>
      <view>
        <Show when={empty()}>
          <text x={960} y={532 + cssShift(24)} mountX={0.5} fontFamily={noticeFont} fontSize={24} lineHeight={33} color="#888888ff">
            {seerrState().available ? $L('Nothing to show here yet.') : $L('Seerr is not available.')}
          </text>
        </Show>
      </view>
    </view>
  )
}
