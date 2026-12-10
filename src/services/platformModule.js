import {getPlatform} from '../platform';

// Loads the platform's version of a module. The bundler only splits out an import it can
// see, so every platform is spelled out rather than built from a name. A platform it
// doesn't know gets the webOS one, which runs in a plain browser.
const LOADERS = {
	storage: {
		webos: () => import('@moonfin/platform-webos/storage')
	},
	video: {
		webos: () => import('@moonfin/platform-webos/video'),
	},
	deviceProfile: {
		webos: () => import('@moonfin/platform-webos/deviceProfile'),
	},
	deviceInfo: {
		webos: () => import('@moonfin/platform-webos/deviceInfo'),
	},
	volume: {
		webos: () => import('@moonfin/platform-webos/volume'),
	},
	countryCode: {
		webos: () => import('@moonfin/platform-webos/countryCode'),
	}
};

export const resolvePlatformModule = (name) => {
	const loaders = LOADERS[name];
	if (!loaders) return Promise.reject(new Error(`No platform module named ${name}`));
	return (loaders[getPlatform()] || loaders.webos)();
};
