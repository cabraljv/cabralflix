import { For, createMemo, createSignal } from 'solid-js'
import { over, targets } from '../ui/mouse.js'
import { fontFor, textWidth, faceDy, themeSpacing, uiFont } from '../ui/text.js'
import { focusActivePage } from '../state/pages.js'
import { getStore } from '../state/store.js'
import { router } from '../app/router.js'
import { navVisibility, navEntries, openEntry, badgeText } from '../ui/components/nav/navEntries.js'
import { navClock, friendsTicker, fontsReady, userOpacity } from '../ui/components/nav/navKit.js'
import { navBack } from '../ui/components/nav/navBack.js'
import { focusScroll } from '../ui/components/nav/focusScroll.js'
import NavAvatar from '../ui/components/nav/NavAvatar.jsx'

// Cabralflix: the Netflix-style text nav (spec §1). The avatar at the left opens the account, then the text items left
// aligned (scrolling sideways when they don't fit), and the clock at the right. An item is a pill: white 38% focused,
// white 24% when it's the page on screen (store.navSection), clear otherwise; its text white and bold when focused or
// selected, white 70% otherwise. Cabralflix: the focused pill is white with dark ink. Same box as the classic top bar (y 30, 92 tall), so pages lay out alike.
const ROW_X = 170
const ROW_W = 1570
const H = 60
const PAD = 28
const GAP = 8
const SIZE = 28

// Focus is white with dark ink (as everywhere in the app), so it never looks like the page on screen.
const FOCUS_FILL = '#ffffffff'
const FOCUS_INK = '#0a0a0cff'
const SELECTED_FILL = '#ffffff3d'
const INK = '#ffffffff'
const DIM_INK = '#ffffffb3'

export default function TextNavBar(props) {
  const store = getStore()
  const nav = { $store: store, $router: router }
  const friendsTick = friendsTicker()
  const measured = fontsReady()
  // 0 is the avatar, 1.. the entries.
  const [cur, setCur] = createSignal(1)
  const [open, setOpen] = createSignal(false)
  const [scroll, setScroll] = createSignal(0)
  const nodes = {}

  const vis = createMemo(() => navVisibility(store, friendsTick()))
  const entries = createMemo(() => navEntries(vis()))
  const placed = createMemo(() => {
    measured()
    let x = 0
    const list = entries().map((e, i) => {
      const label = e.badge > 0 ? `${e.label} (${badgeText(e.badge)})` : e.label || ''
      const w = Math.round(PAD * 2 + textWidth(label, SIZE, 'bold'))
      const p = { key: e.key, label, x, w, i: i + 1 }
      x += w + GAP
      return p
    })
    return { list, width: Math.max(0, x - GAP) }
  })
  const selected = createMemo(() => entries().findIndex((e) => e.view && e.view === store.navSection) + 1)
  const isFocused = (i) => open() && cur() === i
  const clock = navClock(() => vis().showClock)

  const keepInView = () => {
    const p = placed().list[cur() - 1]
    if (placed().width <= ROW_W) return setScroll(0)
    if (p) setScroll(focusScroll(p.x, p.w, scroll(), ROW_W, placed().width - ROW_W))
  }
  const onFocusChanged = (has) => {
    setOpen(has)
    if (!has) return
    // The bar enters on the page's own item, else on Home.
    setCur(selected() > 0 ? selected() : 1)
    keepInView()
  }
  const left = () => {
    if (cur() > 0) setCur(cur() - 1)
    keepInView()
    return true
  }
  const right = () => {
    if (cur() < entries().length) setCur(cur() + 1)
    keepInView()
    return true
  }
  const down = () => {
    focusActivePage()
    return true
  }
  const enter = () => {
    if (cur() === 0) openEntry(nav, { action: 'account' })
    else openEntry(nav, entries()[cur() - 1])
    return true
  }
  const back = () => {
    navBack(nav)
    return true
  }
  const focusTarget = () => (cur() === 0 ? nodes.user : nodes[(placed().list[cur() - 1] || {}).key])
  // The mouse: a click opens an item, and while the bar has focus the pointer moves it.
  const pick = (i) => {
    setCur(i)
    keepInView()
  }
  const mouseTargets = () =>
    targets([
      over(nodes.user, 'nav:user', () => (pick(0), enter()), () => open() && pick(0)),
      ...placed().list.map((p) => over(nodes[p.key], `nav:${p.key}`, () => (pick(p.i), enter()), () => open() && pick(p.i))),
    ])

  return (
    <view
      ref={props.ref}
      y={30}
      width={1920}
      height={92}
      alpha={props.hidden ? 0 : 1}
      transition={{ alpha: { duration: 250 } }}
      seasonalZone="nav"
      focusTarget={focusTarget}
      onFocusChanged={onFocusChanged}
      onLeft={left}
      onRight={right}
      onUp={() => true}
      onDown={down}
      onEnter={enter}
      onBack={back}
      mouseTargets={mouseTargets}
    >
      <NavAvatar ref={(n) => (nodes.user = n)} x={62} y={10} focused={isFocused(0)} opacity={userOpacity()} />
      <view x={ROW_X} y={16} width={ROW_W} height={H} clipping>
        <view x={-scroll()} width={placed().width} height={H} transition={{ x: { duration: 150 } }}>
          <For each={placed().list}>
            {(p) => {
              const on = () => isFocused(p.i)
              const sel = () => selected() === p.i
              return (
                <view
                  ref={(n) => (nodes[p.key] = n)}
                  x={p.x}
                  width={p.w}
                  height={H}
                  borderRadius={H / 2}
                  color={on() ? FOCUS_FILL : sel() ? SELECTED_FILL : '#00000000'}
                >
                  <text
                    letterSpacing={themeSpacing()}
                    fontFamily={fontFor(p.label, on() || sel() ? 'bold' : 'medium')}
                    fontSize={SIZE}
                    x={p.w / 2}
                    mountX={0.5}
                    y={(H - SIZE) / 2 + 1.5 + faceDy(SIZE, true)}
                    lineHeight={1}
                    color={on() ? FOCUS_INK : sel() ? INK : DIM_INK}
                  >
                    {p.label}
                  </text>
                </view>
              )
            }}
          </For>
        </view>
      </view>
      <text fontFamily={uiFont('medium')} fontSize={28} x={1872} y={31.5 + faceDy(28)} mountX={1} lineHeight={33} color="#ffffffe6">
        {clock()}
      </text>
    </view>
  )
}
