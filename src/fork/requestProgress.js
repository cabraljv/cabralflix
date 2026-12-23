// Cabralflix: reading the homelab status API's answer about a request, ported from request_progress.dart of the web
// fork, and the byte format of the Downloads page (server_storage.dart). No imports, so checks run in node.
//
// A progress answer is { stage, detail, progress, etaSeconds, jellyfinId, episodesReady, episodesWanted } plus the
// fetchedAt (ms) cabralflixApi.getProgress stamps on it. stage is one of sending, searching, notFound, unreleased,
// downloading, importing, ready.

export const isReady = (p) => !!p && p.stage === 'ready' && p.jellyfinId != null && p.jellyfinId !== ''
export const isStuck = (p) => !!p && p.stage === 'notFound'
// A series can be started once its first episode is in: the page switches to the library's copy while the rest come.
export const canStart = (p) => isReady(p) || (!!p && !!p.jellyfinId && !!p.playable && (p.episodesReady || 0) > 0)

// Step of the request on its way, 0 to 3, for the Searching / Downloading / Adding / Ready stepper.
export const progressStep = (stageOrProgress) => {
  const stage = stageOrProgress && typeof stageOrProgress === 'object' ? stageOrProgress.stage : stageOrProgress
  if (stage === 'sending' || stage === 'searching' || stage === 'notFound' || stage === 'unreleased') return 0
  if (stage === 'downloading') return 1
  if (stage === 'importing') return 2
  return 3
}

// Seconds left of the ETA now, counting from when the answer arrived. Null once it has run out, so a late step says
// what it's doing instead of "~10 s" forever.
export const remainingSeconds = (p, now = Date.now()) => {
  if (!p || typeof p.etaSeconds !== 'number' || !isFinite(p.etaSeconds)) return null
  const at = typeof p.fetchedAt === 'number' ? p.fetchedAt : now
  const left = Math.round(p.etaSeconds) - (now - at) / 1000
  return left > 0 ? left : null
}

// "~40 s", "~3 min", "~1 h 20 min". Whole seconds, as Dart's Duration.inSeconds.
export const formatEta = (seconds) => {
  const s = Math.floor(seconds)
  if (s < 60) return `~${s < 10 ? 10 : Math.ceil(s / 10) * 10} s`
  const m = Math.ceil(s / 60)
  if (m < 60) return `~${m} min`
  const h = Math.floor(m / 60)
  const rest = m % 60
  return rest === 0 ? `~${h} h` : `~${h} h ${rest} min`
}

// Base 1000, B to TB, no decimals from 100 up or in bytes, one below that.
export const formatBytes = (bytes) => {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = Number(bytes) || 0
  let u = 0
  while (v >= 1000 && u < units.length - 1) {
    v /= 1000
    u++
  }
  return `${v.toFixed(v >= 100 || u === 0 ? 0 : 1)} ${units[u]}`
}
