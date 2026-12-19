const STORAGE_PREFIX = 'yingming006:time:';
const LEGACY_STORAGE_PREFIX = 'time:';

const LOCAL_STORAGE_KEYS = [
    'showSeconds',
    'showDate',
    'showCentiseconds',
    'showStopwatchSeconds',
    'is12h',
    'font',
    'fontSource',
    'dateSource',
    'secondsSource',
    'theme',
    'themeSource',
    'hasSeenFirstTip',
    'stopwatchState',
    'timerState',
];

export function storageKey(key) {
    return `${STORAGE_PREFIX}${key}`;
}

function migrateStorageKeys(storage, keys) {
    for (const key of keys) {
        const nextKey = storageKey(key);
        const legacyKey = `${LEGACY_STORAGE_PREFIX}${key}`;
        if (storage.getItem(nextKey) === null) {
            const value = storage.getItem(legacyKey);
            if (value !== null) {
                storage.setItem(nextKey, value);
            }
        }
        storage.removeItem(legacyKey);
    }
}

export function migrateLegacyStorage() {
    try {
        migrateStorageKeys(localStorage, LOCAL_STORAGE_KEYS);
    } catch {
        /* Browser storage may be unavailable in private or restricted contexts. */
    }
}
