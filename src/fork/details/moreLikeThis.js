// Cabralflix: More Like This is TMDB's recommendations through Seerr (spec §8, detail_page.dart's
// _cabralflixMoreLikeThis of the web fork), on every details style. No drawing here, so checks run in node.
import { TMDB_MORE_LIKE_THIS } from '../cabralflix.js'

// The cards More Like This shows and the Seerr overlay the page draws the rest from: Seerr's recommendations for
// the title, else its similar titles, else the library's own similar list. When Seerr's cards fill the section,
// Seerr's own Recommendations and Similar rows leave the page, so nothing shows twice.
export const moreLikeThis = (librarySimilar, seerr) => {
  const library = librarySimilar || []
  if (!TMDB_MORE_LIKE_THIS || !seerr || !seerr.isActive) return { similar: library, seerr }
  const recs = seerr.recommendationCards || []
  const cards = recs.length ? recs : seerr.similarCards || []
  if (!cards.length) return { similar: library, seerr }
  const pieces = { ...(seerr.pieces || {}), recommendations: false, similar: false }
  return { similar: cards, seerr: { ...seerr, pieces, hasTabContent: Object.keys(pieces).some((k) => pieces[k]) } }
}
