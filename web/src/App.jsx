import { Router, Route, Navigate, useLocation } from '@solidjs/router'
import { Show, lazy } from 'solid-js'
import Nav from './components/Nav.jsx'
import Toast from './components/Toast.jsx'
import Preview from './components/Preview.jsx'
import TitleOverlay from './components/TitleOverlay.jsx'
import { ready, user } from './lib/session.js'
import Login from './pages/Login.jsx'
import Rows from './pages/Rows.jsx'

const Title = lazy(() => import('./pages/Title.jsx'))
const Watch = lazy(() => import('./pages/Watch.jsx'))
const Search = lazy(() => import('./pages/Search.jsx'))
const Requests = lazy(() => import('./pages/Requests.jsx'))
const Browse = lazy(() => import('./pages/Browse.jsx'))
const Downloads = lazy(() => import('./pages/Downloads.jsx'))
const MyList = lazy(() => import('./pages/MyList.jsx'))

// Every page but sign-in needs an account; the player has no nav.
const Shell = (props) => {
  const loc = useLocation()
  return (
    <Show when={ready()} fallback={<div class="spinner" />}>
      <Show when={user() || loc.pathname === '/login'} fallback={<Navigate href={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} />}>
        <Show when={user() && !loc.pathname.startsWith('/watch/') && loc.pathname !== '/login'}>
          <Nav />
        </Show>
        {props.children}
        <Show when={user() && !loc.pathname.startsWith('/watch/')}>
          <Preview />
          <TitleOverlay />
        </Show>
        <Toast />
      </Show>
    </Show>
  )
}

export default function App() {
  return (
    <Router root={Shell}>
      <Route path="/login" component={Login} />
      <Route path="/" component={() => <Rows plan="home" />} />
      <Route path="/series" component={() => <Rows plan="tv" />} />
      <Route path="/movies" component={() => <Rows plan="movie" />} />
      <Route path="/network/:id" component={() => <Rows plan="network" />} />
      <Route path="/genres" component={() => <Rows plan="genres" />} />
      <Route path="/genre/:key" component={() => <Rows plan="genre" />} />
      <Route path="/browse/:kind/:type/:id" component={Browse} />
      <Route path="/search" component={Search} />
      <Route path="/requests" component={Requests} />
      <Route path="/downloads" component={Downloads} />
      <Route path="/mylist" component={MyList} />
      <Route path="/item/:id" component={Title} />
      <Route path="/title/:type/:id" component={Title} />
      <Route path="/watch/:id" component={Watch} />
      <Route path="*" component={() => <Navigate href="/" />} />
    </Router>
  )
}
