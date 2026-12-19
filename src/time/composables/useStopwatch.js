import { ref } from 'vue';
import { pad2 } from '../utils/format.js';
import { clearTimer } from '../utils/timer.js';
import { storageKey } from '../utils/storage.js';

const { requestAnimationFrame, cancelAnimationFrame } = window;
const clearRaf = clearTimer(cancelAnimationFrame);
const ZERO_TIME = Object.freeze({ hours: '00', minutes: '00', seconds: '00', centiseconds: '00' });
const MAX_ELAPSED_MS = 99 * 3600000 + 59 * 60000 + 59 * 1000 + 990; // 99:59:59.99
const STOPWATCH_STATE_KEY = storageKey('stopwatchState');

export function useStopwatch({ showCentiseconds, showStopwatchSeconds } = {}) {
    const timeDisplay = ref({ ...ZERO_TIME });

    const isRunning = ref(false);
    const isReset = ref(true);
    // 已达上限 99:59:59.99：此时不再计时，start() 也不会生效，供快捷键提示使用
    const isMaxed = ref(false);

    let elapsedMs = 0;
    let startTimestamp = 0;
    let rafId = null;
    let lastSavedState = '';
    let lastDisplayKey = '';

    function cancelRaf() {
        rafId = clearRaf(rafId);
    }

    // 当前可见到哪一段（秒表的两段显隐是独立开关）
    function visiblePrecision() {
        if (showStopwatchSeconds?.value === false) {
            return 'm';
        }
        return showCentiseconds?.value ? 'cs' : 's';
    }

    function formatKey(fmt, precision) {
        if (precision === 'm') {
            return `${fmt.hours}:${fmt.minutes}`;
        }
        if (precision === 's') {
            return `${fmt.hours}:${fmt.minutes}:${fmt.seconds}`;
        }
        return `${fmt.hours}:${fmt.minutes}:${fmt.seconds}:${fmt.centiseconds}`;
    }

    // 只在「可见文本」真正变化时更新响应式值：rAF 每帧的计算大多落在同一可见刻度内，
    // 不这样做会每帧换掉 timeDisplay，触发无意义的 Vue 重渲染与文本写入
    // （毫秒默认不显示，60fps → 1fps；秒也不显示时 → 每分钟一次）。
    // 键里带精度前缀：一旦显隐开关变化，下一帧必定重新落值，不会残留旧值。
    function setDisplay(totalMs) {
        const fmt = formatTime(totalMs);
        const precision = visiblePrecision();
        const key = `${precision}|${formatKey(fmt, precision)}`;

        if (key !== lastDisplayKey) {
            timeDisplay.value = fmt;
            lastDisplayKey = key;
        }
    }

    function formatTime(totalMs) {
        const cs = Math.floor((totalMs % 1000) / 10);
        const totalSeconds = Math.floor(totalMs / 1000);
        const seconds = totalSeconds % 60;
        const totalMinutes = Math.floor(totalSeconds / 60);
        const minutes = totalMinutes % 60;
        const hours = Math.floor(totalMinutes / 60);

        return {
            hours: pad2(hours),
            minutes: pad2(minutes),
            seconds: pad2(seconds),
            centiseconds: pad2(cs),
        };
    }

    function update() {
        const now = Date.now();
        const totalMs = elapsedMs + (now - startTimestamp);
        if (totalMs >= MAX_ELAPSED_MS) {
            elapsedMs = MAX_ELAPSED_MS;
            startTimestamp = 0;
            isRunning.value = false;
            isMaxed.value = true;
            setDisplay(MAX_ELAPSED_MS);
            cancelRaf();
            synchronizeStorage();
            return;
        }
        setDisplay(totalMs);
        rafId = requestAnimationFrame(update);
    }

    function start() {
        if (isRunning.value || elapsedMs >= MAX_ELAPSED_MS) {
            return;
        }
        isRunning.value = true;
        isReset.value = false;
        startTimestamp = Date.now();
        synchronizeStorage();

        rafId = requestAnimationFrame(update);
    }

    function pause() {
        if (!isRunning.value) {
            return;
        }
        isRunning.value = false;
        elapsedMs += Date.now() - startTimestamp;
        startTimestamp = 0;

        cancelRaf();
        // 暂停后不再有帧驱动：这里强制落一次最终值。否则在「降低精度」运行期间
        // （如隐藏秒/毫秒）被隐藏的段会停在上一个可见刻度上，用户暂停后再把它们
        // 显示出来就会看到旧值。
        lastDisplayKey = '';
        setDisplay(elapsedMs);
        synchronizeStorage();
    }

    function reset() {
        if (isReset.value) {
            return;
        }
        isRunning.value = false;
        isReset.value = true;
        isMaxed.value = false;
        elapsedMs = 0;
        startTimestamp = 0;

        cancelRaf();
        timeDisplay.value = { ...ZERO_TIME };
        lastDisplayKey = '';

        synchronizeStorage();
    }

    function stop() {
        cancelRaf();
    }

    function synchronizeStorage() {
        try {
            const serializedState = JSON.stringify({
                elapsedMs,
                isRunning: isRunning.value,
                isReset: isReset.value,
                startTimestamp,
            });
            if (serializedState === lastSavedState) {
                return;
            }

            localStorage.setItem(STOPWATCH_STATE_KEY, serializedState);
            lastSavedState = serializedState;
        } catch {
            /* ignore */
        }
    }

    function loadState() {
        try {
            const saved = localStorage.getItem(STOPWATCH_STATE_KEY);
            if (!saved) {
                return;
            }
            lastSavedState = saved;
            const state = JSON.parse(saved);
            elapsedMs = state.elapsedMs || 0;
            isReset.value = state.isReset;
            startTimestamp = state.startTimestamp || 0;

            if (state.isRunning && state.startTimestamp) {
                const now = Date.now();
                elapsedMs += now - state.startTimestamp;
                if (elapsedMs >= MAX_ELAPSED_MS) {
                    elapsedMs = MAX_ELAPSED_MS;
                    startTimestamp = 0;
                    isRunning.value = false;
                    isReset.value = false;
                    isMaxed.value = true;
                } else {
                    startTimestamp = now;
                    isRunning.value = true;
                    isReset.value = false;
                    rafId = requestAnimationFrame(update);
                }
            } else {
                isRunning.value = false;
                if (elapsedMs >= MAX_ELAPSED_MS) {
                    elapsedMs = MAX_ELAPSED_MS;
                    isReset.value = false;
                    isMaxed.value = true;
                }
            }

            setDisplay(elapsedMs);
            synchronizeStorage();
        } catch {
            /* ignore */
        }
    }

    return {
        timeDisplay,
        isRunning,
        isReset,
        isMaxed,
        start,
        pause,
        reset,
        stop,
        loadState,
    };
}
