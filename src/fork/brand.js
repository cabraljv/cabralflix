// Cabralflix: the name on screen. Every translated text says Cabralflix where Moonfin's said Moonfin, as the web fork's
// translations do, except where it means the Moonfin plugin on the server, which keeps its name. No imports, so
// services/i18n.js can use it.
export const BRAND = 'Cabralflix'

export const brand = (s) => (typeof s === 'string' && s.indexOf('Moonfin') >= 0 && !/plugin/i.test(s) ? s.replace(/Moonfin/g, BRAND) : s)
