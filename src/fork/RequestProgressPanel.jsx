import { For, Show, createMemo } from 'solid-js'
import $L from '../services/i18n.js'
import { cssShift, uiFont } from '../ui/text.js'
import { textWidth } from '../ui/components/details/measure.js'
import { PANEL, STEP_LABELS, panelHeight } from './details/requestFlow.js'

// Cabralflix: the request's way to Play on a details page (request_progress_panel.dart of the web fork): the
// Searching / Downloading / Adding / Ready steps with the current one lit, the server's words and a bar. A stuck or
// unreleased request turns amber and says that OK on the primary button explains it, since the TV draws no
// buttons inside the panel (`hint` is the label of the row's button that opens it, or ''). `panel` is requestFlow.progressPanel()'s answer, `tick` a second count that moves the
// bar while it has no value, `accent` the theme's color.
const AMBER = '#f59e0bff'
const DIM = '#ffffff5c'
const STEP_SIZE = 17
const DOT = 18

const alpha = (hex, a) =>
  `${hex.slice(0, 7)}${Math.round(a * 255)
    .toString(16)
    .padStart(2, '0')}`

export default function RequestProgressPanel(props) {
  const p = () => props.panel
  const color = () => (p() && p().warn ? AMBER : props.accent || '#e50914ff')
  const W = PANEL.w
  const inner = W - PANEL.pad * 2

  // Each step's dot, label and the line to the next one, the lines sharing what the labels leave.
  const steps = createMemo(() => {
    const labels = STEP_LABELS.map((l) => $L(l))
    const widths = labels.map((l) => DOT + 6 + textWidth(l, STEP_SIZE, 'medium'))
    const line = Math.max(12, (inner - widths.reduce((a, b) => a + b, 0)) / (labels.length - 1))
    let x = 0
    return labels.map((label, i) => {
      const s = { label, x, w: widths[i], lineX: x + widths[i] + 6, lineW: line - 12 }
      x += widths[i] + line
      return s
    })
  })
  const rows = createMemo(() => {
    const v = p()
    if (!v) return null
    let y = PANEL.pad + PANEL.stepsH + 10
    const title = y
    y += PANEL.titleH
    let sub = null
    if (v.subtitle) {
      sub = y + 2
      y = sub + PANEL.subH
    }
    let bar = null
    if (v.bar) {
      bar = y + 12
      y = bar + PANEL.barH
    }
    const hint = v.warn && props.hint ? y + 8 : null
    return { title, sub, bar, hint, h: panelHeight(v, { hint: !!props.hint }) }
  })
  // An indeterminate bar slides a third of the track along, a step a second.
  const SEG = Math.round(inner / 3)
  const segX = () => ((props.tick || 0) % 5) * ((inner - SEG) / 4)

  return (
    <Show when={p() && rows()}>
      <view x={props.x || 0} y={props.y || 0} width={W} height={rows().h}>
        <view width={W} height={rows().h} borderRadius={14} color="#000000a6" border={{ width: 1.5, color: alpha(color(), 0.5) }} />
        <view x={PANEL.pad} y={PANEL.pad}>
          <For each={steps()}>
            {(s, i) => {
              const done = () => i() < p().step || (i() === p().step && p().ready)
              const on = () => done() || i() === p().step
              return (
                <view x={s.x} width={s.w} height={PANEL.stepsH}>
                  <Show
                    when={done()}
                    fallback={
                      <view
                        x={0}
                        y={(PANEL.stepsH - DOT) / 2}
                        width={DOT}
                        height={DOT}
                        borderRadius={DOT / 2}
                        color={on() ? alpha(color(), 0.25) : '#00000000'}
                        border={{ width: 2, color: on() ? color() : DIM }}
                      />
                    }
                  >
                    <view
                      x={-1}
                      y={(PANEL.stepsH - DOT) / 2 - 1}
                      width={DOT + 2}
                      height={DOT + 2}
                      src="icons/d/core_check_circle.webp"
                      color={color()}
                    />
                  </Show>
                  <text
                    x={DOT + 6}
                    y={(PANEL.stepsH - STEP_SIZE) / 2 + cssShift(STEP_SIZE) - 1}
                    fontFamily={uiFont('medium')}
                    fontSize={STEP_SIZE}
                    color={on() ? '#ffffffff' : DIM}
                  >
                    {s.label}
                  </text>
                  <Show when={i() < STEP_LABELS.length - 1}>
                    <view x={s.w + 6} y={PANEL.stepsH / 2 - 1} width={s.lineW} height={2} color={i() < p().step ? color() : '#ffffff3d'} />
                  </Show>
                </view>
              )
            }}
          </For>
        </view>
        <text
          x={PANEL.pad}
          y={rows().title + cssShift(22)}
          fontFamily={uiFont('bold')}
          fontSize={22}
          color="#ffffffff"
          maxWidth={inner}
          maxLines={1}
        >
          {p().title}
        </text>
        <Show when={rows().sub != null}>
          <text
            x={PANEL.pad}
            y={rows().sub + cssShift(18)}
            fontFamily={uiFont()}
            fontSize={18}
            color="#ffffffb3"
            maxWidth={inner}
            maxLines={1}
          >
            {p().subtitle}
          </text>
        </Show>
        <Show when={rows().bar != null}>
          <view x={PANEL.pad} y={rows().bar} width={inner} height={PANEL.barH} borderRadius={3} color="#ffffff1f">
            <Show
              when={p().bar.determinate}
              fallback={
                <view x={segX()} width={SEG} height={PANEL.barH} borderRadius={3} color={color()} transition={{ x: { duration: 900 } }} />
              }
            >
              <view width={Math.max(PANEL.barH, inner * p().bar.value)} height={PANEL.barH} borderRadius={3} color={color()} />
            </Show>
          </view>
        </Show>
        <Show when={rows().hint != null}>
          <text
            x={PANEL.pad}
            y={rows().hint + cssShift(18)}
            fontFamily={uiFont('medium')}
            fontSize={18}
            color={AMBER}
            maxWidth={inner}
            maxLines={1}
          >
            {$L('Select “{button}” to see why or search again').replace('{button}', props.hint)}
          </text>
        </Show>
      </view>
    </Show>
  )
}
