import { ref, reactive, watch } from 'vue';
import { pad2 } from '../utils/format.js';
import { clearTimer } from '../utils/timer.js';
import { storageKey } from '../utils/storage.js';

const { requestAnimationFrame, cancelAnimationFrame } = window;
const clearRaf = clearTimer(cancelAnimationFrame);
const clearTimeoutId = clearTimer(clearTimeout);
const MAX_DURATION_MS = 99 * 3600000 + 59 * 60000 + 59 * 1000; // 99:59:59
const DEFAULT_DURATION_MS = 5 * 60000; // 默认 5 分钟
// 时长输入框各字段上限：分/秒可超出 60（如 3600 秒 = 1 小时、90 分 = 1 小时 30 分），
// 合计后的总时长由 MAX_DURATION_MS 统一封顶
const DURATION_MAX = { hours: 99, minutes: 999, seconds: 999 };
const TIMER_STATE_KEY = storageKey('timerState');

export function useTimer() {
    const timeDisplay = ref(formatTime(DEFAULT_DURATION_MS));
    // 时长设置输入框的待应用值（仅初始状态可编辑）。
    // 放在这里而非组件内，保证"点击开始"与"空格快捷键"走同一条应用路径。
    const durationInput = reactive({ hours: '', minutes: '', seconds: '' });
    // 输入即存档：刷新页面后仍能保留用户输入的原样值（如 3600 秒）
    watch(durationInput, synchronizeStorage);
    // 模拟数字键盘：当前编辑的输入框与草稿值（确认前不影响输入框原值）
    const keypadField = ref('');
    const keypadDraft = ref('');

    const isRunning = ref(false);
    const isFinished = ref(false);
    // 是否处于"初始状态"（尚未开始，可设置时长）
    const isReset = ref(true);

    let totalDurationMs = DEFAULT_DURATION_MS;
    let remainingMs = totalDurationMs;
    let startTimestamp = 0;
    let rafId = null;
    let finishTimeoutId = null;
    let lastSavedState = '';
    let lastDisplayKey = '';

    function cancelRaf() {
        rafId = clearRaf(rafId);
    }

    function cancelFinishTimeout() {
        finishTimeoutId = clearTimeoutId(finishTimeoutId);
    }

    // rAF 在后台标签页/锁屏时会被暂停，仅靠 rAF 会漏掉到点时刻；
    // 用 setTimeout 兜底，保证到点一定结束、按钮状态同步。
    function scheduleFinishTimeout() {
        cancelFinishTimeout();
        finishTimeoutId = setTimeout(() => {
            finishTimeoutId = null;
            if (isRunning.value) {
                finish();
            }
        }, Math.max(0, remainingMs) + 30);
    }

    function formatTime(totalMs) {
        const totalSeconds = Math.floor(totalMs / 1000);
        const seconds = totalSeconds % 60;
        const totalMinutes = Math.floor(totalSeconds / 60);
        const minutes = totalMinutes % 60;
        const hours = Math.floor(totalMinutes / 60);

        return {
            hours: pad2(hours),
            minutes: pad2(minutes),
            seconds: pad2(seconds),
        };
    }

    // 只在显示文本真正变化时更新响应式值；计时器按秒显示，rAF 每帧的
    // 计算大多落在同一秒内，避免无意义的 Vue 重渲染（60fps → 1fps）。
    function setDisplay(totalMs) {
        const fmt = formatTime(totalMs);
        const key = `${fmt.hours}:${fmt.minutes}:${fmt.seconds}`;
        if (key !== lastDisplayKey) {
            timeDisplay.value = fmt;
            lastDisplayKey = key;
        }
    }

    function finish() {
        isRunning.value = false;
        isFinished.value = true;
        isReset.value = false;
        remainingMs = 0;
        startTimestamp = 0;
        cancelRaf();
        cancelFinishTimeout();
        setDisplay(0);
        synchronizeStorage();
    }

    function update() {
        if (!isRunning.value) {
            return;
        }
        const now = Date.now();
        const rem = remainingMs - (now - startTimestamp);
        if (rem <= 0) {
            finish();
            return;
        }
        setDisplay(rem);
        rafId = requestAnimationFrame(update);
    }

    function start() {
        if (isRunning.value) {
            return;
        }
        // 未点确认直接开始：有草稿则一并应用，没草稿保持原值
        if (keypadField.value && keypadDraft.value !== '') {
            setDurationInput(keypadField.value, keypadDraft.value);
        }
        closeKeypad();
        if (isReset.value) {
            const totalMs = getInputTotalMs();
            // 设置态下输入全为 0：显示归零后保持设置态，不进入倒计时
            if (totalMs <= 0) {
                totalDurationMs = 0;
                remainingMs = 0;
                isFinished.value = false;
                isRunning.value = false;
                isReset.value = true;
                startTimestamp = 0;
                cancelRaf();
                cancelFinishTimeout();
                setDisplay(0);
                synchronizeStorage();
                return;
            }
            totalDurationMs = totalMs;
            remainingMs = totalMs;
            isFinished.value = false;
        }
        // 已归零（finished）时按当前时长重新开始
        if (isFinished.value || remainingMs <= 0) {
            remainingMs = totalDurationMs;
            isFinished.value = false;
        }
        isRunning.value = true;
        isReset.value = false;
        startTimestamp = Date.now();
        // 立即刷新显示，避免重新开始后第一帧之前仍停留在 00:00:00
        setDisplay(remainingMs);
        synchronizeStorage();

        rafId = requestAnimationFrame(update);
        scheduleFinishTimeout();
    }

    function pause() {
        if (!isRunning.value) {
            return;
        }
        isRunning.value = false;
        remainingMs -= Date.now() - startTimestamp;
        startTimestamp = 0;

        cancelRaf();
        cancelFinishTimeout();
        setDisplay(remainingMs);
        synchronizeStorage();
    }

    function reset() {
        if (isReset.value) {
            closeKeypad();
            return;
        }
        closeKeypad();
        isRunning.value = false;
        isFinished.value = false;
        isReset.value = true;
        remainingMs = totalDurationMs;
        startTimestamp = 0;

        cancelRaf();
        cancelFinishTimeout();
        setDisplay(remainingMs);
        synchronizeStorage();
    }

    // 设置倒计时总时长（仅初始状态允许变更）
    function setDuration(hours, minutes, seconds) {
        if (isReset.value) {
            let totalMs =
                (Math.max(0, hours) * 3600 + Math.max(0, minutes) * 60 + Math.max(0, seconds)) *
                1000;
            totalMs = Math.min(totalMs, MAX_DURATION_MS);
            totalDurationMs = totalMs;
            remainingMs = totalMs;
            setDisplay(remainingMs);
            synchronizeStorage();
        }
    }

    function stop() {
        cancelRaf();
        cancelFinishTimeout();
    }

    // 解析输入框中的待应用时长（时/分/秒按合计换算），无有效输入返回 null
    function parseDurationInput() {
        const hours = parseInt(durationInput.hours || '0', 10);
        const minutes = parseInt(durationInput.minutes || '0', 10);
        const seconds = parseInt(durationInput.seconds || '0', 10);
        if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
            return null;
        }
        return {
            hours: hours < 0 ? 0 : hours,
            minutes: minutes < 0 ? 0 : minutes,
            seconds: seconds < 0 ? 0 : seconds,
        };
    }

    // 输入框合计换算为总时长（封顶 99:59:59）
    function getInputTotalMs() {
        const duration = parseDurationInput();
        if (!duration) {
            return 0;
        }
        const totalMs =
            (duration.hours * 3600 + duration.minutes * 60 + duration.seconds) * 1000;
        return Math.min(totalMs, MAX_DURATION_MS);
    }

    // 清洗输入框的值：仅保留数字、不超过该字段上限，返回清洗结果
    function setDurationInput(field, rawValue) {
        const digits = String(rawValue ?? '').replace(/\D/g, '');
        const value = digits ? String(Math.min(parseInt(digits, 10), DURATION_MAX[field])) : '';
        durationInput[field] = value;
        return value;
    }

    // 模拟键盘草稿：时最多 2 位；分/秒最多 3 位（上限 999），并去掉前导 0
    function sanitizeDraft(field, rawValue) {
        const maxLength = field === 'hours' ? 2 : 3;
        return String(rawValue ?? '')
            .replace(/\D/g, '')
            .slice(0, maxLength)
            .replace(/^0+(?=\d)/, '');
    }

    // 点击输入框即重新输入：清空草稿，确认时为空则保持原值
    function openKeypad(field) {
        if (!isReset.value) {
            return;
        }
        keypadField.value = field;
        keypadDraft.value = '';
    }

    function closeKeypad() {
        keypadField.value = '';
        keypadDraft.value = '';
    }

    function inputDigit(digit) {
        const field = keypadField.value;
        if (!field) {
            return;
        }
        keypadDraft.value = sanitizeDraft(field, `${keypadDraft.value}${digit}`);
    }

    // 物理键盘输入：把完整输入值清洗为草稿
    function setKeypadDraft(rawValue) {
        const field = keypadField.value;
        if (!field) {
            return '';
        }
        const draft = sanitizeDraft(field, rawValue);
        if (draft !== keypadDraft.value) {
            keypadDraft.value = draft;
        }
        return draft;
    }

    function backspaceKeypad() {
        if (!keypadField.value) {
            return '';
        }
        keypadDraft.value = keypadDraft.value.slice(0, -1);
        return keypadDraft.value;
    }

    function confirmKeypad() {
        const field = keypadField.value;
        if (!field) {
            return;
        }
        const draft = keypadDraft.value;
        closeKeypad();
        // 仅写回输入值，不折算；点击开始后再统一计算实际时分秒
        if (draft !== '') {
            setDurationInput(field, draft);
            synchronizeStorage();
        }
    }

    // 输入框回落到与当前倒计时一致的归一化值（用于恢复状态；
    // 例如 3600 秒会变成 时1/分0/秒0）
    function syncDurationInput() {
        const fmt = formatTime(totalDurationMs);
        durationInput.hours = String(parseInt(fmt.hours, 10));
        durationInput.minutes = String(parseInt(fmt.minutes, 10));
        durationInput.seconds = String(parseInt(fmt.seconds, 10));
    }

    // 还原存档中的输入框原样值（经 setDurationInput 清洗，兼容异常数据）
    function restoreDurationInput(saved) {
        setDurationInput('hours', saved.hours);
        setDurationInput('minutes', saved.minutes);
        setDurationInput('seconds', saved.seconds);
    }

    function synchronizeStorage() {
        try {
            const serializedState = JSON.stringify({
                totalDurationMs,
                remainingMs,
                isRunning: isRunning.value,
                isFinished: isFinished.value,
                isReset: isReset.value,
                startTimestamp,
                durationInput: { ...durationInput },
            });
            if (serializedState === lastSavedState) {
                return;
            }

            localStorage.setItem(TIMER_STATE_KEY, serializedState);
            lastSavedState = serializedState;
        } catch {
            /* ignore */
        }
    }

    function loadState() {
        try {
            const saved = localStorage.getItem(TIMER_STATE_KEY);
            if (!saved) {
                syncDurationInput();
                return;
            }
            lastSavedState = saved;
            const state = JSON.parse(saved);
            totalDurationMs = state.totalDurationMs || DEFAULT_DURATION_MS;
            remainingMs =
                typeof state.remainingMs === 'number' ? state.remainingMs : totalDurationMs;
            isFinished.value = !!state.isFinished;
            isReset.value = !!state.isReset;

            if (state.isRunning && state.startTimestamp) {
                const now = Date.now();
                const rem = remainingMs - (now - state.startTimestamp);
                if (rem <= 0) {
                    isRunning.value = false;
                    isFinished.value = true;
                    isReset.value = false;
                    remainingMs = 0;
                    startTimestamp = 0;
                } else {
                    remainingMs = rem;
                    startTimestamp = now;
                    isRunning.value = true;
                    isReset.value = false;
                    rafId = requestAnimationFrame(update);
                    scheduleFinishTimeout();
                }
            } else {
                startTimestamp = 0;
            }

            setDisplay(remainingMs);
            // 存档里有输入框原样值时直接还原（无则回落到与倒计时一致的归一化值）
            if (state.durationInput) {
                restoreDurationInput(state.durationInput);
            } else {
                syncDurationInput();
            }
            synchronizeStorage();
        } catch {
            /* ignore */
        }
    }

    return {
        timeDisplay,
        durationInput,
        setDurationInput,
        keypadField,
        keypadDraft,
        openKeypad,
        closeKeypad,
        inputDigit,
        setKeypadDraft,
        backspaceKeypad,
        confirmKeypad,
        isRunning,
        isFinished,
        isReset,
        start,
        pause,
        reset,
        setDuration,
        stop,
        loadState,
    };
}
