import { A, useNavigate, useParams, useSearchParams } from '@solidjs/router'
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js'
import Icon from '../components/Icon.jsx'
import RtScore from '../components/RtScore.jsx'
import Card from '../components/Card.jsx'
import VersionDialog from '../components/VersionDialog.jsx'
import TrailerDialog from '../components/TrailerDialog.jsx'
import { toast } from '../components/Toast.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import * as seerrApi from '@shared/services/seerrApi.js'
import { getProgress, isReady, progressStep, remainingSeconds, formatEta } from '@shared/fork/cabralflixApi.js'
import { nextSeasonFor } from '@shared/fork/details/requestFlow.js'
import { offersChangeVersion } from '@shared/fork/versionSwap.js'
import { METADATA_RETRY_MS, METADATA_TRIES, awaitsMetadata } from '@shared/fork/details/freshImport.js'
import { jfImage, jfLogo, jfWide, libraryIdOf, runtimeText, seerrCard, tmdbImage } from '../lib/model.js'
import { progressText } from '../lib/i18n.js'
import { onMyList, toggleMyList } from '../lib/mylist.js'

// Seerr's media status codes.
const PENDING = 2
const PROCESSING = 3
const PARTIAL = 4
const AVAILABLE = 5
const POLL_MS = 3000
const STEPS = ['Procurando', 'Baixando', 'Adicionando', 'Pronto']

// A title's page, for one the library has (/item/:id) or one only the catalog knows (/title/:type/:id).
// With `modal` it's the same page drawn over another one (TitleOverlay): its title comes from props,
// and moving to another title (the library's copy, a series' page) changes the overlay's address.
export default function Title(props) {
  const routeParams = useParams()
  const [routeQuery] = useSearchParams()
  const params = props.modal
    ? {
        get id() {
          return props.id
        },
        get type() {
          return props.type
        },
      }
    : routeParams
  const query = props.modal
    ? {
        get tmdb() {
          return props.tmdb
        },
        get type() {
          return props.mtype
        },
      }
    : routeQuery
  const navigate = useNavigate()
  // Opens another library title in this page's place.
  const openItem = (id, extra = '') => (props.modal ? props.onOpen(`item:${id}`, extra) : navigate(`/item/${id}${extra}`, { replace: true }))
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
  const [trailerLive, setTrailerLive] = createSignal(false)
  const [muted, setMuted] = createSignal(true)
  const [showTrailer, setShowTrailer] = createSignal(false)
  const [versions, setVersions] = createSignal(false)
  const [error, setError] = createSignal('')
  let poll = null
  let trailerTimer = null
  let metaTimer = null
  let gen = 0
  onCleanup(() => {
    gen++
    clearTimeout(poll)
    clearTimeout(trailerTimer)
    clearTimeout(metaTimer)
  })

  const mediaType = () => {
    const it = item()
    if (it && (it.Type === 'Movie' || it.Type === 'Series')) return it.Type === 'Movie' ? 'movie' : 'tv'
    if (query.type === 'movie' || query.type === 'tv') return query.type
    return params.type === 'movie' ? 'movie' : 'tv'
  }
  const tmdbId = () => {
    const it = item()
    return (it && it.ProviderIds && Number(it.ProviderIds.Tmdb)) || (params.type ? Number(params.id) : null) || (query.tmdb ? Number(query.tmdb) : null)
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
    setTrailerLive(false)
    clearTimeout(poll)
    clearTimeout(trailerTimer)
    clearTimeout(metaTimer)
    if (props.modal) props.scrollTop && props.scrollTop()
    else window.scrollTo(0, 0)
    try {
      let it = null
      if (!params.type) {
        it = await jellyfinApi.api.getItemForDetail(params.id)
        // An episode's page is its series'.
        if (it && it.Type === 'Episode' && it.SeriesId) return openItem(it.SeriesId)
        if (mine !== gen) return
        setItem(it)
        // A title that has just landed has no metadata yet: it's read again until it does.
        if (awaitsMetadata(it)) waitForMetadata(mine, 1)
      }
      const tmdb = (it && it.ProviderIds && Number(it.ProviderIds.Tmdb)) || (params.type ? Number(params.id) : null) || (query.tmdb ? Number(query.tmdb) : null)
      const type = query.type || (it ? (it.Type === 'Movie' ? 'movie' : 'tv') : params.type)
      if (tmdb) {
        const d = await (type === 'movie' ? seerrApi.getMovie(tmdb) : seerrApi.getTv(tmdb)).catch(() => null)
        if (mine !== gen) return
        setDetails(d)
        // A catalog title the library already has opens as the library's.
        const libId = d && libraryIdOf(d.mediaInfo)
        if (!it && libId) return openItem(libId)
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
      if (mine === gen) setError('Não foi possível carregar este título.')
    }
  }
  createEffect(on(() => [params.id, params.type], load))

  const waitForMetadata = (mine, tries) => {
    metaTimer = setTimeout(async () => {
      if (mine !== gen) return
      const it = await jellyfinApi.api.getItemForDetail(params.id).catch(() => null)
      if (mine !== gen || !it) return
      if (!awaitsMetadata(it)) {
        setItem(it)
        armTrailer()
      } else if (tries < METADATA_TRIES) waitForMetadata(mine, tries + 1)
    }, METADATA_RETRY_MS)
  }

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
        toast('Pronto para assistir')
        return openItem(p.jellyfinId, `?tmdb=${tmdbId()}&type=${mediaType()}`)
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
          toast('Todas as temporadas já foram pedidas')
          setBusy(false)
          return
        }
        await seerrApi.requestTv(d.id, { is4k: false, seasons: [next] })
      }
      toast('Pedido feito')
      await refreshDetails()
      track()
    } catch (e) {
      toast(e && e.message ? `O pedido falhou: ${e.message}` : 'O pedido falhou')
    }
    setBusy(false)
  }
  const requestSeason = async (n) => {
    try {
      await seerrApi.requestTv(details().id, { is4k: false, seasons: [n] })
      toast(`Temporada ${n} pedida`)
      await refreshDetails()
      track()
    } catch (e) {
      toast('O pedido falhou')
    }
  }

  // Background trailer: muted, a moment after the page settles, as on the TV. The official trailer
  // first, never a sign-language or audio-described cut.
  const trailerKey = createMemo(() => {
    const d = details()
    const vids = ((d && d.relatedVideos) || []).filter((v) => v.site === 'YouTube' && !/\b(asl|sign language|libras|accessib|audio descri)/i.test(v.name || ''))
    const t =
      vids.find((v) => v.type === 'Trailer' && /official/i.test(v.name || '')) ||
      vids.find((v) => v.type === 'Trailer') ||
      vids.find((v) => v.type === 'Teaser') ||
      vids[0]
    return t ? t.key : ''
  })
  // The frame stays hidden until YouTube says it's playing, so its black start never shows.
  let liveTimer = null
  onCleanup(() => clearTimeout(liveTimer))
  const onYoutube = (e) => {
    if (!/youtube/.test(String(e.origin))) return
    let data
    try {
      data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data
    } catch (err) {
      return
    }
    const state = data && (data.event === 'onStateChange' ? data.info : data.info && data.info.playerState)
    // YouTube shows its own buttons for the first moments of playback, so the trailer fades in after
    // them, with the captions module unloaded.
    if (state === 1 && !trailerLive() && !liveTimer) {
      try {
        e.source.postMessage(JSON.stringify({ event: 'command', func: 'unloadModule', args: ['captions'] }), '*')
      } catch (err) {
        // frame gone
      }
      liveTimer = setTimeout(() => {
        liveTimer = null
        setTrailerLive(true)
      }, 2500)
    }
    if (state === 0) setTrailerLive(false)
  }
  window.addEventListener('message', onYoutube)
  onCleanup(() => window.removeEventListener('message', onYoutube))
  const armTrailer = () => {
    clearTimeout(trailerTimer)
    clearTimeout(liveTimer)
    liveTimer = null
    trailerTimer = setTimeout(() => trailerKey() && setTrailerOn(true), 2500)
  }

  // Minha lista: the library's favorite, or the catalog's watchlist for a title not in it yet.
  const listCard = () => {
    const it = item()
    if (it) return { jellyfinId: it.Id, raw: it }
    const d = details()
    return d ? { mediaType: mediaType(), tmdbId: d.id, raw: { onUserWatchlist: d.onUserWatchlist === true } } : null
  }
  const toggleWatched = async () => {
    const it = item()
    if (!it) return
    const played = !(it.UserData && it.UserData.Played)
    await jellyfinApi.api.setWatched(it.Id, played).catch(() => null)
    setItem({ ...it, UserData: { ...(it.UserData || {}), Played: played, PlaybackPositionTicks: 0 } })
    toast(played ? 'Marcado como assistido' : 'Marcado como não assistido')
  }

  // While the library still shows the folder's name, the catalog's title and art stand in.
  const raw = () => awaitsMetadata(item())
  const title = () => (!raw() && item() && item().Name) || (details() && (details().title || details().name)) || (item() && item().Name) || ''
  const backdrop = () => {
    const it = item()
    const d = details()
    return (!raw() && it && jfWide(it, 1920)) || (d && tmdbImage(d.backdropPath, 'original')) || (it && jfWide(it, 1920)) || ''
  }
  const logo = () => item() && jfLogo(item())
  const overview = () => (!raw() && item() && item().Overview) || (details() && details().overview) || ''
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
    return n ? `${n} temporada${n > 1 ? 's' : ''}` : ''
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
    if (resumeTicks() > 0) return 'Continuar'
    if (up && up.UserData && up.UserData.PlaybackPositionTicks > 0) return `Continuar T${up.ParentIndexNumber}:E${up.IndexNumber}`
    if (up) return `Assistir T${up.ParentIndexNumber}:E${up.IndexNumber}`
    return 'Assistir'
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
  // "Request" for a movie; for a series, the season it would ask for.
  const requestLabel = () => {
    if (mediaType() !== 'tv') return 'Pedir'
    const n = details() && nextSeasonFor(details(), false)
    return n != null ? `Pedir temporada ${n}` : 'Pedir'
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
    if (cast.length) out.push(['Elenco', cast.join(', ')])
    if (genres().length) out.push(['Gêneros', genres().join(', ')])
    const dir =
      it && it.People
        ? it.People.filter((p) => p.Type === 'Director').map((p) => p.Name)
        : ((d && d.credits && d.credits.crew) || []).filter((c) => c.job === 'Director').map((c) => c.name)
    if (dir.length) out.push(['Direção', dir.slice(0, 2).join(', ')])
    return out
  }
  const fav = () => !!listCard() && onMyList(listCard())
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
                src={`https://www.youtube-nocookie.com/embed/${trailerKey()}?autoplay=1&mute=1&controls=0&loop=1&playlist=${trailerKey()}&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3&cc_load_policy=0&disablekb=1&fs=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`}
                style={{ opacity: trailerLive() ? 1 : 0 }}
                onLoad={(e) => {
                  try {
                    e.currentTarget.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'hero' }), '*')
                  } catch (err) {
                    // no frame yet
                  }
                }}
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
              <RtScore type={mediaType()} tmdb={tmdbId()} audience link />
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
                  <Icon name="restart" /> Recomeçar
                </A>
              </Show>
              <Show when={requestState() === 'request' || requestState() === 'more'}>
                <button class={`btn ${item() ? 'btn-gray' : 'btn-red'}`} onClick={request} disabled={busy()}>
                  <Icon name="plus" /> {busy() ? 'Pedindo…' : requestLabel()}
                </button>
              </Show>
              <Show when={requestState() === 'pending'}>
                <button class="btn btn-gray" disabled>
                  Aguardando aprovação
                </button>
              </Show>
              <Show when={trailerKey()}>
                <button class="icon-btn" title="Trailer" aria-label="Ver o trailer" onClick={() => setShowTrailer(true)}>
                  <Icon name="movie" />
                </button>
              </Show>
              <Show when={listCard()}>
                <button class="icon-btn" classList={{ on: fav() }} title={fav() ? 'Tirar da Minha lista' : 'Adicionar à Minha lista'} aria-label="Minha lista" onClick={() => toggleMyList(listCard())}>
                  <Icon name={fav() ? 'check' : 'plus'} />
                </button>
              </Show>
              <Show when={item()}>
                <button class="icon-btn" classList={{ on: played() }} title={played() ? 'Marcar como não assistido' : 'Marcar como assistido'} aria-label="Assistido" onClick={toggleWatched}>
                  <Icon name={played() ? 'eyeCheck' : 'eye'} />
                </button>
              </Show>
              <Show when={offersChangeVersion(item(), false)}>
                <button class="icon-btn" title="Trocar versão" aria-label="Trocar versão" onClick={() => setVersions(true)}>
                  <Icon name="swap" />
                </button>
              </Show>
            </div>
            <Show when={resumeTicks() > 0 && item() && item().RunTimeTicks}>
              <div class="resume-line">
                <span class="resume-bar">
                  <i style={{ width: `${Math.min(100, (resumeTicks() / item().RunTimeTicks) * 100)}%` }} />
                </span>
                faltam {runtimeText(item().RunTimeTicks - resumeTicks())}
              </div>
            </Show>
          </div>
          <Show when={trailerOn()}>
            <button class="icon-btn hero-mute" title={muted() ? 'Ativar som' : 'Silenciar'} aria-label="Som do trailer" onClick={() => setMuted(!muted())}>
              <Icon name={muted() ? 'mute' : 'volume'} />
            </button>
          </Show>
        </section>

        <section class="title-body">
          <div>
            <Show when={progress() && (requestState() === 'pending' || requestState() === 'processing')}>
              <ProgressPanel p={progress()} />
            </Show>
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
              Episódios
            </button>
          </Show>
          <button classList={{ on: tab() === 'more' }} onClick={() => setTab('more')}>
            Títulos semelhantes
          </button>
          <button classList={{ on: tab() === 'cast' }} onClick={() => setTab('cast')}>
            Elenco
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
              <h2 style={{ 'margin-top': seasons().length ? '28px' : 0 }}>{seasons().length ? 'Outras temporadas' : 'Temporadas'}</h2>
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
                          {s.name || `Temporada ${s.seasonNumber}`}
                          <span>{s.episodeCount ? `${s.episodeCount} episódios` : ''}</span>
                        </h3>
                        <p>{s.overview}</p>
                        <div style={{ 'margin-top': '10px' }}>
                          <Show
                            when={!seasonStatus(s.seasonNumber) || seasonStatus(s.seasonNumber) === 1}
                            fallback={<span class="chip">{seasonStatus(s.seasonNumber) === PENDING ? 'Aguardando aprovação' : seasonStatus(s.seasonNumber) === PARTIAL ? 'Parcialmente disponível' : 'Pedida'}</span>}
                          >
                            <button class="btn btn-gray small" onClick={() => requestSeason(s.seasonNumber)}>
                              <Icon name="plus" /> Pedir temporada {s.seasonNumber}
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
          <Show when={recs().length} fallback={<p class="empty">Nada para sugerir ainda.</p>}>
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
            toast('Trocando a versão — pode levar um minuto')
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
  const pct = () => (typeof p().progress === 'number' ? Math.max(0, Math.min(1, p().progress)) : null)
  // Motion so it reads as working: a live dot and dots after the step's name, the finished steps full, and the
  // current one either filling with the real percent (with a sheen running over it) or, with no percent yet, a
  // streak sweeping across it.
  return (
    <div class="progress-panel">
      <div class="pp-head">
        <span class="pp-live" aria-hidden="true" />
        <strong>{STEPS[step()]}</strong>
        <span class="pp-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div class="steps" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct() != null ? Math.round(pct() * 100) : undefined}>
        <For each={STEPS}>
          {(_, i) => (
            <i classList={{ done: i() < step(), active: i() === step() }}>
              <Show when={i() === step()}>
                <b classList={{ fill: pct() != null, sweep: pct() == null }} style={pct() != null ? { width: `${Math.max(4, pct() * 100)}%` } : undefined} />
              </Show>
            </i>
          )}
        </For>
      </div>
      <div class="muted">{[progressText(p().detail), typeof p().progress === 'number' ? `${Math.round(p().progress * 100)}%` : '', eta() ? `faltam ${eta()}` : ''].filter(Boolean).join(' · ')}</div>
    </div>
  )
}
