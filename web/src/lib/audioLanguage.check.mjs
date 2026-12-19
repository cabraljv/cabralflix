// Self-check for the audio track a title starts on: node web/src/lib/audioLanguage.check.mjs
import assert from 'node:assert/strict'
import { languageAudio } from './audioLanguage.js'

// A file whose default audio is track `def`, with one audio track per language, numbered from 1.
const file = (def, ...langs) => ({
  MediaSources: [{ DefaultAudioStreamIndex: def, MediaStreams: [{ Type: 'Video', Index: 0 }, ...langs.map((l, i) => ({ Type: 'Audio', Index: i + 1, Language: l, DisplayTitle: l }))] }],
})
const dub = { language: 'dub' }
const original = (name) => ({ language: 'original', originalLanguage: name })

// Dubbed: the Portuguese track, unless it's already the default (then direct play stays).
assert.equal(languageAudio(file(1, 'eng', 'por'), dub), 2)
assert.equal(languageAudio(file(1, 'por', 'eng'), dub), undefined)
assert.equal(languageAudio(file(1, 'eng', 'spa'), dub), undefined)
// Original: the track in the original language, by Radarr/Sonarr's name for it, 639-2 codes either way.
assert.equal(languageAudio(file(1, 'por', 'eng'), original('English')), 2)
assert.equal(languageAudio(file(1, 'eng', 'jpn', 'por'), original('Japanese')), 2)
assert.equal(languageAudio(file(1, 'por', 'fre'), original('French')), 2)
assert.equal(languageAudio(file(1, 'por', 'ger'), original('German')), 2)
// Original language unknown: at least not the dub.
assert.equal(languageAudio(file(1, 'por', 'eng'), original('')), 2)
// A Brazilian film, one track, or no language asked: the file's default.
assert.equal(languageAudio(file(1, 'por', 'eng'), original('Portuguese (Brazil)')), undefined)
assert.equal(languageAudio(file(1, 'eng'), dub), undefined)
assert.equal(languageAudio(file(1, 'por', 'eng'), null), undefined)
assert.equal(languageAudio(null, dub), undefined)
console.log('audioLanguage ok')
