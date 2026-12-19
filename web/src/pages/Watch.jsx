import { useNavigate, useParams, useSearchParams } from '@solidjs/router'
import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js'
import Icon from '../components/Icon.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import * as playback from '@shared/services/playback.js'
import * as settings from '@shared/state/settings.js'
import { resolveInitialSubtitle } from '@shared/pages/Player/initialSubtitle.js'
import { isImageSubtitle, textFirst } from '@shared/fork/subtitleNormalize.js'
import { TICKS, clock, jfImage } from '../lib/model.js'
import { getItemLanguage, subtitlesAuto } from '@shared/fork/cabralflixApi.js'
import { brazilian, isPortuguese, languageAudio } from '../lib/audioLanguage.js'
import { isPublicHost, linkMaxBitrate, linkMaxResolution } from '../lib/link.js'
import { canFullscreenElement, enterFullscreen, exitFullscreen, fullscreenElement, isTouch, nativeHls, playerVideo } from '../lib/video.js'

const HIDE_MS = 3200
const HIDE_TOUCH_MS = 4500
const SEEK_STEP = 10

// Subtitle text as plain lines: ASS override tags and markup go, line breaks stay.
const cleanCue = (t) =>
  String(t || '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim()


// As on the TV: Portuguese subtitles over audio in another language, Brazilian first, then any
// Portuguese, text before image; over Portuguese audio, only a forced track. Undefined when the file
// has no Portuguese at all, so the remembered or default choice takes over.
const portugueseDefault = (result, audio) => {
  const pt = (result.subtitleStreams || []).filter((x) => isPortuguese(x.language))
  if (audio && isPortuguese(audio.language)) return pt.find((x) => x.isForced) || null
  const pool = pt.filter((x) => !x.isForced)
  const text = pool.filter((x) => !isImageSubtitle(x))
  const image = pool.filter((x) => isImageSubtitle(x))
  return text.find(brazilian) || text[0] || image.find(brazilian) || image[0] || undefined
}

// Language names in Portuguese ("inglês", "português (Brasil)").
const ptNames = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['pt-BR'], { type: 'language' }) : null
const languagePt = (code) => {
  const c = String(code || '').toLowerCase()
  if (!c || c === 'und' || c === 'unknown') return ''
  if (c === 'pob' || c === 'pt-br') return 'Português (Brasil)'
  try {
    const n = ptNames && ptNames.of(c)
    return n && n.toLowerCase() !== c ? n.charAt(0).toUpperCase() + n.slice(1) : ''
  } catch (e) {
    return ''
  }
}
// The track's own name from the file ("Brazilian Portuguese", "Castilian Spanish"), before the
// language and codec Jellyfin adds to it.
const ownTitle = (t) => {
  const first = String(t.displayTitle || '').split(' - ')[0].trim()
  return first && !/^(und|unknown)$/i.test(first) && first.toLowerCase() !== String(t.language || '').toLowerCase() ? first : ''
}
// A track's name in the menu: the language in Portuguese, forced/SDH, and, when two would read the
// same, the track's own title, else its number.
const trackLabels = (tracks) => {
  const base = tracks.map((t) => {
    const marks = []
    if (t.isForced) marks.push('forçada')
    if (t.isHearingImpaired || /\bsdh\b/i.test(t.displayTitle || '')) marks.push('SDH')
    const name = languagePt(t.language) || ownTitle(t) || `Faixa ${t.index}`
    return marks.length ? `${name} (${marks.join(', ')})` : name
  })
  return tracks.map((t, i) => {
    if (base.filter((b) => b === base[i]).length < 2) return base[i]
    const own = ownTitle(t)
    if (own && tracks.filter((x, j) => base[j] === base[i] && ownTitle(x) === own).length < 2) return `${base[i]} · ${own}`
    return `${base[i]} · faixa ${tracks.slice(0, i + 1).filter((x, j) => base[j] === base[i]).length}`
  })
}

// The player: the video fills the window, the controls show while the mouse moves.
export default function Watch() {
  const params = useParams()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  // One <video> for the whole visit (see lib/video.js), put in this page's slot.
  const video = playerVideo()
  const touch = isTouch()
  let root
  let hls = null
  let pgs = null
  let hideTimer = null
  let cues = null
  let raf = 0
  let alive = true

  const [item, setItem] = createSignal(null)
  const [session, setSession] = createSignal(null)
  const [playing, setPlaying] = createSignal(false)
  const [time, setTime] = createSignal(0)
  const [duration, setDuration] = createSignal(0)
  const [buffered, setBuffered] = createSignal(0)
  const [ui, setUi] = createSignal(true)
  const [panel, setPanel] = createSignal('')
  const [speed, setSpeed] = createSignal(1)
  const [episodes, setEpisodes] = createSignal([])
  const [trick, setTrick] = createSignal(null)
  const [volume, setVolume] = createSignal(Number(localStorage.getItem('cf.volume') || 1))
  const [muted, setMuted] = createSignal(false)
  const [full, setFull] = createSignal(false)
  const [subIndex, setSubIndex] = createSignal(-1)
  const [cue, setCue] = createSignal('')
  const [hover, setHover] = createSignal(null)
  const [dragging, setDragging] = createSignal(false)
  const [flash, setFlash] = createSignal(null)
  const [error, setError] = createSignal('')
  const [waiting, setWaiting] = createSignal(true)
  const [segments, setSegments] = createSignal(null)
  const [next, setNext] = createSignal(null)
  // The browser wouldn't start the video by itself (no tap behind it): a big Play waits for one.
  const [blocked, setBlocked] = createSignal(false)

  const ticks = () => Math.floor((video ? video.currentTime : 0) * TICKS)
  // Timeline thumbnails from Jellyfin's trickplay tiles: the smallest set, one tile image holding a
  // grid of frames, each `interval` ms apart.
  const trickOf = (info, id) => {
    const bySource = info && (info[id] || info[Object.keys(info)[0]])
    if (!bySource) return null
    const width = Object.keys(bySource).map(Number).sort((a, b) => a - b)[0]
    const t = bySource[width]
    if (!t || !t.Interval) return null
    const base = String(jellyfinApi.getServerUrl()).replace(/\/+$/, '')
    return { ...t, url: (n) => `${base}/Videos/${id}/Trickplay/${width}/${n}.jpg?ApiKey=${jellyfinApi.getApiKey()}` }
  }
  const thumbAt = (sec) => {
    const t = trick()
    if (!t) return null
    const per = t.TileWidth * t.TileHeight
    const i = Math.min(t.ThumbnailCount - 1, Math.max(0, Math.floor((sec * 1000) / t.Interval)))
    const tile = Math.floor(i / per)
    const at = i % per
    const scale = 200 / t.Width
    return {
      width: '200px',
      height: `${Math.round(t.Height * scale)}px`,
      'background-image': `url("${t.url(tile)}")`,
      'background-size': `${t.TileWidth * 200}px auto`,
      'background-position': `-${(at % t.TileWidth) * 200}px -${Math.floor(at / t.TileWidth) * t.Height * scale}px`,
    }
  }
  // A short sign of what a key or click did: an icon, and for the volume its level.
  let noteTimer
  const note = (n) => {
    setFlash({ ...n, key: Date.now() })
    clearTimeout(noteTimer)
    noteTimer = setTimeout(() => setFlash(null), 650)
  }

  const showUi = () => {
    setUi(true)
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      if (video && !video.paused && !panel() && !dragging()) setUi(false)
    }, touch ? HIDE_TOUCH_MS : HIDE_MS)
  }
  const hideUi = () => {
    clearTimeout(hideTimer)
    if (video && !video.paused && !panel()) setUi(false)
  }

  // Opens the stream at `startTicks`. `audio` asks for an audio track (a remux), `burn` for an image
  // subtitle the server draws into the picture (a conversion), and `sub` is the subtitle to show
  // once it's open (left out, the one showing now, or on the first open the default).
  let burned = -1
  let started = false
  // The audio track of the requested language, for the title's first open (languageAudio).
  let langAudio
  // Portuguese from Bazarr: '' idle, 'searching', 'found', 'none' (with a message), once per title on its own.
  const [bz, setBz] = createSignal({ state: '', message: '' })
  let bzAsked = false
  let bzNoteTimer = null
  const noteBz = (state, message = '') => {
    setBz({ state, message })
    clearTimeout(bzNoteTimer)
    if (state === 'found' || state === 'none') bzNoteTimer = setTimeout(() => setBz((b) => ({ ...b, note: false })), 6000)
  }
  // Why Bazarr found nothing: the providers that are throttled or down, when there are any.
  const PROVIDER_STATE = { DownloadLimitExceeded: 'atingiu o limite de downloads do dia', TooManyRequests: 'pediu para esperar', ServiceUnavailable: 'está fora do ar', AuthenticationError: 'recusou o login' }
  const missReason = (out) => {
    const down = ((out && out.providers) || []).filter((p) => p.status && p.status !== 'Good')
    const pretty = { legendasnet: 'LegendasNet', opensubtitlescom: 'OpenSubtitles', opensubtitles: 'OpenSubtitles', subf2m: 'Subf2m', yifysubtitles: 'YIFY', embeddedsubtitles: 'legendas embutidas' }
    const names = down.map((p) => `${pretty[p.name] || p.name} ${PROVIDER_STATE[p.status] || 'está com problema'}`)
    return names.length ? `Nenhuma legenda em português agora: ${names.join('; ')}.` : 'Nenhuma legenda em português encontrada nos provedores.'
  }
  const hasPortuguese = (result) => ((result && result.subtitleStreams) || []).some((x) => isPortuguese(x.language))
  // Asks Bazarr for a Brazilian Portuguese subtitle; when one lands, waits for Jellyfin to list it and
  // reopens from where the video is, with it on.
  const fetchPortuguese = async () => {
    const it = item()
    if (!it || bz().state === 'searching') return
    noteBz('searching')
    const before = ((session() && session().subtitleStreams) || []).length
    const out = await subtitlesAuto(it.Id, 'pb')
    if (!alive || !item() || item().Id !== it.Id) return
    if (!out || !out.ok) {
      noteBz('none', out && out.available === false ? 'O Bazarr ainda está importando este título. Tente de novo em um minuto.' : missReason(out))
      return
    }
    for (let i = 0; i < 15; i++) {
      const fresh = await jellyfinApi.api.getItem(it.Id).catch(() => null)
      const subs = ((fresh && fresh.MediaStreams) || []).filter((x) => x.Type === 'Subtitle')
      if (subs.length > before && subs.some((x) => isPortuguese(x.Language))) break
      await new Promise((r) => setTimeout(r, 2000))
      if (!alive) return
    }
    if (!alive || !item() || item().Id !== it.Id) return
    noteBz('found', 'Legenda em português adicionada.')
    started = false
    open(ticks())
  }
  let lastOpen = null
  let slowTimer = null
  const open = async (startTicks, { audio, burn = -1, sub } = {}) => {
    lastOpen = [startTicks, { audio, burn, sub }]
    setError('')
    setWaiting(true)
    setBlocked(false)
    clearTimeout(slowTimer)
    destroyStream()
    const it = item()
    const keepAudio = session() ? session().selectedAudioStreamIndex : undefined
    let result
    try {
      result =
        burn >= 0
          ? await playback.getPlaybackInfo(it.Id, {
              item: it,
              startPositionTicks: startTicks,
              audioStreamIndex: audio != null ? audio : keepAudio,
              subtitleStreamIndex: burn,
              enableDirectPlay: false,
              enableDirectStream: false,
              maxBitrate: linkMaxBitrate(),
              maxVideoResolution: linkMaxResolution(),
            })
          : audio != null
            ? await playback.changeAudioStream(audio, startTicks)
            : await playback.getPlaybackInfo(it.Id, {
                item: it,
                startPositionTicks: startTicks,
                audioStreamIndex: burned >= 0 ? keepAudio : !started ? langAudio : undefined,
                // Direct play always plays the file's default track: another one needs the server's remux. And
                // Jellyfin only takes a track index along with the source it belongs to: without it, it plays the
                // track it remembers for the viewer and the menu would name another.
                ...(burned < 0 && !started && langAudio != null
                  ? { enableDirectPlay: false, mediaSourceId: (it.MediaSources && it.MediaSources[0] && it.MediaSources[0].Id) || it.Id }
                  : {}),
                maxBitrate: linkMaxBitrate(),
                maxVideoResolution: linkMaxResolution(),
              })
    } catch (e) {
      console.error('[watch] playback info', e)
      setError('Este título não pode ser reproduzido agora.')
      return
    }
    if (!alive || !result) return
    burned = burn
    setSession(result)
    if (import.meta.env.DEV) window.__watch = { result, video, hls: () => hls, playback, jellyfinApi }
    const start = startTicks / TICKS
    const hlsUrl = /\.m3u8/i.test(result.url) || /mpegurl/i.test(result.mimeType || '')
    // hls.js wherever MediaSource exists: Chrome's own HLS player turns away HEVC and HDR in fMP4.
    // Safari on iPhone has no MediaSource (hls.js would run on its ManagedMediaSource, which loses
    // AirPlay and the native fullscreen and stalls on seeks), so it plays HLS itself.
    const Hls = hlsUrl && !nativeHls(video) ? (await import('hls.js')).default : null
    if (!alive) return
    if (Hls && Hls.isSupported()) {
      hls = new Hls({ startPosition: start, maxBufferLength: 40, backBufferLength: 30, enableWorker: true })
      // Jellyfin lists a converted H.264 version next to a copy of the file's own video: the copy is
      // taken whenever the browser decodes it. Not on the public address, where the copy would skip the
      // bitrate ceiling and hls.js picks the level from the link.
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        if (isPublicHost()) return
        const levels = data.levels || []
        const MS = window.MediaSource || window.ManagedMediaSource
        const copy = levels.findIndex((l) => /^(hvc1|hev1|av01|vp09)/.test(l.videoCodec || '') && MS && MS.isTypeSupported(`video/mp4; codecs="${l.videoCodec}"`))
        if (copy >= 0 && levels.length > 1) {
          hls.startLevel = copy
          hls.currentLevel = copy
        }
      })
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad()
        else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError()
        else setError('A reprodução parou. Tente de novo.')
      })
      hls.loadSource(result.url)
      hls.attachMedia(video)
    } else {
      // Safari's own HLS (iPhone) or a file it opens directly. The start is set once the stream's
      // length is known; Safari sometimes drops a seek made that early, so it's checked again when the
      // picture can play.
      video.src = result.url
      if (start > 0) {
        const seek = () => {
          if (Math.abs(video.currentTime - start) > 2) video.currentTime = start
        }
        video.addEventListener('loadedmetadata', seek, { once: true })
        video.addEventListener('canplay', seek, { once: true })
        dropSeek = () => {
          video.removeEventListener('loadedmetadata', seek)
          video.removeEventListener('canplay', seek)
        }
      }
    }
    video.play().catch((e) => {
      setPlaying(false)
      // No tap behind this start (Safari on iPhone, a reload): a big Play instead of a spinner.
      if (e && e.name === 'NotAllowedError' && alive) {
        setBlocked(true)
        setWaiting(false)
        setUi(true)
      }
    })
    playback.reportStart(startTicks)
    playback.startProgressReporting(ticks, 10000, () => ({ isPaused: video.paused }))
    // A stream the server is still preparing gets an answer instead of an endless spinner.
    slowTimer = setTimeout(() => {
      if (alive && video && video.readyState < 3 && !blocked()) setError(burn >= 0 ? 'O servidor está demorando para gravar a legenda no vídeo.' : 'O servidor está demorando para preparar o vídeo.')
    }, burn >= 0 ? 45000 : 30000)
    if (burn >= 0) {
      setSubIndex(burn)
      return
    }
    let want = sub !== undefined ? sub : subIndex()
    // The subtitle this title starts with: Portuguese, else the remembered or default one.
    if (!started) {
      started = true
      const playingAudio = (result.audioStreams || []).find((a) => a.index === result.selectedAudioStreamIndex)
      let s = portugueseDefault(result, playingAudio)
      if (s === undefined) s = await resolveInitialSubtitle(result, it, undefined, settings.all(), playingAudio).catch(() => null)
      want = s ? s.index : -1
    }
    if (!alive) return
    // No Portuguese in the file and audio in another language: Bazarr is asked for one, once per title.
    if (!bzAsked && !hasPortuguese(result)) {
      const playingAudio = (result.audioStreams || []).find((a) => a.index === result.selectedAudioStreamIndex)
      if (!(playingAudio && isPortuguese(playingAudio.language))) {
        bzAsked = true
        fetchPortuguese()
      }
    }
    // One the browser can't draw reopens once, burned in, from where this open started.
    if (!(await showSubtitle(want, result))) open(startTicks, { burn: want })
  }

  let dropSeek = () => {}
  const destroyStream = () => {
    dropSeek()
    dropSeek = () => {}
    stopSubtitles()
    if (hls) {
      hls.destroy()
      hls = null
    }
    if (video) {
      video.removeAttribute('src')
      video.load()
    }
  }

  // Safari's own fullscreen on iPhone draws only the video's text tracks, not the page: the text cues
  // also go in a track of the element, shown only while that fullscreen is up.
  const nativeTrack = () => {
    if (!nativeHls(video) || typeof VTTCue === 'undefined' || !video.addTextTrack) return null
    if (!video.__cfTrack) {
      video.__cfTrack = video.addTextTrack('subtitles', 'Legenda', 'pt')
      video.__cfTrack.mode = 'hidden'
    }
    return video.__cfTrack
  }
  const syncNativeCues = () => {
    const tr = nativeTrack()
    if (!tr) return
    if (tr.mode === 'disabled') tr.mode = 'hidden'
    try {
      while (tr.cues && tr.cues.length) tr.removeCue(tr.cues[0])
      for (const c of cues || []) {
        const text = cleanCue(c.Text)
        if (text) tr.addCue(new VTTCue(c.StartPositionTicks / TICKS, c.EndPositionTicks / TICKS, text))
      }
    } catch (e) {
      console.warn('[watch] native subtitles', e)
    }
  }
  const nativeShowing = (on_) => {
    const tr = video.__cfTrack
    if (tr) tr.mode = on_ ? 'showing' : 'hidden'
  }

  const stopSubtitles = () => {
    cues = null
    syncNativeCues()
    setCue('')
    if (pgs) {
      try {
        pgs.dispose()
      } catch (e) {
        // already gone
      }
      pgs = null
    }
  }

  const streamOf = (index, result = session()) => ((result && result.subtitleStreams) || []).find((x) => x.index === index)
  const drawable = (stream) => !isImageSubtitle(stream) || (/pgs/i.test(stream.codec || '') && !!stream.deliveryUrl)

  // Shows a subtitle on the stream that's open, never reopening it. False when the track has to be
  // burned in by the server.
  const showSubtitle = async (index, result = session()) => {
    stopSubtitles()
    setSubIndex(index)
    if (index < 0 || !result) return true
    const stream = streamOf(index, result)
    if (!stream) return true
    if (!drawable(stream)) return false
    if (isImageSubtitle(stream)) {
      try {
        const { PgsRenderer } = await import('libpgs')
        if (!alive || subIndex() !== index) return true
        const url = /^https?:/.test(stream.deliveryUrl) ? stream.deliveryUrl : `${String(jellyfinApi.getServerUrl()).replace(/\/+$/, '')}${stream.deliveryUrl}`
        pgs = new PgsRenderer({ video, subUrl: url, mode: 'mainThread' })
        return true
      } catch (e) {
        console.warn('[watch] PGS renderer', e)
        return false
      }
    }
    const data = await playback.fetchSubtitleData(stream)
    if (!alive || subIndex() !== index) return true
    cues = data && data.TrackEvents ? data.TrackEvents.slice().sort((a, b) => a.StartPositionTicks - b.StartPositionTicks) : null
    syncNativeCues()
    return true
  }

  // The viewer's pick from the menu. A burned-in track takes a new stream with it, and leaving one
  // takes a stream without it; both open from where the video is now.
  const pickSubtitle = async (index) => {
    if (index === subIndex() && (burned < 0 || burned === index)) return
    const at = ticks()
    const stream = streamOf(index)
    if (stream && !drawable(stream)) return open(at, { burn: index })
    if (burned >= 0) return open(at, { sub: index })
    if (!(await showSubtitle(index))) open(at, { burn: index })
  }

  // Text cues follow the clock every frame.
  const tick = () => {
    raf = requestAnimationFrame(tick)
    if (!video) return
    if (!dragging()) setTime(video.currentTime)
    if (cues) {
      const t = video.currentTime * TICKS
      let text = ''
      for (let i = 0; i < cues.length; i++) {
        const c = cues[i]
        if (c.StartPositionTicks > t) break
        if (c.EndPositionTicks >= t) text = text ? `${text}\n${cleanCue(c.Text)}` : cleanCue(c.Text)
      }
      if (text !== cue()) setCue(text)
    }
  }

  // Leaving reports where the video stopped before the title's page reads it again, so its
  // "Continuar" is up to date (at most a second and a half's wait).
  let stopped = false
  const reportStopNow = () => {
    if (stopped || !session()) return Promise.resolve()
    stopped = true
    playback.stopProgressReporting()
    return Promise.race([playback.reportStop(ticks()).catch(() => {}), new Promise((r) => setTimeout(r, 1500))])
  }
  const leave = async () => {
    if (fullscreenElement()) exitFullscreen()
    if (video) video.pause()
    // The stop report goes on its own; the page leaves at once (a quarter second at most), not after
    // the server answers.
    await Promise.race([reportStopNow(), new Promise((r) => setTimeout(r, 250))])
    if (history.length > 1) history.back()
    else navigate(item() && item().SeriesId ? `/item/${item().SeriesId}` : `/item/${params.id}`)
  }

  const toggle = () => {
    if (!video) return
    if (video.paused) video.play().catch(() => {})
    else video.pause()
    if (!touch) note({ icon: video.paused ? 'pause' : 'play' })
  }
  // A finger on the picture: a tap shows or hides the controls; two quick taps on a side jump 10
  // seconds back or ahead, as in the phone apps.
  let lastTap = { at: 0, side: '' }
  const tapVideo = (e) => {
    const r = root.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const side = x < 0.35 ? 'left' : x > 0.65 ? 'right' : ''
    const now = Date.now()
    const again = side && lastTap.side === side && now - lastTap.at < 350
    lastTap = { at: now, side }
    if (again) return seekBy(side === 'left' ? -SEEK_STEP : SEEK_STEP)
    if (ui() && playing()) hideUi()
    else showUi()
  }
  const seekTo = (sec) => {
    if (!video) return
    video.currentTime = Math.max(0, Math.min(duration() || 0, sec))
    setTime(video.currentTime)
  }
  const seekBy = (d) => {
    seekTo(video.currentTime + d)
    note({ icon: d < 0 ? 'replay10' : 'forward10' })
    showUi()
  }
  const applyVolume = (v) => {
    const x = Math.max(0, Math.min(1, v))
    setVolume(x)
    localStorage.setItem('cf.volume', String(x))
    if (video) {
      video.volume = x
      video.muted = x === 0 ? true : muted()
    }
  }
  const toggleMute = () => {
    setMuted(!muted())
    if (video) video.muted = muted()
    note({ icon: muted() ? 'mute' : 'volume' })
  }
  // Fullscreen on the player (its own controls stay), turned sideways on a phone; on iPhone, which
  // has no fullscreen but a video's, Safari's own player, the subtitles going with it.
  const toggleFull = async () => {
    if (fullscreenElement()) {
      if (screen.orientation && screen.orientation.unlock) try { screen.orientation.unlock() } catch (e) { /* not locked */ }
      return exitFullscreen()
    }
    if (canFullscreenElement(root)) {
      try {
        await enterFullscreen(root)
        if (touch && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {})
      } catch (e) {
        console.warn('[watch] fullscreen', e)
      }
      return
    }
    if (video.webkitEnterFullscreen) {
      try {
        video.webkitEnterFullscreen()
      } catch (e) {
        console.warn('[watch] native fullscreen', e)
      }
    }
  }

  const onKey = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return
    const k = e.key
    if (k === ' ' || k === 'k' || k === 'K') toggle()
    else if (k === 'ArrowLeft') seekBy(-SEEK_STEP)
    else if (k === 'ArrowRight') seekBy(SEEK_STEP)
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
      applyVolume(volume() + (k === 'ArrowUp' ? 0.1 : -0.1))
      note({ icon: volume() === 0 ? 'mute' : 'volume', text: `${Math.round(volume() * 100)}%` })
    }
    else if (k === 'f' || k === 'F') toggleFull()
    else if (k === 'm' || k === 'M') toggleMute()
    else if (k === 'Escape') {
      if (panel()) setPanel('')
      else if (!fullscreenElement()) leave()
    } else return
    e.preventDefault()
    showUi()
  }

  const trackAt = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    return { f, sec: f * (duration() || 0) }
  }

  // Each title the route names: the next episode keeps this page and changes the id.
  const load = async (id) => {
    await reportStopNow()
    stopped = false
    setItem(null)
    setSession(null)
    setSegments(null)
    setNext(null)
    nextTried = 0
    setCreditsOff(false)
    setCountFrom(0)
    setTrick(null)
    setPanel('')
    setSubIndex(-1)
    started = false
    burned = -1
    bzAsked = false
    langAudio = undefined
    setBz({ state: '', message: '' })
    try {
      const lang = getItemLanguage(id)
      const it = await jellyfinApi.api.getItem(id)
      if (!alive || id !== params.id) return
      langAudio = languageAudio(it, await lang)
      if (!alive || id !== params.id) return
      setItem(it)
      document.title = `${it.SeriesName ? it.SeriesName + ' · ' : ''}${it.Name} — Cabralflix`
      const resume = query.from === '0' ? 0 : (it.UserData && it.UserData.PlaybackPositionTicks) || 0
      await open(resume)
      playback.getMediaSegments(it.Id).then((s) => alive && setSegments(s)).catch(() => {})
      if (it.Type === 'Episode') {
        playback.getNextEpisode(it).then((n) => alive && setNext(n)).catch(() => {})
        jellyfinApi.api
          .getEpisodes(it.SeriesId, it.SeasonId || it.ParentId)
          .then((r) => alive && setEpisodes((r && r.Items) || []))
          .catch(() => {})
      } else setEpisodes([])
      // Jellyfin puts the trickplay sets on the item ({sourceId: {width: info}}); empty when the
      // server hasn't generated them.
      setTrick(trickOf(it.Trickplay, it.Id))
    } catch (e) {
      console.error('[watch] load', e)
      setError('Não foi possível carregar este título.')
    }
  }

  // The video's events, on the shared element while this page has it.
  const videoEvents = {
    play: () => {
      if (video.playbackRate !== speed()) video.playbackRate = speed()
      setPlaying(true)
      setBlocked(false)
      showUi()
    },
    pause: () => {
      setPlaying(false)
      setUi(true)
    },
    waiting: () => setWaiting(true),
    playing: () => {
      setWaiting(false)
      clearTimeout(slowTimer)
      if (/demorando/.test(error())) setError('')
    },
    canplay: () => setWaiting(false),
    durationchange: () => setDuration(isFinite(video.duration) ? video.duration : (s() && s().runTimeTicks / TICKS) || 0),
    progress: () => {
      const b = video.buffered
      if (b.length) setBuffered(b.end(b.length - 1))
    },
    ended: async () => {
      playback.reportStop(ticks()).catch(() => {})
      const n = next() || (await findNext())
      if (n) navigate(`/watch/${n.Id}`, { replace: true })
      else leave()
    },
    error: () => !hls && video.getAttribute('src') && setError('Este arquivo não pôde ser reproduzido no navegador.'),
    // Safari's own fullscreen (iPhone): its subtitles show only while it's up.
    webkitbeginfullscreen: () => nativeShowing(true),
    webkitendfullscreen: () => {
      nativeShowing(false)
      showUi()
    },
  }

  onMount(() => {
    window.addEventListener('keydown', onKey)
    const onFull = () => setFull(!!fullscreenElement())
    document.addEventListener('fullscreenchange', onFull)
    document.addEventListener('webkitfullscreenchange', onFull)
    onCleanup(() => {
      document.removeEventListener('fullscreenchange', onFull)
      document.removeEventListener('webkitfullscreenchange', onFull)
    })
    for (const [name, fn] of Object.entries(videoEvents)) video.addEventListener(name, fn)
    onCleanup(() => {
      for (const [name, fn] of Object.entries(videoEvents)) video.removeEventListener(name, fn)
    })
    video.playbackRate = 1
    video.muted = false
    raf = requestAnimationFrame(tick)
    video.volume = volume()
    showUi()
  })
  createEffect(on(() => params.id, (id) => load(id)))

  onCleanup(() => {
    alive = false
    window.removeEventListener('keydown', onKey)
    cancelAnimationFrame(raf)
    clearTimeout(hideTimer)
    clearTimeout(slowTimer)
    clearTimeout(bzNoteTimer)
    if (video) reportStopNow()
    destroyStream()
    document.title = 'Cabralflix'
  })

  const s = () => session()
  const audioTracks = () => (s() && s().audioStreams) || []
  const subTracks = () => textFirst((s() && s().subtitleStreams) || [])
  const name = () => {
    const it = item()
    if (!it) return ''
    return it.Type === 'Episode' ? it.SeriesName : it.Name
  }
  const episodeLine = () => {
    const it = item()
    return it && it.Type === 'Episode' ? `T${it.ParentIndexNumber}:E${it.IndexNumber} ${it.Name}` : ''
  }
  const skip = () => {
    const seg = segments()
    if (!seg) return null
    const t = time() * TICKS
    const hit = (seg.list || []).find((x) => (x.type === 'intro' || x.type === 'recap') && t >= x.start && x.end && t < x.end - TICKS)
    return hit ? { label: hit.type === 'recap' ? 'Pular resumo' : 'Pular abertura', to: hit.end / TICKS } : null
  }
  const nearEnd = () => next() && duration() > 0 && duration() - time() < 40

  // A series still arriving: the next episode may land while this one plays, so near the end it's looked up again.
  let nextTried = 0
  const findNext = async () => {
    const it = item()
    if (!it || it.Type !== 'Episode' || next()) return next()
    nextTried = Date.now()
    const n = await playback.getNextEpisode(it).catch(() => null)
    if (alive && n && item() === it) setNext(n)
    return n
  }
  createEffect(() => {
    const left = duration() - time()
    if (item() && !next() && duration() > 0 && left < 150 && Date.now() - nextTried > 20000) findNext()
  })

  // As on Netflix: when the credits start, the next episode counts down and plays by itself, unless "Ver créditos".
  const COUNTDOWN = 10
  const [creditsOff, setCreditsOff] = createSignal(false)
  // A memo, so the countdown below starts when the credits do and not again on every tick of the video's clock.
  const inCredits = createMemo(() => {
    const seg = segments()
    const t = time() * TICKS
    return !!(next() && seg && seg.creditsStart != null && t >= seg.creditsStart && (!seg.creditsEnd || t < seg.creditsEnd || duration() - time() < 2))
  })
  const [countFrom, setCountFrom] = createSignal(0)
  createEffect(
    on(inCredits, (on_) => {
      if (on_ && !creditsOff()) setCountFrom(Date.now())
      else if (!on_) setCountFrom(0)
    }),
  )
  const [now, setNow] = createSignal(Date.now())
  const ticker = setInterval(() => countFrom() && setNow(Date.now()), 250)
  onCleanup(() => clearInterval(ticker))
  const countLeft = () => (countFrom() && !creditsOff() ? Math.max(0, Math.min(COUNTDOWN, COUNTDOWN - Math.floor((now() - countFrom()) / 1000))) : null)
  createEffect(() => {
    if (countLeft() === 0 && playing() && next()) {
      setCountFrom(0)
      navigate(`/watch/${next().Id}`, { replace: true })
    }
  })

  return (
    <div
      class="player"
      classList={{ ui: ui() || !playing(), touch, 'panel-open': !!panel() }}
      ref={root}
      onMouseMove={() => !touch && showUi()}
      onClick={(e) => {
        if (!(e.target === video || e.target.classList.contains('center-msg') || e.target.classList.contains('video-slot'))) return
        if (panel()) return setPanel('')
        if (touch) return tapVideo(e)
        toggle()
      }}
      onDblClick={(e) => !touch && e.target === video && toggleFull()}
    >
      <div class="video-slot" ref={(el) => el.appendChild(video)} />
      <Show when={cue()}>
        <div class="subtitle">
          <span>{cue()}</span>
        </div>
      </Show>
      <Show when={!touch && waiting() && !error()}>
        <div class="center-msg">
          <div class="spinner" style={{ margin: 0 }} />
        </div>
      </Show>
      <Show when={!touch && blocked() && !error()}>
        <div class="center-msg">
          <button class="ctl big center-play" aria-label="Assistir" onClick={toggle}>
            <Icon name="play" />
          </button>
        </div>
      </Show>
      {/* On a phone the main controls sit in the middle, big enough for a thumb. */}
      <Show when={touch && !error()}>
        <div class="center-ctl" classList={{ busy: waiting() && !blocked() }}>
          <button class="ctl" aria-label="Voltar 10 segundos" onClick={() => seekBy(-SEEK_STEP)}>
            <Icon name="replay10" />
          </button>
          <Show when={!(waiting() && !blocked())} fallback={<div class="spinner" />}>
            <button class="ctl big" aria-label={playing() ? 'Pausar' : 'Assistir'} onClick={() => (toggle(), showUi())}>
              <Icon name={playing() ? 'pause' : 'play'} />
            </button>
          </Show>
          <button class="ctl" aria-label="Avançar 10 segundos" onClick={() => seekBy(SEEK_STEP)}>
            <Icon name="forward10" />
          </button>
        </div>
      </Show>
      <Show when={flash()}>
        <div class="center-msg">
          <div class="flash" classList={{ wide: !!flash().text }}>
            <Icon name={flash().icon} />
            <Show when={flash().text}>
              <span>{flash().text}</span>
            </Show>
          </div>
        </div>
      </Show>
      <Show when={error()}>
        <div class="error-box">
          <div>
            <p style={{ 'font-size': '20px' }}>{error()}</p>
            <div class="actions" style={{ 'justify-content': 'center' }}>
              <Show when={lastOpen}>
                <button class="btn btn-primary" onClick={() => open(...lastOpen)}>
                  Tentar de novo
                </button>
              </Show>
              <button class="btn btn-gray" onClick={leave}>
                Voltar
              </button>
            </div>
          </div>
        </div>
      </Show>

      <div class="top">
        <button class="ctl" aria-label="Voltar" onClick={leave}>
          <Icon name="back" />
        </button>
      </div>

      <Show when={skip()}>
        <button class="btn btn-primary skip-btn" onClick={() => seekTo(skip().to)}>
          {skip().label}
        </button>
      </Show>
      <Show when={!skip() && countLeft() != null}>
        <div class="skip-btn next-count">
          <button class="btn btn-gray" onClick={() => setCreditsOff(true)}>
            Ver créditos
          </button>
          <button class="btn btn-primary" onClick={() => navigate(`/watch/${next().Id}`, { replace: true })}>
            <span class="count-ring" style={{ '--p': `${(countLeft() / COUNTDOWN) * 100}%` }} />
            Próximo episódio em {countLeft()}
          </button>
        </div>
      </Show>
      <Show when={!skip() && countLeft() == null && nearEnd()}>
        <button class="btn btn-primary skip-btn" onClick={() => navigate(`/watch/${next().Id}`, { replace: true })}>
          <Icon name="next" /> Próximo episódio
        </button>
      </Show>

      <div class="bottom">
        <div class="timeline">
          <span class="time now">{clock(time())}</span>
          <div
            class="track"
            classList={{ drag: dragging() }}
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse' && !dragging()) return
              const p = trackAt(e)
              setHover({ x: p.f * 100, sec: p.sec })
              if (dragging()) setTime(p.sec)
            }}
            onPointerLeave={() => !dragging() && setHover(null)}
            onPointerDown={(e) => {
              if (e.button > 0) return
              const el = e.currentTarget
              try {
                el.setPointerCapture(e.pointerId)
              } catch (err) {
                // capture is a nicety
              }
              setDragging(true)
              showUi()
              const p = trackAt(e)
              setTime(p.sec)
              setHover({ x: p.f * 100, sec: p.sec })
              const up = (ev) => {
                el.removeEventListener('pointerup', up)
                el.removeEventListener('pointercancel', up)
                setDragging(false)
                const r = el.getBoundingClientRect()
                seekTo(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (duration() || 0))
                setHover(null)
                showUi()
              }
              el.addEventListener('pointerup', up)
              el.addEventListener('pointercancel', up)
            }}
          >
            <div class="rail">
              <div class="buf" style={{ width: `${duration() ? (buffered() / duration()) * 100 : 0}%` }} />
              <div class="done" style={{ width: `${duration() ? (time() / duration()) * 100 : 0}%` }} />
            </div>
            <div class="knob" style={{ left: `${duration() ? (time() / duration()) * 100 : 0}%` }} />
            <Show when={hover()}>
              <div class="hover-time" style={{ left: `${hover().x}%` }}>
                <Show when={thumbAt(hover().sec)}>
                  {(t) => <div class="thumb-tile" style={t()} />}
                </Show>
                {clock(hover().sec)}
              </div>
            </Show>
          </div>
          <span class="time">{clock(Math.max(0, duration() - time()))}</span>
        </div>
        <div class="bar">
          <Show when={!touch}>
            <button class="ctl" aria-label={playing() ? 'Pausar' : 'Assistir'} onClick={toggle}>
              <Icon name={playing() ? 'pause' : 'play'} />
            </button>
            <button class="ctl" aria-label="Voltar 10 segundos" onClick={() => seekBy(-SEEK_STEP)}>
              <Icon name="replay10" />
            </button>
            <button class="ctl" aria-label="Avançar 10 segundos" onClick={() => seekBy(SEEK_STEP)}>
              <Icon name="forward10" />
            </button>
          </Show>
          <div class="volume">
            <button class="ctl" aria-label={muted() ? 'Ativar som' : 'Silenciar'} onClick={toggleMute}>
              <Icon name={muted() || volume() === 0 ? 'mute' : 'volume'} />
            </button>
            <input type="range" min="0" max="1" step="0.05" value={muted() ? 0 : volume()} onInput={(e) => applyVolume(Number(e.currentTarget.value))} onPointerUp={(e) => e.currentTarget.blur()} aria-label="Volume" />
          </div>
          <div class="name">
            {name()}
            <Show when={episodeLine()}>
              <small>{episodeLine()}</small>
            </Show>
          </div>
          <Show when={next()}>
            <button class="ctl" aria-label="Próximo episódio" title="Próximo episódio" onClick={() => navigate(`/watch/${next().Id}`, { replace: true })}>
              <Icon name="next" />
            </button>
          </Show>
          <Show when={episodes().length > 1}>
            <button class="ctl" aria-label="Episódios" title="Episódios" onClick={() => setPanel(panel() === 'episodes' ? '' : 'episodes')}>
              <Icon name="episodes" />
            </button>
          </Show>
          <button class="ctl" aria-label="Áudio e legendas" title="Áudio, legendas e velocidade" onClick={() => setPanel(panel() === 'tracks' ? '' : 'tracks')}>
            <Icon name="subtitles" />
          </button>
          <button class="ctl" aria-label="Tela cheia" onClick={toggleFull}>
            <Icon name={full() ? 'exitFullscreen' : 'fullscreen'} />
          </button>
        </div>
      </div>

      <Show when={bz().state && bz().note !== false}>
        <div class="bz-note" classList={{ searching: bz().state === 'searching' }} role="status">
          <Show when={bz().state === 'searching'} fallback={<span>{bz().message}</span>}>
            <i class="bz-spin" />
            <span>Procurando legenda em português…</span>
          </Show>
        </div>
      </Show>
      <Show when={panel() === 'episodes'}>
        <div class="panel episodes-panel" onClick={(e) => e.stopPropagation()}>
          <section>
            <h3>{item() && item().SeasonName}</h3>
            <For each={episodes()}>
              {(ep) => (
                <button classList={{ on: ep.Id === params.id }} onClick={() => ep.Id !== params.id && navigate(`/watch/${ep.Id}`, { replace: true })}>
                  <span class="ep-num">{ep.IndexNumber}</span>
                  <span class="ep-thumb">
                    <Show when={ep.ImageTags && ep.ImageTags.Primary}>
                      <img src={jfImage(ep.Id, 'Primary', { width: 300, tag: ep.ImageTags.Primary })} alt="" loading="lazy" />
                    </Show>
                    <Show when={ep.UserData && ep.UserData.PlayedPercentage}>
                      <span class="ep-progress">
                        <i style={{ width: `${ep.UserData.PlayedPercentage}%` }} />
                      </span>
                    </Show>
                  </span>
                  <span class="ep-name">{ep.Name}</span>
                </button>
              )}
            </For>
          </section>
        </div>
      </Show>
      <Show when={panel() === 'tracks'}>
        <div class="panel" onClick={(e) => e.stopPropagation()}>
          <section>
            <h3>Áudio</h3>
            <For each={audioTracks()}>
              {(a) => (
                <button
                  classList={{ on: s().selectedAudioStreamIndex === a.index }}
                  onClick={() => {
                    if (s().selectedAudioStreamIndex !== a.index) open(ticks(), { audio: a.index, burn: burned })
                  }}
                >
                  <span class="tick">{s().selectedAudioStreamIndex === a.index ? '✓' : ''}</span>
                  {languagePt(a.language) || a.displayTitle || `Faixa ${a.index}`}
                  {a.channels > 2 ? ` ${a.channels === 6 ? '5.1' : a.channels === 8 ? '7.1' : a.channels + 'ch'}` : ''}
                </button>
              )}
            </For>
          </section>
          <section>
            <h3>Legendas</h3>
            <button classList={{ on: subIndex() < 0 }} onClick={() => pickSubtitle(-1)}>
              <span class="tick">{subIndex() < 0 ? '✓' : ''}</span>Desligadas
            </button>
            <For each={subTracks()}>
              {(t, i) => (
                <button classList={{ on: subIndex() === t.index }} onClick={() => pickSubtitle(t.index)}>
                  <span class="tick">{subIndex() === t.index ? '✓' : ''}</span>
                  {trackLabels(subTracks())[i()]}
                  <Show when={isImageSubtitle(t)}>
                    <small style={{ color: 'var(--text-3)', 'margin-left': '6px' }}>imagem</small>
                  </Show>
                </button>
              )}
            </For>
            <button class="bz-fetch" disabled={bz().state === 'searching'} onClick={fetchPortuguese}>
              <span class="tick">{bz().state === 'searching' ? <i class="bz-spin" /> : '+'}</span>
              {bz().state === 'searching' ? 'Procurando no Bazarr…' : bz().state === 'none' ? 'Procurar em português de novo' : 'Buscar legenda em português'}
            </button>
            <Show when={bz().state === 'none' && bz().message}>
              <small class="bz-msg">{bz().message}</small>
            </Show>
          </section>
          <section>
            <h3>Velocidade</h3>
            <For each={[0.5, 0.75, 1, 1.25, 1.5]}>
              {(r) => (
                <button
                  classList={{ on: speed() === r }}
                  onClick={() => {
                    setSpeed(r)
                    if (video) video.playbackRate = r
                  }}
                >
                  <span class="tick">{speed() === r ? '✓' : ''}</span>
                  {r === 1 ? 'Normal' : `${String(r).replace('.', ',')}x`}
                </button>
              )}
            </For>
          </section>
        </div>
      </Show>
    </div>
  )
}
