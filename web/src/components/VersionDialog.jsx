import { For, Match, Show, Switch, createResource, createSignal } from 'solid-js'
import Dialog from './Dialog.jsx'
import { getReleases, swapVersion } from '@shared/fork/cabralflixApi.js'
import { currentLine, versionRows } from '@shared/fork/versionSwap.js'

// Change version: the releases the server's profile accepts, Automatic first (fork/versionSwap.js).
export default function VersionDialog(props) {
  const [answer] = createResource(() => getReleases(props.type, props.tmdbId))
  const [picked, setPicked] = createSignal(null)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal('')
  const rows = () => (answer() ? versionRows(answer()) : [])
  const confirm = async () => {
    setBusy(true)
    const r = await swapVersion(props.type, props.tmdbId, picked().release)
    setBusy(false)
    if (r.ok) props.onSwapped && props.onSwapped()
    else setError(r.message || 'Não deu para trocar a versão.')
  }
  return (
    <Dialog title={picked() ? 'Trocar para esta versão?' : 'Trocar versão'} onClose={props.onClose}>
      <Switch>
        <Match when={answer.loading}>
          <p>Procurando versões de {props.title}… leva até 20 segundos.</p>
          <div class="spinner" style={{ margin: '24px auto' }} />
        </Match>
        <Match when={answer.error}>
          <p>O servidor não respondeu. Tente de novo daqui a pouco.</p>
        </Match>
        <Match when={answer() && !answer().supported}>
          <p>{answer().message || 'Este título não tem outras versões.'}</p>
        </Match>
        <Match when={picked()}>
          <p>
            <strong>{picked().title}</strong>
            <br />
            {picked().detail}
          </p>
          <p>O arquivo atual é apagado e esta versão é baixada. O título fica indisponível até terminar.</p>
          <Show when={error()}>
            <p class="error">{error()}</p>
          </Show>
          <div class="actions">
            <button class="btn btn-gray" onClick={() => setPicked(null)} disabled={busy()}>
              Voltar
            </button>
            <button class="btn btn-red" onClick={confirm} disabled={busy()}>
              {busy() ? 'Trocando…' : 'Trocar versão'}
            </button>
          </div>
        </Match>
        <Match when={answer()}>
          <Show when={answer().current}>
            <p>Agora: {currentLine(answer().current)}</p>
          </Show>
          <For each={rows()}>
            {(r) => (
              <button class="option" onClick={() => setPicked(r)}>
                <span>
                  {r.id === 'auto' ? 'Automática' : r.title}
                  <small>{r.id === 'auto' ? 'Descarta esta versão e deixa o servidor escolher a próxima melhor' : r.detail}</small>
                </span>
              </button>
            )}
          </For>
        </Match>
      </Switch>
    </Dialog>
  )
}
