// Helpers for the mouse in the browser build (platform/web/pointer.js). A focusable node that keeps
// its own cursor over several drawn items lists them through a `mouseTargets` prop: a function
// returning { x, y, w, h, key, click, hover } boxes on the 1920x1080 stage. On the TV nothing
// calls it.

// A node's box on the stage, from the renderer's world transform, or null before it's drawn.
export const boxOf = (node) => {
  const l = node && node.lng
  if (!l) return null
  const t = l.globalTransform
  const w = (l.props ? l.props.w : node.width || 0) * (t && t.ta ? t.ta : 1)
  const h = (l.props ? l.props.h : node.height || 0) * (t && t.td ? t.td : 1)
  const x = t ? t.tx : l.absX || 0
  const y = t ? t.ty : l.absY || 0
  return { x, y, w, h }
}

// A target over a drawn node.
export const over = (node, key, click, hover) => {
  const b = boxOf(node)
  return b && b.w > 0 && b.h > 0 ? { ...b, key, click, hover } : null
}

// A target over a box given in a node's own coordinates.
export const within = (node, box, key, click, hover) => {
  const b = boxOf(node)
  if (!b || !box) return null
  const k = b.w && node.lng && node.lng.props && node.lng.props.w ? b.w / node.lng.props.w : 1
  return { x: b.x + box.x * k, y: b.y + box.y * k, w: box.w * k, h: box.h * k, key, click, hover }
}

// The targets of a list, dropping the ones not drawn.
export const targets = (list) => list.filter(Boolean)
