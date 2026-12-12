import { A, useLocation } from '@solidjs/router'
import { Portal, Show } from 'solid-js/web'
import { createSignal, onCleanup } from 'solid-js'
import Icon from './Icon.jsx'
import { onMyList, toggleMyList } from '../lib/mylist.js'
import { detailsKey, notePush, withDetails } from '../lib/overlay.js'

// The card that grows over a row after the pointer rests on one, as Netflix does: bigger art, Play,
// Minha lista and details, and a line about the title. One for the whole app.
const [shown, setShown] = createSignal(null)
let armTimer = null
let hideTimer = null

const canHover = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches

export const armPreview = (card, el) => {
  if (!canHover() || !card || (!card.jellyfinId && !card.tmdbId)) return
  clearTimeout(armTimer)
  clearTimeout(hideTimer)
  armTimer = setTimeout(() => {
    const r = el.getBoundingClientRect()
    if (!r.width || r.bottom < 0 || r.top > window.innerHeight) return
    setShown({ card, rect: r, scrollY: window.scrollY })
  }, 550)
}
export const disarmPreview = () => {
  clearTimeout(armTimer)
  hideTimer = setTimeout(() => setShown(null), 180)
}
const keep = () => clearTimeout(hideTimer)
export const closePreview = () => {
  clearTimeout(armTimer)
  setShown(null)
}

export default function Preview() {
  const loc = useLocation()
  const onScroll = () => shown() && Math.abs(window.scrollY - shown().scrollY) > 40 && closePreview()
  window.addEventListener('scroll', onScroll, { passive: true })
  onCleanup(() => window.removeEventListener('scroll', onScroll))
  const box = () => {
    const s = shown()
    const w = Math.min(Math.max(s.rect.width * 1.45, 300), 440)
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, s.rect.left + s.rect.width / 2 - w / 2))
    const top = s.rect.top + window.scrollY - (w * 9) / 16 / 2 + s.rect.height / 2 - 8
    return { w, left, top: Math.max(window.scrollY + 70, top) }
  }
  const meta = (c) => {
    const raw = c.raw || {}
    const score = raw.voteAverage || raw.vote_average || raw.CommunityRating
    return [c.year, c.mediaType === 'tv' ? 'Série' : 'Filme', score ? `★ ${Number(score).toFixed(1)}` : ''].filter(Boolean)
  }
  return (
    <Portal>
      <Show when={shown()}>
        {(s) => (
          <div class="preview" style={{ left: `${box().left}px`, top: `${box().top}px`, width: `${box().w}px` }} onMouseEnter={keep} onMouseLeave={disarmPreview}>
            <A class="preview-art" href={withDetails(loc, detailsKey(s().card))} noScroll onClick={() => (notePush(), setTimeout(closePreview, 0))}>
              <Show when={s().card.image} fallback={<span class="card-fallback">{s().card.title.charAt(0)}</span>}>
                <img src={s().card.image} alt="" />
              </Show>
              <span class="preview-name">{s().card.title}</span>
            </A>
            <div class="preview-body">
              <div class="preview-actions">
                <Show when={s().card.jellyfinId}>
                  <A class="round play" href={`/watch/${s().card.playId || s().card.jellyfinId}`} aria-label="Assistir" title="Assistir" onClick={() => setTimeout(closePreview, 0)}>
                    <Icon name="play" />
                  </A>
                </Show>
                <button class="round" classList={{ on: onMyList(s().card) }} aria-label="Minha lista" title={onMyList(s().card) ? 'Tirar da Minha lista' : 'Adicionar à Minha lista'} onClick={() => toggleMyList(s().card)}>
                  <Icon name={onMyList(s().card) ? 'check' : 'plus'} />
                </button>
                <A class="round more" href={withDetails(loc, detailsKey(s().card))} aria-label="Mais informações" title="Mais informações" noScroll onClick={() => (notePush(), setTimeout(closePreview, 0))}>
                  <Icon name="down" />
                </A>
              </div>
              <div class="preview-meta">
                {meta(s().card).map((m) => (
                  <span>{m}</span>
                ))}
                <Show when={s().card.band}>
                  <span class="chip">{s().card.band.label}</span>
                </Show>
              </div>
              <Show when={s().card.progress > 0}>
                <div class="resume-line" style={{ 'margin-top': '8px' }}>
                  <span class="resume-bar">
                    <i style={{ width: `${Math.round(s().card.progress * 100)}%` }} />
                  </span>
                </div>
              </Show>
              <p class="preview-overview">{s().card.overview}</p>
            </div>
          </div>
        )}
      </Show>
    </Portal>
  )
}
