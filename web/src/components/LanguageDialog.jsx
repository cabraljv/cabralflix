import { Show } from 'solid-js'
import Dialog from './Dialog.jsx'
import Icon from './Icon.jsx'

// Language names in Portuguese ("inglês"), from TMDB's code ("en").
const names = typeof Intl !== 'undefined' && Intl.DisplayNames ? new Intl.DisplayNames(['pt-BR'], { type: 'language' }) : null
export const languageName = (code) => {
  if (!code) return ''
  try {
    return (names && names.of(code)) || ''
  } catch (e) {
    return ''
  }
}
// A title made in Portuguese has no dub to ask for.
export const isPortugueseTitle = (code) => /^pt/i.test(String(code || ''))

// Before a request: dubbed in Brazilian Portuguese, or in the original language. The answer picks the Radarr/Sonarr
// profile (status_api.py language): the dub only takes releases with Portuguese audio.
export default function LanguageDialog(props) {
  const original = () => languageName(props.originalLanguage)
  const pick = (lang) => !props.busy && props.onPick(lang)
  return (
    <Dialog title="Em qual idioma?" onClose={() => !props.busy && props.onClose()}>
      <p>
        {props.title}
        <Show when={props.what}> · {props.what}</Show>
      </p>
      <div class="lang-options">
        <button class="option lang-option" classList={{ on: props.current === 'dub' }} onClick={() => pick('dub')} disabled={props.busy} data-lang="dub">
          <span class="lang-badge" aria-hidden="true">
            PT
          </span>
          <span>
            Dublado em português (Brasil)
            <small>Só baixa versões com áudio em português. Pode demorar mais para achar.</small>
          </span>
          <Show when={props.current === 'dub'}>
            <span class="lang-now">atual</span>
          </Show>
        </button>
        <button class="option lang-option" classList={{ on: props.current === 'original' }} onClick={() => pick('original')} disabled={props.busy} data-lang="original">
          <span class="lang-badge" aria-hidden="true">
            <Icon name="volume" />
          </span>
          <span>
            Idioma original{original() ? ` (${original()})` : ''}
            <small>Áudio original, com legendas em português.</small>
          </span>
          <Show when={props.current === 'original'}>
            <span class="lang-now">atual</span>
          </Show>
        </button>
      </div>
      <div class="actions">
        <Show when={props.busy}>
          <span class="muted">Pedindo…</span>
        </Show>
        <button class="btn btn-gray" onClick={() => props.onClose()} disabled={props.busy}>
          Cancelar
        </button>
      </div>
    </Dialog>
  )
}
