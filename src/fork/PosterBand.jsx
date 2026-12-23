import { Show, createMemo } from 'solid-js'
import { cssShift, fontFor, textWidth } from '../ui/text.js'
import { helpTarget } from './posterOverlay.js'
import { helpDue } from './requestHelp.js'

// Cabralflix: the band along a poster's bottom (spec §2.4): SOON · dd/mm/yyyy in amber with black text, or the request's
// state in white on its color, with a white progress bar above it while there's a percentage. A SEARCHING… band whose
// help is due (fork/requestHelp.js) adds a hint that holding OK explains it. Drawn inside the art's border.
// Props: `band` (posterOverlay's answer), `item` (the card's item), `w`, `h`, `inset`, `radius`.
const H = 30
const SIZE = 17
const BAR = 6
const HINT = 'Hold OK · Why? / Retry'
const HINT_SIZE = 15
const HINT_H = 28

export default function PosterBand(props) {
  const b = () => props.band
  const room = () => Math.max(0, props.w - 2 * props.inset)
  const y = () => props.h - props.inset - H
  const corner = () => Math.max(0, (props.radius || 0) - props.inset)
  const font = () => fontFor(b().text, 'bold')
  const fit = () => {
    const w = textWidth(b().text, SIZE, 'bold') + 12
    return room() > 0 && w > room() ? room() / w : 1
  }
  const due = createMemo(() => (b().searching ? helpDue(helpTarget(props.item)) : () => false))
  const hintW = () => Math.min(room() - 12, textWidth(HINT, HINT_SIZE, 'bold') + 20)
  return (
    <view>
      <Show when={b().progress != null}>
        <view x={props.inset} y={y() - BAR} width={room()} height={BAR} color="#ffffff40">
          <view width={room() * Math.max(0, Math.min(1, b().progress))} height={BAR} color="#ffffffff" />
        </view>
      </Show>
      <view x={props.inset} y={y()} width={room()} height={H} color={b().fill} borderRadius={[0, 0, corner(), corner()]}>
        <text
          x={room() / 2}
          y={cssShift(SIZE)}
          mountX={0.5}
          fontFamily={font()}
          fontSize={SIZE}
          lineHeight={H}
          letterSpacing={0.6}
          scale={fit()}
          color={b().ink}
        >
          {b().text}
        </text>
      </view>
      <Show when={due()()}>
        <view x={props.inset + 6} y={y() - 8 - HINT_H} width={hintW()} height={HINT_H} borderRadius={HINT_H / 2} color="#000000cc">
          <text
            x={hintW() / 2}
            y={cssShift(HINT_SIZE)}
            mountX={0.5}
            fontFamily={fontFor(HINT, 'bold')}
            fontSize={HINT_SIZE}
            lineHeight={HINT_H}
            maxWidth={hintW() - 8}
            maxLines={1}
            color="#ffffffff"
          >
            {HINT}
          </text>
        </view>
      </Show>
    </view>
  )
}
