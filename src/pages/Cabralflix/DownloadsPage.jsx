import $L from '../../services/i18n.js'
import { For, Show, batch, createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js'
import Spinner from '../../ui/components/Spinner.jsx'
import Dialog from '../../ui/components/Dialog.jsx'
import Keyboard from '../../ui/components/Keyboard.jsx'
import { openNativeInput, usesNativeKeyboard } from '../../ui/components/account/nativeInput.js'
import { fontFor, textReady, textWidth, uiFont } from '../../ui/text.js'
import { theme } from '../../ui/theme.js'
import { hex } from '../../ui/color.js'
import { getStore, toast } from '../../state/store.js'
import { focusNav } from '../../app/focus.js'
import { NAV_VIEW } from '../../fork/cabralflix.js'
import { deleteFromServer, getServerStorage } from '../../fork/cabralflixApi.js'
import {
  SORTS,
  busyKey,
  deleteDialog,
  deleteFailedToast,
  deleteWhat,
  deletedToast,
  diskModel,
  itemKey,
  itemSubtitle,
  itemTitle,
  listRows,
  seasonLabel,
  sizeText,
  sortItems,
  visibleRange,
} from '../../fork/downloadsModel.js'

// Cabralflix: the server's disk and deleting titles, spec §11. Route /cf/downloads, under the text nav.
// From the top: the header (Downloads and Refresh), the disk card (free of total, the three-layer bar and its legend),
// the controls (Filter, the sort chips and the count), the notice for whoever can't delete, and the list. One focus
// root keeps the zone and the row: Left and Right in a row move between the row and its trash button (administrators
// only), Enter on a series opens its seasons, and Up from the header goes to the nav. Only the rows on screen are built.
const X = 96
const W = 1728
const HEADER_Y = 146
const CARD_Y = 232
const CARD_H = 172
const CONTROLS_Y = 432
const CONTROL_H = 60
const NOTICE_Y = 508
const ITEM_H = 120
const SEASON_H = 68
const GAP = 12
const POSTER_W = 60
const POSTER_H = 90
const TRASH = 64
const FILTER_W = 380
const ROW_LAYOUT = { itemH: ITEM_H, seasonH: SEASON_H, gap: GAP }
const COVER = { resizeMode: { type: 'cover' } }
const RING = { width: 3, color: hex('#ffffffff') }
const CLEAR = '#00000000'
const FOCUS_FILL = '#ffffffe6'
const REST_FILL = '#ffffff1a'

export default function DownloadsPage(props) {
  const store = getStore()
  const [data, setData] = createSignal(null)
  const [loading, setLoading] = createSignal(true)
  const [error, setError] = createSignal('')
  const [sort, setSort] = createSignal('size')
  const [filter, setFilter] = createSignal('')
  const [open, setOpen] = createSignal({})
  const [busy, setBusy] = createSignal({})
  const [zone, setZone] = createSignal('list')
  const [ctl, setCtl] = createSignal(1)
  const [cur, setCur] = createSignal(0)
  const [sub, setSub] = createSignal(0)
  const [scroll, setScroll] = createSignal(0)
  const [confirm, setConfirm] = createSignal(null)
  const [typing, setTyping] = createSignal(false)
  const [fontsIn, setFontsIn] = createSignal(0)
  const my = { gen: 0, alive: true }
  let root
  let dialog
  let kb
  onCleanup(() => {
    my.alive = false
    my.gen++
  })

  const t = () => theme()
  const titleFont = uiFont('bold')
  const bodyFont = uiFont()
  const boldFont = uiFont('bold')
  const canDelete = () => !!(data() && data().canDelete)
  const listTop = () => (data() && !data().canDelete ? NOTICE_Y + 52 : NOTICE_Y)
  const listH = () => 1080 - listTop()
  const items = createMemo(() => sortItems(data() ? data().items : [], sort(), filter()))
  const layout = createMemo(() => listRows(items(), open(), ROW_LAYOUT))
  const rows = () => layout().rows
  const disk = createMemo(() => (data() ? diskModel(data().disk, data().items, t().accent, $L) : null))
  // Built with a row's margin past the screen's edges, so a scroll step finds its rows there.
  const shown = createMemo(() => {
    const range = visibleRange(rows(), scroll() - ITEM_H, scroll() + listH() + ITEM_H)
    return rows().slice(range[0], range[1] + 1)
  })
  // Nothing has focus in the page while the dialog or the keyboard is up.
  const idle = () => !confirm() && !typing()

  const load = async () => {
    const gen = ++my.gen
    batch(() => {
      setLoading(true)
      setError('')
    })
    try {
      const next = await getServerStorage()
      if (gen !== my.gen || !my.alive) return
      const first = !data()
      batch(() => {
        setData(next)
        setLoading(false)
        // The focus stays where it was on a reload, as far as the list still reaches.
        const n = rows().length
        if (cur() >= n) setCur(Math.max(0, n - 1))
        if (!canDelete()) setSub(0)
        if (zone() === 'retry' || (first && zone() !== 'header')) setZone(n ? 'list' : 'controls')
        else if (zone() === 'list' && !n) setZone('controls')
      })
      reveal()
    } catch (e) {
      if (gen !== my.gen || !my.alive) return
      const message = (e && e.message) || String(e)
      batch(() => {
        setLoading(false)
        // With a list on screen it stays, and the failure only says so.
        if (data()) toast($L('Could not load the server storage.'))
        else {
          setError(message)
          if (zone() !== 'header') setZone('retry')
        }
      })
    }
  }

  // Keeps the focused row on screen, scrolling just far enough.
  const reveal = () => {
    const r = rows()[cur()]
    if (!r) {
      setScroll(0)
      return
    }
    const h = listH() - 24
    if (r.y < scroll()) setScroll(r.y)
    else if (r.y + r.h > scroll() + h) setScroll(r.y + r.h - h)
  }
  const moveTo = (i) => {
    setCur(i)
    reveal()
  }
  const toggleOpen = (it) => {
    const key = itemKey(it)
    const next = { ...open() }
    if (next[key]) delete next[key]
    else next[key] = true
    setOpen(next)
    reveal()
  }
  const pickSort = (id) => {
    if (id === sort()) return
    batch(() => {
      setSort(id)
      setCur(0)
      setScroll(0)
    })
  }

  // Delete: the dialog, then the call with a spinner in the trash button's place, a toast and a reload. The server
  // takes one delete at a time, so another waits for the first to finish.
  const askDelete = (row) => {
    if (!canDelete() || Object.keys(busy()).length) return
    const season = row.kind === 'season' ? row.season.season : null
    const text = deleteDialog(row.item, season, $L)
    setConfirm({ item: row.item, season, title: text.title, message: text.message })
    if (dialog) dialog.setFocus()
  }
  const onDialog = (id) => {
    const c = confirm()
    setConfirm(null)
    if (root) root.setFocus()
    if (c && id === 'delete') runDelete(c.item, c.season)
  }
  const runDelete = async (it, season) => {
    const key = busyKey(it, season)
    const what = deleteWhat(it, season, $L)
    setBusy({ ...busy(), [key]: true })
    try {
      const done = await deleteFromServer({ kind: it.kind, id: it.id, season })
      if (!my.alive) return
      toast(deletedToast(what, done.freed, $L), 4000)
      await load()
    } catch (e) {
      if (my.alive) toast(deleteFailedToast(what, (e && e.message) || String(e), $L), 5000)
    } finally {
      if (my.alive) {
        const next = { ...busy() }
        delete next[key]
        setBusy(next)
      }
    }
  }

  // The filter: the in-app keyboard over the screen, or the TV's own with Keyboard Style Native.
  const typed = (text) => {
    batch(() => {
      setFilter(text || '')
      setCur(0)
      setScroll(0)
    })
  }
  const closeKeyboard = () => {
    if (!typing()) return
    setTyping(false)
    if (root) root.setFocus()
  }
  const openKeyboard = () => {
    setTyping(true)
    if (usesNativeKeyboard()) {
      const opened = openNativeInput({
        value: filter(),
        rect: { x: X, y: CONTROLS_Y, w: FILTER_W, h: CONTROL_H },
        onChange: (text) => typed(text),
        onClose: () => closeKeyboard(),
      })
      if (!opened) closeKeyboard()
      return
    }
    kb.open({ value: filter() })
    kb.setFocus()
  }

  // The header and the controls, laid out again once the real text widths are in.
  const refreshW = createMemo(() => {
    void fontsIn()
    return Math.round(textWidth($L('Refresh'), 26, 'bold') + 100)
  })
  const controls = createMemo(() => {
    void fontsIn()
    const list = [{ id: 'filter', x: 0, w: FILTER_W }]
    let x = FILTER_W + 16
    SORTS.forEach((s) => {
      const label = $L(s.label)
      const w = Math.round(textWidth(label, 24, 'medium') + 56)
      list.push({ id: s.id, x, w, label, font: fontFor(label, 'medium') })
      x += w + 12
    })
    return { list, countX: x + 16 }
  })
  const countText = () => {
    const n = data() ? data().items.length : 0
    return (n === 1 ? $L('{n} title') : $L('{n} titles')).replace('{n}', n)
  }
  const freeW = createMemo(() => {
    void fontsIn()
    return disk() ? textWidth(disk().free, 40, 'bold') : 0
  })
  const ctlFocused = (i) => idle() && zone() === 'controls' && ctl() === i
  const headerOn = () => idle() && zone() === 'header'
  const retryOn = () => idle() && zone() === 'retry'

  createEffect(
    on(
      () => !props.page || props.page.active(),
      (active) => {
        if (active) store.navSection = NAV_VIEW.downloads
      },
    ),
  )
  onMount(() => {
    // Widths are measured with Roboto, so the header and the chips are laid out again once its faces load.
    textReady().then(() => my.alive && setFontsIn(fontsIn() + 1))
    if (root) root.setFocus()
    load()
  })

  return (
    <view
      ref={root}
      width={1920}
      height={1080}
      onUp={() => {
        const z = zone()
        if (z === 'header') return focusNav()
        if (z === 'controls' || z === 'retry') setZone('header')
        else if (z === 'list') {
          if (cur() > 0) moveTo(cur() - 1)
          else setZone('controls')
        }
        return true
      }}
      onDown={() => {
        const z = zone()
        if (z === 'header') {
          if (data()) setZone('controls')
          else if (error() && !loading()) setZone('retry')
        } else if (z === 'controls') {
          if (rows().length) {
            setZone('list')
            reveal()
          }
        } else if (z === 'list' && cur() < rows().length - 1) moveTo(cur() + 1)
        return true
      }}
      onLeft={() => {
        const z = zone()
        if (z === 'controls' && ctl() > 0) setCtl(ctl() - 1)
        else if (z === 'list' && sub() > 0) setSub(0)
        return true
      }}
      onRight={() => {
        const z = zone()
        if (z === 'controls' && ctl() < controls().list.length - 1) setCtl(ctl() + 1)
        else if (z === 'list' && sub() === 0 && canDelete()) setSub(1)
        return true
      }}
      onEnter={() => {
        const z = zone()
        if (z === 'header' || z === 'retry') load()
        else if (z === 'controls') {
          const c = controls().list[ctl()]
          if (c && c.id === 'filter') openKeyboard()
          else if (c) pickSort(c.id)
        } else if (z === 'list') {
          const r = rows()[cur()]
          if (!r) return true
          if (sub() === 1 && canDelete()) askDelete(r)
          else if (r.kind === 'item' && r.item.kind === 'series') toggleOpen(r.item)
        }
        return true
      }}
    >
      <text x={X} y={HEADER_Y} fontFamily={titleFont} fontSize={48} lineHeight={64} color="#ffffffff">
        {$L('Downloads')}
      </text>
      <view x={X + W - refreshW()} y={HEADER_Y} width={refreshW()} height={CONTROL_H}>
        <view width={refreshW()} height={CONTROL_H} borderRadius={CONTROL_H / 2} color={headerOn() ? FOCUS_FILL : REST_FILL} />
        <view
          alpha={loading() ? 0 : 1}
          x={26}
          y={12}
          width={36}
          height={36}
          src="icons/refresh.webp"
          color={headerOn() ? '#000000ff' : '#ffffffb3'}
        />
        <Show when={loading()}>
          <Spinner x={26} y={12} size={36} />
        </Show>
        <text x={74} y={13} fontFamily={boldFont} fontSize={26} lineHeight={34} color={headerOn() ? '#000000ff' : '#ffffffe6'}>
          {$L('Refresh')}
        </text>
      </view>

      <Show when={!data() && loading()}>
        <Spinner x={924} y={504} size={72} />
      </Show>
      <Show when={!data() && !loading() && !!error()}>
        <text
          x={X}
          y={400}
          maxWidth={W}
          contain="width"
          textAlign="center"
          fontFamily={fontFor(error())}
          fontSize={28}
          lineHeight={40}
          maxLines={4}
          color="#ffffffb3"
        >
          {$L('Could not load the server storage.') + '\n' + error()}
        </text>
        <view x={960 - 110} y={580} width={220} height={CONTROL_H}>
          <view width={220} height={CONTROL_H} borderRadius={CONTROL_H / 2} color={retryOn() ? FOCUS_FILL : REST_FILL} />
          <text x={110} y={13} mountX={0.5} fontFamily={boldFont} fontSize={26} lineHeight={34} color={retryOn() ? '#000000ff' : '#ffffffe6'}>
            {$L('Retry')}
          </text>
        </view>
      </Show>

      <Show when={disk()}>
        {(d) => (
          <view x={X} y={CARD_Y} width={W} height={CARD_H} borderRadius={18} color="#ffffff0f">
            <text x={28} y={22} fontFamily={boldFont} fontSize={40} lineHeight={52} color="#ffffffff">
              {d().free}
            </text>
            <text x={28 + freeW() + 12} y={34} fontFamily={fontFor(d().of)} fontSize={26} lineHeight={36} color="#ffffff99">
              {d().of}
            </text>
            <view x={28} y={88} width={W - 56} height={14} borderRadius={7} color="#ffffff1f" clipping>
              <view width={(W - 56) * d().usedFrac} height={14} color="#ffffff61" />
              <view width={(W - 56) * d().libFrac} height={14} color={d().color} />
            </view>
            <Legend x={28} y={120} model={d()} fontsIn={fontsIn()} />
          </view>
        )}
      </Show>

      <Show when={data()}>
        <view x={X} y={CONTROLS_Y}>
          <For each={controls().list}>
            {(c, i) => {
              const on = () => ctlFocused(i())
              if (c.id === 'filter') {
                const text = () => filter() || $L('Filter')
                return (
                  <view x={c.x} width={c.w} height={CONTROL_H}>
                    <view
                      width={c.w}
                      height={CONTROL_H}
                      borderRadius={CONTROL_H / 2}
                      color={typing() ? '#ffffff2e' : '#ffffff14'}
                      border={{ width: 3, color: hex(on() || typing() ? '#ffffffff' : CLEAR) }}
                    />
                    <view x={20} y={14} width={32} height={32} src="icons/search.webp" color="#ffffffb3" />
                    <text
                      x={62}
                      y={14}
                      fontFamily={fontFor(text())}
                      fontSize={24}
                      lineHeight={32}
                      maxWidth={c.w - 84}
                      maxLines={1}
                      color={filter() ? '#ffffffff' : '#ffffff80'}
                    >
                      {text()}
                    </text>
                  </view>
                )
              }
              const picked = () => sort() === c.id
              return (
                <view x={c.x} width={c.w} height={CONTROL_H}>
                  <view
                    width={c.w}
                    height={CONTROL_H}
                    borderRadius={CONTROL_H / 2}
                    color={picked() ? t().accentA(0.22) : '#ffffff0f'}
                    border={{ width: 1, color: hex(picked() ? t().accentA(0.7) : '#ffffff2e') }}
                  />
                  <view width={c.w} height={CONTROL_H} borderRadius={CONTROL_H / 2} color={CLEAR} border={RING} alpha={on() ? 1 : 0} />
                  <text x={28} y={14} fontFamily={c.font} fontSize={24} lineHeight={32} color={picked() || on() ? '#ffffffff' : '#ffffffa6'}>
                    {c.label}
                  </text>
                </view>
              )
            }}
          </For>
          <text x={controls().countX} y={14} fontFamily={bodyFont} fontSize={24} lineHeight={32} color="#ffffff8a">
            {countText()}
          </text>
        </view>
        <Show when={!canDelete()}>
          <text x={X} y={NOTICE_Y + 4} fontFamily={bodyFont} fontSize={22} lineHeight={30} color="#ffffff8a">
            {$L('Only a Jellyfin administrator can delete.')}
          </text>
        </Show>
      </Show>

      <view x={X - 12} y={listTop() - 12} width={W + 24} height={listH() + 12} clipping>
        <view x={12} y={12 - scroll()} transition={{ y: { duration: 200, easing: 'ease-out' } }}>
          <For each={shown()}>
            {(r) => {
              const focused = () => idle() && zone() === 'list' && rows()[cur()] === r
              return (
                <ListRow
                  row={r}
                  open={!!open()[itemKey(r.item)]}
                  focused={focused()}
                  trashOn={focused() && sub() === 1}
                  canDelete={canDelete()}
                  busy={!!busy()[busyKey(r.item, r.kind === 'season' ? r.season.season : null)]}
                />
              )
            }}
          </For>
        </view>
      </view>

      <view>
        <Show when={confirm()}>
          {(c) => (
            <Dialog
              ref={(n) => (dialog = n)}
              title={c().title}
              message={c().message}
              buttons={[
                { id: 'cancel', label: $L('Cancel') },
                { id: 'delete', label: $L('Delete'), destructive: true },
              ]}
              onDialog={onDialog}
            />
          )}
        </Show>
      </view>
      <Keyboard ref={(n) => (kb = n)} overlay onKeyboardChange={(text) => typed(text)} onKeyboardClose={() => closeKeyboard()} />
    </view>
  )
}

// The disk card's legend: a swatch and its text for the library, everything else and what's free.
function Legend(props) {
  const swatch = (key) => (key === 'lib' ? props.model.color : key === 'other' ? '#ffffff61' : '#ffffff1f')
  const placed = createMemo(() => {
    void props.fontsIn
    let x = 0
    return props.model.legend.map((l) => {
      const at = x
      x += 26 + textWidth(l.text, 22) + 36
      return { key: l.key, text: l.text, x: at }
    })
  })
  return (
    <view x={props.x} y={props.y}>
      <For each={placed()}>
        {(l) => (
          <view x={l.x}>
            <view y={8} width={16} height={16} borderRadius={3} color={swatch(l.key)} />
            <text x={26} y={0} fontFamily={fontFor(l.text)} fontSize={22} lineHeight={32} color="#ffffffb3">
              {l.text}
            </text>
          </view>
        )}
      </For>
    </view>
  )
}

// One row of the list: a title (poster, "Title (year)", the subtitle, its size and a series' expand arrow) or a season
// of an open series, with the trash button for administrators.
function ListRow(props) {
  const r = () => props.row
  const it = () => r().item
  const isItem = () => r().kind === 'item'
  const isSeries = () => isItem() && it().kind === 'series'
  const h = () => r().h
  const size = createMemo(() => (isItem() ? sizeText(it().size, it().total, $L) : sizeText(r().season.size, r().season.total, $L)))
  const trashX = W - 16 - TRASH
  const chevronX = () => (props.canDelete ? trashX - 16 : W - 16) - 40
  const sizeRight = () => (isSeries() ? chevronX() - 12 : props.canDelete ? trashX - 20 : W - 24)
  const sizePx = () => (isItem() ? 26 : 24)
  const sizeWeight = () => (isItem() ? 'bold' : 'regular')
  const textX = 16 + POSTER_W + 20
  const textMax = () => Math.max(200, sizeRight() - textWidth(size().text, sizePx(), sizeWeight()) - 32 - textX)
  const title = () => itemTitle(it())
  const subtitle = () => itemSubtitle(it(), $L)
  const label = () => (isItem() ? '' : seasonLabel(r().season, $L))
  const bodyOn = () => props.focused && !props.trashOn
  const inset = () => (isItem() ? 0 : 16 + POSTER_W)
  return (
    <view y={r().y} width={W} height={h()}>
      <view
        x={inset()}
        width={W - inset()}
        height={h()}
        borderRadius={14}
        color={bodyOn() ? '#ffffff26' : isItem() ? '#ffffff0a' : '#ffffff06'}
        border={{ width: 3, color: hex(bodyOn() ? '#ffffffff' : CLEAR) }}
      />
      <Show when={isItem()}>
        <view x={16} y={(ITEM_H - POSTER_H) / 2} width={POSTER_W} height={POSTER_H} borderRadius={8} color="#ffffff1a" />
        <Show when={it().poster}>
          <view x={16} y={(ITEM_H - POSTER_H) / 2} width={POSTER_W} height={POSTER_H} borderRadius={8} src={it().poster} textureOptions={COVER} />
        </Show>
        <text x={textX} y={22} fontFamily={fontFor(title(), 'bold')} fontSize={30} lineHeight={38} maxWidth={textMax()} maxLines={1} color="#ffffffff">
          {title()}
        </text>
        <text x={textX} y={64} fontFamily={fontFor(subtitle())} fontSize={22} lineHeight={30} maxWidth={textMax()} maxLines={1} color="#ffffff8a">
          {subtitle()}
        </text>
      </Show>
      <Show when={!isItem()}>
        <text x={textX + 24} y={18} fontFamily={fontFor(label())} fontSize={24} lineHeight={32} maxWidth={textMax() - 24} maxLines={1} color="#ffffffb3">
          {label()}
        </text>
      </Show>
      <text
        x={sizeRight()}
        y={isItem() ? (ITEM_H - 34) / 2 : 18}
        mountX={1}
        fontFamily={fontFor(size().text, sizeWeight())}
        fontSize={sizePx()}
        lineHeight={isItem() ? 34 : 32}
        color={size().cloud ? '#ffffff8a' : isItem() ? '#ffffffff' : '#ffffffb3'}
      >
        {size().text}
      </text>
      <Show when={isSeries()}>
        <view
          x={chevronX()}
          y={(ITEM_H - 40) / 2}
          width={40}
          height={40}
          src={props.open ? 'icons/expandLess.webp' : 'icons/expandMore.webp'}
          color="#ffffff8a"
        />
      </Show>
      <Show when={props.canDelete}>
        <view x={trashX} y={(h() - TRASH) / 2} width={TRASH} height={TRASH}>
          <view width={TRASH} height={TRASH} borderRadius={TRASH / 2} color={props.trashOn ? '#d32f2fff' : CLEAR} />
          <view
            alpha={props.busy ? 0 : 1}
            x={(TRASH - 36) / 2}
            y={(TRASH - 36) / 2}
            width={36}
            height={36}
            src="icons/delete.webp"
            color={props.trashOn ? '#ffffffff' : '#ffffffb3'}
          />
          <Show when={props.busy}>
            <Spinner x={(TRASH - 36) / 2} y={(TRASH - 36) / 2} size={36} />
          </Show>
        </view>
      </Show>
    </view>
  )
}
