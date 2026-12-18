// Going back lands where you were, as in an app: each address keeps how far it was scrolled, and on
// Back the page goes there again once it has grown tall enough (its rows arrive a moment after it
// opens). A title opened over a page (?t=) keeps its own scroll the same way.
const pageY = new Map()
const boxY = new Map()
let popped = false
const stops = {}

// The page under a title's details is the same page: ?t= doesn't count.
const pageKey = () => {
  const q = new URLSearchParams(location.search)
  q.delete('t')
  const s = q.toString()
  return location.pathname + (s ? `?${s}` : '')
}

// Keeps going to `y` as the content grows, for a few seconds, until the person scrolls themselves.
const follow = (slot, getMax, apply, y) => {
  if (stops[slot]) stops[slot]()
  let done = false
  const end = () => {
    done = true
    window.removeEventListener('touchstart', end, true)
    window.removeEventListener('wheel', end, true)
    window.removeEventListener('keydown', end, true)
  }
  window.addEventListener('touchstart', end, { capture: true, passive: true })
  window.addEventListener('wheel', end, { capture: true, passive: true })
  window.addEventListener('keydown', end, true)
  const started = Date.now()
  const step = () => {
    if (done) return
    const reach = Math.min(y, getMax())
    apply(reach)
    if (reach >= y - 2 || Date.now() - started > 5000) return end()
    setTimeout(step, 100)
  }
  requestAnimationFrame(step)
  stops[slot] = end
  return end
}

export const initScrollMemory = () => {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  for (const name of ['pushState', 'replaceState']) {
    const orig = history[name].bind(history)
    history[name] = (...args) => {
      if (name === 'pushState') popped = false
      return orig(...args)
    }
  }
  window.addEventListener('scroll', () => {
    if (document.body.style.overflow !== 'hidden') pageY.set(pageKey(), window.scrollY)
  }, { passive: true })
  window.addEventListener('popstate', () => {
    popped = true
    const y = pageY.get(pageKey()) || 0
    follow(
      'page',
      () => document.documentElement.scrollHeight - window.innerHeight,
      (v) => window.scrollTo(0, v),
      y,
    )
  })
}

// A title's details (the overlay's scroller): remembers its scroll, and brings it back on Back.
export const rememberBox = (el, key) => {
  const onScroll = () => boxY.set(key, el.scrollTop)
  el.addEventListener('scroll', onScroll, { passive: true })
  let end = null
  const y = boxY.get(key)
  if (popped && y > 0) end = follow('box', () => el.scrollHeight - el.clientHeight, (v) => (el.scrollTop = v), y)
  return () => {
    el.removeEventListener('scroll', onScroll)
    if (end) end()
  }
}
