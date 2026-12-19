// Audio and subtitle languages of a Jellyfin file, and the track a title starts on.

export const isPortuguese = (lang) => /^(por|pt|pob|pt-br|pt_br|pt-pt|pt_pt)$/i.test(String(lang || ''))
export const brazilian = (x) => /pob|pt[-_]?br|bra[sz]il/i.test(`${x.language} ${x.displayTitle || ''} ${x.title || ''}`)

// The audio track for the language the title was requested in (status_api language, `pref`): Portuguese for a dub,
// the original language otherwise (a dual-audio file from Brazil usually starts on the dub). Undefined keeps the
// file's default, and so direct play.
const englishNames = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['en'], { type: 'language' }) : null
// ISO 639-2 bibliographic codes, which Intl doesn't know, by their terminology ones.
const BIBLIOGRAPHIC = { fre: 'fr', ger: 'de', chi: 'zh', dut: 'nl', cze: 'cs', gre: 'el', per: 'fa', rum: 'ro', slo: 'sk', ice: 'is', arm: 'hy', geo: 'ka', mac: 'mk', may: 'ms', alb: 'sq', baq: 'eu', wel: 'cy' }
const englishName = (code) => {
  const c = String(code || '').toLowerCase()
  if (!c || c === 'und' || c === 'unknown') return ''
  try {
    return ((englishNames && englishNames.of(BIBLIOGRAPHIC[c] || c)) || '').toLowerCase()
  } catch (e) {
    return ''
  }
}
const speaksPortuguese = (s) => isPortuguese(s.Language) || brazilian({ language: s.Language, displayTitle: s.DisplayTitle, title: s.Title })
export const languageAudio = (it, pref) => {
  if (!it || !pref || !pref.language) return undefined
  const source = (it.MediaSources && it.MediaSources[0]) || {}
  const audio = (source.MediaStreams || it.MediaStreams || []).filter((s) => s.Type === 'Audio')
  if (audio.length < 2) return undefined
  const def = source.DefaultAudioStreamIndex != null ? source.DefaultAudioStreamIndex : (audio.find((s) => s.IsDefault) || audio[0]).Index
  let want = null
  if (pref.language === 'dub') {
    const pt = audio.filter(speaksPortuguese)
    want = pt.find((s) => brazilian({ language: s.Language, displayTitle: s.DisplayTitle, title: s.Title })) || pt[0]
  } else {
    const original = String(pref.originalLanguage || '').toLowerCase()
    if (/portugu/.test(original)) return undefined
    want = (original && audio.find((s) => englishName(s.Language) === original)) || null
    // Original language unknown or not in the file: at least not the dub.
    const current = audio.find((s) => s.Index === def)
    if (!want && current && speaksPortuguese(current)) want = audio.find((s) => !speaksPortuguese(s))
  }
  return want && want.Index !== def ? want.Index : undefined
}
