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
    else setError(r.message || 'Could not change the version.')
  }
  return (
    <Dialog title={picked() ? 'Change to this version?' : 'Change version'} onClose={props.onClose}>
      <Switch>
        <Match when={answer.loading}>
          <p>Searching for versions of {props.title}… this takes up to 20 seconds.</p>
          <div class="spinner" style={{ margin: '24px auto' }} />
        </Match>
        <Match when={answer.error}>
          <p>The server didn't answer. Try again in a moment.</p>
        </Match>
        <Match when={answer() && !answer().supported}>
          <p>{answer().message || 'This title has no other versions to pick.'}</p>
        </Match>
        <Match when={picked()}>
          <p>
            <strong>{picked().title}</strong>
            <br />
            {picked().detail}
          </p>
          <p>The current file is deleted and this one is downloaded. Playback is unavailable until it's ready.</p>
          <Show when={error()}>
            <p class="error">{error()}</p>
          </Show>
          <div class="actions">
            <button class="btn btn-gray" onClick={() => setPicked(null)} disabled={busy()}>
              Back
            </button>
            <button class="btn btn-red" onClick={confirm} disabled={busy()}>
              {busy() ? 'Changing…' : 'Change version'}
            </button>
          </div>
        </Match>
        <Match when={answer()}>
          <Show when={answer().current}>
            <p>Now: {currentLine(answer().current)}</p>
          </Show>
          <For each={rows()}>
            {(r) => (
              <button class="option" onClick={() => setPicked(r)}>
                <span>
                  {r.title}
                  <small>{r.detail}</small>
                </span>
              </button>
            )}
          </For>
        </Match>
      </Switch>
    </Dialog>
  )
}
