// Self-check for the fork's Settings cut: node src/fork/settingsTrim.check.mjs
import assert from 'node:assert/strict'
import { trimSchema } from './settingsTrim.js'

const schema = [
  { id: 'account', subcategories: [{ id: 'account', rows: [{ id: 'signIn' }, { key: 'autoLogin' }, { id: 'family' }, { id: 'kidsMode' }, { id: 'parentalControls' }, { id: 'servers' }] }] },
  { id: 'appearance', subcategories: [{ id: 'appearance', rows: [{ key: 'theme' }] }] },
  { id: 'about', subcategories: [{ id: 'about', opensView: 'about' }] },
]
const out = trimSchema(schema)
assert.deepEqual(out.map((c) => c.id), ['account', 'about'])
assert.deepEqual(out[0].subcategories[0].rows.map((r) => r.id || r.key), ['signIn', 'autoLogin', 'servers'])
assert.equal(out[1].subcategories[0].rows, undefined, 'a screen without rows stays as it is')
assert.equal(schema[0].subcategories[0].rows.length, 6, 'upstream schema untouched')
console.log('settingsTrim checks passed')
