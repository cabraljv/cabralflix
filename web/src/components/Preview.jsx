import { A, useLocation } from '@solidjs/router'
import { Portal, Show } from 'solid-js/web'
import { For, createSignal, onCleanup } from 'solid-js'
import Icon from './Icon.jsx'
import RtScore from './RtScore.jsx'
import { onMyList, toggleMyList } from '../lib/mylist.js'
import { detailsKey, notePush, withDetails } from '../lib/overlay.js'

// The card that grows over a row after the pointer rests on one, as Netflix does: bigger art, Play,
// Minha lista and details, and a line about the title. One for the whole app.
// It opens as Netflix's does: from exactly the card's size and place, grown to 1.5x in 250 ms with a strong
// ease-out, and closes shrinking back onto the card as it fades (150 ms).
const [shown, setShown] = createSignal(null)
const [closing, setClosing] = createSignal(false)
let armTimer = null
let hideTimer = null
let closeTimer = null
const OPEN_DELAY_MS = 400
const LEAVE_GRACE_MS = 150
const CLOSE_MS = 150

const canHover = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches

// `center`: the anchor is tall (a Top 10 numeral and poster), so the whole preview is centered on it
// instead of its art lying over a wide card.
export const armPreview = (card, el, { center = false } = {}) => {
  if (!canHover() || !card || (!card.jellyfinId && !card.tmdbId)) return
  clearTimeout(armTimer)
  clearTimeout(hideTimer)
  armTimer = setTimeout(() => {
    const r = el.getBoundingClientRect()
    if (!r.width || r.bottom < 0 || r.top > window.innerHeight) return
    clearTimeout(closeTimer)
    setClosing(false)
    setShown({ card, rect: r, scrollY: window.scrollY, center })
  }, OPEN_DELAY_MS)
}
export const disarmPreview = () => {
  clearTimeout(armTimer)
  clearTimeout(hideTimer)
  hideTimer = setTimeout(() => {
    if (!shown()) return
    setClosing(true)
    closeTimer = setTimeout(() => {
      setShown(null)
      setClosing(false)
    }, CLOSE_MS)
  }, LEAVE_GRACE_MS)
}
const keep = () => {
  clearTimeout(hideTimer)
  if (closing()) {
    clearTimeout(closeTimer)
    setClosing(false)
  }
}
export const closePreview = () => {
  clearTimeout(armTimer)
  clearTimeout(hideTimer)
  clearTimeout(closeTimer)
  setClosing(false)
  setShown(null)
}

// The TMDB id behind a card: a catalog title's own, or a library title's provider id.
export const tmdbOf = (c) => c.tmdbId || (c.raw && c.raw.ProviderIds && Number(c.raw.ProviderIds.Tmdb)) || null

export default function Preview() {
  const loc = useLocation()
  const onScroll = () => shown() && Math.abs(window.scrollY - shown().scrollY) > 40 && closePreview()
  window.addEventListener('scroll', onScroll, { passive: true })
  onCleanup(() => window.removeEventListener('scroll', onScroll))
  // The box's real height, read as it mounts (before it paints), so it centers exactly on the card.
  const [height, setHeight] = createSignal(0)
  const measure = (el) => {
    setHeight(0)
    queueMicrotask(() => el.isConnected && setHeight(el.offsetHeight))
  }
  const box = () => {
    const s = shown()
    // 1.5x the card, as Netflix; over a Top 10 item it covers the whole item (numeral and poster).
    const w = s.center ? Math.max(s.rect.width + 24, 320) : Math.min(Math.max(s.rect.width * 1.5, 300), 560)
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, s.rect.left + s.rect.width / 2 - w / 2))
    const art = (w * 9) / 16
    const min = s.center ? s.rect.height + 24 : 0
    const tall = Math.max(height() || art + 170, min)
    // Centered on the card, never under the nav bar nor past the bottom of the window.
    const cy = s.rect.top + window.scrollY + s.rect.height / 2
    const max = window.scrollY + window.innerHeight - tall - 12
    const top = Math.max(window.scrollY + 70, Math.min(cy - tall / 2, max))
    // Where it starts and ends its animation: the card's own place and size.
    const fx = s.rect.left + s.rect.width / 2 - (left + w / 2)
    const fy = cy - (top + tall / 2)
    const fs = s.center ? Math.min(s.rect.width / w, s.rect.height / tall) : s.rect.width / w
    return { w, left, min: s.center ? tall : 0, top, fx, fy, fs }
  }
  const meta = (c) => {
    const raw = c.raw || {}
    const score = raw.voteAverage || raw.vote_average || raw.CommunityRating
    return [c.year, c.mediaType === 'tv' ? 'Série' : 'Filme', score ? `★ ${Number(score).toFixed(1)}` : ''].filter(Boolean)
  }
  return (
    <Portal>
      <For each={shown() ? [shown()] : []}>
        {(item) => {
          const s = () => item
          return (
          <div
            ref={measure}
            class="preview"
            classList={{ closing: closing() }}
            style={{
              left: `${box().left}px`,
              top: `${box().top}px`,
              width: `${box().w}px`,
              'min-height': box().min ? `${box().min}px` : undefined,
              '--fx': `${box().fx}px`,
              '--fy': `${box().fy}px`,
              '--fs': box().fs,
            }}
            onMouseEnter={keep}
            onMouseLeave={disarmPreview}
          >
            <A class="preview-art" href={withDetails(loc, detailsKey(s().card))} noScroll onClick={(e) => (notePush(e.currentTarget.closest('.preview')), setTimeout(closePreview, 0))}>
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
                <A class="round more" href={withDetails(loc, detailsKey(s().card))} aria-label="Mais informações" title="Mais informações" noScroll onClick={(e) => (notePush(e.currentTarget.closest('.preview')), setTimeout(closePreview, 0))}>
                  <Icon name="down" />
                </A>
              </div>
              <div class="preview-meta">
                {meta(s().card).map((m) => (
                  <span>{m}</span>
                ))}
                <RtScore type={s().card.mediaType} tmdb={tmdbOf(s().card)} />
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
          )
        }}
      </For>
    </Portal>
  )
}
