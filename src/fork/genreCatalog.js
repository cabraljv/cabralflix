// Cabralflix: the genres the Genres page lists, taken from TMDB through Seerr rather than from the library, verbatim from
// lib/data/services/cabralflix/genre_catalog.dart of the web fork (spec §7.2). TMDB keeps films and series apart and
// joins some series genres ("Action & Adventure", "Sci-Fi & Fantasy"), so each genre names the film genre and the
// series one that covers it. No imports, so checks run in node.

// A subgenre is a TMDB keyword inside the genre. media is 'movie', 'tv' or 'both'.
const sub = (key, title, keyword, media = 'movie') => ({ key, title, keyword, media })

export const SUBGENRES = {
  superhero: sub('superhero', 'Super-heróis', 9715, 'both'),
  martialArts: sub('martialArts', 'Artes marciais', 779),
  spy: sub('spy', 'Espionagem', 470, 'both'),
  heist: sub('heist', 'Assaltos', 10051),
  revenge: sub('revenge', 'Vingança', 9748),
  timeTravel: sub('timeTravel', 'Viagem no tempo', 4379, 'both'),
  space: sub('space', 'Espaço', 9882, 'both'),
  dragons: sub('dragons', 'Dragões', 12554, 'both'),
  magic: sub('magic', 'Magia', 2343, 'both'),
  survival: sub('survival', 'Sobrevivência', 10349, 'both'),
  roadTrip: sub('roadTrip', 'Pé na estrada', 7312),
  anime: sub('anime', 'Anime', 210024, 'both'),
  romCom: sub('romCom', 'Comédia romântica', 389245, 'both'),
  darkComedy: sub('darkComedy', 'Humor ácido', 10123, 'both'),
  parody: sub('parody', 'Paródias', 9755),
  satire: sub('satire', 'Sátira', 8201, 'both'),
  standUp: sub('standUp', 'Stand-up', 9716, 'both'),
  highSchool: sub('highSchool', 'No colégio', 6270, 'both'),
  sitcom: sub('sitcom', 'Sitcoms', 193171, 'tv'),
  mockumentary: sub('mockumentary', 'Mockumentary', 11800, 'both'),
  trueCrime: sub('trueCrime', 'Crimes reais', 33722, 'both'),
  mafia: sub('mafia', 'Máfia', 10391, 'both'),
  serialKiller: sub('serialKiller', 'Serial killers', 10714, 'both'),
  cops: sub('cops', 'Policiais', 8015, 'both'),
  lawyers: sub('lawyers', 'Advogados e tribunais', 10909, 'both'),
  nature: sub('nature', 'Natureza', 221355, 'both'),
  musicDoc: sub('musicDoc', 'Música', 246377, 'both'),
  sportsDoc: sub('sportsDoc', 'Esportes', 159290, 'both'),
  biography: sub('biography', 'Biografias', 5565),
  comingOfAge: sub('comingOfAge', 'Amadurecimento', 10683, 'both'),
  sports: sub('sports', 'Esportes', 6075),
  medical: sub('medical', 'Hospitais', 258786, 'tv'),
  books: sub('books', 'Baseados em livros', 818, 'both'),
  christmas: sub('christmas', 'Natal', 207317),
  vampires: sub('vampires', 'Vampiros', 3133, 'both'),
  dystopia: sub('dystopia', 'Distopias', 4565, 'both'),
  aliens: sub('aliens', 'Alienígenas', 9951, 'both'),
  ai: sub('ai', 'Inteligência artificial', 310),
  cyberpunk: sub('cyberpunk', 'Cyberpunk', 12190),
  postApocalyptic: sub('postApocalyptic', 'Pós-apocalipse', 4458, 'both'),
  kaiju: sub('kaiju', 'Kaiju', 161791),
  conspiracy: sub('conspiracy', 'Conspirações', 10410, 'both'),
  haunted: sub('haunted', 'Casas mal-assombradas', 3358),
  musicals: sub('musicals', 'Musicais', 4344),
  slasher: sub('slasher', 'Slasher', 12339),
  zombies: sub('zombies', 'Zumbis', 12377, 'both'),
  foundFootage: sub('foundFootage', 'Found footage', 163053),
  monsters: sub('monsters', 'Monstros', 1299),
  psychological: sub('psychological', 'Suspense psicológico', 12565),
  erotic: sub('erotic', 'Thriller erótico', 207767),
}

// key is stable for routes: the film genre's id, or "tv-<id>" for a series-only genre. movieId/tvId are null where
// TMDB has no such genre. subgenres are SUBGENRES keys in page order, and mixes the film genres paired with this one
// for a "{name} + {mix}" row.
const genre = (key, name, movieId, tvId, subgenres = [], mixes = []) => ({ key, name, movieId, tvId, subgenres, mixes })

// In the order the Genres page lists them.
export const GENRES = [
  genre('28', 'Ação', 28, 10759, ['superhero', 'martialArts', 'spy', 'heist', 'revenge'], [35, 878, 80, 53]),
  genre('12', 'Aventura', 12, 10759, ['space', 'timeTravel', 'dragons', 'magic', 'survival', 'roadTrip'], [14, 10751, 16, 878]),
  genre('16', 'Animação', 16, 16, ['anime', 'superhero', 'magic', 'books'], [10751, 35, 14, 12]),
  genre(
    '35',
    'Comédia',
    35,
    35,
    ['romCom', 'sitcom', 'darkComedy', 'standUp', 'parody', 'satire', 'mockumentary', 'highSchool'],
    [18, 80, 27, 28],
  ),
  genre('80', 'Crime', 80, 80, ['trueCrime', 'mafia', 'serialKiller', 'heist', 'cops', 'lawyers'], [18, 53, 9648, 35]),
  genre('99', 'Documentário', 99, 99, ['trueCrime', 'nature', 'musicDoc', 'sportsDoc', 'biography'], [36, 10402, 10752]),
  genre('18', 'Drama', 18, 18, ['biography', 'comingOfAge', 'books', 'sports', 'lawyers', 'medical'], [10749, 80, 36, 10752]),
  genre('10751', 'Família', 10751, 10751, ['christmas', 'magic', 'books'], [16, 12, 14, 35]),
  genre('14', 'Fantasia', 14, 10765, ['magic', 'dragons', 'vampires', 'books'], [12, 16, 35, 27]),
  genre(
    '878',
    'Ficção científica',
    878,
    10765,
    ['dystopia', 'space', 'timeTravel', 'aliens', 'ai', 'cyberpunk', 'postApocalyptic', 'kaiju'],
    [28, 27, 53],
  ),
  genre(
    '27',
    'Terror',
    27,
    null,
    ['slasher', 'zombies', 'haunted', 'vampires', 'foundFootage', 'monsters', 'survival'],
    [35, 878, 9648, 53],
  ),
  genre('53', 'Thriller', 53, null, ['psychological', 'conspiracy', 'serialKiller', 'spy', 'erotic'], [80, 9648, 28, 27]),
  genre('9648', 'Mistério', 9648, 9648, ['conspiracy', 'serialKiller', 'haunted'], [53, 80, 27]),
  genre('10749', 'Romance', 10749, null, ['romCom', 'comingOfAge', 'books', 'christmas'], [18, 35, 14]),
  genre('36', 'História', 36, 10768, ['biography'], [18, 10752, 10749]),
  genre('10752', 'Guerra', 10752, 10768, ['biography'], [18, 36, 28]),
  genre('10402', 'Música', 10402, null, ['musicals', 'musicDoc'], [18, 35, 10749]),
  genre('37', 'Faroeste', 37, 37, ['revenge'], [28, 18, 35]),
  genre('tv-10762', 'Infantil', null, 10762),
  genre('tv-10764', 'Reality', null, 10764),
]

// Genres whose pages keep series tagged Kids (TMDB tv genre 10762); every other page drops them.
export const KIDS_GENRE_IDS = [16, 10751, 10762]
export const KIDS_TV_GENRE = 10762
// A genre page row with fewer items than this on its first page is left out.
export const MIN_ROW_ITEMS = 5

export const genreByKey = (key) => GENRES.find((g) => g.key === String(key)) || null

// The genre a TMDB genre id stands for, from a film (tv false) or a series (tv true). The first match wins, so the
// series genre 10759 opens Ação.
export const genreByTmdb = (id, tv) => GENRES.find((g) => (tv ? g.tvId : g.movieId) === Number(id)) || null

// Name of the genre whose film genre is [id], for the "{name} + {mix}" rows.
export const movieGenreName = (id) => {
  const g = GENRES.find((x) => x.movieId === Number(id))
  return g ? g.name : ''
}

// 'both' when the genre has a film and a series genre, else the one it has.
export const genreMedia = (g) => (g.movieId != null && g.tvId != null ? 'both' : g.movieId != null ? 'movie' : 'tv')

// The media a subgenre row asks for on this genre's page, or null when the genre can't hold it: a 'tv' subgenre needs
// a series genre, a 'movie' one a film genre, and 'both' takes whatever the genre has.
export const subgenreMedia = (g, s) => {
  if (s.media === 'tv') return g.tvId != null ? 'tv' : null
  if (s.media === 'movie') return g.movieId != null ? 'movie' : null
  return genreMedia(g)
}

// The genre's subgenres as objects, in page order.
export const subgenresOf = (g) => g.subgenres.map((k) => SUBGENRES[k]).filter(Boolean)
