import { For, Show, createMemo, createSignal, onCleanup } from 'solid-js'
import { cssShift, fontFor, textWidth, uiFont } from '../ui/text.js'
import { hex } from '../ui/color.js'
import { theme } from '../ui/theme.js'
import { wrapLines } from '../ui/components/details/measure.js'
import { holdGuard } from '../ui/components/modals/holdGuard.js'
import { getRequestLog, retrySearch } from './cabralflixApi.js'

// Cabralflix: "What is happening" for a request stuck searching (spec §5.5): what Radarr/Sonarr did with it, from the
// status API, with Refresh, Retry search (focused first; starts a new search and shows the answer above the log) and
// Close. Reusable: any page can draw it, or open it through fork/requestHelp.js openRequestHelp(), which the host in
// App does. Up and Down scroll the log, Left and Right pick a button, Back closes.
// Props: `target` ({ type: 'movie'|'tv', tmdbId, title }), `held` (a held OK opened it, so its repeats are dropped),
// `onClose()`, `ref` (the node, to focus).
const W = 960
const PAD = 40
const LOG_SIZE = 21
const LOG_LH = 30
const LOG_LINES = 14
const BUTTON_H = 60
const BUTTONS = [
  { id: 'refresh', label: 'Refresh' },
  { id: 'retry', label: 'Retry search' },
  { id: 'close', label: 'Close' },
]

// The log's paragraphs wrapped to the panel, a blank line between each.
export const logLines = (lines, width = W - PAD * 2) => {
  const out = []
  ;(lines || []).forEach((ln, i) => {
    if (i) out.push('')
    wrapLines(String(ln), LOG_SIZE, 'regular', width).forEach((w) => out.push(w))
  })
  return out
}

export default function RequestHelpDialog(props) {
  const [log, setLog] = createSignal(null)
  const [state, setState] = createSignal('loading')
  const [message, setMessage] = createSignal('')
  const [cur, setCur] = createSignal(1)
  const [top, setTop] = createSignal(0)
  const [busy, setBusy] = createSignal(false)
  const guard = holdGuard(props.held)
  let alive = true
  onCleanup(() => (alive = false))

  const t = props.target || {}
  const load = () => {
    setState('loading')
    getRequestLog(t.type, t.tmdbId).then((answer) => {
      if (!alive) return
      if (!answer) return setState('error')
      setLog(answer)
      setTop(0)
      setState('ready')
    })
  }
  load()

  const lines = createMemo(() => {
    if (state() === 'loading') return ['Loading…']
    if (state() === 'error') return ['Could not reach the request status service.']
    const l = (log() && log().lines) || []
    return l.length ? logLines(l) : ['Nothing recorded for this request yet.']
  })
  const shown = createMemo(() =>
    lines()
      .slice(top(), top() + LOG_LINES)
      .map((text, i) => ({ k: `${top() + i}`, text, y: i * LOG_LH })),
  )
  const msgY = PAD + 44 + 34
  const logY = () => msgY + (message() ? 40 : 0) + 8
  const buttonsY = () => logY() + LOG_LINES * LOG_LH + 28
  const H = () => buttonsY() + BUTTON_H + PAD
  const buttons = createMemo(() => {
    let x = PAD
    return BUTTONS.map((b) => {
      const w = Math.round(56 + textWidth(b.label, 22, 'bold'))
      const out = { ...b, x, w }
      x += w + 16
      return out
    })
  })
  const scrollBy = (n) => setTop(Math.max(0, Math.min(Math.max(0, lines().length - LOG_LINES), top() + n)))

  const press = (id) => {
    if (id === 'close') return props.onClose && props.onClose()
    if (id === 'refresh') return load()
    if (busy()) return
    setBusy(true)
    setMessage('Starting a new search…')
    retrySearch(t.type, t.tmdbId).then((r) => {
      if (!alive) return
      setBusy(false)
      setMessage(r.message || '')
      load()
    })
  }

  const accent = () => theme().accent
  const y0 = () => Math.round((1080 - H()) / 2)
  return (
    <view
      ref={props.ref}
      width={1920}
      height={1080}
      onUp={() => (scrollBy(-3), true)}
      onDown={() => (scrollBy(3), true)}
      onLeft={() => (setCur(Math.max(0, cur() - 1)), true)}
      onRight={() => (setCur(Math.min(BUTTONS.length - 1, cur() + 1)), true)}
      onEnter={() => {
        if (guard.down()) return true
        press(BUTTONS[cur()].id)
        return true
      }}
      onEnterRelease={() => guard.up()}
      onBack={() => {
        if (props.onClose) props.onClose()
        return true
      }}
      onKeyPress={() => true}
    >
      <view width={1920} height={1080} color="#000000a6" />
      <view x={(1920 - W) / 2} y={y0()} width={W} height={H()} borderRadius={16} color="#1b1d22fa" border={{ width: 1, color: hex('#ffffff1f') }}>
        <text x={PAD} y={PAD + cssShift(32)} fontFamily={uiFont('bold')} fontSize={32} lineHeight={40} color="#ffffffff">
          What is happening
        </text>
        <text
          x={PAD}
          y={PAD + 44 + cssShift(22)}
          fontFamily={fontFor(t.title || '', 'medium')}
          fontSize={22}
          lineHeight={30}
          maxWidth={W - PAD * 2}
          maxLines={1}
          color="#ffffffa6"
        >
          {t.title || ''}
        </text>
        <Show when={message()}>
          <text
            x={PAD}
            y={msgY + cssShift(21)}
            fontFamily={fontFor(message(), 'bold')}
            fontSize={21}
            lineHeight={30}
            maxWidth={W - PAD * 2}
            maxLines={1}
            color={accent()}
          >
            {message()}
          </text>
        </Show>
        <view x={PAD - 12} y={logY() - 10} width={W - PAD * 2 + 24} height={LOG_LINES * LOG_LH + 20} borderRadius={10} color="#00000059">
          <For each={shown()}>
            {(ln) => (
              <text x={12} y={10 + ln.y + cssShift(LOG_SIZE)} fontFamily={fontFor(ln.text)} fontSize={LOG_SIZE} lineHeight={LOG_LH} color="#ffffffe6">
                {ln.text}
              </text>
            )}
          </For>
        </view>
        <Show when={lines().length > LOG_LINES}>
          <text
            x={W - PAD}
            y={buttonsY() + 16 + cssShift(18)}
            mountX={1}
            fontFamily={uiFont()}
            fontSize={18}
            lineHeight={28}
            color="#ffffff80"
          >
            {`${top() + 1}-${Math.min(lines().length, top() + LOG_LINES)} of ${lines().length} · Up/Down to scroll`}
          </text>
        </Show>
        <For each={buttons()}>
          {(b, i) => (
            <view
              x={b.x}
              y={buttonsY()}
              width={b.w}
              height={BUTTON_H}
              borderRadius={BUTTON_H / 2}
              color={cur() === i() ? '#ffffffff' : '#ffffff1f'}
              alpha={b.id === 'retry' && busy() ? 0.6 : 1}
            >
              <text
                x={b.w / 2}
                y={cssShift(22)}
                mountX={0.5}
                fontFamily={uiFont('bold')}
                fontSize={22}
                lineHeight={BUTTON_H}
                color={cur() === i() ? '#000000ff' : '#ffffffff'}
              >
                {b.label}
              </text>
            </view>
          )}
        </For>
      </view>
    </view>
  )
}
