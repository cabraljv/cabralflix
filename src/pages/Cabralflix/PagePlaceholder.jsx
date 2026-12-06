import { createEffect, on } from 'solid-js'
import { uiFont, faceDy } from '../../ui/text.js'
import { getStore } from '../../state/store.js'
import { router } from '../../app/router.js'
import { focusNav } from '../../app/focus.js'

// Cabralflix: a page still to be built, showing only its title under the nav. `navView` is the nav section it marks
// while on top, `page` PageStack's handle. Up goes to the nav, Back goes back.
export default function PagePlaceholder(props) {
  const store = getStore()
  createEffect(
    on(
      () => !props.page || props.page.active(),
      (active) => {
        if (active && props.navView) store.navSection = props.navView
      },
    ),
  )
  return (
    <view width={1920} height={1080} onUp={() => focusNav()} onBack={() => router.back()}>
      <text fontFamily={uiFont('bold')} fontSize={52} x={96} y={170 + faceDy(52)} lineHeight={62} color="#ffffffff">
        {props.title}
      </text>
    </view>
  )
}
