import { Show, createResource } from 'solid-js'
import { isFresh, rtRatings } from '@shared/fork/rtRatings.js'

// Rotten Tomatoes beside a title: the critics' tomato (red when fresh, a green splat when rotten) and the
// audience's popcorn, as RT draws them. Reads Seerr once per title; shows nothing until it knows.
// props: type ('movie' | 'tv'), tmdb, audience (also the audience score), link (the score opens RT).
const Tomato = (props) =>
  props.fresh ? (
    <svg class="rt-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="13.5" r="9" fill="#fa320a" />
      <path d="M8 4.5c1.6.4 2.8 1.3 3.4 2.6.7-1.4 2.1-2.4 4.1-2.5-1 .8-1.5 1.7-1.6 2.6 1.3-.3 2.6 0 3.7.8-1.6.2-3 .7-4 1.6-.9-.8-2.3-1.3-3.9-1.2.6-.5 1.3-.9 2-1.1C10.4 6.3 9.3 5.2 8 4.5z" fill="#00912d" />
    </svg>
  ) : (
    <svg class="rt-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5l1.8 4 4.2-1.6-1.4 4.3 4.6 1.2-3.8 2.6 2.7 3.7-4.6-.2.4 4.6-3.9-2.6L9.2 22l-.3-4.6-4.5 1.4 2.3-4-4.2-2 4.4-1.4L5.3 7l4.4 1.1z" fill="#0ac855" />
    </svg>
  )
const Popcorn = (props) => (
  <svg class="rt-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 10h12l-1.6 11.2a1 1 0 0 1-1 .8H8.6a1 1 0 0 1-1-.8z" fill={props.up ? '#fa320a' : '#0ac855'} />
    <path d="M9 10.5l.8 11M12 10.5v11M15 10.5l-.8 11" stroke="#fff" stroke-width="1.2" opacity=".85" />
    <g fill={props.up ? '#ffd970' : '#c9f5d9'}>
      <circle cx="7.5" cy="8" r="2.4" />
      <circle cx="11" cy="6.4" r="2.7" />
      <circle cx="14.8" cy="7.2" r="2.5" />
      <circle cx="17" cy="9" r="1.9" />
    </g>
  </svg>
)

export default function RtScore(props) {
  const [rt] = createResource(
    () => props.tmdb && props.type && [props.type, props.tmdb],
    ([type, tmdb]) => rtRatings(type, tmdb),
  )
  const Wrap = (p) =>
    props.link && rt() && rt().url ? (
      <a class="rt" href={rt().url} target="_blank" rel="noreferrer noopener" title={p.title} onClick={(e) => e.stopPropagation()}>
        {p.children}
      </a>
    ) : (
      <span class="rt" title={p.title}>
        {p.children}
      </span>
    )
  return (
    <Show when={rt()}>
      {(r) => (
        <>
          <Show when={r().critics != null}>
            <Wrap title={`Rotten Tomatoes (crítica): ${r().critics}%${r().criticsRating ? ` · ${r().criticsRating}` : ''}`}>
              <Tomato fresh={isFresh(r().critics)} />
              {r().critics}%
            </Wrap>
          </Show>
          <Show when={props.audience && r().audience != null}>
            <Wrap title={`Rotten Tomatoes (público): ${r().audience}%`}>
              <Popcorn up={r().audienceRating ? r().audienceRating === 'Upright' : r().audience >= 60} />
              {r().audience}%
            </Wrap>
          </Show>
        </>
      )}
    </Show>
  )
}
