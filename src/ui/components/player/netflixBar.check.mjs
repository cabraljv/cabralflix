// Self-check for the Netflix-style bar: node src/ui/components/player/netflixBar.check.mjs
import assert from 'node:assert/strict'
import { NETFLIX, netflixLayout, netflixXs } from './osdLayout.js'

const lay = netflixLayout()
assert.equal(lay.btnY, 972)
assert.equal(lay.barY, 932)
assert.ok(lay.top < lay.barY)
assert.ok(netflixLayout({ fetching: true }).fetchY < lay.barY)

// Three on the left from the edge, four on the right ending at it, the title between them.
const { xs, titleX, titleW } = netflixXs(3, 4, 84)
assert.deepEqual(xs.slice(0, 3), [24, 120, 216])
assert.equal(xs[6] + 84, 1896)
assert.equal(titleX, 216 + 84 + 32)
assert.equal(titleX + titleW + 32, xs[3])
assert.equal(NETFLIX.BAR_W + NETFLIX.TIME_W, 1872)

console.log('netflixBar ok')
