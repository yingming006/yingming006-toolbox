<script setup>
import { ref } from 'vue';
import { useAppContext } from '../composables/useAppContext.js';
import { useAutoFitTimeSize } from '../composables/useAutoFitTimeSize.js';

const { dateParts, showDate, currentFontIndex } = useAppContext();
const dateRef = ref(null);

useAutoFitTimeSize({
    targetRef: dateRef,
    variableName: '--date-font-size',
    dependencies: [showDate, dateParts, currentFontIndex],
    minSize: 16,
    maxSize: 96,
    // 预留安全余量：测量值与真实渲染存在亚像素/滚动条/字体渲染差异，
    // 若字号贴着 92vw 上限算，部分屏幕上文本会超出 #date 的 max-width 而显示省略号
    widthRatio: 0.9,
    heightRatio: 0.12,
    shouldSkip: () => !showDate.value,
});
</script>

<template>
    <div
        id="date"
        ref="dateRef"
        :class="{
            hidden: !showDate,
        }"
        aria-label="日期信息"
        aria-live="polite"
    >
        <span class="date-num">{{ dateParts.year }}</span>
        <span class="date-cn">年</span>
        <span class="date-num">{{ dateParts.month }}</span>
        <span class="date-cn">月</span>
        <span class="date-num">{{ dateParts.day }}</span>
        <span class="date-cn">日&nbsp;</span>
        <span class="date-cn">{{ dateParts.lunarText }}&nbsp;</span>
        <span class="date-cn">{{ dateParts.weekDay }}</span>
    </div>
</template>
