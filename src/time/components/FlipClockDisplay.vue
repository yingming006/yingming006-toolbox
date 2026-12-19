<script setup>
import { computed, ref } from 'vue';
import { useAppContext } from '../composables/useAppContext.js';
import { useFlipCards } from '../composables/useFlipCards.js';
import { useClockTap } from '../composables/useClockTap.js';

const { timeParts, showSeconds, is12h, toggleToolbar, toggleFullscreen } = useAppContext();

const rootRef = ref(null);

// 三张卡片结构一致（时 / 分 / 秒），靠 data-card 与时间位建立对应关系。
// 卡片上的文字全部由 useFlipCards 命令式改写，模板里不做任何值绑定。
const CARDS = ['hours', 'minutes', 'seconds'];

useFlipCards({ rootRef, timeParts, showSeconds, is12h });

// 12 小时制的上午/下午角标：与 useFlipCards 一样从同一份 timeParts 派生
const isPM = computed(() => Number(timeParts.value.hours) >= 12);

// 单击切工具栏、双击卡片进全屏（卡片之间的空隙不触发双击）
const { handleClick } = useClockTap({
    isDoubleClickTarget: target =>
        target instanceof window.Element && Boolean(target.closest('.flip-clock')),
    onSingleClick: toggleToolbar,
    onDoubleClick: toggleFullscreen,
});
</script>

<template>
    <div
        id="flip-clock"
        ref="rootRef"
        :class="{ 'show-seconds': showSeconds }"
        role="timer"
        aria-label="当前时间显示"
        aria-live="off"
        tabindex="0"
        @click="handleClick"
    >
        <!-- 卡片内每位数有四个文字层（用于翻页），对读屏软件整体隐藏，
             真实时间由上方 aria-label 提供 -->
        <div class="flip-cards" aria-hidden="true">
            <div
                v-for="key in CARDS"
                :id="`flip-${key}`"
                :key="key"
                class="flip-clock"
                :data-card="key"
            >
                <!-- 12 小时制只在时卡上标出上午/下午，避免歧义 -->
                <div
                    v-if="key === 'hours' && is12h"
                    class="ampm-indicator"
                    :class="isPM ? 'is-pm' : 'is-am'"
                >
                    {{ isPM ? 'PM' : 'AM' }}
                </div>
                <div class="half top">
                    <div class="text-wrapper">00</div>
                </div>
                <div class="half bottom">
                    <div class="text-wrapper">00</div>
                </div>
                <div class="flap-top">
                    <div class="text-wrapper">00</div>
                </div>
                <div class="flap-bottom">
                    <div class="text-wrapper">00</div>
                </div>
                <div class="divider"></div>
            </div>
        </div>
    </div>
</template>
