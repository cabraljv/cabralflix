// Self-check for the version swap helpers: node src/fork/versionSwap.check.mjs
import assert from 'node:assert/strict'
import { currentLine, offersChangeVersion, resolutionLabel, versionRows } from './versionSwap.js'

assert.equal(resolutionLabel(2160), '4K')
assert.equal(resolutionLabel(1080), '1080p')
assert.equal(resolutionLabel(null), '')

const current = { quality: 'Bluray-2160p', resolution: 2160, size: 6461243225, gbPerHour: 2.98, group: 'YTS.MX' }
assert.equal(currentLine(current), '4K · Bluray-2160p · 6.5 GB · 3.0 GB/h · YTS.MX')
assert.equal(currentLine(null), '')

const rows = versionRows({
  releases: [
    { guid: 'g1', indexerId: 3, title: 'HP2 2160p Bluray x265 DDP-KiNGDOM', quality: 'Bluray-2160p', resolution: 2160, size: 13.46e9, gbPerHour: 6.21, seeders: 32, group: 'KiNGDOM' },
    { guid: 'g2', indexerId: 4, title: 'HP2 1080p', quality: 'WEBRip-1080p', resolution: 1080, size: 4.26e9, gbPerHour: 1.96, seeders: 1, group: null },
  ],
})
assert.equal(rows.length, 3)
assert.equal(rows[0].id, 'auto')
assert.equal(rows[0].release, null)
assert.equal(rows[1].title, '4K · Bluray-2160p · 13.5 GB · 6.2 GB/h')
assert.equal(rows[1].detail, 'KiNGDOM · 32 seeders · HP2 2160p Bluray x265 DDP-KiNGDOM')
assert.equal(rows[2].detail, '1 seeder · HP2 1080p')
assert.equal(rows[2].release.guid, 'g2')
assert.equal(versionRows(null).length, 1)

const movie = { Type: 'Movie', CanDelete: true, ProviderIds: { Tmdb: '12445' } }
assert.equal(offersChangeVersion(movie, false), true)
assert.equal(offersChangeVersion(movie, true), false)
assert.equal(offersChangeVersion({ ...movie, CanDelete: false }, false), false)
assert.equal(offersChangeVersion({ ...movie, Type: 'Series' }, false), false)
assert.equal(offersChangeVersion({ ...movie, ProviderIds: {} }, false), false)

console.log('versionSwap ok')
