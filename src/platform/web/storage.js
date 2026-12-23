// The browser keeps everything in localStorage, under the same keys webOS falls back to, so a
// session saved by either build reads the same.
const LS_PREFIX = 'moonfin_';

export const initStorage = async () => true;

export const getFromStorage = async (key) => {
	try {
		const item = localStorage.getItem(LS_PREFIX + key);
		return item ? JSON.parse(item) : null;
	} catch (e) {
		return null;
	}
};

export const saveToStorage = async (key, value) => {
	try {
		localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
		return true;
	} catch (e) {
		return false;
	}
};

export const removeFromStorage = async (key) => {
	try {
		localStorage.removeItem(LS_PREFIX + key);
		return true;
	} catch (e) {
		return false;
	}
};

export const clearAllStorage = async () => {
	Object.keys(localStorage)
		.filter((k) => k.indexOf(LS_PREFIX) === 0)
		.forEach((k) => localStorage.removeItem(k));
	return true;
};
