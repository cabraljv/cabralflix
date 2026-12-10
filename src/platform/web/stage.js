// The browser build lays out on the same 1920x1080 stage as the TV and scales it to fit the window,
// centred, keeping 16:9. The renderer draws the stage at a fixed resolution picked at start (it can't
// change it later), and CSS does the scaling. Pages that place DOM over the stage (the video, the
// text inputs) map their stage boxes through toPage.
export const STAGE_W = 1920
export const STAGE_H = 1080

let fit = { k: 1, x: 0, y: 0 }
export const stageFit = () => fit

const measure = () => {
  const w = window.innerWidth || STAGE_W
  const h = window.innerHeight || STAGE_H
  const k = Math.min(w / STAGE_W, h / STAGE_H)
  return { k, x: Math.round((w - STAGE_W * k) / 2), y: Math.round((h - STAGE_H * k) / 2) }
}

// How sharp the stage draws: the window's size in device pixels at start, between 1x and 2x of 1080p.
export const stageResolution = () => {
  const m = measure()
  return Math.max(1, Math.min(2, m.k * (window.devicePixelRatio || 1)))
}

const listeners = []
export const onStageFit = (fn) => listeners.push(fn)

const apply = () => {
  fit = measure()
  const app = document.getElementById('app')
  if (app) {
    app.style.transformOrigin = '0 0'
    app.style.transform = `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})`
  }
  listeners.forEach((fn) => fn(fit))
}

export const installStageFit = () => {
  const root = document.documentElement.style
  root.width = '100%'
  root.height = '100%'
  const body = document.body.style
  body.width = '100%'
  body.height = '100%'
  body.overflow = 'hidden'
  apply()
  window.addEventListener('resize', apply)
}

// A box on the stage as a box on the page.
export const toPage = (r) => ({ x: fit.x + r.x * fit.k, y: fit.y + r.y * fit.k, w: r.w * fit.k, h: r.h * fit.k })
// A point on the page as a point on the stage.
export const toStage = (px, py) => ({ x: (px - fit.x) / fit.k, y: (py - fit.y) / fit.k })
