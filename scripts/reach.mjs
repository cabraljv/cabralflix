// Lists the files under src that nothing reaches from the app's entry, following static imports,
// re-exports and dynamic import()s, with the Vite aliases. Run after cutting a feature to see what
// can go:
//   node scripts/reach.mjs            # the unreached files, one per line
//   node scripts/reach.mjs --count    # how many, and their lines
//   node scripts/reach.mjs --why src/pages/Games/Games.jsx   # the import chain that reaches it
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const src = join(root, 'src')
const ENTRIES = [join(src, 'index.jsx')]
const EXTS = ['', '.js', '.jsx', '.mjs', '/index.js', '/index.jsx']

const alias = (spec) => {
  let m = spec.match(/^@moonfin\/app\/src\/(.*)$/)
  if (m) return join(src, m[1])
  m = spec.match(/^@moonfin\/platform-(webos|tizen|vega|xbox|web)(.*)$/)
  if (m) return join(src, 'platform', m[1]) + m[2]
  return null
}
const resolveSpec = (from, spec) => {
  const base = spec.startsWith('.') ? resolve(dirname(from), spec) : alias(spec)
  if (!base) return null
  for (const e of EXTS) {
    const p = base + e
    if (existsSync(p) && statSync(p).isFile()) return p
  }
  return null
}
const IMPORT = /(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g

const seen = new Set()
const parent = new Map()
const stack = [...ENTRIES]
while (stack.length) {
  const f = stack.shift()
  if (seen.has(f)) continue
  seen.add(f)
  const text = readFileSync(f, 'utf8')
  for (const m of text.matchAll(IMPORT)) {
    const spec = m[1] || m[2] || m[3]
    const to = resolveSpec(f, spec)
    if (to && to.startsWith(src)) {
      if (!parent.has(to) && !ENTRIES.includes(to)) parent.set(to, f)
      stack.push(to)
    }
  }
}

const why = process.argv.indexOf('--why')
if (why > 0) {
  let f = resolve(root, process.argv[why + 1])
  const chain = []
  while (f) {
    chain.push(relative(root, f))
    f = parent.get(f)
  }
  console.log(seen.has(resolve(root, process.argv[why + 1])) ? chain.reverse().join('\n  <- ') : 'not reached')
  process.exit(0)
}

const all = []
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.(js|jsx|mjs)$/.test(n)) all.push(p)
  }
}
walk(src)
// Checks aren't listed: one whose file went fails in scripts/checks.mjs, and goes with it.
const dead = all.filter((p) => !seen.has(p) && !p.endsWith('.check.mjs')).map((p) => relative(root, p)).sort()
if (process.argv.includes('--count')) {
  const lines = dead.reduce((s, p) => s + readFileSync(join(root, p), 'utf8').split('\n').length, 0)
  console.log(`${dead.length} unreached files, ${lines} lines (of ${all.length} files)`)
} else console.log(dead.join('\n'))
