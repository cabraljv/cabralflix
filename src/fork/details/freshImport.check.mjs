// Self-check for the fresh import helper: node src/fork/details/freshImport.check.mjs
import assert from 'node:assert/strict'
import { awaitsMetadata } from './freshImport.js'

// Just landed: the folder's name, no overview, no poster.
assert.equal(awaitsMetadata({ Type: 'Movie', Name: 'Toy Story (1995) [tmdbid-862]' }), true)
// The folder's name stays a sign even once a picture is in.
assert.equal(awaitsMetadata({ Type: 'Movie', Name: 'Toy Story (1995) [tmdbid-862]', ImageTags: { Primary: 'x' } }), true)
assert.equal(awaitsMetadata({ Type: 'Series', Name: 'Show [tvdbid=123]' }), true)
// Nothing read yet under a plain name.
assert.equal(awaitsMetadata({ Type: 'Series', Name: 'Show', ImageTags: {} }), true)
// Read: an overview or a poster is enough.
assert.equal(awaitsMetadata({ Type: 'Movie', Name: 'Toy Story - Os Rivais', Overview: 'Um boneco' }), false)
assert.equal(awaitsMetadata({ Type: 'Movie', Name: 'Toy Story', ImageTags: { Primary: 'x' } }), false)
// Only movies and series, the pages a request opens.
assert.equal(awaitsMetadata({ Type: 'Episode', Name: 'Episode 1' }), false)
assert.equal(awaitsMetadata(null), false)

console.log('freshImport ok')
