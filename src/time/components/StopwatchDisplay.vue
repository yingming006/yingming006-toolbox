<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { useAppContext } from '../composables/useAppContext.js';
import { useAutoFitTimeSize } from '../composables/useAutoFitTimeSize.js';

const {
    stopwatchTimeDisplay: timeDisplay,
    stopwatchIsRunning: isRunning,
    stopwatchIsReset: isReset,
    stopwatchIsMaxed: isMaxed,
    stopwatchStart: _start,
    stopwatchPause: _pause,
    stopwatchReset: _reset,
    toggleToolbar,
    showCentiseconds,
    showStopwatchSeconds,
    currentFontIndex,
} = useAppContext();

const stopwatchRef = ref(null);
const controlsRef = ref(null);
const controlsHeight = ref(0);

let resizeObserver = null;

function updateOffset() {
    if (controlsRef.value) {
        const controlsEl = controlsRef.value;
        const controlsTotalHeight =
            controlsEl.offsetHeight + parseFloat(window.getComputedStyle(controlsEl).marginTop);
        controlsHeight.value = controlsTotalHeight / 2;
    }
}

onMounted(() => {
    updateOffset();
    resizeObserver = new window.ResizeObserver(() => {
        updateOffset();
    });
    if (controlsRef.value) {
        resizeObserver.observe(controlsRef.value);
    }
});

onUnmounted(() => {
    if (resizeObserver) {
        resizeObserver.disconnect();
    }
});

const innerStyle = computed(() => ({
    transform: `translateY(${controlsHeight.value}px)`,
}));

useAutoFitTimeSize({
    targetRef: stopwatchRef,
    variableName: '--stopwatch-font-size',
    dependencies: [showCentiseconds, showStopwatchSeconds, currentFontIndex, controlsHeight],
    minSize: 56,
    maxSize: 760,
    widthRatio: 0.92,
    heightRatio: 0.82,
    heightReserve: () => {
        // 扣除控制按钮总高度（上下各留一半保持居中）
        // 再加底部安全预留，避免被底部固定 toolbar 遮挡
        const vh = window.innerHeight || document.documentElement.clientHeight;
        const bottomReserve = Math.min(Math.max(vh * 0.06, 64), 80);
        return controlsHeight.value * 2 + bottomReserve;
    },
    fitMetric: 'visual',
});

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
    <div class="stopwatch-container">
        <div class="stopwatch-inner" :style="innerStyle">
            <div
                id="stopwatch"
                ref="stopwatchRef"
                :class="{
                    'hide-centis': !showCentiseconds,
                    'hide-seconds': !showStopwatchSeconds,
                }"
                role="timer"
                aria-label="秒表计时"
                aria-live="off"
                tabindex="0"
                @click="handleTimeClick"
            >
                <span class="stopwatch-num">{{ timeDisplay.hours }}</span>
                <span class="stopwatch-colon">:</span>
                <span class="stopwatch-num">{{ timeDisplay.minutes }}</span>
                <span class="stopwatch-colon stopwatch-seconds-colon">:</span>
                <span class="stopwatch-num stopwatch-seconds">{{ timeDisplay.seconds }}</span>
                <span class="stopwatch-num stopwatch-centis">{{ timeDisplay.centiseconds }}</span>
            </div>

            <div ref="controlsRef" class="stopwatch-controls">
                <button
                    v-if="isReset"
                    class="stopwatch-btn stopwatch-btn-start"
                    @click.stop="handleStart"
                >
                    开始<span class="stopwatch-btn-key">Space</span>
                </button>
                <template v-else>
                    <button
                        v-if="!isRunning"
                        class="stopwatch-btn stopwatch-btn-start"
                        :disabled="isMaxed"
                        @click.stop="handleStart"
                    >
                        <template v-if="isMaxed">已达上限</template>
                        <template v-else>继续<span class="stopwatch-btn-key">Space</span></template>
                    </button>
                    <button
                        v-if="isRunning"
                        class="stopwatch-btn stopwatch-btn-pause"
                        @click.stop="handlePause"
                    >
                        暂停<span class="stopwatch-btn-key">Space</span>
                    </button>
                    <button class="stopwatch-btn stopwatch-btn-reset" @click.stop="handleReset">
                        重置<span class="stopwatch-btn-key">R</span>
                    </button>
                </template>
            </div>
        </div>
    </div>
</template>
