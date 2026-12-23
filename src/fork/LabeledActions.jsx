import { Index, createEffect, createMemo, createSignal, on } from 'solid-js'
import { textWidth } from '../ui/components/details/measure.js'
import { cssShift, uiFont } from '../ui/text.js'
import { holdPress } from '../utils/longPress.js'

// Cabralflix: the details page's actions as labeled pills, the way Netflix and Prime Video lay them out on a TV: every
// button says what it does without being focused. Every button is a quiet gray (Play and Resume a lighter one) and
// only the focused one turns white with dark ink, so focus is never in doubt. The row scrolls sideways to keep the focused pill in view.
// Same props and node as ActionButtons.jsx (buttons, w, held, onAction, onActionLong, onActionFocus, onActionsEdge;
// current(), select(id), selectFirst()), so Details swaps one for the other.
const H = 75
const PILL_H = 62
const GAP = 14
const PAD = 26
const ICON = 30
const ICON_GAP = 12
const SIZE = 23
const DETAIL_SIZE = 19

const iconSrc = (icon) => (icon.indexOf('/') >= 0 ? icon : `icons/d/${icon}.webp`)

export const pillWidth = (b) => {
  const label = textWidth(b.label || '', SIZE, 'bold')
  const detail = b.detail ? 10 + textWidth(b.detail, DETAIL_SIZE, 'bold') : 0
  return Math.round(PAD + (b.icon ? ICON + ICON_GAP : 0) + label + detail + PAD)
}

export default function LabeledActions(props) {
  const [cur, setCur] = createSignal(0)
  const [scroll, setScroll] = createSignal(0)
  const [focused, setFocused] = createSignal(false)
  const buttons = () => props.buttons || []
  const width = () => props.w || 1595
  const font = uiFont('bold')

  const placed = createMemo(() => {
    let x = 0
    return buttons().map((b) => {
      const w = pillWidth(b)
      const p = { x, w }
      x += w + GAP
      return p
    })
  })
  const total = () => {
    const p = placed()
    return p.length ? p[p.length - 1].x + p[p.length - 1].w : 0
  }
  const reveal = () => {
    const b = placed()[cur()]
    if (!b) return
    const max = Math.max(0, total() - width())
    let s = scroll()
    if (b.x - s < 0) s = b.x - 50
    else if (b.x + b.w - s > width()) s = b.x + b.w - width() + 50
    setScroll(Math.max(0, Math.min(max, s)))
  }
  const current = () => buttons()[cur()]
  const notify = () => {
    const b = current()
    if (b && props.onActionFocus) props.onActionFocus(b.id)
  }
  const move = (d) => {
    const next = cur() + d
    if (next < 0 || next >= buttons().length) return false
    setCur(next)
    reveal()
    notify()
    return true
  }
  // Buttons coming and going (a status that landed) keep focus on the same button, not the same position, so an OK
  // never lands on one that slid under it.
  createEffect(
    on(buttons, (list, old) => {
      // A row still hidden (the page's loads haven't settled) starts on its first button once it shows.
      if (props.held) return setCur(0)
      const id = old && old[cur()] && old[cur()].id
      const i = id ? list.findIndex((b) => b.id === id) : -1
      if (i >= 0) setCur(i)
      else if (cur() >= list.length) setCur(Math.max(0, list.length - 1))
    }),
  )
  const hold = holdPress()

  const look = (b, i) => {
    const on = focused() && i === cur()
    if (on) return { fill: '#ffffffff', ink: '#0a0a0cff', sub: '#0a0a0ca6' }
    if (b.primary) return { fill: '#ffffff47', ink: '#ffffffff', sub: '#ffffffb3' }
    return { fill: '#ffffff26', ink: b.active ? '#ff4757ff' : '#ffffffff', sub: '#ffffffa6' }
  }

  return (
    <view
      ref={(n) => {
        n.current = current
        n.select = (id) => {
          const i = buttons().findIndex((b) => b.id === id)
          if (i >= 0) setCur(i)
          reveal()
        }
        n.selectFirst = () => {
          setCur(0)
          setScroll(0)
        }
        if (props.ref) props.ref(n)
      }}
      x={props.x || 0}
      y={props.y || 0}
      width={width()}
      height={H}
      clipping
      alpha={props.held ? 0 : 1}
      onFocusChanged={(has) => {
        setFocused(has)
        if (has) {
          reveal()
          notify()
        } else hold.cancel()
      }}
      onLeft={() => {
        if (!move(-1) && props.onActionsEdge) props.onActionsEdge('left')
        return true
      }}
      onRight={() => {
        if (!move(1) && props.onActionsEdge) props.onActionsEdge('right')
        return true
      }}
      onEnter={() => {
        const b = current()
        if (!b) return true
        if (!b.long) {
          if (props.onAction) props.onAction(b.id)
          return true
        }
        hold.start(b, () => {
          if (props.onActionLong) props.onActionLong(b.id)
        })
        return true
      }}
      onMenu={() => {
        const b = current()
        if (!b || !b.long || !props.onActionLong) return false
        props.onActionLong(b.id)
        return true
      }}
      onEnterRelease={() =>
        hold.end((b) => {
          if (props.onAction) props.onAction(b.id)
        })
      }
    >
      <view x={-scroll()} width={total()} height={H} transition={{ x: { duration: 200, easing: 'ease-out' } }}>
        <Index each={buttons()}>
          {(b, i) => {
            const p = () => placed()[i] || { x: 0, w: 0 }
            const c = () => look(b(), i)
            const textX = () => PAD + (b().icon ? ICON + ICON_GAP : 0)
            return (
              <view x={p().x} y={(H - PILL_H) / 2} width={p().w} height={PILL_H}>
                <view width={p().w} height={PILL_H} borderRadius={PILL_H / 2} color={c().fill} />
                <view
                  alpha={b().icon ? 1 : 0}
                  x={PAD}
                  y={(PILL_H - ICON) / 2}
                  width={ICON}
                  height={ICON}
                  src={b().icon ? iconSrc(b().icon) : undefined}
                  color={c().ink}
                />
                <text x={textX()} y={cssShift(SIZE)} fontFamily={font} fontSize={SIZE} lineHeight={PILL_H} color={c().ink}>
                  {b().label || ' '}
                </text>
                <text
                  alpha={b().detail ? 1 : 0}
                  x={textX() + textWidth(b().label || '', SIZE, 'bold') + 10}
                  y={cssShift(DETAIL_SIZE)}
                  fontFamily={font}
                  fontSize={DETAIL_SIZE}
                  lineHeight={PILL_H}
                  color={c().sub}
                >
                  {b().detail || ' '}
                </text>
              </view>
            )
          }}
        </Index>
      </view>
    </view>
  )
}
