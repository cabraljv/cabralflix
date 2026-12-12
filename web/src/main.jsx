import { render } from 'solid-js/web'
import './styles.css'
import App from './App.jsx'
import { boot } from './lib/session.js'

boot()
render(() => <App />, document.getElementById('root'))
