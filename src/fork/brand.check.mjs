// Self-check for the on-screen name: node src/fork/brand.check.mjs
import assert from 'node:assert/strict'
import { brand } from './brand.js'

assert.equal(brand('Moonfin version {version}'), 'Cabralflix version {version}')
assert.equal(brand('Update Moonfin to use it. Moonfin!'), 'Update Cabralflix to use it. Cabralflix!')
assert.equal(brand('Install the Moonfin plugin on the server'), 'Install the Moonfin plugin on the server')
assert.equal(brand('Home'), 'Home')
assert.equal(brand(undefined), undefined)
console.log('brand checks passed')
