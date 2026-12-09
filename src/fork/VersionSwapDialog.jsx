import { For, Show, createMemo, createSignal, onCleanup } from 'solid-js'
import { cssShift, fontFor, textWidth, uiFont } from '../ui/text.js'
import { hex } from '../ui/color.js'
import { theme } from '../ui/theme.js'
import { holdGuard } from '../ui/components/modals/holdGuard.js'
import { getReleases, swapVersion } from './cabralflixApi.js'
import { currentLine, versionRows } from './versionSwap.js'

// Cabralflix: "Change version" for a library movie. Lists the versions the server's profile accepts (Radarr's
// interactive search, about 10 s), "Automatic" first. OK on one asks to confirm (the file on disk is deleted), the
// confirm starting on Cancel, and Replace sends it; the page then follows the new version's progress. Up and Down pick, Back goes back or closes.
// Props: `target` ({ type, tmdbId, title }), `held`, `onClose()`, `onSwapped(message)`, `ref`.
const W = 1120
const PAD = 40
const ROW_H = 84
const ROWS = 7
const BUTTON_H = 60

export default function VersionSwapDialog(props) {
  const [state, setState] = createSignal('loading')
  const [answer, setAnswer] = createSignal(null)
  const [error, setError] = createSignal('')
  const [cur, setCur] = createSignal(0)
  const [top, setTop] = createSignal(0)
  const [confirmBtn, setConfirmBtn] = createSignal(0)
  const guard = holdGuard(props.held)
  let alive = true
  onCleanup(() => (alive = false))

  const t = props.target || {}
  getReleases(t.type, t.tmdbId).then(
    (a) => {
      if (!alive) return
      setAnswer(a)
      if (!a.supported || !a.current) {
        setError(a.message || 'This title has no file to replace.')
        return setState('error')
      }
      setState('list')
    },
    (e) => {
      if (!alive) return
      setError(`Could not search for versions: ${e.message}`)
      setState('error')
    },
  )

  const rows = createMemo(() => versionRows(answer()))
  const shown = createMemo(() =>
    rows()
      .slice(top(), top() + ROWS)
      .map((r, i) => ({ ...r, at: top() + i, y: i * ROW_H })),
  )
  const move = (d) => {
    const n = Math.max(0, Math.min(rows().length - 1, cur() + d))
    setCur(n)
    if (n < top()) setTop(n)
    else if (n >= top() + ROWS) setTop(n - ROWS + 1)
  }
  const picked = () => rows()[cur()]

  const send = () => {
    const row = picked()
    setState('busy')
    swapVersion(t.type, t.tmdbId, row && row.release).then((r) => {
      if (!alive) return
      if (r.ok) {
        if (props.onSwapped) props.onSwapped(r.message)
        if (props.onClose) props.onClose()
        return
      }
      setError(r.message || 'Could not change the version.')
      setState('error')
    })
  }

  const listY = PAD + 44 + 34 + 40
  const H = () => {
    if (state() === 'list') return listY + Math.min(ROWS, rows().length) * ROW_H + 24 + 28 + PAD
    return listY + 180 + BUTTON_H + PAD
  }
  const accent = () => theme().accent
  const y0 = () => Math.round((1080 - H()) / 2)
  const confirmButtons = [
    { id: 'replace', label: 'Replace' },
    { id: 'cancel', label: 'Cancel' },
  ]
  const placed = createMemo(() => {
    let x = PAD
    return confirmButtons.map((b) => {
      const w = Math.round(56 + textWidth(b.label, 22, 'bold'))
      const out = { ...b, x, w }
      x += w + 16
      return out
    })
  })

  const onEnter = () => {
    if (guard.down()) return true
    const s = state()
    // Replacing deletes the file on the server, so the confirm starts on Cancel.
    if (s === 'list') setState('confirm'), setConfirmBtn(1)
    else if (s === 'confirm') confirmBtn() === 0 ? send() : setState('list')
    else if (s === 'error' && props.onClose) props.onClose()
    return true
  }
  const onBack = () => {
    const s = state()
    if (s === 'confirm') setState('list')
    else if (s !== 'busy' && props.onClose) props.onClose()
    return true
  }
  const message = () => {
    const s = state()
    if (s === 'loading') return 'Searching for other versions… this takes about 10 seconds.'
    if (s === 'busy') return 'Replacing…'
    if (s === 'error') return error()
    const row = picked()
    if (!row) return ''
    return row.release
      ? `Replace the current file with ${row.release.title || row.title} (${row.title})? The current file is deleted now.`
      : 'Block the current version and let the server pick the next best one? The current file is deleted now.'
  }

  return (
    <view
      ref={props.ref}
      width={1920}
      height={1080}
      onUp={() => (state() === 'list' && move(-1), true)}
      onDown={() => (state() === 'list' && move(1), true)}
      onLeft={() => (state() === 'confirm' && setConfirmBtn(0), true)}
      onRight={() => (state() === 'confirm' && setConfirmBtn(1), true)}
      onEnter={onEnter}
      onEnterRelease={() => guard.up()}
      onBack={onBack}
      onKeyPress={() => true}
    >
      <view width={1920} height={1080} color="#000000a6" />
      <view x={(1920 - W) / 2} y={y0()} width={W} height={H()} borderRadius={16} color="#1b1d22fa" border={{ width: 1, color: hex('#ffffff1f') }}>
        <text x={PAD} y={PAD + cssShift(32)} fontFamily={uiFont('bold')} fontSize={32} lineHeight={40} color="#ffffffff">
          Change version
        </text>
        <text x={PAD} y={PAD + 44 + cssShift(22)} fontFamily={fontFor(t.title || '', 'medium')} fontSize={22} lineHeight={30} maxWidth={W - PAD * 2} maxLines={1} color="#ffffffa6">
          {t.title || ''}
        </text>
        <Show when={answer() && answer().current}>
          <text x={PAD} y={PAD + 44 + 34 + cssShift(20)} fontFamily={uiFont()} fontSize={20} lineHeight={28} maxWidth={W - PAD * 2} maxLines={1} color="#ffffff80">
            {`Now: ${currentLine(answer().current)}`}
          </text>
        </Show>

        <Show when={state() === 'list'}>
          <For each={shown()}>
            {(r) => (
              <view x={PAD - 12} y={listY + r.y} width={W - PAD * 2 + 24} height={ROW_H - 8} borderRadius={12} color={cur() === r.at ? '#ffffffff' : '#ffffff12'}>
                <text x={20} y={12 + cssShift(24)} fontFamily={fontFor(r.title, 'bold')} fontSize={24} lineHeight={30} maxWidth={W - PAD * 2 - 16} maxLines={1} color={cur() === r.at ? '#000000ff' : '#ffffffff'}>
                  {r.title}
                </text>
                <text x={20} y={44 + cssShift(18)} fontFamily={fontFor(r.detail)} fontSize={18} lineHeight={24} maxWidth={W - PAD * 2 - 16} maxLines={1} color={cur() === r.at ? '#000000a6' : '#ffffff99'}>
                  {r.detail}
                </text>
              </view>
            )}
          </For>
          <text x={W - PAD} y={H() - PAD - 28 + cssShift(18)} mountX={1} fontFamily={uiFont()} fontSize={18} lineHeight={28} color="#ffffff80">
            {rows().length > 1
              ? `${cur() + 1} of ${rows().length} · within 4K 7 GB/h and 1080p 4 GB/h`
              : 'No other version fits the limits right now'}
          </text>
        </Show>

        <Show when={state() !== 'list'}>
          <text x={PAD} y={listY + cssShift(24)} fontFamily={fontFor(message(), 'medium')} fontSize={24} lineHeight={34} maxWidth={W - PAD * 2} maxLines={4} color={state() === 'error' ? '#ff8a80ff' : '#ffffffe6'}>
            {message()}
          </text>
        </Show>
        <Show when={state() === 'confirm'}>
          <For each={placed()}>
            {(b, i) => (
              <view x={b.x} y={H() - PAD - BUTTON_H} width={b.w} height={BUTTON_H} borderRadius={BUTTON_H / 2} color={confirmBtn() === i() ? (i() === 0 ? accent() : '#ffffffff') : '#ffffff1f'}>
                <text x={b.w / 2} y={cssShift(22)} mountX={0.5} fontFamily={uiFont('bold')} fontSize={22} lineHeight={BUTTON_H} color={confirmBtn() === i() && i() === 1 ? '#000000ff' : '#ffffffff'}>
                  {b.label}
                </text>
              </view>
            )}
          </For>
        </Show>
        <Show when={state() === 'error'}>
          <view x={PAD} y={H() - PAD - BUTTON_H} width={140} height={BUTTON_H} borderRadius={BUTTON_H / 2} color="#ffffffff">
            <text x={70} y={cssShift(22)} mountX={0.5} fontFamily={uiFont('bold')} fontSize={22} lineHeight={BUTTON_H} color="#000000ff">
              Close
            </text>
          </view>
        </Show>
      </view>
    </view>
  )
}
