import { useNavigate, useParams, useSearchParams } from '@solidjs/router'
import { For, Show, createSignal, onCleanup, onMount } from 'solid-js'
import Icon from '../components/Icon.jsx'
import * as jellyfinApi from '@shared/services/jellyfinApi.js'
import * as playback from '@shared/services/playback.js'
import * as settings from '@shared/state/settings.js'
import { resolveInitialSubtitle } from '@shared/pages/Player/initialSubtitle.js'
import { isImageSubtitle, textFirst } from '@shared/fork/subtitleNormalize.js'
import { friendlyTrackLabel, languageName } from '@shared/fork/trackNames.js'
import { TICKS, clock } from '../lib/model.js'

const HIDE_MS = 3200
const SEEK_STEP = 10

// Subtitle text as plain lines: ASS override tags and markup go, line breaks stay.
const cleanCue = (t) =>
  String(t || '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim()

const isPortuguese = (lang) => /^(por|pt|pob|pt-br|pt_br)$/i.test(String(lang || ''))

// As on the TV: Portuguese text subtitles over audio in another language, Brazilian first; over
// Portuguese audio, only a forced track.
const portugueseDefault = (result, audio) => {
  const subs = (result.subtitleStreams || []).filter((x) => isPortuguese(x.language) && !isImageSubtitle(x))
  const ptAudio = audio && isPortuguese(audio.language)
  const pool = ptAudio ? subs.filter((x) => x.isForced) : subs.filter((x) => !x.isForced)
  return pool.find((x) => /br|brazil/i.test(`${x.language} ${x.displayTitle || ''} ${x.title || ''}`)) || pool[0] || null
}

// The player: the video fills the window, the controls show while the mouse moves.
export default function Watch() {
  const params = useParams()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  let video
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
  const [panel, setPanel] = createSignal(false)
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

  const ticks = () => Math.floor((video ? video.currentTime : 0) * TICKS)

  const showUi = () => {
    setUi(true)
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      if (video && !video.paused && !panel() && !dragging()) setUi(false)
    }, HIDE_MS)
  }

  // Opens the stream at `startTicks`, with the audio track asked for (a remux) or the default.
  const open = async (startTicks, audioIndex) => {
    setError('')
    setWaiting(true)
    destroyStream()
    const it = item()
    let result
    try {
      result =
        audioIndex != null
          ? await playback.changeAudioStream(audioIndex, startTicks)
          : await playback.getPlaybackInfo(it.Id, { item: it, startPositionTicks: startTicks })
    } catch (e) {
      console.error('[watch] playback info', e)
      setError('This title cannot be played right now.')
      return
    }
    if (!alive || !result) return
    setSession(result)
    if (import.meta.env.DEV) window.__watch = { result, video, hls: () => hls }
    const start = startTicks / TICKS
    const hlsUrl = /\.m3u8/i.test(result.url) || /mpegurl/i.test(result.mimeType || '')
    // hls.js wherever MediaSource exists: Chrome's own HLS player turns away HEVC and HDR in fMP4.
    // Safari on iPhone has no MediaSource and plays HLS itself.
    const Hls = hlsUrl ? (await import('hls.js')).default : null
    if (!alive) return
    if (Hls && Hls.isSupported()) {
      hls = new Hls({ startPosition: start, maxBufferLength: 40, backBufferLength: 30, enableWorker: true })
      // Jellyfin lists a converted H.264 version next to a copy of the file's own video: the copy is
      // taken whenever the browser decodes it.
      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        const levels = data.levels || []
        const copy = levels.findIndex((l) => /^(hvc1|hev1|av01|vp09)/.test(l.videoCodec || '') && MediaSource.isTypeSupported(`video/mp4; codecs="${l.videoCodec}"`))
        if (copy >= 0 && levels.length > 1) {
          hls.startLevel = copy
          hls.currentLevel = copy
        }
      })
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad()
        else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError()
        else setError('Playback stopped. Try again.')
      })
      hls.loadSource(result.url)
      hls.attachMedia(video)
    } else {
      video.src = result.url
      if (start > 0) video.addEventListener('loadedmetadata', () => (video.currentTime = start), { once: true })
    }
    video.play().catch(() => setPlaying(false))
    playback.reportStart(startTicks)
    playback.startProgressReporting(ticks, 10000, () => ({ isPaused: video.paused }))
    // The subtitle this title starts with: the remembered one, else Portuguese text.
    if (audioIndex == null) {
      const audio = (result.audioStreams || []).find((a) => a.index === result.selectedAudioStreamIndex)
      const s = (await resolveInitialSubtitle(result, it, undefined, settings.all(), audio).catch(() => null)) || portugueseDefault(result, audio)
      if (alive) pickSubtitle(s ? s.index : -1, result)
    } else if (subIndex() >= 0) pickSubtitle(subIndex(), result)
  }

  const destroyStream = () => {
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

  const stopSubtitles = () => {
    cues = null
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

  const pickSubtitle = async (index, result = session()) => {
    stopSubtitles()
    setSubIndex(index)
    if (index < 0 || !result) return
    const stream = (result.subtitleStreams || []).find((s) => s.index === index)
    if (!stream) return
    if (isImageSubtitle(stream)) {
      if (!stream.deliveryUrl) return
      const { PgsRenderer } = await import('libpgs')
      if (!alive || subIndex() !== index) return
      const url = /^https?:/.test(stream.deliveryUrl) ? stream.deliveryUrl : `${String(jellyfinApi.getServerUrl()).replace(/\/+$/, '')}${stream.deliveryUrl}`
      pgs = new PgsRenderer({ video, subUrl: url, mode: 'mainThread' })
      return
    }
    const data = await playback.fetchSubtitleData(stream)
    if (!alive || subIndex() !== index) return
    cues = data && data.TrackEvents ? data.TrackEvents.slice().sort((a, b) => a.StartPositionTicks - b.StartPositionTicks) : null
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

  const leave = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    if (history.length > 1) history.back()
    else navigate(item() && item().SeriesId ? `/item/${item().SeriesId}` : `/item/${params.id}`)
  }

  const toggle = () => {
    if (!video) return
    if (video.paused) video.play()
    else video.pause()
    setFlash(video.paused ? 'pause' : 'play')
    setTimeout(() => setFlash(null), 600)
  }
  const seekTo = (sec) => {
    if (!video) return
    video.currentTime = Math.max(0, Math.min(duration() || 0, sec))
    setTime(video.currentTime)
  }
  const seekBy = (d) => {
    seekTo(video.currentTime + d)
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
  }
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else root.requestFullscreen().catch(() => {})
  }

  const onKey = (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return
    const k = e.key
    if (k === ' ' || k === 'k' || k === 'K') toggle()
    else if (k === 'ArrowLeft') seekBy(-SEEK_STEP)
    else if (k === 'ArrowRight') seekBy(SEEK_STEP)
    else if (k === 'ArrowUp') applyVolume(volume() + 0.1)
    else if (k === 'ArrowDown') applyVolume(volume() - 0.1)
    else if (k === 'f' || k === 'F') toggleFull()
    else if (k === 'm' || k === 'M') toggleMute()
    else if (k === 'Escape') {
      if (panel()) setPanel(false)
      else if (!document.fullscreenElement) leave()
    } else return
    e.preventDefault()
    showUi()
  }

  const trackAt = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
    return { f, sec: f * (duration() || 0) }
  }

  onMount(async () => {
    window.addEventListener('keydown', onKey)
    const onFull = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFull)
    onCleanup(() => document.removeEventListener('fullscreenchange', onFull))
    raf = requestAnimationFrame(tick)
    video.volume = volume()
    showUi()
    try {
      const it = await jellyfinApi.api.getItem(params.id)
      if (!alive) return
      setItem(it)
      document.title = `${it.SeriesName ? it.SeriesName + ' · ' : ''}${it.Name} — Cabralflix`
      const resume = query.from === '0' ? 0 : (it.UserData && it.UserData.PlaybackPositionTicks) || 0
      await open(resume)
      playback.getMediaSegments(it.Id).then((s) => alive && setSegments(s)).catch(() => {})
      if (it.Type === 'Episode') playback.getNextEpisode(it).then((n) => alive && setNext(n)).catch(() => {})
    } catch (e) {
      console.error('[watch] load', e)
      setError('This title could not be loaded.')
    }
  })

  onCleanup(() => {
    alive = false
    window.removeEventListener('keydown', onKey)
    cancelAnimationFrame(raf)
    clearTimeout(hideTimer)
    playback.stopProgressReporting()
    if (video && session()) playback.reportStop(ticks()).catch(() => {})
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
    return it && it.Type === 'Episode' ? `S${it.ParentIndexNumber}:E${it.IndexNumber} ${it.Name}` : ''
  }
  const skip = () => {
    const seg = segments()
    if (!seg) return null
    const t = time() * TICKS
    const hit = (seg.list || []).find((x) => (x.type === 'intro' || x.type === 'recap') && t >= x.start && x.end && t < x.end - TICKS)
    return hit ? { label: hit.type === 'recap' ? 'Skip recap' : 'Skip intro', to: hit.end / TICKS } : null
  }
  const nearEnd = () => next() && duration() > 0 && duration() - time() < 40

  return (
    <div
      class="player"
      classList={{ ui: ui() || !playing() }}
      ref={root}
      onMouseMove={showUi}
      onClick={(e) => {
        if (e.target === video || e.target.classList.contains('center-msg')) {
          if (panel()) setPanel(false)
          else toggle()
        }
      }}
      onDblClick={(e) => e.target === video && toggleFull()}
    >
      <video
        ref={video}
        playsinline
        onPlay={() => {
          setPlaying(true)
          showUi()
        }}
        onPause={() => {
          setPlaying(false)
          setUi(true)
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onDurationChange={() => setDuration(isFinite(video.duration) ? video.duration : (s() && s().runTimeTicks / TICKS) || 0)}
        onProgress={() => {
          const b = video.buffered
          if (b.length) setBuffered(b.end(b.length - 1))
        }}
        onEnded={() => {
          playback.reportStop(ticks()).catch(() => {})
          if (next()) navigate(`/watch/${next().Id}`, { replace: true })
          else leave()
        }}
        onError={() => !hls && setError('This file could not be played in the browser.')}
      />
      <Show when={cue()}>
        <div class="subtitle">
          <span>{cue()}</span>
        </div>
      </Show>
      <Show when={waiting() && !error()}>
        <div class="center-msg">
          <div class="spinner" style={{ margin: 0 }} />
        </div>
      </Show>
      <Show when={flash()}>
        <div class="center-msg">
          <div class="flash">
            <Icon name={flash()} />
          </div>
        </div>
      </Show>
      <Show when={error()}>
        <div class="error-box">
          <div>
            <p style={{ 'font-size': '20px' }}>{error()}</p>
            <button class="btn btn-primary" onClick={leave}>
              Back
            </button>
          </div>
        </div>
      </Show>

      <div class="top">
        <button class="ctl" aria-label="Back" onClick={leave}>
          <Icon name="back" />
        </button>
      </div>

      <Show when={skip()}>
        <button class="btn btn-primary skip-btn" onClick={() => seekTo(skip().to)}>
          {skip().label}
        </button>
      </Show>
      <Show when={!skip() && nearEnd()}>
        <button class="btn btn-primary skip-btn" onClick={() => navigate(`/watch/${next().Id}`, { replace: true })}>
          <Icon name="next" /> Next episode
        </button>
      </Show>

      <div class="bottom">
        <div class="timeline">
          <div
            class="track"
            classList={{ drag: dragging() }}
            onMouseMove={(e) => {
              const p = trackAt(e)
              setHover({ x: p.f * 100, sec: p.sec })
              if (dragging()) setTime(p.sec)
            }}
            onMouseLeave={() => !dragging() && setHover(null)}
            onMouseDown={(e) => {
              const el = e.currentTarget
              setDragging(true)
              setTime(trackAt(e).sec)
              const up = (ev) => {
                window.removeEventListener('mouseup', up)
                setDragging(false)
                const r = el.getBoundingClientRect()
                seekTo(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (duration() || 0))
                setHover(null)
              }
              window.addEventListener('mouseup', up)
            }}
          >
            <div class="rail">
              <div class="buf" style={{ width: `${duration() ? (buffered() / duration()) * 100 : 0}%` }} />
              <div class="done" style={{ width: `${duration() ? (time() / duration()) * 100 : 0}%` }} />
            </div>
            <div class="knob" style={{ left: `${duration() ? (time() / duration()) * 100 : 0}%` }} />
            <Show when={hover()}>
              <div class="hover-time" style={{ left: `${hover().x}%` }}>
                {clock(hover().sec)}
              </div>
            </Show>
          </div>
          <span class="time">{clock(Math.max(0, duration() - time()))}</span>
        </div>
        <div class="bar">
          <button class="ctl" aria-label={playing() ? 'Pause' : 'Play'} onClick={toggle}>
            <Icon name={playing() ? 'pause' : 'play'} />
          </button>
          <button class="ctl" aria-label="Back 10 seconds" onClick={() => seekBy(-SEEK_STEP)}>
            <Icon name="replay10" />
          </button>
          <button class="ctl" aria-label="Forward 10 seconds" onClick={() => seekBy(SEEK_STEP)}>
            <Icon name="forward10" />
          </button>
          <div class="volume">
            <button class="ctl" aria-label={muted() ? 'Unmute' : 'Mute'} onClick={toggleMute}>
              <Icon name={muted() || volume() === 0 ? 'mute' : 'volume'} />
            </button>
            <input type="range" min="0" max="1" step="0.05" value={muted() ? 0 : volume()} onInput={(e) => applyVolume(Number(e.currentTarget.value))} aria-label="Volume" />
          </div>
          <div class="name">
            {name()}
            <Show when={episodeLine()}>
              <small>{episodeLine()}</small>
            </Show>
          </div>
          <Show when={next()}>
            <button class="ctl" aria-label="Next episode" title="Next episode" onClick={() => navigate(`/watch/${next().Id}`, { replace: true })}>
              <Icon name="next" />
            </button>
          </Show>
          <button class="ctl" aria-label="Audio and subtitles" title="Audio & Subtitles" onClick={() => setPanel(!panel())}>
            <Icon name="subtitles" />
          </button>
          <button class="ctl" aria-label="Full screen" onClick={toggleFull}>
            <Icon name={full() ? 'exitFullscreen' : 'fullscreen'} />
          </button>
        </div>
      </div>

      <Show when={panel()}>
        <div class="panel" onClick={(e) => e.stopPropagation()}>
          <section>
            <h3>Audio</h3>
            <For each={audioTracks()}>
              {(a) => (
                <button
                  classList={{ on: s().selectedAudioStreamIndex === a.index }}
                  onClick={() => {
                    if (s().selectedAudioStreamIndex !== a.index) open(ticks(), a.index)
                  }}
                >
                  <span class="tick">{s().selectedAudioStreamIndex === a.index ? '✓' : ''}</span>
                  {languageName(a.language) || a.displayTitle || `Track ${a.index}`}
                  {a.channels > 2 ? ` ${a.channels === 6 ? '5.1' : a.channels === 8 ? '7.1' : a.channels + 'ch'}` : ''}
                </button>
              )}
            </For>
          </section>
          <section>
            <h3>Subtitles</h3>
            <button classList={{ on: subIndex() < 0 }} onClick={() => pickSubtitle(-1)}>
              <span class="tick">{subIndex() < 0 ? '✓' : ''}</span>Off
            </button>
            <For each={subTracks()}>
              {(t) => (
                <button classList={{ on: subIndex() === t.index }} onClick={() => pickSubtitle(t.index)}>
                  <span class="tick">{subIndex() === t.index ? '✓' : ''}</span>
                  {friendlyTrackLabel(t)}
                  <Show when={isImageSubtitle(t)}>
                    <small style={{ color: 'var(--text-3)', 'margin-left': '6px' }}>image</small>
                  </Show>
                </button>
              )}
            </For>
          </section>
        </div>
      </Show>
    </div>
  )
}
