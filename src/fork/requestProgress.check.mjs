// Self-check for the request progress helpers and formatBytes: node src/fork/requestProgress.check.mjs
import assert from 'node:assert/strict'
import { isReady, isStuck, canStart, progressStep, remainingSeconds, formatEta, formatBytes } from './requestProgress.js'

// The stepper: searching-like stages, then downloading, adding, ready.
for (const stage of ['sending', 'searching', 'notFound', 'unreleased']) assert.equal(progressStep(stage), 0, stage)
assert.equal(progressStep('downloading'), 1)
assert.equal(progressStep('importing'), 2)
assert.equal(progressStep('ready'), 3)
assert.equal(progressStep('whatever'), 3)
assert.equal(progressStep({ stage: 'downloading' }), 1)

// Ready needs the library id too.
assert.equal(isReady({ stage: 'ready', jellyfinId: 'abc' }), true)
assert.equal(isReady({ stage: 'ready', jellyfinId: null }), false)
assert.equal(isReady({ stage: 'importing', jellyfinId: 'abc' }), false)
assert.equal(isReady(null), false)
assert.equal(isStuck({ stage: 'notFound' }), true)
assert.equal(isStuck({ stage: 'searching' }), false)

// A series can start as soon as one episode is in the library, while the rest are still coming.
assert.equal(canStart({ stage: 'downloading', jellyfinId: 's', episodesReady: 1, playable: { jellyfinId: 'e' } }), true)
assert.equal(canStart({ stage: 'downloading', jellyfinId: 's', episodesReady: 0, playable: null }), false)
assert.equal(canStart({ stage: 'downloading', jellyfinId: null, episodesReady: 1, playable: { jellyfinId: 'e' } }), false)
assert.equal(canStart({ stage: 'ready', jellyfinId: 'm' }), true)
assert.equal(canStart(null), false)

// The ETA counts down from when the answer arrived, and runs out to null.
const t0 = 1000000
assert.equal(remainingSeconds({ etaSeconds: 120, fetchedAt: t0 }, t0), 120)
assert.equal(remainingSeconds({ etaSeconds: 120, fetchedAt: t0 }, t0 + 30000), 90)
assert.equal(remainingSeconds({ etaSeconds: 120, fetchedAt: t0 }, t0 + 120000), null)
assert.equal(remainingSeconds({ etaSeconds: null, fetchedAt: t0 }, t0), null)

// "~40 s", "~3 min", "~1 h 20 min".
assert.equal(formatEta(3), '~10 s')
assert.equal(formatEta(10), '~10 s')
assert.equal(formatEta(31), '~40 s')
assert.equal(formatEta(59.9), '~60 s')
assert.equal(formatEta(60), '~1 min')
assert.equal(formatEta(125), '~3 min')
assert.equal(formatEta(3540), '~59 min')
assert.equal(formatEta(3541), '~1 h')
assert.equal(formatEta(3600), '~1 h')
assert.equal(formatEta(4800), '~1 h 20 min')

// Base 1000, one decimal under 100 except in bytes.
assert.equal(formatBytes(0), '0 B')
assert.equal(formatBytes(999), '999 B')
assert.equal(formatBytes(1000), '1.0 KB')
assert.equal(formatBytes(1500000), '1.5 MB')
assert.equal(formatBytes(123456789), '123 MB')
assert.equal(formatBytes(4.2e12), '4.2 TB')
assert.equal(formatBytes(2.5e15), '2500 TB')

console.log('requestProgress ok')
