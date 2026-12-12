import { useNavigate, useSearchParams } from '@solidjs/router'
import { Show, createSignal, onCleanup } from 'solid-js'
import { quickConnect, signIn } from '../lib/session.js'

export default function Login() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [name, setName] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [error, setError] = createSignal('')
  const [busy, setBusy] = createSignal(false)
  const [code, setCode] = createSignal('')
  let qc = null
  onCleanup(() => qc && qc.stop())
  const done = () => navigate(params.next && params.next.startsWith('/') ? params.next : '/', { replace: true })

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await signIn(name().trim(), password())
      done()
    } catch (err) {
      setError(err && err.status === 401 ? 'Wrong username or password.' : 'Could not reach the server. Try again.')
    }
    setBusy(false)
  }
  const startQuickConnect = async () => {
    setError('')
    try {
      qc = await quickConnect()
      setCode(qc.code)
      if (await qc.wait()) done()
    } catch (err) {
      setError('Quick Connect is not available on this server.')
      setCode('')
    }
  }

  return (
    <main class="auth">
      <div class="auth-box">
        <div class="logo" style={{ 'margin-bottom': '28px' }}>CABRALFLIX</div>
        <Show
          when={!code()}
          fallback={
            <>
              <h1>Quick Connect</h1>
              <p style={{ color: 'var(--text-2)' }}>Approve this code in Jellyfin (your profile → Quick Connect) on a device that's signed in.</p>
              <div class="code">{code()}</div>
              <button
                class="link-btn"
                onClick={() => {
                  qc && qc.stop()
                  setCode('')
                }}
              >
                Use a password instead
              </button>
            </>
          }
        >
          <h1>Sign in</h1>
          <form onSubmit={submit}>
            <Show when={error()}>
              <p class="error">{error()}</p>
            </Show>
            <input class="field" placeholder="Username" autocomplete="username" value={name()} onInput={(e) => setName(e.currentTarget.value)} required />
            <input class="field" type="password" placeholder="Password" autocomplete="current-password" value={password()} onInput={(e) => setPassword(e.currentTarget.value)} />
            <button class="btn btn-red" type="submit" disabled={busy()}>
              {busy() ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
          <button class="link-btn" onClick={startQuickConnect}>
            Sign in with Quick Connect
          </button>
        </Show>
      </div>
    </main>
  )
}
