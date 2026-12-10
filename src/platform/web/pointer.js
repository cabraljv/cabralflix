// The mouse, the wheel and the browser's Back button for the browser build.
//
// The app is built for a remote: focus moves with the arrows and Enter acts. The mouse speaks the
// same language. A click finds what's under it and either calls its own mouse handler or focuses it
// and presses Enter, so every button that works with the remote works with a click.
//
// Most screens draw a row of cards or buttons inside one focusable node that keeps its own cursor.
// Such a node lists what's clickable in it through `mouseTargets`, a function returning boxes in
// stage coordinates, each with `click()` and optionally `hover()`. The pointer asks the topmost
// node under it first, so a dialog over a page takes the click.
import { rootNode } from '@solidtv/solid'
import { toStage } from './stage.js'

const KEYS = {
  Up: [38, 'ArrowUp'],
  Down: [40, 'ArrowDown'],
  Left: [37, 'ArrowLeft'],
  Right: [39, 'ArrowRight'],
  Enter: [13, 'Enter'],
  Back: [27, 'Escape'],
}

export const pressKey = (name) => {
  const [keyCode, key] = KEYS[name]
  const make = (type) => {
    const e = new KeyboardEvent(type, { key, code: key, keyCode, which: keyCode, bubbles: true, cancelable: true })
    if (e.keyCode !== keyCode) {
      Object.defineProperty(e, 'keyCode', { get: () => keyCode })
      Object.defineProperty(e, 'which', { get: () => keyCode })
    }
    return e
  }
  document.dispatchEvent(make('keydown'))
  document.dispatchEvent(make('keyup'))
}

const interactive = (n) => typeof n.onMouseClick === 'function' || typeof n.mouseTargets === 'function' || typeof n.onEnter === 'function'

// Every interactive node whose box holds the point, in draw order, so the last one is on top. A
// hidden node hides what's in it, and a clipping node cuts its children to its box.
const nodesAt = (x, y) => {
  const out = []
  const walk = (n, clip) => {
    const lng = n.lng
    if (!lng || (lng.worldAlpha !== undefined && lng.worldAlpha <= 0) || n.alpha === 0) return
    let c = clip
    const t = lng.globalTransform
    const nx = t ? t.tx : lng.absX || 0
    const ny = t ? t.ty : lng.absY || 0
    const w = (lng.props ? lng.props.w : n.width) * (t ? t.ta || 1 : 1)
    const h = (lng.props ? lng.props.h : n.height) * (t ? t.td || 1 : 1)
    if (n.clipping) c = { x: nx, y: ny, w, h }
    const inClip = !c || (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)
    if (inClip && w > 0 && h > 0 && x >= nx && x <= nx + w && y >= ny && y <= ny + h && interactive(n)) out.push(n)
    const kids = n.children
    if (kids) for (let i = 0; i < kids.length; i++) if (kids[i] && kids[i].lng) walk(kids[i], c)
  }
  walk(rootNode, null)
  return out
}

const inBox = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h

// What a press at the point would do: { target } from a node's list, or { node } to click or enter.
const resolve = (x, y) => {
  const hits = nodesAt(x, y)
  for (let i = hits.length - 1; i >= 0; i--) {
    const n = hits[i]
    if (typeof n.mouseTargets === 'function') {
      const list = n.mouseTargets() || []
      for (let j = list.length - 1; j >= 0; j--) if (list[j] && inBox(list[j], x, y)) return { node: n, target: list[j] }
      // A node that lists its targets and has none here lets the press go to what's under it,
      // unless it's a modal that keeps every press.
      if (n.mouseModal) return { node: n, none: true }
      continue
    }
    return { node: n }
  }
  return null
}

const act = (hit) => {
  if (!hit || hit.none) return
  if (hit.target) return hit.target.click && hit.target.click()
  const n = hit.node
  if (typeof n.onMouseClick === 'function') return n.onMouseClick()
  if (typeof n.setFocus === 'function') n.setFocus()
  setTimeout(() => pressKey('Enter'), 0)
}

let lastHover = null
const hover = (hit) => {
  const key = hit ? (hit.target ? hit.target.key || hit.target : hit.node) : null
  document.body.style.cursor = hit && !hit.none ? 'pointer' : ''
  if (key === lastHover) return
  lastHover = key
  if (!hit || hit.none) return
  if (hit.target && hit.target.hover) hit.target.hover()
  else if (!hit.target && typeof hit.node.onMouseHover === 'function') hit.node.onMouseHover()
}

let moveQueued = false
let lastMove = null
const onMove = (e) => {
  lastMove = e
  if (moveQueued) return
  moveQueued = true
  requestAnimationFrame(() => {
    moveQueued = false
    const p = toStage(lastMove.clientX, lastMove.clientY)
    hover(resolve(p.x, p.y))
  })
}

const onDown = (e) => {
  // The mouse's own back button goes back, as in any page.
  if (e.button === 3) {
    e.preventDefault()
    pressKey('Back')
    return
  }
  if (e.button !== 0) return
  // A text field over the stage keeps its clicks.
  if (e.target && e.target.tagName === 'INPUT') return
  const p = toStage(e.clientX, e.clientY)
  act(resolve(p.x, p.y))
}

// The wheel moves focus a row or a card at a time, at most every 140ms so a flick doesn't race.
let wheelAt = 0
const onWheel = (e) => {
  e.preventDefault()
  const now = Date.now()
  if (now - wheelAt < 140) return
  const dx = e.shiftKey ? e.deltaY : e.deltaX
  const dy = e.shiftKey ? 0 : e.deltaY
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 4) {
    wheelAt = now
    pressKey(dx > 0 ? 'Right' : 'Left')
  } else if (Math.abs(dy) > 4) {
    wheelAt = now
    pressKey(dy > 0 ? 'Down' : 'Up')
  }
}

// The browser's Back goes back in the app. A spare history entry stays on top, so the press
// arrives here instead of leaving the page.
const armHistory = () => history.pushState({ cabralflix: true }, '', location.href)
const onPop = () => {
  armHistory()
  pressKey('Back')
}

export const installPointer = () => {
  window.addEventListener('mousemove', onMove, { passive: true })
  window.addEventListener('mousedown', onDown)
  window.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  armHistory()
  window.addEventListener('popstate', onPop)
}
