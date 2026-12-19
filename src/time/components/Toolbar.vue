<script setup>
import { ref, computed, watch, nextTick } from 'vue';
import { useAppContext } from '../composables/useAppContext.js';
import { useEventListener } from '../composables/useEventListener.js';
import { AUTO_THEME } from '../utils/theme.js';

const {
    showToolbar,
    showSeconds,
    showDate,
    isFullscreen,
    currentTheme,
    previewTheme,
    themes,
    isAutoTheme,
    systemTheme,
    applyTheme: applyThemeFn,
    applyAutoTheme,
    startPreview,
    endPreview,
    currentMode,
    setMode,
    toggleFont,
    currentFontIndex,
    fonts,
    toggleSeconds,
    toggleDate,
    toggleFullscreen,
    showCentiseconds,
    showStopwatchSeconds,
    is12h,
    toggleCentiseconds,
    toggleStopwatchSeconds,
    toggleIs12h,
    soundEnabled,
    toggleSound,
    freezeMouse,
    unfreezeMouse,
    canInstall,
    installApp,
} = useAppContext();

const currentThemeLabel = computed(() => {
    if (isAutoTheme.value) {
        return AUTO_THEME.label;
    }
    const t = themes.find(t => t.id === currentTheme?.value);
    return t ? t.label : '配色';
});

// 面板首项为「自动」（整行），其下是全部具体配色
const themePanelItems = [AUTO_THEME, ...themes];
const activeThemeId = computed(() => (isAutoTheme.value ? AUTO_THEME.id : currentTheme.value));

const secondsBtnText = computed(() => (showSeconds.value ? '隐藏秒' : '显示秒'));
const dateBtnText = computed(() => (showDate.value ? '隐藏日期' : '显示日期'));
const fullscreenBtnText = computed(() => (isFullscreen.value ? '退出全屏' : '全屏'));
const centisBtnText = computed(() => (showCentiseconds.value ? '隐藏毫秒' : '显示毫秒'));
// 秒表的秒钟开关：与时钟的显示秒各自独立
const stopwatchSecondsBtnText = computed(() =>
    showStopwatchSeconds.value ? '隐藏秒' : '显示秒'
);
// 文案为点击后的结果，与「隐藏秒 / 隐藏日期」一致：12 小时制时显示「24 小时」
const h12BtnText = computed(() => (is12h.value ? '24 小时' : '12 小时'));
// 倒计时提示音开关：文案同样表示点击后的结果
const soundBtnText = computed(() => (soundEnabled.value ? '关闭声音' : '开启声音'));

const modeOptions = ['digital', 'flip', 'stopwatch', 'timer'];
const modeShortLabels = { digital: '数字', flip: '翻页', stopwatch: '秒表', timer: '计时器' };

const showModeDropdown = ref(false);
const showThemePanel = ref(false);

function focusToolbarButton(id) {
    nextTick(() => {
        document.getElementById(id)?.focus?.({ preventScroll: true });
    });
}

function focusMenuItem(selector, index) {
    nextTick(() => {
        document.querySelector(`${selector}[data-index="${index}"]`)?.focus?.({
            preventScroll: true,
        });
    });
}

function getMenuFocusIndex(options, selector, fallbackValue) {
    const activeIndex = Number(document.activeElement?.dataset?.index);
    if (Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < options.length) {
        return activeIndex;
    }

    const fallbackIndex = options.findIndex(
        item => item.id === fallbackValue || item === fallbackValue
    );
    return fallbackIndex >= 0 ? fallbackIndex : 0;
}

function handleMenuArrowKey(e, options, selector, fallbackValue) {
    const currentIndex = getMenuFocusIndex(options, selector, fallbackValue);
    let nextIndex;

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        nextIndex = (currentIndex + 1) % options.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
        nextIndex = 0;
    } else if (e.key === 'End') {
        nextIndex = options.length - 1;
    } else {
        return false;
    }

    e.preventDefault();
    e.stopPropagation();
    focusMenuItem(selector, nextIndex);
    return true;
}

watch(showModeDropdown, open => {
    if (open) {
        freezeMouse();
    } else {
        unfreezeMouse();
    }
});

watch(showThemePanel, open => {
    if (open) {
        freezeMouse();
    } else {
        unfreezeMouse();
    }
});

function toggleModeDropdown(e) {
    e.stopPropagation();
    showModeDropdown.value = !showModeDropdown.value;
    if (showThemePanel.value) {
        showThemePanel.value = false;
    }
    if (showModeDropdown.value) {
        const index = modeOptions.indexOf(currentMode.value);
        focusMenuItem('.mode-dropdown-item', index >= 0 ? index : 0);
    }
}

function toggleThemePanel(e) {
    e.stopPropagation();
    showThemePanel.value = !showThemePanel.value;
    if (showModeDropdown.value) {
        showModeDropdown.value = false;
    }
    if (showThemePanel.value) {
        const index = themePanelItems.findIndex(theme => theme.id === activeThemeId.value);
        focusMenuItem('.theme-panel-item', index >= 0 ? index : 0);
    }
}

function handleSelectMode(mode) {
    if (mode === currentMode.value) {
        showModeDropdown.value = false;
        focusToolbarButton('btn-mode');
        return;
    }
    setMode(mode);
    showModeDropdown.value = false;
    focusToolbarButton('btn-mode');
}

function handleSelectTheme(themeId) {
    if (themeId === AUTO_THEME.id) {
        applyAutoTheme();
    } else {
        applyThemeFn(themeId);
    }
    showThemePanel.value = false;
    focusToolbarButton('btn-theme');
}

function handleThemeHover(themeId) {
    // 「自动」预览系统当前对应的配色
    startPreview(themeId === AUTO_THEME.id ? systemTheme.value : themeId);
}

function handleThemePanelLeave() {
    endPreview();
}

function closeDropdown() {
    showModeDropdown.value = false;
}

function closeThemePanel() {
    if (previewTheme.value !== null) {
        endPreview();
    }
    showThemePanel.value = false;
}

function closeDropdownAndRestoreFocus() {
    closeDropdown();
    focusToolbarButton('btn-mode');
}

function closeThemePanelAndRestoreFocus() {
    closeThemePanel();
    focusToolbarButton('btn-theme');
}

function handleModeMenuKeydown(e) {
    if (e.key === 'Escape') {
        closeDropdown();
        focusToolbarButton('btn-mode');
        e.stopPropagation();
        return;
    }

    handleMenuArrowKey(e, modeOptions, '.mode-dropdown-item', currentMode.value);
}

function handleThemePanelKeydown(e) {
    if (e.key === 'Escape') {
        closeThemePanel();
        focusToolbarButton('btn-theme');
        e.stopPropagation();
        return;
    }

    handleMenuArrowKey(e, themePanelItems, '.theme-panel-item', activeThemeId.value);
}

function handleToggleFont() {
    toggleFont();
}

function handleToggleSeconds() {
    toggleSeconds();
}

function handleToggleDate() {
    toggleDate();
}

function handleToggleCentiseconds() {
    toggleCentiseconds();
}

function handleToggleStopwatchSeconds() {
    toggleStopwatchSeconds();
}

function handleToggleIs12h() {
    toggleIs12h();
}

function handleToggleSound() {
    toggleSound();
}

function handleToggleFullscreen() {
    toggleFullscreen();
}

function handleInstallApp() {
    installApp();
}

function handleKeydown(e) {
    if (e.key === 'Escape') {
        if (showModeDropdown.value) {
            showModeDropdown.value = false;
            focusToolbarButton('btn-mode');
            e.stopPropagation();
        }
        if (showThemePanel.value) {
            closeThemePanel();
            focusToolbarButton('btn-theme');
            e.stopPropagation();
        }
    }
}

useEventListener(document, 'keydown', handleKeydown);
</script>

<template>
    <nav
        id="toolbar"
        :class="{ hidden: !showToolbar }"
        :inert="!showToolbar"
        :aria-hidden="showToolbar ? 'false' : 'true'"
        role="navigation"
        aria-label="时钟工具栏"
    >
        <div class="toolbar-group">
            <div class="mode-dropdown-wrapper">
                <button
                    id="btn-mode"
                    type="button"
                    class="toolbar-btn"
                    aria-label="打开模式选择"
                    aria-haspopup="menu"
                    :aria-expanded="showModeDropdown ? 'true' : 'false'"
                    aria-controls="mode-dropdown"
                    @click.stop="toggleModeDropdown"
                >
                    {{ modeShortLabels[currentMode] || '模式' }}
                </button>
                <Teleport to="body">
                    <Transition name="menu-overlay">
                        <div
                            v-if="showModeDropdown"
                            class="mode-dropdown-overlay"
                            @click="closeDropdownAndRestoreFocus"
                        ></div>
                    </Transition>
                </Teleport>
                <Transition name="menu-pop">
                    <div
                        v-if="showModeDropdown"
                        id="mode-dropdown"
                        class="mode-dropdown"
                        role="menu"
                        aria-label="选择显示模式"
                        @click.stop
                        @keydown="handleModeMenuKeydown"
                    >
                        <button
                            v-for="(mode, index) in modeOptions"
                            :key="mode"
                            type="button"
                            class="mode-dropdown-item"
                            :class="{
                                'mode-dropdown-item-active': mode === currentMode,
                            }"
                            role="menuitemradio"
                            :aria-checked="mode === currentMode ? 'true' : 'false'"
                            :data-index="index"
                            :data-mode="mode"
                            @click.stop="handleSelectMode(mode)"
                        >
                            {{ modeShortLabels[mode] }}
                        </button>
                    </div>
                </Transition>
            </div>

            <div class="theme-panel-wrapper">
                <button
                    id="btn-theme"
                    type="button"
                    class="toolbar-btn"
                    aria-label="选择主题配色"
                    aria-haspopup="menu"
                    :aria-expanded="showThemePanel ? 'true' : 'false'"
                    aria-controls="theme-panel"
                    @click.stop="toggleThemePanel"
                >
                    {{ currentThemeLabel }}
                </button>
                <Teleport to="body">
                    <Transition name="menu-overlay">
                        <div
                            v-if="showThemePanel"
                            class="theme-panel-overlay"
                            @click="closeThemePanelAndRestoreFocus"
                        ></div>
                    </Transition>
                </Teleport>
                <Transition name="menu-pop">
                    <div
                        v-if="showThemePanel"
                        id="theme-panel"
                        class="theme-panel"
                        role="menu"
                        aria-label="选择主题配色"
                        @click.stop
                        @keydown="handleThemePanelKeydown"
                        @mouseleave="handleThemePanelLeave"
                    >
                        <button
                            v-for="(theme, index) in themePanelItems"
                            :key="theme.id"
                            type="button"
                            class="theme-panel-item"
                            :class="{
                                'theme-panel-item-active': theme.id === activeThemeId,
                                'theme-panel-item-auto': theme.id === AUTO_THEME.id,
                            }"
                            role="menuitemradio"
                            :aria-checked="theme.id === activeThemeId ? 'true' : 'false'"
                            :data-index="index"
                            @click="handleSelectTheme(theme.id)"
                            @mouseenter="handleThemeHover(theme.id)"
                            @mouseleave="handleThemePanelLeave"
                        >
                            {{ theme.label }}
                        </button>
                    </div>
                </Transition>
            </div>

            <!-- 字体只对数字 / 秒表 / 计时器生效：翻页数字固定用 FlipClockFont -->
            <button
                v-if="currentMode !== 'flip'"
                id="btn-font"
                type="button"
                class="toolbar-btn"
                aria-label="切换字体样式"
                @click.stop="handleToggleFont"
            >
                {{ fonts[currentFontIndex]?.name || '字体' }}
            </button>

            <!-- 倒计时提示音开关：仅计时器模式显示 -->
            <template v-if="currentMode === 'timer'">
                <button
                    id="btn-timer-sound"
                    type="button"
                    class="toolbar-btn"
                    aria-label="开启或关闭倒计时到点提示音"
                    :aria-checked="soundEnabled ? 'true' : 'false'"
                    role="switch"
                    @click.stop="handleToggleSound"
                >
                    {{ soundBtnText }}
                </button>
            </template>

            <!-- 12 小时制只属于翻页时钟：数字时钟固定 24 小时制无此开关。
                 此项特意不配快捷键（已确认不需要）；若日后要加，
                 需同步 index.html 的快捷键说明与 JSON-LD FAQ。 -->
            <template v-if="currentMode === 'flip'">
                <button
                    id="btn-12h"
                    type="button"
                    class="toolbar-btn"
                    aria-label="切换 12 / 24 小时制"
                    :aria-checked="is12h ? 'true' : 'false'"
                    role="switch"
                    @click.stop="handleToggleIs12h"
                >
                    {{ h12BtnText }}
                </button>
            </template>

            <template v-if="currentMode === 'digital' || currentMode === 'flip'">
                <button
                    id="btn-seconds"
                    type="button"
                    class="toolbar-btn"
                    aria-label="显示或隐藏秒数"
                    :aria-checked="showSeconds ? 'true' : 'false'"
                    role="switch"
                    @click.stop="handleToggleSeconds"
                >
                    {{ secondsBtnText }}
                </button>
            </template>

            <!-- 日期只属于数字时钟：翻页模式不显示日期，故不提供该开关 -->
            <template v-if="currentMode === 'digital'">
                <button
                    id="btn-date"
                    type="button"
                    class="toolbar-btn"
                    aria-label="显示或隐藏日期"
                    :aria-checked="showDate ? 'true' : 'false'"
                    role="switch"
                    @click.stop="handleToggleDate"
                >
                    {{ dateBtnText }}
                </button>
            </template>

            <template v-if="currentMode === 'stopwatch'">
                <button
                    id="btn-swatch-seconds"
                    type="button"
                    class="toolbar-btn"
                    aria-label="显示或隐藏秒数"
                    :aria-checked="showStopwatchSeconds ? 'true' : 'false'"
                    role="switch"
                    @click.stop="handleToggleStopwatchSeconds"
                >
                    {{ stopwatchSecondsBtnText }}
                </button>
                <!-- 秒钟隐藏时毫秒一并隐藏，此开关无意义故置灰 -->
                <button
                    id="btn-centis"
                    type="button"
                    class="toolbar-btn"
                    aria-label="显示或隐藏毫秒"
                    :aria-checked="showCentiseconds ? 'true' : 'false'"
                    :disabled="!showStopwatchSeconds"
                    role="switch"
                    @click.stop="handleToggleCentiseconds"
                >
                    {{ centisBtnText }}
                </button>
            </template>
        </div>

        <div class="toolbar-divider" role="separator"></div>

        <div class="toolbar-group">
            <button
                id="btn-fullscreen"
                type="button"
                class="toolbar-btn"
                aria-label="切换全屏模式"
                :aria-checked="isFullscreen ? 'true' : 'false'"
                role="switch"
                @click.stop="handleToggleFullscreen"
            >
                {{ fullscreenBtnText }}
            </button>
            <template v-if="canInstall">
                <button
                    id="btn-install"
                    type="button"
                    class="toolbar-btn"
                    aria-label="安装此应用"
                    @click.stop="handleInstallApp"
                >
                    安装应用
                </button>
            </template>
        </div>
    </nav>
</template>
