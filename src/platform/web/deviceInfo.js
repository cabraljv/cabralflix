// What the server is told about this device: a browser, named by its engine.
let cached = null;

const browserName = () => {
	const ua = navigator.userAgent || '';
	if (/Edg\//.test(ua)) return 'Edge';
	if (/Firefox\//.test(ua)) return 'Firefox';
	if (/Chrome\//.test(ua)) return 'Chrome';
	if (/Safari\//.test(ua)) return 'Safari';
	return 'Browser';
};

export const getDeviceInfo = async () => {
	if (cached) return cached;
	cached = {
		platform: 'Web',
		appVersion: process.env.REACT_APP_VERSION || '0.0.0',
		userAgent: navigator.userAgent || 'Unknown',
		screenSize: `${window.screen.width}x${window.screen.height}`,
		tvVersion: browserName(),
		modelName: browserName()
	};
	return cached;
};
