import {getPlatform} from '../platform';

// Loads the platform's version of a module. The bundler only splits out an import it can
// see, so every platform is spelled out rather than built from a name. The browser build has
// its own video, profile and device modules, and shares webOS's others, which fall back to
// plain browser APIs off the TV.
const LOADERS = {
	storage: {
		webos: () => import('@moonfin/platform-webos/storage'),
		web: process.env.REACT_APP_PLATFORM === 'web' ? () => import('@moonfin/platform-web/storage') : null
	},
	video: {
		webos: () => import('@moonfin/platform-webos/video'),
		web: process.env.REACT_APP_PLATFORM === 'web' ? () => import('@moonfin/platform-web/video') : null
	},
	deviceProfile: {
		webos: () => import('@moonfin/platform-webos/deviceProfile'),
		web: process.env.REACT_APP_PLATFORM === 'web' ? () => import('@moonfin/platform-web/deviceProfile') : null
	},
	deviceInfo: {
		webos: () => import('@moonfin/platform-webos/deviceInfo'),
		web: process.env.REACT_APP_PLATFORM === 'web' ? () => import('@moonfin/platform-web/deviceInfo') : null
	},
	volume: {
		webos: () => import('@moonfin/platform-webos/volume')
	},
	countryCode: {
		webos: () => import('@moonfin/platform-webos/countryCode')
	}
};

export const resolvePlatformModule = (name) => {
	const loaders = LOADERS[name];
	if (!loaders) return Promise.reject(new Error(`No platform module named ${name}`));
	return (loaders[getPlatform()] || loaders.webos)();
};
