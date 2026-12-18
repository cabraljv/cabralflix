// The player's <video>: one element for the whole visit, so a tap anywhere in the app can unlock it.
// Safari on iPhone only lets a video start with sound on its own after a tap has called play() on that
// same element; the player opens a beat after the tap on "Assistir" (the title and the stream are
// fetched first), too late for that tap to count. So the first tap in the app calls play() on the
// still empty element, and from then on the player can start it by itself.
let el = null
let primed = false

export const playerVideo = () => {
  if (!el) {
    el = document.createElement('video')
    el.setAttribute('playsinline', '')
    el.setAttribute('webkit-playsinline', '')
    el.playsInline = true
    el.preload = 'auto'
  }
  return el
}

const prime = () => {
  if (primed) return
  const v = playerVideo()
  if (v.currentSrc) return
  primed = true
  try {
    const p = v.play()
    if (p && p.catch) p.catch(() => {})
    v.pause()
  } catch (e) {
    // nothing to unlock here
  }
}

export const primeOnFirstTap = () => {
  document.addEventListener('touchend', prime, { capture: true, passive: true })
  document.addEventListener('click', prime, { capture: true })
}

// iPhone: no MediaSource (only ManagedMediaSource), and Safari plays HLS itself. Its own player is the
// steadiest there: AirPlay, Picture in Picture, its fullscreen and the lock screen all work with it.
export const nativeHls = (video) =>
  typeof window !== 'undefined' && !window.MediaSource && !!video.canPlayType('application/vnd.apple.mpegurl')

// A phone or tablet: controls for a finger, not a mouse.
export const isTouch = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches

// Fullscreen on the page's own element (Android, iPad, desktop) or, on iPhone, which has no fullscreen
// for anything but a video, Safari's own video player.
const doc = () => document
export const fullscreenElement = () => doc().fullscreenElement || doc().webkitFullscreenElement || null
export const canFullscreenElement = (el) => !!(el && (el.requestFullscreen || el.webkitRequestFullscreen) && (doc().fullscreenEnabled || doc().webkitFullscreenEnabled))
export const enterFullscreen = async (el) => {
  if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' })
  else await el.webkitRequestFullscreen()
}
export const exitFullscreen = () => {
  try {
    if (doc().exitFullscreen) return doc().exitFullscreen().catch(() => {})
    if (doc().webkitExitFullscreen) doc().webkitExitFullscreen()
  } catch (e) {
    // already out
  }
  return Promise.resolve()
}
