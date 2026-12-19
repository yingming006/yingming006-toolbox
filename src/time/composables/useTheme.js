import { ref, computed, onMounted, onUnmounted } from 'vue';
import { AUTO_THEME, THEMES, getThemeColors } from '../utils/theme.js';
import { storageKey } from '../utils/storage.js';

const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

// 自动主题的落点：系统深色用墨夜，系统浅色用素白
function resolveSystemTheme() {
    return mediaQuery.matches ? 'dark' : 'light';
}

function setThemeColorMeta(themeId) {
    const colors = getThemeColors(themeId);
    let themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (!themeColorMeta) {
        themeColorMeta = document.createElement('meta');
        themeColorMeta.name = 'theme-color';
        document.head.appendChild(themeColorMeta);
    }

    themeColorMeta.content = colors.background;
    document.documentElement.style.colorScheme = colors.colorScheme;
}

function setThemeAttribute(themeId) {
    if (themeId === 'dark') {
        document.documentElement.removeAttribute('data-theme');
    } else {
        document.documentElement.setAttribute('data-theme', themeId);
    }
    const colors = getThemeColors(themeId);
    // 工具栏/菜单随主题联动（--tool-* 派生自 --bg-color / --text-color）；
    // 界面控件仅区分浅色与深色两套中性样式（--control-*）。
    document.documentElement.setAttribute('data-chrome', colors.colorScheme);
    setThemeColorMeta(themeId);
}

export function useTheme() {
    const currentTheme = ref('dark');
    const previewTheme = ref(null);
    // 主题来源：'auto' 跟随系统，'manual' 为用户手动选定的配色
    const themeSource = ref(AUTO_THEME.id);
    // 系统当前偏好，供「自动」选项的悬停预览使用
    const systemTheme = ref(resolveSystemTheme());
    const themes = THEMES;
    const isAutoTheme = computed(() => themeSource.value === AUTO_THEME.id);

    function persistTheme(themeId, source) {
        try {
            localStorage.setItem(storageKey('theme'), themeId);
            localStorage.setItem(storageKey('themeSource'), source);
        } catch {
            /* ignore */
        }
    }

    function applyTheme(themeId) {
        if (!THEMES.find(t => t.id === themeId)) {
            return;
        }
        themeSource.value = 'manual';
        currentTheme.value = themeId;
        previewTheme.value = null;
        setThemeAttribute(themeId);
        persistTheme(themeId, 'manual');
    }

    function applyAutoTheme() {
        const themeId = resolveSystemTheme();
        themeSource.value = AUTO_THEME.id;
        systemTheme.value = themeId;
        currentTheme.value = themeId;
        previewTheme.value = null;
        setThemeAttribute(themeId);
        persistTheme(themeId, AUTO_THEME.id);
    }

    function startPreview(themeId) {
        if (themeId === currentTheme.value) {
            return;
        }
        previewTheme.value = themeId;
        setThemeAttribute(themeId);
    }

    function endPreview() {
        if (previewTheme.value !== null) {
            previewTheme.value = null;
            setThemeAttribute(currentTheme.value);
        }
    }

    function initTheme() {
        const savedTheme = localStorage.getItem(storageKey('theme'));
        const savedSource = localStorage.getItem(storageKey('themeSource'));

        // 手动选定的配色优先生效；来源缺失（themeSource 机制引入前的存档）同样按手动恢复。
        // 其余情况（首次访问、自动、历史 system）一律跟随系统
        if (
            (savedSource === 'manual' || !savedSource) &&
            savedTheme &&
            THEMES.find(t => t.id === savedTheme)
        ) {
            applyTheme(savedTheme);
            return;
        }

        applyAutoTheme();
    }

    function toggleTheme() {
        // 切换序列与主题面板一致：「自动」在最前，其后是 18 套具体配色
        const sequence = [AUTO_THEME, ...THEMES];
        const currentId = themeSource.value === AUTO_THEME.id ? AUTO_THEME.id : currentTheme.value;
        const currentIndex = sequence.findIndex(t => t.id === currentId);
        const nextIndex = currentIndex < 0 ? 1 : (currentIndex + 1) % sequence.length;
        const next = sequence[nextIndex];

        if (next.id === AUTO_THEME.id) {
            applyAutoTheme();
        } else {
            applyTheme(next.id);
        }
    }

    function onSystemThemeChange(e) {
        systemTheme.value = e.matches ? 'dark' : 'light';
        if (themeSource.value === AUTO_THEME.id) {
            applyAutoTheme();
        }
    }

    onMounted(() => {
        mediaQuery.addEventListener('change', onSystemThemeChange);
    });

    onUnmounted(() => {
        mediaQuery.removeEventListener('change', onSystemThemeChange);
    });

    return {
        currentTheme,
        previewTheme,
        themes,
        systemTheme,
        isAutoTheme,
        initTheme,
        applyTheme,
        applyAutoTheme,
        startPreview,
        endPreview,
        toggleTheme,
    };
}
