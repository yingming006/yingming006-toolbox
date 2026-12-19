<script setup>
import { ref } from 'vue';
import { useAppContext } from '../composables/useAppContext.js';
import { useAutoFitTimeSize, getViewportSize } from '../composables/useAutoFitTimeSize.js';
import { useClockTap } from '../composables/useClockTap.js';

const { timeParts, showSeconds, showDate, currentFontIndex, toggleToolbar, toggleFullscreen } =
    useAppContext();
const timeRef = ref(null);

// 单击切工具栏、双击数字进全屏（冒号/间距不触发双击）
const { handleClick: handleTimeClick } = useClockTap({
    isDoubleClickTarget: target =>
        target instanceof window.Element && target.classList.contains('time-num'),
    onSingleClick: toggleToolbar,
    onDoubleClick: toggleFullscreen,
});

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function getViewportHeight() {
    return getViewportSize().height;
}

function getDateLineHeightRatio() {
    const dateEl = document.getElementById('date');
    if (dateEl && !dateEl.classList.contains('hidden')) {
        const style = window.getComputedStyle(dateEl);
        const lineHeight = parseFloat(style.lineHeight);
        const fontSize = parseFloat(style.fontSize);
        if (Number.isFinite(lineHeight) && Number.isFinite(fontSize) && fontSize > 0) {
            return lineHeight / fontSize;
        }
    }

    return 1.5;
}

function getDateHeightLimit() {
    const viewportHeight = getViewportHeight();
    // 顶部内边距：对应 #main-content 的 padding-top（为 iOS 状态栏/刘海预留），
    // 同样占用垂直空间，必须从有效高度中扣除，
    // 否则矮屏（如手机横屏全屏）下时钟+日期整组会超出屏幕底部。
    // 隐藏日期时 #main-content 的 padding-top 会被移除（no-date-pad），故此处不再扣除。
    const TOP_PADDING_PX = 44;
    const topPadding = showDate.value ? TOP_PADDING_PX : 0;
    // 底部安全预留：避免时间/日期底部被 fixed 定位的 toolbar 视觉遮挡，
    // 同时也为竖屏安全区（iOS home indicator）和横屏场景留出缓冲。
    const bottomReserve = clamp(viewportHeight * 0.06, 64, 80);
    const effectiveHeight = viewportHeight - topPadding - bottomReserve;

    if (!showDate.value) {
        return effectiveHeight * 0.82;
    }

    // 读取 --date-font-size 的目标值（而非过渡中的实时高度），
    // 避免在日期字体大小尚未收敛时把时钟算得过小。
    const dateFontSize = parseFloat(
        window.getComputedStyle(document.documentElement).getPropertyValue('--date-font-size')
    );
    const dateHeight = Number.isFinite(dateFontSize)
        ? dateFontSize * getDateLineHeightRatio()
        : viewportHeight * 0.12;
    const dateGap = showSeconds.value
        ? clamp(viewportHeight * 0.05, 32, 50)
        : clamp(viewportHeight * 0.025, 12, 24);

    // 时钟与日期作为一组由 #main-content 的 flex 列垂直居中，
    // 整组（时钟 + 间隔 + 日期）须能放入扣除底部预留后的有效高度，
    // 确保日期底部不会被底部固定工具栏视觉遮挡，上下留白对称。
    const groupFitLimit = effectiveHeight - dateGap - dateHeight;

    return Math.max(56, Math.min(effectiveHeight * 0.82, groupFitLimit));
}

useAutoFitTimeSize({
    targetRef: timeRef,
    variableName: '--clock-font-size',
    dependencies: [showSeconds, showDate, currentFontIndex],
    minSize: 56,
    maxSize: 820,
    widthRatio: 0.92,
    heightLimit: getDateHeightLimit,
    fitMetric: 'visual',
    observeVariables: ['--date-font-size'],
});
</script>

<template>
    <div
        id="time"
        ref="timeRef"
        :class="{
            'hide-seconds': !showSeconds,
        }"
        role="timer"
        aria-label="当前时间显示"
        aria-live="off"
        tabindex="0"
        @click="handleTimeClick"
    >
        <span class="time-num">{{ timeParts.hours }}</span>
        <span class="colon">:</span>
        <span class="time-num">{{ timeParts.minutes }}</span>
        <span class="colon seconds-colon">:</span>
        <span class="time-num seconds-part">{{ timeParts.seconds }}</span>
    </div>
</template>
