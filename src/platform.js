export const isWebOS = () => {
	if (process.env.REACT_APP_PLATFORM === 'webos') return true;
	if (typeof window === 'undefined') return false;
	return typeof window.PalmServiceBridge !== 'undefined' ||
		navigator.userAgent.includes('Web0S') ||
		navigator.userAgent.includes('webOS');
};

// Cabralflix ships for webOS and the browser only, so the other hosts' branches compile away.
export const isTizen = () => false;
export const isVega = () => false;
export const isXbox = () => false;

// The browser build (PLATFORM=web), for a mouse and keyboard on a computer.
export const isWeb = () => process.env.REACT_APP_PLATFORM === 'web';

export const isRoku = () => process.env.REACT_APP_PLATFORM === 'roku';

export const getPlatform = () => {
	if (process.env.REACT_APP_PLATFORM) return process.env.REACT_APP_PLATFORM;
	if (isWebOS()) return 'webos';
	return 'unknown';
};

// webOS 5 is the first to run Chrome 68.
export const isLegacyWebOS = () => {
	if (!isWebOS() || typeof navigator === 'undefined') return false;
	const match = (navigator.userAgent || '').match(/Chrome\/(\d+)/);
	return !match || parseInt(match[1], 10) < 68;
};

export const isLegacyTizen = () => false;
