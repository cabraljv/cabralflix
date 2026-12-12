// What a desktop or phone browser can play, and the Jellyfin profile that says so.
//
// Everything is asked of the browser itself: MediaSource for what hls.js can feed it, and the
// <video> element for files it opens directly. H.264 and AAC play everywhere. HEVC, AV1 and VP9
// are offered only where the browser says yes, which on Chrome and Edge depends on the GPU. HDR10 and
// HLG go as they are wherever the browser decodes 10-bit HEVC or AV1: on an SDR screen Chrome and Edge
// tone map them, which spares the server a 4K conversion. Elsewhere the server tone maps to SDR.
//
// A browser opens MP4, MOV and WebM directly. Anything else, Matroska first of all, comes as HLS
// in fMP4 segments, where the server copies a video the browser can decode and converts only what
// it can't, so most files cost the server a remux and nothing more.
import {isBurnInSubtitleCodec} from '@moonfin/app/src/utils/subtitleCodecs';

let cached = null;
let probe = null;

const mse = (type) => typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported(type);
const element = (type) => {
	if (!probe) probe = document.createElement('video');
	return !!probe.canPlayType(type).replace(/no/, '');
};
const either = (type) => mse(type) || element(type);

export const clearCapabilitiesCache = () => {
	cached = null;
};

export const getDeviceCapabilities = async () => {
	if (cached) return cached;
	const hevc = either('video/mp4; codecs="hvc1.1.6.L120.90"') || either('video/mp4; codecs="hev1.1.6.L120.90"');
	const hevc10 = hevc && (either('video/mp4; codecs="hvc1.2.4.L153.B0"') || either('video/mp4; codecs="hev1.2.4.L153.B0"'));
	const av1 = either('video/mp4; codecs="av01.0.08M.08"');
	const av110 = av1 && either('video/mp4; codecs="av01.0.12M.10"');
	const vp9 = either('video/webm; codecs="vp9"') || either('video/mp4; codecs="vp09.00.10.08"');
	// An HDR picture needs a 10-bit decoder; the browser maps it to the screen it's on.
	const tenBit = hevc10 || av110;
	cached = {
		modelName: 'Web browser',
		// A browser scales any picture to its window, so a 4K file plays as it is rather than converted.
		uhd: true,
		uhd8K: false,
		hdr10: tenBit,
		hdr10Plus: false,
		hlg: tenBit,
		dolbyVision: false,
		hevc,
		hevcMain10: hevc10,
		av1,
		av1Main10: av110,
		vp9,
		h264: true,
		ac3: either('audio/mp4; codecs="ac-3"'),
		eac3: either('audio/mp4; codecs="ec-3"'),
		dts: false,
		truehd: false,
		flac: either('audio/mp4; codecs="flac"') || element('audio/flac'),
		opus: either('audio/mp4; codecs="opus"') || either('audio/webm; codecs="opus"'),
		vorbis: element('audio/ogg; codecs="vorbis"'),
		mkv: false,
		webm: element('video/webm'),
		ts: false,
		avi: false,
		nativeHls: element('application/vnd.apple.mpegurl'),
		fitsBitrateToLink: true,
		watchesDroppedFrames: false
	};
	return cached;
};

// The video codecs this browser decodes, as Jellyfin names them.
export const browserVideoCodecs = (caps) => [
	'h264',
	...(caps.hevc ? ['hevc'] : []),
	...(caps.av1 ? ['av1'] : []),
	...(caps.vp9 ? ['vp9'] : [])
];

export const browserAudioCodecs = (caps) => [
	'aac',
	'mp3',
	...(caps.flac ? ['flac'] : []),
	...(caps.opus ? ['opus'] : []),
	...(caps.ac3 ? ['ac3'] : []),
	...(caps.eac3 ? ['eac3'] : [])
];

const SUBTITLE_PROFILES = [
	{Format: 'vtt', Method: 'External'},
	{Format: 'srt', Method: 'External'},
	{Format: 'subrip', Method: 'External'},
	{Format: 'ass', Method: 'External'},
	{Format: 'ssa', Method: 'External'},
	{Format: 'ttml', Method: 'External'},
	{Format: 'pgssub', Method: 'External'},
	{Format: 'sub', Method: 'Encode'},
	{Format: 'smi', Method: 'Encode'},
	{Format: 'dvdsub', Method: 'Encode'},
	{Format: 'dvbsub', Method: 'Encode'}
];

const rangeTypes = (caps) => (caps.hdr10 ? 'SDR|HDR10|HDR10Plus|HLG|DOVIWithHDR10|DOVIWithHDR10Plus|DOVIWithHLG|DOVIWithSDR' : 'SDR|DOVIWithSDR');

export const getJellyfinDeviceProfile = async () => {
	const caps = await getDeviceCapabilities();
	const video = browserVideoCodecs(caps).join(',');
	const audio = browserAudioCodecs(caps).join(',');
	// fMP4 HLS carries HEVC and AV1, which TS segments can't. They go first, so a file in them is copied
	// rather than converted to H.264, which at 4K is slow and needs tone mapping for HDR.
	const hlsVideo = [...(caps.hevc ? ['hevc'] : []), ...(caps.av1 ? ['av1'] : []), 'h264'].join(',');
	const directPlay = [
		{Container: 'mp4,m4v,mov', Type: 'Video', VideoCodec: video, AudioCodec: audio},
		...(caps.webm ? [{Container: 'webm', Type: 'Video', VideoCodec: caps.vp9 ? 'vp8,vp9,av1' : 'vp8', AudioCodec: 'opus,vorbis'}] : []),
		{Container: 'mp3', Type: 'Audio'},
		{Container: 'aac,m4a', Type: 'Audio'},
		...(caps.flac ? [{Container: 'flac', Type: 'Audio'}] : [])
	];
	const transcoding = [
		{
			Container: 'mp4',
			Type: 'Video',
			Protocol: 'hls',
			Context: 'Streaming',
			VideoCodec: hlsVideo,
			AudioCodec: ['aac', ...(caps.ac3 ? ['ac3'] : []), ...(caps.eac3 ? ['eac3'] : [])].join(','),
			MaxAudioChannels: '6',
			MinSegments: '1',
			BreakOnNonKeyFrames: false
		},
		{Container: 'mp4', Type: 'Video', AudioCodec: 'aac', VideoCodec: 'h264', Context: 'Static'},
		{Container: 'mp3', Type: 'Audio', AudioCodec: 'mp3', Context: 'Streaming', Protocol: 'http'}
	];
	const codecProfiles = [
		{
			Type: 'Video',
			Codec: 'h264',
			Conditions: [
				{Condition: 'EqualsAny', Property: 'VideoProfile', Value: 'high|main|baseline|constrained baseline', IsRequired: false},
				{Condition: 'EqualsAny', Property: 'VideoRangeType', Value: 'SDR', IsRequired: false},
				{Condition: 'LessThanEqual', Property: 'VideoLevel', Value: '52', IsRequired: false}
			]
		},
		...(caps.hevc ? [{
			Type: 'Video',
			Codec: 'hevc',
			Conditions: [
				{Condition: 'EqualsAny', Property: 'VideoProfile', Value: caps.hevcMain10 ? 'main|main 10' : 'main', IsRequired: false},
				{Condition: 'EqualsAny', Property: 'VideoRangeType', Value: rangeTypes(caps), IsRequired: false},
				{Condition: 'LessThanEqual', Property: 'VideoLevel', Value: '183', IsRequired: false}
			]
		}] : []),
		...(caps.av1 ? [{
			Type: 'Video',
			Codec: 'av1',
			Conditions: [
				{Condition: 'EqualsAny', Property: 'VideoRangeType', Value: rangeTypes(caps), IsRequired: false},
				{Condition: 'LessThanEqual', Property: 'VideoBitDepth', Value: caps.av1Main10 ? '10' : '8', IsRequired: false}
			]
		}] : [])
	];
	return {
		Name: 'Cabralflix Web',
		MaxStreamingBitrate: 120_000_000,
		MaxStaticBitrate: 120_000_000,
		MaxStaticMusicBitrate: 40_000_000,
		MusicStreamingTranscodingBitrate: 384_000,
		DirectPlayProfiles: directPlay,
		TranscodingProfiles: transcoding,
		CodecProfiles: codecProfiles,
		SubtitleProfiles: SUBTITLE_PROFILES.map((p) => (isBurnInSubtitleCodec(p.Format) ? {...p, Method: 'Encode'} : p)),
		ResponseProfiles: [{Type: 'Video', Container: 'm4v', MimeType: 'video/mp4'}]
	};
};

// The retry after a failed transcode asks for H.264 and AAC alone.
export const getH264FallbackProfile = async () => {
	const profile = await getJellyfinDeviceProfile();
	return {
		...profile,
		TranscodingProfiles: profile.TranscodingProfiles.map((entry) => (entry.Type === 'Video' ? {...entry, VideoCodec: 'h264', AudioCodec: 'aac'} : entry))
	};
};
