// The browser app: an ordinary DOM page in SolidJS, its own screens built for a mouse and keyboard.
// It shares the TV app's logic (src/services, src/fork, src/state, src/platform/web): the Jellyfin
// and Seerr clients, what to play and how, subtitles, requests and their progress.
//   npm run web:dev      # http://localhost:5180
//   npm run web:build    # web/dist
import { defineConfig } from 'vite'
import solid from 'vite-plugin-solid'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const here = import.meta.dirname
const shared = resolve(here, '../src')
const pkg = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8'))

export default defineConfig({
  root: here,
  base: '/',
  publicDir: resolve(here, 'public'),
  plugins: [solid()],
  define: {
    'process.env.REACT_APP_PLATFORM': JSON.stringify('web'),
    'process.env.REACT_APP_VERSION': JSON.stringify(pkg.version),
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'production'),
  },
  resolve: {
    alias: [
      { find: /^@moonfin\/app\/src\//, replacement: `${shared}/` },
      { find: /^@moonfin\/platform-(webos|web)/, replacement: `${shared}/platform/$1` },
      { find: /^@moonfin\/platform-(xbox|tizen|vega)\/.*$/, replacement: resolve(here, 'src/lib/noPlatform.js') },
      { find: /^@shared\//, replacement: `${shared}/` },
    ],
    dedupe: ['solid-js', '@solidjs/router'],
  },
  server: { port: 5180, strictPort: true, fs: { allow: [resolve(here, '..')] } },
  build: {
    outDir: resolve(here, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
  },
})
