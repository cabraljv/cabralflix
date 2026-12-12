import { A, useLocation, useNavigate } from '@solidjs/router'
import { Show, createSignal, onCleanup, onMount } from 'solid-js'
import Icon from './Icon.jsx'
import { signOut, user } from '../lib/session.js'
import { jfImage } from '../lib/model.js'

const LINKS = [
  { href: '/', label: 'Início', end: true },
  { href: '/series', label: 'Séries' },
  { href: '/movies', label: 'Filmes' },
  { href: '/network/213?name=Netflix', label: 'Netflix', match: '/network/213' },
  { href: '/network/1024?name=Prime%20Video', label: 'Prime Video', match: '/network/1024' },
  { href: '/genres', label: 'Gêneros' },
  { href: '/mylist', label: 'Minha lista' },
  { href: '/requests', label: 'Pedidos' },
  { href: '/downloads', label: 'Downloads' },
]

export default function Nav() {
  const navigate = useNavigate()
  const loc = useLocation()
  const [solid, setSolid] = createSignal(false)
  const [menu, setMenu] = createSignal(false)
  const onScroll = () => setSolid(window.scrollY > 10)
  onMount(() => {
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
  })
  onCleanup(() => window.removeEventListener('scroll', onScroll))
  const u = () => user() || {}
  const avatar = () => (u().PrimaryImageTag ? jfImage(u().Id, 'Primary', { width: 64, tag: u().PrimaryImageTag }).replace('/Items/', '/Users/') : '')
  return (
    <header class="nav" classList={{ solid: solid() }}>
      <A href="/" class="logo" aria-label="Cabralflix, início">
        CABRALFLIX
      </A>
      <nav class="nav-links">
        {LINKS.map((l) => (
          <A href={l.href} end={l.end} activeClass={l.match ? '' : 'active'} classList={l.match ? { active: loc.pathname === l.match } : {}}>
            {l.label}
          </A>
        ))}
      </nav>
      <div class="nav-right">
        <button aria-label="Buscar" onClick={() => navigate('/search')}>
          <Icon name="search" />
        </button>
        <button class="avatar" aria-label="Conta" onClick={() => setMenu(!menu())}>
          <Show when={avatar()} fallback={(u().Name || '?').charAt(0).toUpperCase()}>
            <img src={avatar()} alt="" />
          </Show>
        </button>
      </div>
      <Show when={menu()}>
        <div class="menu" onMouseLeave={() => setMenu(false)}>
          <div style={{ padding: '6px 16px 10px', color: 'var(--text-2)', 'font-size': '13px' }}>{u().Name}</div>
          <button
            onClick={async () => {
              setMenu(false)
              await signOut()
              navigate('/login')
            }}
          >
            Sair
          </button>
        </div>
      </Show>
    </header>
  )
}
