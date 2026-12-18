import { A, useLocation, useNavigate } from '@solidjs/router'
import { For, Show, createEffect, createSignal, on, onCleanup, onMount } from 'solid-js'
import Icon from './Icon.jsx'
import { signOut, user } from '../lib/session.js'
import { jfImage } from '../lib/model.js'

// `tab`: on a phone the link lives in the bottom bar instead of the row of chips under the logo.
const LINKS = [
  { href: '/', label: 'Início', end: true, tab: true },
  { href: '/series', label: 'Séries' },
  { href: '/movies', label: 'Filmes' },
  { href: '/network/213?name=Netflix', label: 'Netflix', match: '/network/213' },
  { href: '/network/1024?name=Prime%20Video', label: 'Prime Video', match: '/network/1024' },
  { href: '/genres', label: 'Gêneros' },
  { href: '/mylist', label: 'Minha lista', tab: true },
  { href: '/requests', label: 'Pedidos', tab: true },
  { href: '/downloads', label: 'Downloads', tab: true },
]

// The phone's bottom bar, as in the Netflix app: the places you go back to all the time.
const TABS = [
  { href: '/', label: 'Início', icon: 'home', end: true },
  { href: '/search', label: 'Buscar', icon: 'search' },
  { href: '/mylist', label: 'Minha lista', icon: 'heart' },
  { href: '/requests', label: 'Pedidos', icon: 'queue' },
  { href: '/downloads', label: 'Downloads', icon: 'download' },
]

export default function Nav() {
  const navigate = useNavigate()
  const loc = useLocation()
  const [solid, setSolid] = createSignal(false)
  const [menu, setMenu] = createSignal(false)
  let menuEl
  let avatarEl
  const onScroll = () => setSolid(window.scrollY > 10)
  // A tap or click anywhere else closes the account menu (a finger has no "mouse leave").
  // That tap only closes it: it doesn't also press whatever was under it.
  let swallow = 0
  const onDown = (e) => {
    if (!menu()) return
    if ((menuEl && menuEl.contains(e.target)) || (avatarEl && avatarEl.contains(e.target))) return
    setMenu(false)
    swallow = Date.now()
  }
  const onClickCapture = (e) => {
    if (!swallow) return
    const fresh = Date.now() - swallow < 800
    swallow = 0
    if (fresh) {
      e.preventDefault()
      e.stopPropagation()
    }
  }
  onMount(() => {
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('click', onClickCapture, true)
    document.body.classList.add('with-tabbar')
    onScroll()
  })
  onCleanup(() => {
    window.removeEventListener('scroll', onScroll)
    document.removeEventListener('pointerdown', onDown, true)
    document.removeEventListener('click', onClickCapture, true)
    document.body.classList.remove('with-tabbar')
  })
  const u = () => user() || {}
  const avatar = () => (u().PrimaryImageTag ? jfImage(u().Id, 'Primary', { width: 64, tag: u().PrimaryImageTag }).replace('/Items/', '/Users/') : '')
  // On a phone the chips scroll sideways: the section you're on is brought into view.
  let linksEl
  createEffect(
    on(
      () => loc.pathname,
      () =>
        requestAnimationFrame(() => {
          const a = linksEl && linksEl.querySelector('a.active')
          if (!a || linksEl.scrollWidth <= linksEl.clientWidth) return
          linksEl.scrollTo({ left: a.offsetLeft - (linksEl.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' })
        }),
    ),
  )
  const isActive = (l) => (l.match ? loc.pathname === l.match : l.end ? loc.pathname === l.href : loc.pathname.startsWith(l.href.split('?')[0]))
  return (
    <>
      <header class="nav" classList={{ solid: solid() }}>
        <div class="nav-main">
          <A href="/" class="logo" aria-label="Cabralflix, início">
            CABRALFLIX
          </A>
          <nav class="nav-links" ref={linksEl} aria-label="Seções">
            {LINKS.map((l) => (
              <A href={l.href} classList={{ active: isActive(l), 'in-tabs': !!l.tab }}>
                {l.label}
              </A>
            ))}
          </nav>
          <div class="nav-right">
            <button class="nav-search" aria-label="Buscar" onClick={() => navigate('/search')}>
              <Icon name="search" />
            </button>
            <button class="avatar" ref={avatarEl} aria-label="Conta" aria-expanded={menu()} onClick={() => setMenu(!menu())}>
              <Show when={avatar()} fallback={(u().Name || '?').charAt(0).toUpperCase()}>
                <img src={avatar()} alt="" />
              </Show>
            </button>
          </div>
        </div>
        <Show when={menu()}>
          <div class="menu" ref={menuEl} onPointerLeave={(e) => e.pointerType === 'mouse' && setMenu(false)}>
            <div class="menu-user">{u().Name}</div>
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
      <nav class="tabbar" aria-label="Atalhos">
        <For each={TABS}>
          {(t) => (
            <A
              href={t.href}
              classList={{ active: isActive(t) }}
              aria-current={isActive(t) ? 'page' : undefined}
              onClick={(e) => {
                // The tab you're on takes you back to the top, as in the phone apps.
                if (isActive(t) && loc.search === '') {
                  e.preventDefault()
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }
              }}
            >
              <Icon name={t.icon} />
              <span>{t.label}</span>
            </A>
          )}
        </For>
      </nav>
    </>
  )
}
