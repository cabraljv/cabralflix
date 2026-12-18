// Portuguese (Brazil) for what the shared logic hands over in English: the rows' titles, the
// request progress the status API reports, and the Downloads helpers' strings.

const br = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '')
}
export const brDate = br
export const brDates = (text) => String(text || '').replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, y, mo, d) => `${d}/${mo}/${y}`)

const ROWS = {
  'Continue Watching': 'Continuar assistindo',
  'Recent Requests': 'Pedidos recentes',
  'Recommended for You': 'Recomendados para você',
  'New Releases for You': 'Lançamentos para você',
  'Top 10 Today': 'Top 10 em alta hoje',
  'Top 10 Netflix Series in Brazil': 'Top 10 séries na Netflix no Brasil',
  'Top 10 Netflix Movies in Brazil': 'Top 10 filmes na Netflix no Brasil',
  'Trending on Netflix': 'Em alta na Netflix',
  'Trending on Prime Video': 'Em alta no Prime Video',
  History: 'Assistidos recentemente',
  Browse: 'Explorar',
  'Your Watchlist': 'Sua lista de desejos',
  'Recently Added': 'Adicionados recentemente',
  Trending: 'Em alta',
  'Upcoming Movies': 'Filmes em breve',
  'Upcoming Series': 'Séries em breve',
  'Popular Movies': 'Filmes populares',
  'Popular Series': 'Séries populares',
  'Top Rated Movies': 'Filmes mais bem avaliados',
  'Top Rated Series': 'Séries mais bem avaliadas',
  'Top Rated': 'Mais bem avaliados',
  'Top Rated TV': 'Séries mais bem avaliadas',
  'Top Rated Series': 'Séries mais bem avaliadas',
  'Movie Genres': 'Gêneros de filmes',
  'Series Genres': 'Gêneros de séries',
  Networks: 'Canais e streamings',
  Studios: 'Estúdios',
  'New Releases': 'Lançamentos',
}
// "na Netflix", "no Prime Video": the article before a service's name.
export const onService = (name) => `${/^(netflix|hbo|hbo max|max)$/i.test(String(name || '').trim()) ? 'na' : 'no'} ${name}`

const PATTERNS = [
  [/^Top 10 (Series|Movies) Today on (.+)$/, (_, kind, name) => `Top 10 ${kind === 'Series' ? 'séries' : 'filmes'} hoje ${onService(name)}`],
  [/^Recommended for You on (.+)$/, (_, name) => `Recomendados para você ${onService(name)}`],
  [/^Popular on (.+)$/, (_, name) => `Populares ${onService(name)}`],
  [/^Movies on (.+)$/, (_, name) => `Filmes ${onService(name)}`],
  [/^(.+) Originals$/, 'Originais $1'],
  [/^Because You Watched (.+)$/, 'Porque você assistiu $1'],
  [/^(.+) Series$/, 'Séries de $1'],
  [/^(.+) Movies$/, 'Filmes de $1'],
]
export const rowTitle = (t) => {
  const s = String(t || '')
  if (ROWS[s]) return ROWS[s]
  for (const [re, to] of PATTERNS) if (re.test(s)) return typeof to === 'function' ? s.replace(re, to) : s.replace(re, (all, g) => to.replace('$1', genrePt(g)))
  return s
}

// The status API's progress lines.
export const progressText = (detail) => {
  const d = String(detail || '')
  // A series' line about one episode: "S01E02: Downloading via TorBox".
  const ep = /^S(\d+)E(\d+): (.*)$/.exec(d)
  if (ep) return `T${Number(ep[1])}:E${Number(ep[2])} · ${progressText(ep[3])}`
  if (d === 'Adding to the library') return 'Adicionando à biblioteca'
  if (d === 'Downloaded, adding to the library') return 'Baixado, adicionando à biblioteca'
  if (d === 'Downloaded, but it could not be added to the library') return 'Baixado, mas não entrou na biblioteca'
  if (d === 'Waiting for an admin to approve the request') return 'Aguardando um administrador aprovar o pedido'
  if (d === 'No air date yet') return 'Ainda sem data de estreia'
  let r = /^The request did not reach (\w+)\. Try again\.$/.exec(d)
  if (r) return `O pedido não chegou ao ${r[1]}. Tente de novo.`
  r = /^Waiting in the queue(?: \((.+)\))?$/.exec(d)
  if (r) return r[1] ? `Na fila (${r[1]})` : 'Na fila'
  r = /^Download stalled \(([^)]+)\)(?:: (.*))?$/.exec(d)
  if (r) return `Download parado (${r[1]})${r[2] ? `: ${r[2]}` : ''}`
  r = /^Download failed \((.+)\)$/.exec(d)
  if (r) return `O download falhou (${r[1]})`
  r = /^Airs (\d{4}-\d{2}-\d{2})$/.exec(d)
  if (r) return `Estreia em ${br(r[1])}`
  r = /^Every released episode is here(?: \(next episode (\d{4}-\d{2}-\d{2})\))?$/.exec(d)
  if (r) return r[1] ? `Todos os episódios lançados já estão aqui (o próximo sai em ${br(r[1])})` : 'Todos os episódios lançados já estão aqui'
  r = /^No release found yet(?: \(searched (\d+) min ago\))?(\. It keeps retrying on its own\.)?$/.exec(d)
  if (r) return `Nenhuma versão encontrada ainda${r[1] ? (r[1] === '0' ? ' (última busca agora há pouco)' : ` (última busca há ${r[1]} min)`) : ''}${r[2] ? '. Continua tentando sozinho.' : ''}`
  if (d === 'Getting the new version') return 'Baixando a nova versão'
  if (d === 'Searching for a release') return 'Procurando uma versão'
  if (d === 'Sending the request to the downloader') return 'Enviando o pedido'
  let m = /^Downloading via (.+)$/.exec(d)
  if (m) return `Baixando via ${m[1]}`
  m = /^No release found yet \(searched (\d+) min ago\)/.exec(d)
  if (m) return `Nenhuma versão encontrada ainda (última busca há ${m[1]} min). Continua tentando sozinho.`
  m = /^Not released yet(?: \(expected (\d{4}-\d{2}-\d{2})\))?/.exec(d)
  if (m) return m[1] ? `Ainda não lançado (previsto para ${br(m[1])})` : 'Ainda não lançado'
  return brDates(d)
}

// The status API's log of a request ("Por quê?"): the fixed lines in Portuguese, the rest (the apps' own messages) as
// they come, with the dates as Brazil writes them.
export const logText = (line) => {
  const l = String(line || '')
  let m = /^The request never reached (\w+)\.$/.exec(l)
  if (m) return `O pedido nunca chegou ao ${m[1]}.`
  m = /^Last search: (\d+) min ago\.$/.exec(l)
  if (m) return `Última busca: há ${m[1]} min.`
  m = /^No errors in (\w+) since the request \(last hour at most\)\.$/.exec(l)
  if (m) return `Nenhum erro no ${m[1]} desde o pedido (na última hora, no máximo).`
  if (l === 'Nothing was grabbed for this title yet.') return 'Nada foi baixado para este título ainda.'
  if (l === 'Not monitored: it will not be searched automatically.') return 'Não monitorado: não será buscado automaticamente.'
  if (l === 'Not released yet according to Radarr.') return 'Ainda não lançado, segundo o Radarr.'
  return brDates(l)
}

const STRINGS = {
  'free of {total}': 'livres de {total}',
  'Movies & series {size}': 'Filmes e séries {size}',
  'Everything else {size}': 'Outros arquivos {size}',
  'Free {size}': 'Livre {size}',
  'In the cloud · {size}': 'Na nuvem · {size}',
  '{n} season': '{n} temporada',
  '{n} seasons': '{n} temporadas',
  Movie: 'Filme',
  'added {date}': 'adicionado em {date}',
  'watched by {names}': 'assistido por {names}',
  'Season {n}': 'Temporada {n}',
  '{n} file': '{n} arquivo',
  '{n} files': '{n} arquivos',
  'Delete "{what}"?': 'Apagar "{what}"?',
  'Removes it from the server for everyone and frees about {size}. It can be requested again later.':
    'Sai do servidor para todo mundo e libera cerca de {size}. Dá para pedir de novo depois.',
  'Deleted {what} · {size} freed': '{what} apagado · {size} liberados',
  'Could not delete {what}: {error}': 'Não deu para apagar {what}: {error}',
}
export const L = (s) => STRINGS[s] || s

// The bands on catalog cards (fork/posterOverlay.js).
export const bandText = (t) =>
  String(t || '')
    .replace(/^SOON · /, 'EM BREVE · ')
    .replace(/^AWAITING APPROVAL$/, 'AGUARDANDO APROVAÇÃO')
    .replace(/^SEARCHING…$/, 'PROCURANDO…')
    .replace(/^DOWNLOADING /, 'BAIXANDO ')
    .replace(/^QUEUED$/, 'NA FILA')
    .replace(/^PAUSED /, 'PAUSADO ')
    .replace(/^STALLED /, 'PARADO ')
    .replace(/^IMPORTING$/, 'IMPORTANDO')
    .replace(/^IMPORT BLOCKED$/, 'IMPORTAÇÃO BLOQUEADA')
    .replace(/^FAILED$/, 'FALHOU')

// TMDB's genre names, which Seerr's genre lists keep in English.
const GENRES = {
  Action: 'Ação',
  Adventure: 'Aventura',
  'Action & Adventure': 'Ação e aventura',
  Animation: 'Animação',
  Comedy: 'Comédia',
  Crime: 'Crime',
  Documentary: 'Documentário',
  Drama: 'Drama',
  Family: 'Família',
  Fantasy: 'Fantasia',
  History: 'História',
  Horror: 'Terror',
  Kids: 'Infantil',
  Music: 'Música',
  Mystery: 'Mistério',
  News: 'Notícias',
  Reality: 'Reality',
  Romance: 'Romance',
  'Science Fiction': 'Ficção científica',
  'Sci-Fi & Fantasy': 'Ficção científica e fantasia',
  Soap: 'Novela',
  Talk: 'Talk show',
  Thriller: 'Suspense',
  'TV Movie': 'Filme para TV',
  War: 'Guerra',
  'War & Politics': 'Guerra e política',
  Western: 'Faroeste',
}
export const genrePt = (name) => GENRES[String(name || '')] || name

// The shortcut tiles of Home's Explorar row.
const SHORTCUTS = { Movies: 'Filmes', Series: 'Séries', Requests: 'Pedidos', Discover: 'Descobrir', Issues: 'Problemas' }
export const shortcutPt = (name) => SHORTCUTS[String(name || '')] || name

// "88.6 GB" as Brazil writes it.
export const brNum = (text) => String(text || '').replace(/(\d)\.(\d)/g, '$1,$2')
