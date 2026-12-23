// Cabralflix: track names a viewer reads at a glance in the player's lists: "English", "Portuguese (Brazil) (SDH)",
// with the codec and channels left to the line under it. Falls back to the server's title. No drawing here, so
// checks run in node.
import { languageTag } from '../utils/audioLanguage.js'

const displayNames = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language', languageDisplay: 'standard' })
  } catch (e) {
    return null
  }
})()

// "pt-br" -> "Portuguese (Brazil)", "eng" -> "English"; '' when the code says nothing.
export const languageName = (value) => {
  const base = languageTag(value)
  if (!base || !displayNames) return ''
  const region = String(value).toLowerCase().split(/[-_]/)[1]
  const tag = region && region.length === 2 ? `${base}-${region.toUpperCase()}` : base
  try {
    const name = displayNames.of(tag)
    return name && name !== tag ? name : ''
  } catch (e) {
    return ''
  }
}

export const friendlyTrackLabel = (st) => {
  if (!st) return ''
  const base = languageName(st.language) || st.title || st.displayTitle || ''
  const marks = []
  if (st.isForced) marks.push('Forced')
  if (st.isHearingImpaired || /\bsdh\b/i.test(st.displayTitle || '')) marks.push('SDH')
  return marks.length ? `${base} (${marks.join(', ')})` : base
}
