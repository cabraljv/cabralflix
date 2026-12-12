import { A } from '@solidjs/router'
import { For, Show, createSignal, onCleanup, onMount } from 'solid-js'
import * as seerrApi from '@shared/services/seerrApi.js'
import { getProgress, progressStep } from '@shared/fork/cabralflixApi.js'
import { hrefOf, seerrCard } from '../lib/model.js'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'processing', label: 'Processing' },
  { id: 'available', label: 'Available' },
  { id: 'failed', label: 'Failed' },
]
const STEP = ['Searching', 'Downloading', 'Adding', 'Ready']

// What a request's chip says, from Seerr's request and media status.
const chipOf = (req, media, p) => {
  if (req.status === 1) return { text: 'Awaiting approval', cls: 'warn' }
  if (req.status === 3) return { text: 'Declined', cls: 'fail' }
  if (media.status === 5) return { text: 'Available', cls: 'ok' }
  if (media.status === 4) return { text: 'Partly available', cls: 'ok' }
  if (req.status === 4) return { text: 'Failed', cls: 'fail' }
  if (p && p.stage) return { text: STEP[Math.min(3, progressStep(p))] + (typeof p.progress === 'number' && p.stage === 'downloading' ? ` ${Math.round(p.progress * 100)}%` : ''), cls: 'red' }
  return { text: 'Requested', cls: 'red' }
}

// Requests: every request, newest first, with where each one is.
export default function Requests() {
  const [filter, setFilter] = createSignal('all')
  const [list, setList] = createSignal([])
  const [busy, setBusy] = createSignal(true)
  let timer
  let seq = 0
  onCleanup(() => clearInterval(timer))

  const load = async () => {
    const mine = ++seq
    const res = await seerrApi.getRequests(filter(), 40, 0, 'added').catch(() => null)
    const reqs = (res && res.results) || []
    const rows = await Promise.all(
      reqs.map(async (r) => {
        const media = r.media || {}
        const type = r.type || media.mediaType
        const d = await (type === 'movie' ? seerrApi.getMovie(media.tmdbId) : seerrApi.getTv(media.tmdbId)).catch(() => null)
        const p = media.status === 3 || (r.status === 2 && media.status !== 5 && media.status !== 4) ? await getProgress(type, media.tmdbId) : null
        return { req: r, media, card: d ? seerrCard({ ...d, mediaType: type }) : null, p }
      }),
    )
    if (mine !== seq) return
    setList(rows.filter((x) => x.card))
    setBusy(false)
  }
  onMount(() => {
    load()
    timer = setInterval(() => !document.hidden && load(), 20000)
  })
  const pick = (f) => {
    setFilter(f)
    setBusy(true)
    setList([])
    load()
  }

  return (
    <main class="page-top">
      <h1 class="page-title">Requests</h1>
      <div class="filters">
        <For each={FILTERS}>
          {(f) => (
            <button classList={{ on: filter() === f.id }} onClick={() => pick(f.id)}>
              {f.label}
            </button>
          )}
        </For>
      </div>
      <Show when={!busy()} fallback={<div class="spinner" />}>
        <Show when={list().length} fallback={<p class="empty">No requests here.</p>}>
          <div class="grid posters">
            <For each={list()}>
              {(r) => {
                const chip = chipOf(r.req, r.media, r.p)
                return (
                  <A href={hrefOf(r.card)} class="request">
                    <div class="card poster">
                      <Show when={r.card.poster} fallback={<span class="card-fallback">{r.card.title.charAt(0)}</span>}>
                        <img src={r.card.poster} alt="" loading="lazy" />
                      </Show>
                      <Show when={r.p && typeof r.p.progress === 'number' && r.p.stage === 'downloading'}>
                        <span class="progress">
                          <i style={{ width: `${Math.round(r.p.progress * 100)}%` }} />
                        </span>
                      </Show>
                    </div>
                    <strong>{r.card.title}</strong>
                    <span class={`status ${chip.cls}`}>{chip.text}</span>
                    <small>
                      {r.req.requestedBy && (r.req.requestedBy.displayName || r.req.requestedBy.jellyfinUsername)} · {new Date(r.req.createdAt).toLocaleDateString()}
                    </small>
                  </A>
                )
              }}
            </For>
          </div>
        </Show>
      </Show>
      <div style={{ height: '60px' }} />
    </main>
  )
}
