// Cabralflix: the title's trailer playing muted behind the details page (core's web page has it in its hero). It is
// Home's card preview (ui/components/home/cardPreview.js) held on the trailer, without sound, covering the screen:
// onPlaying(true) once frames move, so the page clears its backdrop and the video under the canvas shows, and
// onPlaying(false) when it stops or ends.
import { createCardPreview } from '../../ui/components/home/cardPreview.js'
import * as settings from '../../state/settings.js'
import { api } from '../../services/jellyfinApi.js'
import { getPlatform } from '../../platform.js'

const FULL = () => ({ x: 0, y: 0, w: 1920, h: 1080 })

export const createBackdropTrailer = ({ onPlaying }) => {
  const preview = createCardPreview({
    getSettings: () => ({ ...(settings.all() || {}), episodePreviewEnabled: true, mediaPreviewMode: 'trailer' }),
    api,
    platform: getPlatform(),
    onPhase: (_key, phase) => onPlaying(phase === 'playing'),
    onActive: () => {},
  })
  preview.setAudioEnabled(false)
  preview.setEnabled(true)
  return {
    start: (item) => item && preview.schedule(`details:${item.Id}`, item, FULL),
    stop: () => preview.stop('blur'),
    dispose: () => preview.dispose(),
  }
}
