import { useLocation, useNavigate, useSearchParams } from '@solidjs/router'
import { Show, createMemo, lazy, onCleanup, onMount } from 'solid-js'
import { Portal } from 'solid-js/web'
import Icon from './Icon.jsx'
import { closePreview } from './Preview.jsx'
import { takePush, withDetails } from '../lib/overlay.js'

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
  const close = () => {
    closePreview()
    if (takePush()) history.back()
    else navigate(withDetails(loc, ''), { replace: true, scroll: false })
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
            <div class="overlay" ref={scroller} onClick={(e) => e.target === e.currentTarget && close()}>
              <div class="overlay-card" role="dialog" aria-modal="true">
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
