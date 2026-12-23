// The browser plays through the same shared <video> element as webOS, so everything but the choice
// of play method comes from there. A browser opens MP4, MOV and WebM with codecs it decodes; any
// other file goes through the server as HLS, which copies what the browser can decode.
import {browserAudioCodecs, browserVideoCodecs} from './deviceProfile';

export * from '../webos/video.js';

const DIRECT_CONTAINERS = ['mp4', 'm4v', 'mov', 'webm'];

export const isAudioStreamPlayable = (stream, capabilities) => {
	if (!stream) return false;
	const codec = (stream.Codec || '').toLowerCase();
	return !codec || browserAudioCodecs(capabilities || {}).includes(codec);
};

const videoRangeOk = (stream, capabilities) => {
	const range = String((stream && (stream.VideoRangeType || stream.VideoRange)) || 'SDR').toUpperCase();
	if (range === 'SDR' || range === 'DOVIWITHSDR') return true;
	return !!capabilities.hdr10 && !/^DOVI$/.test(range);
};

export const getPlayMethod = (mediaSource, capabilities = {}) => {
	if (!mediaSource) return 'Transcode';
	const streams = mediaSource.MediaStreams || [];
	const video = streams.find((s) => s.Type === 'Video');
	const audio = streams.filter((s) => s.Type === 'Audio');
	const audioOk = audio.length === 0 || audio.some((s) => isAudioStreamPlayable(s, capabilities));
	if (!video) return mediaSource.SupportsDirectPlay && audioOk ? 'DirectPlay' : 'Transcode';
	const containers = String(mediaSource.Container || '').toLowerCase().split(',').map((c) => c.trim());
	const videoOk = browserVideoCodecs(capabilities).includes(String(video.Codec || '').toLowerCase()) && videoRangeOk(video, capabilities);
	if (videoOk && audioOk && containers.some((c) => DIRECT_CONTAINERS.includes(c))) return 'DirectPlay';
	// Everything else is HLS from the server, a remux whenever the video is one the browser decodes.
	return 'Transcode';
};

// PGS inside the file can't be read by the browser, so the server sends it as its own stream.
export const canRenderEmbeddedPgsInBand = () => false;
