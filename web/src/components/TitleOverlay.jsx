import { useLocation, useNavigate, useSearchParams } from '@solidjs/router'
import { Show, createMemo, lazy, onCleanup, onMount } from 'solid-js'
import { Portal } from 'solid-js/web'
import Icon from './Icon.jsx'
import { closePreview } from './Preview.jsx'
import { takeOrigin, takePush, withDetails } from '../lib/overlay.js'
import { rememberBox } from '../lib/scrollMemory.js'

// Netflix's details open by growing out of the preview (or the card) that was clicked, to the full card in
// ~450 ms with a strong ease-out; without a place to grow from they rise and scale in. Closing shrinks a little and
// fades (150 ms).
const EASE_OUT = 'cubic-bezier(0.215, 0.61, 0.355, 1)'
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const openFrom = (card, overlay) => {
  const from = takeOrigin()
  if (reduced() || !card.animate) return
  overlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' })
  const r = card.getBoundingClientRect()
  if (from && from.width && r.width) {
    const s = from.width / r.width
    card.style.transformOrigin = 'top left'
    card.animate(
      [{ transform: `translate(${from.left - r.left}px, ${from.top - r.top}px) scale(${s})`, borderRadius: `${6 / s}px` }, { transform: 'none' }],
      { duration: 450, easing: EASE_OUT },
    )
  } else {
    card.animate([{ transform: 'translateY(24px) scale(0.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: EASE_OUT })
  }
}

const Title = lazy(() => import('../pages/Title.jsx'))

// A title's page over the page it was opened from (?t=). "item:<id>[|movie:<tmdb>]" or "movie:<tmdb>".
const parse = (t) => {
  const [main, extra] = String(t || '').split('|')
  const [kind, id] = main.split(':')
  if (!id) return null
  if (kind === 'item') {
    const [mtype, tmdb] = (extra || '').split(':')
    return { id, mtype: mtype || undefined, tmdb: tmdb || undefined }
  }
  if (kind === 'movie' || kind === 'tv') return { id, type: kind }
  return null
}

export default function TitleOverlay() {
  const [q] = useSearchParams()
  const loc = useLocation()
  const navigate = useNavigate()
  const target = createMemo(() => parse(q.t))
  let scroller
  let cardEl
  let closing = false
  const leave = () => {
    closing = false
    if (takePush()) history.back()
    else navigate(withDetails(loc, ''), { replace: true, scroll: false })
  }
  const close = () => {
    closePreview()
    if (closing) return
    if (reduced() || !scroller || !scroller.animate) return leave()
    closing = true
    scroller.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' })
    if (cardEl) cardEl.animate([{ transform: 'none' }, { transform: 'scale(0.96)' }], { duration: 150, easing: 'ease-in', fill: 'forwards' })
    setTimeout(leave, 150)
  }
  const open = (key, extra) => {
    const m = /tmdb=(\d+)&type=(movie|tv)/.exec(extra || '')
    navigate(withDetails(loc, m ? `${key}|${m[2]}:${m[1]}` : key), { replace: true, scroll: false })
  }
  const onKey = (e) => e.key === 'Escape' && target() && !document.querySelector('.backdrop') && close()
  onMount(() => window.addEventListener('keydown', onKey))
  onCleanup(() => {
    window.removeEventListener('keydown', onKey)
    document.body.style.overflow = ''
  })
  return (
    <Show when={target()} keyed>
      {(t) => {
        document.body.style.overflow = 'hidden'
        onCleanup(() => (document.body.style.overflow = ''))
        return (
          <Portal>
            <div
              class="overlay"
              ref={(el) => {
                scroller = el
                onCleanup(rememberBox(el, q.t))
              }}
              onClick={(e) => e.target === e.currentTarget && close()}>
              <div
                class="overlay-card"
                role="dialog"
                aria-modal="true"
                ref={(el) => {
                  cardEl = el
                  queueMicrotask(() => el.isConnected && openFrom(el, scroller))
                }}
              >
                <button class="overlay-close" aria-label="Fechar" onClick={close}>
                  <Icon name="close" />
                </button>
                <Title modal id={t.id} type={t.type} tmdb={t.tmdb} mtype={t.mtype} onOpen={open} scrollTop={() => scroller && (scroller.scrollTop = 0)} />
              </div>
            </div>
          </Portal>
        )
      }}
    </Show>
  )
}
