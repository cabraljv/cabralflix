// Fora de casa (cabralflix.cabraljv.dev) o vídeo sai pelo upload de casa e pela VPS, que tem franquia de
// tráfego: o servidor converte o que passar de 8 Mbps ou de 1080p (a 8 Mbps, 4K perde nitidez e pesa na
// conversão) e o player escolhe a qualidade pela rede. Em casa
// (*.home.arpa, localhost, IP da LAN ou da Tailscale) o arquivo vem como está.
export const PUBLIC_MAX_BITRATE = 8_000_000
export const PUBLIC_MAX_RESOLUTION = 'res1080p'

const LOCAL_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.)|\.home\.arpa$/

export const isPublicHost = (host = location.hostname) => !LOCAL_HOST.test(host)

// Teto para o getPlaybackInfo: undefined deixa o cálculo automático de sempre.
export const linkMaxBitrate = (host) => (isPublicHost(host) ? PUBLIC_MAX_BITRATE : undefined)
export const linkMaxResolution = (host) => (isPublicHost(host) ? PUBLIC_MAX_RESOLUTION : undefined)
