import { ref } from 'vue';
import { FONT_NAMES } from '../utils/format.js';
import { storageKey } from '../utils/storage.js';

export function useAppState() {
    // 四种显示模式：数字时钟 / 翻页时钟 / 秒表 / 计时器。
    // 模式完全由页面路径决定：/time/ 为数字时钟，其余为各自的落地页。
    const modes = ['digital', 'flip', 'stopwatch', 'timer'];
    const DEFAULT_MODE = 'digital';
    const currentMode = ref(DEFAULT_MODE);

    const showSeconds = ref(true);
    const showDate = ref(true);
    const showToolbar = ref(false);
    const showCentiseconds = ref(false);
    // 秒表的秒钟显隐：与时钟的 showSeconds 相互独立（各模式各自持有显示开关）。
    // 关闭秒钟时毫秒一并隐藏（毫秒是秒的细分，分开显示会出现无分隔符的组合）。
    const showStopwatchSeconds = ref(true);
    // 12 小时制，仅翻页时钟使用（数字时钟固定 24 小时制）
    const is12h = ref(false);
    // 倒计时到点提示音开关（默认关闭）
    const soundEnabled = ref(false);
    const currentFontIndex = ref(0);

    const fonts = Object.entries(FONT_NAMES).map(([id, name]) => ({ id, name }));

    const kosugiFontLoaded = ref(false);

    function ensureKosugiFont() {
        if (kosugiFontLoaded.value) {
            return;
        }
        const style = document.createElement('style');
        style.textContent = `
@font-face {
    font-family: 'Kosugi';
    src: url('/time/fonts/KosugiMaru.woff2') format('woff2');
    font-display: swap;
}`;
        document.head.appendChild(style);
        kosugiFontLoaded.value = true;
    }

    function applyFont({ source = 'manual' } = {}) {
        const font = fonts[currentFontIndex.value];
        if (font.id === 'Kosugi') {
            ensureKosugiFont();
        }
        document.body.setAttribute('data-font', font.id);
        try {
            localStorage.setItem(storageKey('font'), font.id);
            if (source === 'manual') {
                localStorage.setItem(storageKey('fontSource'), 'manual');
            }
        } catch {
            /* ignore */
        }
        saveState();
    }

    function toggleFont() {
        currentFontIndex.value = (currentFontIndex.value + 1) % fonts.length;
        applyFont({ source: 'manual' });
    }

    function toggleSeconds() {
        showSeconds.value = !showSeconds.value;
        saveState();
        try {
            localStorage.setItem(storageKey('secondsSource'), 'manual');
        } catch {
            /* ignore */
        }
    }

    function toggleDate() {
        showDate.value = !showDate.value;
        saveState();
        try {
            localStorage.setItem(storageKey('dateSource'), 'manual');
        } catch {
            /* ignore */
        }
    }

    function toggleCentiseconds() {
        showCentiseconds.value = !showCentiseconds.value;
        saveState();
    }

    function toggleStopwatchSeconds() {
        showStopwatchSeconds.value = !showStopwatchSeconds.value;
        saveState();
    }

    function toggleSound() {
        soundEnabled.value = !soundEnabled.value;
        saveState();
    }

    function toggleIs12h() {
        is12h.value = !is12h.value;
        saveState();
    }

    function toggleToolbar() {
        showToolbar.value = !showToolbar.value;
        saveState();
    }

    function setMode(mode) {
        if (modes.includes(mode) && mode !== currentMode.value) {
            currentMode.value = mode;
            // 用户主动切换模式 → 跳到该模式的落地页（只在显式切换时跳转，
            // 页面加载时的模式还原不触发跳转，避免进入 /time/ 被自动重定向）
            syncModeToUrl(mode);
        }
    }

    // 模式落地页的路径 → 模式（/time/flip/ 等）。这些页面是独立 HTML 入口，
    // 初始模式完全由路径决定；/time/ 主页面固定为数字时钟。
    const PATH_MODE_MAP = {
        '/time/flip/': 'flip',
        '/time/stopwatch/': 'stopwatch',
        '/time/timer/': 'timer',
    };

    // 模式 → 落地页路径：切换模式即跳转到对应页面（刷新、分享、收录各自独立）
    const MODE_PATH_MAP = {
        digital: '/time/',
        flip: '/time/flip/',
        stopwatch: '/time/stopwatch/',
        timer: '/time/timer/',
    };

    // 路径 → 模式：不是模式落地页时返回 null
    function readModeFromPath() {
        try {
            const path = window.location.pathname.replace(/index\.html$/, '');
            return PATH_MODE_MAP[path] ?? null;
        } catch {
            return null;
        }
    }

    // 切换模式即切到该模式的落地页：地址栏、标题、正文与页面完全一致，复制即分享。
    // 落地页上重复进入同一模式不会跳转。
    // 注：整页跳转会退出全屏；秒表 / 计时器状态按时间戳持久化，跳转后继续计时。
    function syncModeToUrl(mode) {
        try {
            const target = MODE_PATH_MAP[mode] || MODE_PATH_MAP.digital;
            if (window.location.pathname === target) {
                return;
            }
            window.location.assign(target);
        } catch {
            /* ignore */
        }
    }

    const STATE_REFS = {
        showSeconds,
        showDate,
        showCentiseconds,
        showStopwatchSeconds,
        showToolbar,
        is12h,
        soundEnabled,
    };

    // 各模式只读写自己的显示开关；工具栏显隐属于应用级偏好，各页共用。
    const MODE_STATE_KEYS = {
        digital: ['showSeconds', 'showDate'],
        flip: ['showSeconds', 'is12h'],
        stopwatch: ['showCentiseconds', 'showStopwatchSeconds'],
        timer: ['soundEnabled'],
    };
    const SHARED_STATE_KEYS = ['showToolbar'];

    // 秒数显隐在数字时钟页与翻页页各自独立：翻页页用单独的键，互不读写。
    function stateStorageKey(key) {
        if (key === 'showSeconds' && currentMode.value === 'flip') {
            return storageKey('showSecondsFlip');
        }
        return storageKey(key);
    }

    function activeStateKeys() {
        return [...SHARED_STATE_KEYS, ...(MODE_STATE_KEYS[currentMode.value] || [])];
    }

    function saveState() {
        try {
            for (const key of activeStateKeys()) {
                localStorage.setItem(stateStorageKey(key), JSON.stringify(STATE_REFS[key].value));
            }
            localStorage.setItem(storageKey('font'), fonts[currentFontIndex.value].id);
        } catch {
            /* ignore */
        }
    }

    function loadState() {
        try {
            // 模式只由页面路径决定：落地页固定为对应模式，/time/ 固定为数字时钟；
            // 这里只决定初始画面，不做地址栏跳转：加载时的模式还原不应触发重定向。
            currentMode.value = readModeFromPath() ?? DEFAULT_MODE;

            // 只还原当前模式自己的开关，其他模式的缓存值不参与本页。
            for (const key of activeStateKeys()) {
                try {
                    const v = localStorage.getItem(stateStorageKey(key));
                    if (v !== null) {
                        STATE_REFS[key].value = JSON.parse(v);
                    }
                } catch {
                    /* 跳过损坏的值，继续加载其余 */
                }
            }

            const savedFontId = localStorage.getItem(storageKey('font'));
            if (savedFontId) {
                const idx = fonts.findIndex(f => f.id === savedFontId);
                if (idx !== -1) {
                    currentFontIndex.value = idx;
                }
            }
        } catch {
            /* ignore */
        }
    }

    return {
        currentMode,
        setMode,
        modes,
        showSeconds,
        showDate,
        showToolbar,
        showCentiseconds,
        showStopwatchSeconds,
        is12h,
        soundEnabled,
        applyFont,
        currentFontIndex,
        fonts,
        toggleFont,
        toggleSeconds,
        toggleDate,
        toggleCentiseconds,
        toggleStopwatchSeconds,
        toggleSound,
        toggleIs12h,
        toggleToolbar,
        loadState,
    };
}
