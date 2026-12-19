<script setup>
import {
    ref,
    computed,
    provide,
    onMounted,
    onUnmounted,
    nextTick,
    watch,
    defineAsyncComponent,
} from 'vue';
import TimeDisplay from './components/TimeDisplay.vue';
import DateDisplay from './components/DateDisplay.vue';
import Toolbar from './components/Toolbar.vue';
import ToastNotification from './components/ToastNotification.vue';
import { useAppState } from './composables/useAppState.js';
import { useToast } from './composables/useToast.js';
import { useTheme } from './composables/useTheme.js';
import { useClock } from './composables/useClock.js';
import { useFullscreen } from './composables/useFullscreen.js';
import { useKeyboard } from './composables/useKeyboard.js';
import { useMouseHide } from './composables/useMouseHide.js';
import { useFirstTimeTip } from './composables/useFirstTimeTip.js';
import { useWakeLock } from './composables/useWakeLock.js';
import { useLock } from './composables/useLock.js';
import { useStopwatch } from './composables/useStopwatch.js';
import { useTimer } from './composables/useTimer.js';
import { useTitleTicker } from './composables/useTitleTicker.js';
import { useEventListener } from './composables/useEventListener.js';
import { useInstallPrompt } from './composables/useInstallPrompt.js';
import { useInstallTip } from './composables/useInstallTip.js';
import { prepareTimerSound, playTimerSound } from './utils/timer.js';

import { APP_CONTEXT } from './composables/useAppContext.js';

// 懒加载显示组件：进入对应模式时才拉取该模式的 chunk。
// 移动端切网/网络抖动，或部署后旧 chunk 已被新版本替换，都会报
// 「Failed to fetch dynamically imported module」，表现为显示区空白。
// 处理：先退避重试（覆盖瞬时网络失败）；仍失败则整页刷新一次（覆盖旧 chunk 失效），
// 用 sessionStorage 防抖，避免异常情况下反复刷新。
const CHUNK_RETRY_DELAYS = [300, 1200];

function reloadForChunkFailure() {
    const key = 'time:chunk-reload-at';
    let last = 0;
    try {
        last = Number(sessionStorage.getItem(key) || 0);
    } catch {
        /* ignore */
    }
    if (Date.now() - last < 15000) {
        return;
    }
    try {
        sessionStorage.setItem(key, String(Date.now()));
    } catch {
        /* ignore */
    }
    window.location.reload();
}

function lazyDisplay(loader) {
    return defineAsyncComponent({
        loader,
        onError(error, retry, fail, attempts) {
            const delay = CHUNK_RETRY_DELAYS[attempts - 1];
            if (delay === undefined) {
                reloadForChunkFailure();
                fail();
                return;
            }
            setTimeout(retry, delay);
        },
    });
}

const StopwatchDisplay = lazyDisplay(() => import('./components/StopwatchDisplay.vue'));
const TimerDisplay = lazyDisplay(() => import('./components/TimerDisplay.vue'));
const FlipClockDisplay = lazyDisplay(() => import('./components/FlipClockDisplay.vue'));

const {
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
} = useAppState();

// 「数字」（digital）与「翻页」都是时钟，共用同一份走时状态；
// 秒表、计时器各自独立走时。
const isClockMode = computed(() => currentMode.value === 'digital' || currentMode.value === 'flip');

// 翻页模式固定不显示日期；数字模式隐藏日期时，
// #main-content 为 iOS 状态栏预留的顶部内边距也要一并移除。
const noDatePad = computed(
    () => currentMode.value === 'flip' || (currentMode.value === 'digital' && !showDate.value)
);

const { showToast } = useToast();
const { canInstall, installApp } = useInstallPrompt();
useInstallTip(canInstall);

useEventListener(window, 'time-pwa-update', () => {
    showToast('发现新版本，正在自动更新…', 5000);
});

// 禁止页面缩放：缩放会改变 visualViewport 尺寸并触发字号重算。
// 注意：Android Chrome 自 ~78 起无视 viewport meta 的 user-scalable=no/maximum-scale
// （无障碍要求），也不触发 iOS 专属的 gesturestart/gesturechange 事件，
// 因此除 gesture 拦截外还需多点触控拦截兜底（锁定状态下由 body.locked 的 touch-action 兜底）。
const preventDefault = event => {
    event.preventDefault();
};
useEventListener(window, 'gesturestart', preventDefault, { passive: false });
useEventListener(window, 'gesturechange', preventDefault, { passive: false });
useEventListener(
    document,
    'touchstart',
    event => {
        // 阻止双指捏合缩放手势（单指点击/滚动不受影响）
        if (event.touches.length > 1) {
            event.preventDefault();
        }
    },
    { passive: false }
);
useEventListener(
    document,
    'touchmove',
    event => {
        if (event.touches.length > 1) {
            event.preventDefault();
        }
    },
    { passive: false }
);
useEventListener(
    window,
    'wheel',
    event => {
        if (event.ctrlKey) {
            event.preventDefault();
        }
    },
    { passive: false }
);

const {
    currentTheme,
    previewTheme,
    themes,
    isAutoTheme,
    systemTheme,
    initTheme,
    applyTheme,
    applyAutoTheme,
    startPreview,
    endPreview,
    toggleTheme,
} = useTheme();

const { timeParts, dateParts, startClock, stopClock } = useClock();

const { isFullscreen, toggleFullscreen } = useFullscreen();

useLock({ isFullscreen });

const {
    timeDisplay: stopwatchTimeDisplay,
    isRunning: stopwatchIsRunning,
    isReset: stopwatchIsReset,
    isMaxed: stopwatchIsMaxed,
    start: stopwatchStart,
    pause: stopwatchPause,
    reset: stopwatchReset,
    stop: stopStopwatch,
    loadState: loadStopwatchState,
} = useStopwatch({ showCentiseconds, showStopwatchSeconds });

const {
    timeDisplay: timerTimeDisplay,
    durationInput: timerDurationInput,
    setDurationInput: timerSetDurationInput,
    keypadField: timerKeypadField,
    keypadDraft: timerKeypadDraft,
    openKeypad: timerOpenKeypad,
    closeKeypad: timerCloseKeypad,
    inputDigit: timerInputDigit,
    setKeypadDraft: timerSetKeypadDraft,
    backspaceKeypad: timerBackspaceKeypad,
    confirmKeypad: timerConfirmKeypad,
    isRunning: timerIsRunning,
    isFinished: timerIsFinished,
    isReset: timerIsReset,
    start: timerStart,
    pause: timerPause,
    reset: timerReset,
    setDuration: timerSetDuration,
    stop: stopTimer,
    loadState: loadTimerState,
} = useTimer();

const titleTicker = useTitleTicker({ currentMode, showSeconds });

// 倒计时到点提示音：开始计时时预热音频上下文（需在用户手势中创建/恢复），
// 到点仅在提示音开启时播放；秒表、时钟等其他模式不会触发。
let timerRanInSession = false;

watch(timerIsRunning, running => {
    if (!running) {
        return;
    }
    timerRanInSession = true;
    if (soundEnabled.value) {
        prepareTimerSound();
    }
});

watch(soundEnabled, enabled => {
    if (enabled && timerIsRunning.value) {
        prepareTimerSound();
    }
});

watch(timerIsFinished, finished => {
    if (!finished || !timerRanInSession) {
        return;
    }
    timerRanInSession = false;
    if (soundEnabled.value) {
        playTimerSound();
    }
});

const keyboard = useKeyboard({
    currentMode,
    setMode,
    modes,
    currentTheme,
    themes,
    isAutoTheme,
    showSeconds,
    showDate,
    showToolbar,
    showStopwatchSeconds,
    isFullscreen,
    currentFontIndex,
    fonts,
    toggleTheme,
    toggleFont,
    toggleSeconds,
    toggleDate,
    toggleStopwatchSeconds,
    toggleToolbar,
    toggleFullscreen,
    showToast,
    stopwatchStart,
    stopwatchPause,
    stopwatchReset,
    stopwatchIsRunning,
    stopwatchIsReset,
    stopwatchIsMaxed,
    timerTimeDisplay,
    timerIsRunning,
    timerIsFinished,
    timerIsReset,
    timerStart,
    timerPause,
    timerReset,
    timerSetDuration,
});

const preload = ref(true);

const {
    hideCursor,
    start: mouseHideStart,
    onTimeAreaActivity: mouseOnTimeArea,
    onToolbarEnter: mouseOnToolbarEnter,
    onToolbarLeave: mouseOnToolbarLeave,
    freeze: freezeMouse,
    unfreeze: unfreezeMouse,
} = useMouseHide();

function handleTimeAreaActivity() {
    mouseOnTimeArea();
}

// 数字与翻页之间切换时 isClockMode 不变，走时不会被打断重启
watch(isClockMode, running => {
    if (running) {
        startClock();
    } else {
        stopClock();
    }
});

// 模式切换即跳转到该模式的落地页，由 useAppState 的 setMode 内部完成（含地址栏与整页跳转），
// 这里不再监听 currentMode：启动时按路径还原模式不应触发重定向。

const {
    init: initFirstTimeTip,
    dismiss: dismissFirstTimeTip,
} = useFirstTimeTip();
const { start: startWakeLock, stop: stopWakeLock } = useWakeLock();

function handleToggleToolbar() {
    toggleToolbar();
    dismissFirstTimeTip();
}

provide(APP_CONTEXT, {
    timeParts,
    dateParts,
    showSeconds,
    showDate,
    showToolbar,
    showCentiseconds,
    showStopwatchSeconds,
    is12h,
    soundEnabled,
    currentTheme,
    previewTheme,
    themes,
    isAutoTheme,
    systemTheme,
    applyTheme,
    applyAutoTheme,
    startPreview,
    endPreview,
    isFullscreen,
    currentMode,
    setMode,
    toggleTheme,
    toggleFont,
    currentFontIndex,
    fonts,
    toggleSeconds,
    toggleDate,
    toggleCentiseconds,
    toggleStopwatchSeconds,
    toggleSound,
    toggleIs12h,
    toggleFullscreen,
    toggleToolbar: handleToggleToolbar,
    freezeMouse,
    unfreezeMouse,
    showToast,
    canInstall,
    installApp,
    stopwatchTimeDisplay,
    stopwatchIsRunning,
    stopwatchIsReset,
    stopwatchIsMaxed,
    stopwatchStart,
    stopwatchPause,
    stopwatchReset,
    timerTimeDisplay,
    timerDurationInput,
    timerSetDurationInput,
    timerKeypadField,
    timerKeypadDraft,
    timerOpenKeypad,
    timerCloseKeypad,
    timerInputDigit,
    timerSetKeypadDraft,
    timerBackspaceKeypad,
    timerConfirmKeypad,
    timerIsRunning,
    timerIsFinished,
    timerIsReset,
    timerStart,
    timerPause,
    timerReset,
    timerSetDuration,
});

onMounted(() => {
    loadState();
    initTheme();
    applyFont({ source: 'restore' });
    if (isClockMode.value) {
        startClock();
    }

    nextTick(() => {
        preload.value = false;
    });

    initFirstTimeTip();

    mouseHideStart();
    keyboard.start();
    startWakeLock();
    // 只还原本页模式的计时状态：其他模式的缓存值不在本页生效
    if (currentMode.value === 'stopwatch') {
        loadStopwatchState();
    }
    if (currentMode.value === 'timer') {
        loadTimerState();
    }
    titleTicker.start();
});

onUnmounted(() => {
    stopClock();
    keyboard.stop();
    stopWakeLock();
    stopStopwatch();
    stopTimer();
    titleTicker.stop();
});
</script>

<template>
    <div
        class="app-root"
        :class="{ preload, 'hide-cursor': hideCursor }"
        @mousedown="handleTimeAreaActivity"
        @keydown="handleTimeAreaActivity"
        @touchstart.passive="handleTimeAreaActivity"
        @contextmenu.prevent
    >
        <main
            id="main-content"
            :class="{ 'no-date-pad': noDatePad }"
            role="main"
            @mousemove="handleTimeAreaActivity"
        >
            <template v-if="isClockMode">
                <TimeDisplay v-if="currentMode === 'digital'" />
                <FlipClockDisplay v-else />
                <!-- 日期只属于数字时钟：翻页模式不显示日期 -->
                <DateDisplay v-if="currentMode === 'digital'" />
            </template>
            <StopwatchDisplay v-else-if="currentMode === 'stopwatch'" />
            <TimerDisplay v-else-if="currentMode === 'timer'" />

            <a
                v-show="showToolbar"
                class="site-brand"
                href="/"
                aria-label="返回 YINGMING006.CN 首页"
                >YINGMING006.CN</a
            >

            <div
                id="toolbar-wrapper"
                @mouseenter="mouseOnToolbarEnter"
                @mouseleave="mouseOnToolbarLeave"
            >
                <Toolbar />
            </div>
        </main>
        <Teleport to="body">
            <ToastNotification />
        </Teleport>
        <Teleport to="body">
            <div class="rotate-overlay" role="alert" aria-label="请横屏使用">
                <svg
                    class="rotate-phone-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
                    <path d="M11 18.5h2" />
                </svg>
                <p class="rotate-overlay-title">请横屏使用</p>
                <p class="rotate-overlay-desc">当前为全屏模式，请旋转至横屏</p>
                <button type="button" class="rotate-exit-btn" @click="toggleFullscreen">
                    退出全屏
                </button>
            </div>
        </Teleport>
    </div>
</template>

<style>
.app-root {
    margin: 0;
    padding: 0;
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: stretch;
    background-color: var(--bg-color);
    color: var(--text-color);
    font-family: var(--cn-font);
    user-select: none;
    -webkit-user-select: none;
    transition:
        background-color var(--dur-slow) var(--ease-standard),
        color var(--dur-slow) var(--ease-standard);
}

/* 移动端强制横屏遮罩：全屏 + 竖屏时提示旋转 */
.rotate-overlay {
    position: fixed;
    inset: 0;
    z-index: 2000;
    display: none;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 24px;
    background: var(--bg-color);
    color: var(--text-color);
    font-family: var(--cn-font);
    text-align: center;
    user-select: none;
    -webkit-user-select: none;
}

@media (pointer: coarse) and (max-width: 640px) and (orientation: portrait) {
    body.fullscreen .rotate-overlay {
        display: flex;
    }
}

.rotate-phone-icon {
    width: 72px;
    height: 72px;
    animation: rotate-hint 2.4s var(--ease-standard) infinite;
}

@keyframes rotate-hint {
    0%,
    20% {
        transform: rotate(0deg);
    }

    60%,
    100% {
        transform: rotate(-90deg);
    }
}

.rotate-overlay-title {
    margin: 0;
    font-size: 1.1rem;
    font-weight: 600;
    line-height: 1.4;
}

.rotate-overlay-desc {
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.8;
    color: var(--text-secondary);
}

.rotate-exit-btn {
    margin-top: 8px;
    padding: 10px 28px;
    border: 1px solid color-mix(in srgb, var(--text-color) 25%, transparent);
    border-radius: 30px;
    background: transparent;
    color: var(--text-color);
    font-family: inherit;
    font-size: 0.85rem;
    cursor: pointer;
    transition:
        background-color var(--dur-press) var(--ease-standard),
        border-color var(--dur-press) var(--ease-standard),
        color var(--dur-slow) var(--ease-standard);
    -webkit-tap-highlight-color: transparent;
}

.rotate-exit-btn:hover {
    border-color: var(--text-color);
    background: color-mix(in srgb, var(--text-color) 9%, transparent);
}
</style>
