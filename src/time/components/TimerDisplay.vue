<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { useAppContext } from '../composables/useAppContext.js';
import { useAutoFitTimeSize } from '../composables/useAutoFitTimeSize.js';

const {
    timerTimeDisplay: timeDisplay,
    timerDurationInput: durationInput,
    timerKeypadField: keypadField,
    timerKeypadDraft: keypadDraft,
    timerOpenKeypad,
    timerCloseKeypad,
    timerInputDigit,
    timerBackspaceKeypad,
    timerConfirmKeypad,
    timerIsRunning: isRunning,
    timerIsFinished: isFinished,
    timerIsReset: isReset,
    timerStart: _start,
    timerPause: _pause,
    timerReset: _reset,
    toggleToolbar,
    currentFontIndex,
} = useAppContext();

const timerRef = ref(null);
const controlsRef = ref(null);
const inputsRef = ref(null);
const keypadRef = ref(null);
const controlsHeight = ref(0);
const keypadLeft = ref(0);
const triangleLeft = ref(0);
const pressedKey = ref('');

const FIELDS = [
    { id: 'hours', placeholder: '时', label: '小时' },
    { id: 'minutes', placeholder: '分', label: '分钟' },
    { id: 'seconds', placeholder: '秒', label: '秒' },
];
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

let resizeObserver = null;
let pressTimer = null;

function updateOffset() {
    if (controlsRef.value) {
        const controlsEl = controlsRef.value;
        const controlsTotalHeight =
            controlsEl.offsetHeight + parseFloat(window.getComputedStyle(controlsEl).marginTop);
        controlsHeight.value = controlsTotalHeight / 2;
    }
}

// 键盘跟随当前输入框：优先对准输入框中心，空间不足时收进屏幕内
function updateKeypadPosition() {
    const container = inputsRef.value;
    const field = keypadField.value;
    if (!container || !field) {
        return;
    }
    const fieldEl = container.querySelector(`[data-field="${field}"]`);
    if (!fieldEl) {
        return;
    }
    const containerRect = container.getBoundingClientRect();
    const fieldRect = fieldEl.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const keypadWidth = keypadRef.value ? keypadRef.value.offsetWidth : 198;
    const half = keypadWidth / 2;
    const edge = 8;
    const centerAbs = fieldRect.left + fieldRect.width / 2;

    let keypadCenterAbs = centerAbs;
    if (viewportWidth >= keypadWidth + edge * 2) {
        keypadCenterAbs = Math.min(
            Math.max(centerAbs, half + edge),
            viewportWidth - half - edge
        );
    } else {
        keypadCenterAbs = viewportWidth / 2;
    }

    const keypadRelative = keypadCenterAbs - containerRect.left;
    const arrowRelative = centerAbs - containerRect.left;
    const arrowMin = keypadRelative - half + 14;
    const arrowMax = keypadRelative + half - 14;

    keypadLeft.value = Math.round(keypadRelative);
    triangleLeft.value = Math.round(Math.min(Math.max(arrowRelative, arrowMin), arrowMax));
}

function handleResize() {
    if (keypadField.value) {
        updateKeypadPosition();
    }
}

watch(keypadField, async field => {
    if (!field) {
        pressedKey.value = '';
        return;
    }
    await nextTick();
    updateKeypadPosition();
});

watch(isReset, reset => {
    if (!reset) {
        timerCloseKeypad();
    }
});

onMounted(() => {
    updateOffset();
    resizeObserver = new window.ResizeObserver(() => {
        updateOffset();
        updateKeypadPosition();
    });
    if (controlsRef.value) {
        resizeObserver.observe(controlsRef.value);
    }
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.addEventListener('keydown', handleWindowKeydown);
});

onUnmounted(() => {
    if (resizeObserver) {
        resizeObserver.disconnect();
    }
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize);
    window.removeEventListener('keydown', handleWindowKeydown);
    if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
    }
});

const innerStyle = computed(() => ({
    transform: `translateY(${controlsHeight.value}px)`,
}));

useAutoFitTimeSize({
    targetRef: timerRef,
    variableName: '--timer-font-size',
    dependencies: [currentFontIndex, controlsHeight],
    minSize: 56,
    maxSize: 760,
    widthRatio: 0.92,
    heightRatio: 0.82,
    heightReserve: () => {
        const vh = window.innerHeight || document.documentElement.clientHeight;
        const bottomReserve = Math.min(Math.max(vh * 0.06, 64), 80);
        return controlsHeight.value * 2 + bottomReserve;
    },
    fitMetric: 'visual',
});

// 键盘按键反馈：点击与物理键盘输入共用同一按压高亮
function flashKey(key) {
    if (!key) {
        return;
    }
    pressedKey.value = key;
    if (pressTimer) {
        clearTimeout(pressTimer);
    }
    pressTimer = setTimeout(() => {
        pressTimer = null;
        pressedKey.value = '';
    }, 130);
}

function handleFieldClick(field) {
    timerOpenKeypad(field);
}

function handleDigit(digit) {
    if (!keypadField.value) {
        return;
    }
    flashKey(String(digit));
    timerInputDigit(Number(digit));
}

function handleConfirm() {
    if (!keypadField.value) {
        return;
    }
    flashKey('confirm');
    timerConfirmKeypad();
}

// 物理键盘输入：数字追加、退格删除、回车确定、Esc 关闭
function handleWindowKeydown(event) {
    if (!keypadField.value || event.ctrlKey || event.metaKey || event.altKey) {
        return;
    }
    if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        flashKey(event.key);
        timerInputDigit(Number(event.key));
        return;
    }
    if (event.key === 'Backspace') {
        event.preventDefault();
        timerBackspaceKeypad();
        return;
    }
    if (event.key === 'Enter') {
        event.preventDefault();
        handleConfirm();
        return;
    }
    if (event.key === 'Escape') {
        event.preventDefault();
        timerCloseKeypad();
    }
}

// 时长输入的应用逻辑在 useTimer 中（start 前统一应用），保证鼠标点击与空格快捷键行为一致
function handleStart() {
    _start();
}

function handlePause() {
    _pause();
}

function handleReset() {
    _reset();
}

function handleTimeClick() {
    toggleToolbar();
}
</script>

<template>
    <div class="timer-container">
        <div class="timer-inner" :style="innerStyle">
            <div
                id="timer"
                ref="timerRef"
                role="timer"
                aria-label="倒计时显示"
                aria-live="off"
                tabindex="0"
                @click="handleTimeClick"
            >
                <span class="timer-num">{{ timeDisplay.hours }}</span>
                <span class="timer-colon">:</span>
                <span class="timer-num">{{ timeDisplay.minutes }}</span>
                <span class="timer-colon">:</span>
                <span class="timer-num">{{ timeDisplay.seconds }}</span>
            </div>

            <div ref="controlsRef" class="timer-controls">
                <!-- 初始状态：显示时长设置 + 开始 -->
                <template v-if="isReset">
                    <div class="timer-setup">
                        <div ref="inputsRef" class="timer-inputs">
                            <template v-for="(field, index) in FIELDS" :key="field.id">
                                <button
                                    type="button"
                                    class="timer-input"
                                    :class="{ 'is-editing': keypadField === field.id }"
                                    :data-field="field.id"
                                    :aria-label="field.label"
                                    @click.stop="handleFieldClick(field.id)"
                                >
                                    {{
                                        keypadField === field.id
                                            ? keypadDraft || field.placeholder
                                            : durationInput[field.id] || field.placeholder
                                    }}
                                </button>
                                <span v-if="index < FIELDS.length - 1" class="timer-input-colon"
                                    >:</span
                                >
                            </template>

                            <!-- 悬浮数字键盘：贴在当前输入框正上方，底部三角指示输入框 -->
                            <div
                                class="timer-keypad-arrow"
                                :class="{ 'is-open': keypadField }"
                                :style="{ left: triangleLeft + 'px' }"
                            ></div>
                            <div
                                ref="keypadRef"
                                class="timer-keypad"
                                :class="{ 'is-open': keypadField }"
                                :style="{ left: keypadLeft + 'px' }"
                                @click.stop
                            >
                                <div class="timer-keypad-grid">
                                    <button
                                        v-for="digit in DIGITS"
                                        :key="digit"
                                        type="button"
                                        class="timer-key"
                                        :class="{ 'is-pressed': pressedKey === digit }"
                                        @click.stop="handleDigit(digit)"
                                    >
                                        {{ digit }}
                                    </button>
                                    <button
                                        type="button"
                                        class="timer-key timer-key-wide timer-key-confirm"
                                        :class="{ 'is-pressed': pressedKey === 'confirm' }"
                                        @click.stop="handleConfirm"
                                    >
                                        确定
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                    <button class="timer-btn timer-btn-start" @click.stop="handleStart">
                        开始<span class="timer-btn-key">Space</span>
                    </button>
                </template>

                <!-- 进行中/暂停/已完成 -->
                <template v-else>
                    <button
                        v-if="!isRunning"
                        class="timer-btn timer-btn-start"
                        @click.stop="handleStart"
                    >
                        <template v-if="isFinished">重新开始</template>
                        <template v-else>继续</template>
                        <span class="timer-btn-key">Space</span>
                    </button>
                    <button
                        v-if="isRunning"
                        class="timer-btn timer-btn-pause"
                        @click.stop="handlePause"
                    >
                        暂停<span class="timer-btn-key">Space</span>
                    </button>
                    <button class="timer-btn timer-btn-reset" @click.stop="handleReset">
                        重置<span class="timer-btn-key">R</span>
                    </button>
                </template>
            </div>
        </div>
    </div>
</template>
