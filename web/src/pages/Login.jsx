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
      setError(err && err.status === 401 ? 'Usuário ou senha incorretos.' : 'Não foi possível falar com o servidor. Tente de novo.')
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
      setError('O Quick Connect não está disponível neste servidor.')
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
              <p style={{ color: 'var(--text-2)' }}>Aprove este código no Jellyfin (seu perfil → Quick Connect) em um aparelho que já esteja conectado.</p>
              <div class="code">{code()}</div>
              <button
                class="link-btn"
                onClick={() => {
                  qc && qc.stop()
                  setCode('')
                }}
              >
                Usar senha
              </button>
            </>
          }
        >
          <h1>Entrar</h1>
          <form onSubmit={submit}>
            <Show when={error()}>
              <p class="error">{error()}</p>
            </Show>
            <input class="field" placeholder="Usuário" autocomplete="username" value={name()} onInput={(e) => setName(e.currentTarget.value)} required />
            <input class="field" type="password" placeholder="Senha" autocomplete="current-password" value={password()} onInput={(e) => setPassword(e.currentTarget.value)} />
            <button class="btn btn-red" type="submit" disabled={busy()}>
              {busy() ? 'Entrando…' : 'Entrar'}
            </button>
          </form>
          <button class="link-btn" onClick={startQuickConnect}>
            Entrar com Quick Connect
          </button>
        </Show>
      </div>
    </main>
  )
}
