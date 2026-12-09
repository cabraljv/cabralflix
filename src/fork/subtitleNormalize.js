// Cabralflix: subtitles that always look the same (NORMALIZE_SUBTITLES in fork/cabralflix.js). Image tracks (PGS,
// VobSub) carry their own font and colors, so a text track in the same language is taken in their place, and the
// picker lists text tracks first. No drawing here, so checks run in node.
import { normalizeLanguageCode } from '../utils/audioLanguage.js'

const IMAGE_CODECS = ['pgs', 'pgssub', 'hdmv_pgs_subtitle', 'dvdsub', 'vobsub', 'dvbsub', 'dvb_subtitle']

export const isImageSubtitle = (s) =>
  !!s && (s.isImageBased === true || IMAGE_CODECS.indexOf(String(s.codec || s.Codec || '').toLowerCase()) >= 0)

// The text track to show instead of an image one: same language, same forced-ness, an external file (Bazarr's) first.
// The stream itself when it's text, or when no such track exists.
export const textTwin = (stream, streams) => {
  if (!isImageSubtitle(stream)) return stream
  const lang = normalizeLanguageCode(stream.language)
  if (!lang) return stream
  const twins = (streams || []).filter(
    (x) => !isImageSubtitle(x) && normalizeLanguageCode(x.language) === lang && !x.isForced === !stream.isForced,
  )
  return twins.find((x) => x.isExternal) || twins[0] || stream
}

// Text tracks first, image ones after, each keeping its order.
export const textFirst = (streams) => {
  const list = streams || []
  return list.filter((x) => !isImageSubtitle(x)).concat(list.filter(isImageSubtitle))
}
