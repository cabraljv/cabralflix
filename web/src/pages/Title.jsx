import { A, useNavigate, useParams } from '@solidjs/router'
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js'
import Icon from '../components/Icon.jsx'
import Card from '../components/Card.jsx'
import VersionDialog from '../components/VersionDialog.jsx'
import TrailerDialog from '../components/TrailerDialog.jsx'
import { toast } from '../components/Toast.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import * as seerrApi from '@shared/services/seerrApi.js'
import { getProgress, isReady, progressStep, remainingSeconds, formatEta } from '@shared/fork/cabralflixApi.js'
import { nextSeasonFor } from '@shared/fork/details/requestFlow.js'
import { offersChangeVersion } from '@shared/fork/versionSwap.js'
import { jfImage, jfLogo, jfWide, libraryIdOf, runtimeText, seerrCard, tmdbImage } from '../lib/model.js'

// Seerr's media status codes.
const PENDING = 2
const PROCESSING = 3
const PARTIAL = 4
const AVAILABLE = 5
const POLL_MS = 3000
const STEPS = ['Searching', 'Downloading', 'Adding', 'Ready']

// A title's page, for one the library has (/item/:id) or one only the catalog knows (/title/:type/:id).
export default function Title() {
  const params = useParams()
  const navigate = useNavigate()
  const [item, setItem] = createSignal(null)
  const [details, setDetails] = createSignal(null)
  const [recs, setRecs] = createSignal([])
  const [seasons, setSeasons] = createSignal([])
  const [season, setSeason] = createSignal(null)
  const [episodes, setEpisodes] = createSignal([])
  const [nextUp, setNextUp] = createSignal(null)
  const [progress, setProgress] = createSignal(null)
  const [tab, setTab] = createSignal('')
  const [busy, setBusy] = createSignal(false)
  const [trailerOn, setTrailerOn] = createSignal(false)
  const [muted, setMuted] = createSignal(true)
  const [showTrailer, setShowTrailer] = createSignal(false)
  const [versions, setVersions] = createSignal(false)
  const [error, setError] = createSignal('')
  let poll = null
  let trailerTimer = null
  let gen = 0
  onCleanup(() => {
    gen++
    clearTimeout(poll)
    clearTimeout(trailerTimer)
  })

  const mediaType = () => {
    const it = item()
    if (it) return it.Type === 'Movie' ? 'movie' : 'tv'
    return params.type === 'movie' ? 'movie' : 'tv'
  }
  const tmdbId = () => {
    const it = item()
    return (it && it.ProviderIds && Number(it.ProviderIds.Tmdb)) || (params.type ? Number(params.id) : null)
  }
  const status = () => {
    const d = details()
    return d && d.mediaInfo ? d.mediaInfo.status : null
  }

  const load = async () => {
    const mine = ++gen
    setError('')
    setItem(null)
    setDetails(null)
    setRecs([])
    setSeasons([])
    setEpisodes([])
    setNextUp(null)
    setProgress(null)
    setTrailerOn(false)
    clearTimeout(poll)
    clearTimeout(trailerTimer)
    window.scrollTo(0, 0)
    try {
      let it = null
      if (!params.type) {
        it = await jellyfinApi.api.getItemForDetail(params.id)
        // An episode's page is its series'.
        if (it && it.Type === 'Episode' && it.SeriesId) return navigate(`/item/${it.SeriesId}`, { replace: true })
        if (mine !== gen) return
        setItem(it)
      }
      const tmdb = (it && it.ProviderIds && Number(it.ProviderIds.Tmdb)) || (params.type ? Number(params.id) : null)
      const type = it ? (it.Type === 'Movie' ? 'movie' : 'tv') : params.type
      if (tmdb) {
        const d = await (type === 'movie' ? seerrApi.getMovie(tmdb) : seerrApi.getTv(tmdb)).catch(() => null)
        if (mine !== gen) return
        setDetails(d)
        // A catalog title the library already has opens as the library's.
        const libId = d && libraryIdOf(d.mediaInfo)
        if (!it && libId) return navigate(`/item/${libId}`, { replace: true })
        const r = await (type === 'movie' ? seerrApi.getMovieRecommendations(tmdb) : seerrApi.getTvRecommendations(tmdb)).catch(() => null)
        if (mine !== gen) return
        setRecs(((r && r.results) || []).filter((x) => !x.adult).slice(0, 18).map(seerrCard))
        const st = d && d.mediaInfo && d.mediaInfo.status
        if (st === PENDING || st === PROCESSING) track()
      }
      if (it && it.Type === 'Series') {
        const [s, n] = await Promise.all([jellyfinApi.api.getSeasons(it.Id).catch(() => null), jellyfinApi.api.getNextUp(1, it.Id).catch(() => null)])
        if (mine !== gen) return
        const list = (s && s.Items) || []
        setSeasons(list)
        const up = n && n.Items && n.Items[0]
        setNextUp(up || null)
        const start = (up && list.find((x) => x.Id === up.SeasonId)) || list.find((x) => x.IndexNumber > 0) || list[0]
        if (start) pickSeason(start)
      }
      setTab(type === 'tv' ? 'episodes' : 'more')
      armTrailer()
    } catch (e) {
      console.error('[title] load', e)
      if (mine === gen) setError('This title could not be loaded.')
    }
  }
  createEffect(on(() => [params.id, params.type], load))

  const pickSeason = async (s) => {
    if (!s) return
    setSeason(s)
    const it = item()
    if (!it) return
    const e = await jellyfinApi.api.getEpisodes(it.Id, s.Id).catch(() => null)
    if (season() === s) setEpisodes((e && e.Items) || [])
  }

  // The request's progress on the homelab's status API, every few seconds until it can play.
  const track = () => {
    clearTimeout(poll)
    const mine = gen
    const tick = async () => {
      const p = await getProgress(mediaType(), tmdbId())
      if (mine !== gen) return
      if (p) setProgress(p)
      if (isReady(p) && !item()) {
        toast('Ready to watch')
        return navigate(`/item/${p.jellyfinId}`, { replace: true })
      }
      poll = setTimeout(tick, POLL_MS)
    }
    tick()
  }

  const refreshDetails = async () => {
    const d = details()
    if (!d) return
    const fresh = await (mediaType() === 'movie' ? seerrApi.getMovie(d.id) : seerrApi.getTv(d.id)).catch(() => null)
    if (fresh) setDetails(fresh)
  }
  const request = async () => {
    const d = details()
    if (!d || busy()) return
    setBusy(true)
    try {
      if (mediaType() === 'movie') await seerrApi.requestMovie(d.id, { is4k: false })
      else {
        const next = nextSeasonFor(d, false)
        if (next == null) {
          toast('Every season is already requested')
          setBusy(false)
          return
        }
        await seerrApi.requestTv(d.id, { is4k: false, seasons: [next] })
      }
      toast('Requested')
      await refreshDetails()
      track()
    } catch (e) {
      toast(e && e.message ? `Request failed: ${e.message}` : 'Request failed')
    }
    setBusy(false)
  }
  const requestSeason = async (n) => {
    try {
      await seerrApi.requestTv(details().id, { is4k: false, seasons: [n] })
      toast(`Season ${n} requested`)
      await refreshDetails()
      track()
    } catch (e) {
      toast('Request failed')
    }
  }

  // Background trailer: muted, a moment after the page settles, as on the TV.
  const trailerKey = createMemo(() => {
    const d = details()
    const vids = (d && d.relatedVideos) || []
    const t = vids.find((v) => v.site === 'YouTube' && v.type === 'Trailer') || vids.find((v) => v.site === 'YouTube')
    return t ? t.key : ''
  })
  const armTrailer = () => {
    clearTimeout(trailerTimer)
    trailerTimer = setTimeout(() => trailerKey() && setTrailerOn(true), 2500)
  }

  const toggleFavorite = async () => {
    const it = item()
    if (!it) return
    const fav = !(it.UserData && it.UserData.IsFavorite)
    await jellyfinApi.api.setFavorite(it.Id, fav).catch(() => null)
    setItem({ ...it, UserData: { ...(it.UserData || {}), IsFavorite: fav } })
    toast(fav ? 'Added to My List' : 'Removed from My List')
  }
  const toggleWatched = async () => {
    const it = item()
    if (!it) return
    const played = !(it.UserData && it.UserData.Played)
    await jellyfinApi.api.setWatched(it.Id, played).catch(() => null)
    setItem({ ...it, UserData: { ...(it.UserData || {}), Played: played, PlaybackPositionTicks: 0 } })
    toast(played ? 'Marked as watched' : 'Marked as unwatched')
  }

  const title = () => (item() && item().Name) || (details() && (details().title || details().name)) || ''
  const backdrop = () => {
    const it = item()
    const d = details()
    return (it && jfWide(it, 1920)) || (d && tmdbImage(d.backdropPath, 'original')) || ''
  }
  const logo = () => item() && jfLogo(item())
  const overview = () => (item() && item().Overview) || (details() && details().overview) || ''
  const year = () => {
    const it = item()
    if (it && it.ProductionYear) return it.ProductionYear
    const d = details()
    return d ? String(d.releaseDate || d.firstAirDate || '').slice(0, 4) : ''
  }
  const runtime = () => {
    const it = item()
    if (it && it.RunTimeTicks && it.Type === 'Movie') return runtimeText(it.RunTimeTicks)
    const d = details()
    if (d && d.runtime) return runtimeText(d.runtime, true)
    const n = (d && d.numberOfSeasons) || (it && it.ChildCount)
    return n ? `${n} Season${n > 1 ? 's' : ''}` : ''
  }
  const rating = () => (item() && item().OfficialRating) || ''
  const score = () => {
    const v = (item() && item().CommunityRating) || (details() && details().voteAverage)
    return v ? Number(v).toFixed(1) : ''
  }
  const genres = () => ((item() && item().Genres) || ((details() && details().genres) || []).map((g) => g.name)).slice(0, 4)
  const resumeTicks = () => {
    const it = item()
    return it && it.Type === 'Movie' && it.UserData ? it.UserData.PlaybackPositionTicks || 0 : 0
  }
  const firstEpisode = () => episodes()[0] && episodes()[0].Id
  const playTarget = () => {
    const it = item()
    if (!it) return null
    if (it.Type === 'Movie') return it.Id
    return (nextUp() && nextUp().Id) || firstEpisode() || null
  }
  const playLabel = () => {
    const up = nextUp()
    if (resumeTicks() > 0) return 'Resume'
    if (up && up.UserData && up.UserData.PlaybackPositionTicks > 0) return `Resume S${up.ParentIndexNumber}:E${up.IndexNumber}`
    if (up) return `Play S${up.ParentIndexNumber}:E${up.IndexNumber}`
    return 'Play'
  }

  const requestState = () => {
    const s = status()
    if (item() && mediaType() === 'movie') return null
    if (s === AVAILABLE) return null
    if (s === PENDING) return 'pending'
    if (s === PROCESSING) return 'processing'
    if (mediaType() === 'tv' && item()) return details() && nextSeasonFor(details(), false) != null ? 'more' : null
    return details() ? 'request' : null
  }
  const tmdbSeasons = () => ((details() && details().seasons) || []).filter((s) => s.seasonNumber > 0)
  const seasonStatus = (n) => {
    const d = details()
    const s = d && d.mediaInfo && (d.mediaInfo.seasons || []).find((x) => x.seasonNumber === n)
    return s ? s.status : null
  }
  const missingSeasons = () => tmdbSeasons().filter((s) => !seasons().some((j) => j.IndexNumber === s.seasonNumber))

  const people = () => {
    const it = item()
    if (it && it.People && it.People.length)
      return it.People.filter((p) => p.Type === 'Actor')
        .slice(0, 18)
        .map((p) => ({ key: p.Id, name: p.Name, role: p.Role, image: p.PrimaryImageTag ? jfImage(p.Id, 'Primary', { width: 240, tag: p.PrimaryImageTag }) : '' }))
    const d = details()
    return ((d && d.credits && d.credits.cast) || []).slice(0, 18).map((p) => ({ key: p.id, name: p.name, role: p.character, image: tmdbImage(p.profilePath, 'w185') }))
  }
  const facts = () => {
    const it = item()
    const d = details()
    const out = []
    const cast = people()
      .slice(0, 4)
      .map((p) => p.name)
    if (cast.length) out.push(['Cast', cast.join(', ')])
    if (genres().length) out.push(['Genres', genres().join(', ')])
    const dir =
      it && it.People
        ? it.People.filter((p) => p.Type === 'Director').map((p) => p.Name)
        : ((d && d.credits && d.credits.crew) || []).filter((c) => c.job === 'Director').map((c) => c.name)
    if (dir.length) out.push(['Director', dir.slice(0, 2).join(', ')])
    return out
  }
  const fav = () => !!(item() && item().UserData && item().UserData.IsFavorite)
  const played = () => !!(item() && item().UserData && item().UserData.Played)

  return (
    <main>
      <Show when={!error()} fallback={<p class="empty page-top">{error()}</p>}>
        <section class="billboard title-hero">
          <div class="billboard-media">
            <Show when={backdrop()}>
              <img src={backdrop()} alt="" fetchpriority="high" />
            </Show>
            <Show when={trailerOn() && trailerKey()}>
              <iframe
                class="hero-trailer"
                src={`https://www.youtube-nocookie.com/embed/${trailerKey()}?autoplay=1&mute=1&controls=0&loop=1&playlist=${trailerKey()}&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3&enablejsapi=1`}
                allow="autoplay; encrypted-media"
                title="Trailer"
                tabIndex={-1}
                ref={(el) => {
                  // The sound follows the mute button through the player's postMessage API.
                  createEffect(() => {
                    const cmd = muted() ? 'mute' : 'unMute'
                    try {
                      el.contentWindow && el.contentWindow.postMessage(JSON.stringify({ event: 'command', func: cmd, args: [] }), '*')
                    } catch (e) {
                      // The frame isn't ready yet.
                    }
                  })
                }}
              />
            </Show>
          </div>
          <div class="billboard-info">
            <Show when={logo()} fallback={<h1 class="billboard-title">{title()}</h1>}>
              <img class="billboard-logo" src={logo()} alt={title()} />
            </Show>
            <div class="meta-line">
              <Show when={score()}>
                <span class="match">★ {score()}</span>
              </Show>
              <Show when={year()}>
                <span>{year()}</span>
              </Show>
              <Show when={rating()}>
                <span class="chip">{rating()}</span>
              </Show>
              <Show when={runtime()}>
                <span>{runtime()}</span>
              </Show>
            </div>
            <div class="actions">
              <Show when={playTarget()}>
                <A class="btn btn-primary" href={`/watch/${playTarget()}`}>
                  <Icon name="play" /> {playLabel()}
                </A>
              </Show>
              <Show when={resumeTicks() > 0}>
                <A class="btn btn-gray" href={`/watch/${item().Id}?from=0`}>
                  <Icon name="restart" /> Restart
                </A>
              </Show>
              <Show when={requestState() === 'request' || requestState() === 'more'}>
                <button class={`btn ${item() ? 'btn-gray' : 'btn-red'}`} onClick={request} disabled={busy()}>
                  <Icon name="plus" /> {busy() ? 'Requesting…' : requestState() === 'more' ? 'Request next season' : 'Request'}
                </button>
              </Show>
              <Show when={requestState() === 'pending'}>
                <button class="btn btn-gray" disabled>
                  Awaiting approval
                </button>
              </Show>
              <Show when={trailerKey()}>
                <button class="icon-btn" title="Trailer" aria-label="Watch the trailer" onClick={() => setShowTrailer(true)}>
                  <Icon name="movie" />
                </button>
              </Show>
              <Show when={item()}>
                <button class="icon-btn" classList={{ on: fav() }} title={fav() ? 'Remove from My List' : 'Add to My List'} aria-label="My List" onClick={toggleFavorite}>
                  <Icon name={fav() ? 'check' : 'plus'} />
                </button>
                <button class="icon-btn" classList={{ on: played() }} title={played() ? 'Mark as unwatched' : 'Mark as watched'} aria-label="Watched" onClick={toggleWatched}>
                  <Icon name={played() ? 'check' : 'thumb'} />
                </button>
              </Show>
              <Show when={offersChangeVersion(item(), false)}>
                <button class="icon-btn" title="Change version" aria-label="Change version" onClick={() => setVersions(true)}>
                  <Icon name="swap" />
                </button>
              </Show>
            </div>
            <Show when={progress() && (requestState() === 'pending' || requestState() === 'processing')}>
              <ProgressPanel p={progress()} />
            </Show>
          </div>
          <Show when={trailerOn()}>
            <button class="icon-btn hero-mute" title={muted() ? 'Unmute' : 'Mute'} aria-label="Trailer sound" onClick={() => setMuted(!muted())}>
              <Icon name={muted() ? 'mute' : 'volume'} />
            </button>
          </Show>
        </section>

        <section class="title-body">
          <div>
            <p style={{ 'font-size': '18px' }}>{overview()}</p>
          </div>
          <div class="side-facts">
            <For each={facts()}>
              {([k, v]) => (
                <div>
                  {k}: <span>{v}</span>
                </div>
              )}
            </For>
          </div>
        </section>

        <nav class="tabs">
          <Show when={mediaType() === 'tv'}>
            <button classList={{ on: tab() === 'episodes' }} onClick={() => setTab('episodes')}>
              Episodes
            </button>
          </Show>
          <button classList={{ on: tab() === 'more' }} onClick={() => setTab('more')}>
            More Like This
          </button>
          <button classList={{ on: tab() === 'cast' }} onClick={() => setTab('cast')}>
            Cast
          </button>
        </nav>

        <Show when={tab() === 'episodes'}>
          <section class="section">
            <Show when={seasons().length}>
              <select class="select" style={{ 'margin-bottom': '14px' }} value={season() ? season().Id : ''} onChange={(e) => pickSeason(seasons().find((s) => s.Id === e.currentTarget.value))}>
                <For each={seasons()}>{(s) => <option value={s.Id}>{s.Name}</option>}</For>
              </select>
              <div class="episodes">
                <For each={episodes()}>
                  {(ep) => (
                    <A class="episode" href={`/watch/${ep.Id}`}>
                      <span class="num">{ep.IndexNumber}</span>
                      <span class="thumb">
                        <Show when={ep.ImageTags && ep.ImageTags.Primary}>
                          <img src={jfImage(ep.Id, 'Primary', { width: 400, tag: ep.ImageTags.Primary })} alt="" loading="lazy" />
                        </Show>
                        <Show when={ep.UserData && ep.UserData.PlayedPercentage}>
                          <span class="ep-progress">
                            <i style={{ width: `${ep.UserData.PlayedPercentage}%` }} />
                          </span>
                        </Show>
                      </span>
                      <div>
                        <h3>
                          {ep.Name}
                          <span>{ep.RunTimeTicks ? runtimeText(ep.RunTimeTicks) : ''}</span>
                        </h3>
                        <p>{ep.Overview}</p>
                      </div>
                    </A>
                  )}
                </For>
              </div>
            </Show>
            <Show when={missingSeasons().length}>
              <h2 style={{ 'margin-top': seasons().length ? '28px' : 0 }}>{seasons().length ? 'More seasons' : 'Seasons'}</h2>
              <div class="episodes">
                <For each={missingSeasons()}>
                  {(s) => (
                    <div class="episode static">
                      <span class="num">{s.seasonNumber}</span>
                      <span class="thumb">
                        <Show when={s.posterPath}>
                          <img src={tmdbImage(s.posterPath, 'w300')} alt="" loading="lazy" />
                        </Show>
                      </span>
                      <div>
                        <h3>
                          {s.name || `Season ${s.seasonNumber}`}
                          <span>{s.episodeCount ? `${s.episodeCount} episodes` : ''}</span>
                        </h3>
                        <p>{s.overview}</p>
                        <div style={{ 'margin-top': '10px' }}>
                          <Show
                            when={!seasonStatus(s.seasonNumber) || seasonStatus(s.seasonNumber) === 1}
                            fallback={<span class="chip">{seasonStatus(s.seasonNumber) === PENDING ? 'Awaiting approval' : seasonStatus(s.seasonNumber) === PARTIAL ? 'Partly available' : 'Requested'}</span>}
                          >
                            <button class="btn btn-gray small" onClick={() => requestSeason(s.seasonNumber)}>
                              <Icon name="plus" /> Request season {s.seasonNumber}
                            </button>
                          </Show>
                        </div>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </section>
        </Show>

        <Show when={tab() === 'more'}>
          <Show when={recs().length} fallback={<p class="empty">Nothing to suggest yet.</p>}>
            <div class="grid">
              <For each={recs()}>{(c) => <Card card={c} />}</For>
            </div>
          </Show>
        </Show>

        <Show when={tab() === 'cast'}>
          <section class="section">
            <div class="people">
              <For each={people()}>
                {(p) => (
                  <div class="person">
                    <Show when={p.image} fallback={<div class="ph" />}>
                      <img src={p.image} alt="" loading="lazy" />
                    </Show>
                    {p.name}
                    <span>{p.role}</span>
                  </div>
                )}
              </For>
            </div>
          </section>
        </Show>
        <div style={{ height: '60px' }} />
      </Show>

      <Show when={showTrailer()}>
        <TrailerDialog videoKey={trailerKey()} onClose={() => setShowTrailer(false)} />
      </Show>
      <Show when={versions()}>
        <VersionDialog
          type="movie"
          tmdbId={tmdbId()}
          title={title()}
          onClose={() => setVersions(false)}
          onSwapped={() => {
            setVersions(false)
            toast('Changing the version — it can take a minute')
          }}
        />
      </Show>
    </main>
  )
}

// The request's steps, its percent and the time left.
const ProgressPanel = (props) => {
  const p = () => props.p
  const step = () => Math.max(0, Math.min(3, progressStep(p()) || 0))
  const eta = () => {
    const left = remainingSeconds(p())
    return left == null ? '' : formatEta(left)
  }
  return (
    <div class="progress-panel">
      <strong>{STEPS[step()]}</strong>
      <div class="steps">
        <For each={STEPS}>{(_, i) => <i classList={{ done: i() <= step() }} />}</For>
      </div>
      <div class="muted">{[p().detail, typeof p().progress === 'number' ? `${Math.round(p().progress * 100)}%` : '', eta() ? `${eta()} left` : ''].filter(Boolean).join(' · ')}</div>
    </div>
  )
}
