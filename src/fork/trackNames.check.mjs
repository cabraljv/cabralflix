// Self-check for track names: node src/fork/trackNames.check.mjs
import assert from 'node:assert/strict'
import { friendlyTrackLabel, languageName } from './trackNames.js'

assert.equal(languageName('eng'), 'English')
assert.equal(languageName('pt-br'), 'Portuguese (Brazil)')
assert.equal(languageName('por'), 'Portuguese')
assert.equal(languageName('und'), '')
assert.equal(languageName(''), '')
assert.equal(friendlyTrackLabel({ language: 'eng', displayTitle: 'SDH - English - Default - PGSSUB' }), 'English (SDH)')
assert.equal(friendlyTrackLabel({ language: 'pt-br', displayTitle: 'Portuguese (Brazil) - SUBRIP - External' }), 'Portuguese (Brazil)')
assert.equal(friendlyTrackLabel({ language: 'spa', isForced: true }), 'Spanish (Forced)')
assert.equal(friendlyTrackLabel({ language: '', displayTitle: 'Commentary' }), 'Commentary')
console.log('trackNames ok')
