import { A, useLocation } from '@solidjs/router'
import { Show } from 'solid-js'
import Row from './Row.jsx'
import { armPreview, closePreview, disarmPreview } from './Preview.jsx'
import { detailsKey, notePush, withDetails } from '../lib/overlay.js'

// A ranked row as Netflix and Prime show it: the place in tall outlined numerals, the poster leaning on it.
export default function TopTen(props) {
  const loc = useLocation()
  return (
    <div class="top10">
      <Row title={props.title} items={props.items.slice(0, 10)}>
        {(c) => (
          <A
            href={withDetails(loc, detailsKey(c))}
            noScroll
            class="top10-item"
            title={c.title}
            onMouseEnter={(e) => armPreview(c, e.currentTarget, { center: true })}
            onMouseLeave={disarmPreview}
            onClick={(e) => (setTimeout(closePreview, 0), notePush(document.querySelector('.preview') || e.currentTarget))}
          >
            <svg class="top10-rank" viewBox="0 0 100 150" aria-hidden="true">
              <text x={c.rank === 10 ? 98 : 96} y="142" text-anchor="end" textLength={c.rank === 10 ? 104 : undefined} lengthAdjust="spacingAndGlyphs">
                {c.rank}
              </text>
            </svg>
            <span class="top10-poster">
              <Show when={c.poster || c.image} fallback={<span class="card-fallback">{(c.title || '?').charAt(0)}</span>}>
                <img src={c.poster || c.image} alt="" loading="lazy" decoding="async" />
              </Show>
              <Show when={c.band}>
                <span class="band" style={{ background: c.band.color, color: c.band.ink }}>
                  {c.band.label}
                </span>
              </Show>
            </span>
            <span class="sr-only">
              {c.rank}. {c.title}
            </span>
          </A>
        )}
      </Row>
    </div>
  )
}
