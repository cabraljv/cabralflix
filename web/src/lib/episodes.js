// Cabralflix: a series' requested episodes as the status API reports them (fork/cabralflixApi.js getProgress), in the
// words and colors the title page shows.
import { formatEta, remainingSeconds } from '@shared/fork/cabralflixApi.js'
import { brDate, progressText } from './i18n.js'

export const epLabel = (season, episode) => `T${season}:E${episode}`

// Each state's short text, and the class that colors it (ok, busy, wait, warn, fail, off).
const STATES = {
  ready: ['Pronto para assistir', 'ok'],
  downloading: ['Baixando', 'busy'],
  queued: ['Na fila', 'wait'],
  stalled: ['Download parado', 'warn'],
  failed: ['O download falhou', 'fail'],
  importing: ['Adicionando à biblioteca…', 'busy'],
  blocked: ['Baixado, mas não entrou na biblioteca', 'fail'],
  searching: ['Procurando…', 'wait'],
  notFound: ['Não encontrado ainda', 'warn'],
  unaired: ['Ainda não lançado', 'off'],
}
export const stateClass = (row) => (STATES[row && row.state] || ['', 'wait'])[1]

// "Baixando 43% · faltam ~2 min", "Estreia em 12/01/2027", "Não encontrado ainda · continua procurando".
export const episodeStatus = (row, fetchedAt) => {
  if (!row) return ''
  const pct = typeof row.progress === 'number' ? `${Math.round(Math.max(0, Math.min(1, row.progress)) * 100)}%` : ''
  const left = remainingSeconds({ etaSeconds: row.etaSeconds, fetchedAt })
  const eta = left != null ? `faltam ${formatEta(left)}` : ''
  switch (row.state) {
    case 'downloading':
      return [`Baixando${pct ? ` ${pct}` : ''}`, eta].filter(Boolean).join(' · ')
    case 'queued':
      return ['Na fila para baixar', pct && pct !== '0%' ? pct : ''].filter(Boolean).join(' · ')
    case 'unaired':
      return row.airDate ? `Estreia em ${brDate(row.airDate)}` : 'Ainda sem data de estreia'
    case 'notFound':
      return 'Nenhuma versão encontrada ainda · continua procurando'
    case 'stalled':
    case 'failed':
    case 'blocked':
      return progressText(row.detail) || STATES[row.state][0]
    default:
      return (STATES[row.state] || [''])[0]
  }
}

// How the episodes stand, for the panel's line: "3 de 10 episódios prontos · 2 não encontrados".
export const episodesSummary = (p) => {
  const rows = (p && p.episodes) || []
  const released = rows.filter((r) => r.state !== 'unaired')
  if (!rows.length) return ''
  if (!released.length) return `${rows.length} episódio${rows.length === 1 ? '' : 's'}, nenhum lançado ainda`
  const ready = rows.filter((r) => r.state === 'ready').length
  const parts = [`${ready} de ${released.length} episódio${released.length === 1 ? '' : 's'} pronto${ready === 1 ? '' : 's'}`]
  const lost = rows.filter((r) => r.state === 'notFound').length
  if (lost) parts.push(`${lost} não encontrado${lost === 1 ? '' : 's'}`)
  const later = rows.length - released.length
  if (later) parts.push(`${later} ainda não lançado${later === 1 ? '' : 's'}`)
  return parts.join(' · ')
}
