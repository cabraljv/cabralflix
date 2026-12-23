import { render } from 'solid-js/web'
import './styles.css'
import App from './App.jsx'
import { boot } from './lib/session.js'
import { primeOnFirstTap } from './lib/video.js'
import { initScrollMemory } from './lib/scrollMemory.js'

boot()
primeOnFirstTap()
initScrollMemory()
render(() => <App />, document.getElementById('root'))
