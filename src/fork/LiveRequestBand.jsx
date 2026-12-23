import { Show, createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js'
import { cssShift, fontFor, textWidth } from '../ui/text.js'
import { getProgress } from './cabralflixApi.js'
import { isReady } from './requestProgress.js'
import { liveBadge, liveBadgeTarget } from './liveRequestBadge.js'

// Cabralflix: the live strip along the foot of a Requests poster (live_request_badge.dart of the web fork): where an
// approved request stands right now on the homelab's status API, with its time left, green once it can be played.
// It asks every 5 s while `active()` holds, and stops once the title is ready. Nothing shows before the first answer
// or for a request it doesn't follow (fork/liveRequestBadge.js).
// Props: `request` (Seerr's), `x`, `y`, `w`, `h` (the poster's box), `radius`, `active` (accessor, defaults to on).
const POLL_MS = 5000
const H = 30
const SIZE = 15
const LINE = 4
const ICON = 16

export default function LiveRequestBand(props) {
  const target = createMemo(() => liveBadgeTarget(props.request), undefined, {
    equals: (a, b) => (a && a.type) === (b && b.type) && (a && a.tmdbId) === (b && b.tmdbId),
  })
  const [p, setP] = createSignal(null)
  const [now, setNow] = createSignal(Date.now())
  let alive = true
  let timer = null
  let gen = 0
  const active = () => (props.active ? props.active() : true)

  const poll = async (id) => {
    timer = null
    const t = target()
    if (!alive || id !== gen || !t) return
    if (active() && !(typeof document !== 'undefined' && document.hidden)) {
      const got = await getProgress(t.type, t.tmdbId)
      if (!alive || id !== gen) return
      if (got) setP(got)
      if (isReady(got)) return
    }
    timer = setTimeout(() => poll(id), POLL_MS)
  }
  // A new title (or one that stopped needing it) starts over.
  createEffect(
    on(target, () => {
      gen++
      clearTimeout(timer)
      setP(null)
      poll(gen)
    }),
  )
  // The ETA counts down and the busy line moves between answers.
  const clock = setInterval(() => alive && active() && p() && !isReady(p()) && setNow(Date.now()), 1000)
  onCleanup(() => {
    alive = false
    clearTimeout(timer)
    clearInterval(clock)
  })

  const b = createMemo(() => liveBadge(p(), now()))
  const w = () => props.w
  const y = () => props.h - H
  const corner = () => props.radius || 0
  // The label shrinks to fit rather than losing its ETA, as the web fork's FittedBox does.
  const room = (band) => w() - (band.icon ? 42 : 20)
  const fit = (band) => {
    const tw = textWidth(band.label, SIZE, 'bold')
    return tw > room(band) ? room(band) / tw : 1
  }
  // A third of the width sliding across once every three seconds when there's no percent to show.
  const busyX = () => (((now() / 1000) % 3) / 3) * (w() * 1.33) - w() / 3
  return (
    <view x={props.x || 0} y={props.y || 0} width={w()} height={props.h}>
      <Show when={b()}>
        {(band) => (
          <view>
            <Show when={band().bar != null}>
              <view y={y() - LINE} width={w()} height={LINE} color="#0000008a" clipping>
                <view
                  x={band().bar === 'busy' ? Math.max(-w(), busyX()) : 0}
                  width={band().bar === 'busy' ? w() / 3 : w() * band().bar}
                  height={LINE}
                  color="#ffffffff"
                />
              </view>
            </Show>
            <view y={y()} width={w()} height={H} color={band().fill} borderRadius={[0, 0, corner(), corner()]}>
              <Show when={band().icon}>
                <view x={10} y={(H - ICON) / 2} width={ICON} height={ICON} src={band().icon} color="#ffffffff" />
              </Show>
              <text
                x={band().icon ? 32 : 10}
                y={cssShift(SIZE)}
                fontFamily={fontFor(band().label, 'bold')}
                fontSize={SIZE}
                lineHeight={H}
                scale={fit(band())}
                pivotX={0}
                color="#ffffffff"
              >
                {band().label}
              </text>
            </view>
          </view>
        )}
      </Show>
    </view>
  )
}
