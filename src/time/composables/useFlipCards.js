import { nextTick, onMounted, onUnmounted, watch } from 'vue';
import { getViewportSize } from './useAutoFitTimeSize.js';
import { useEventListener } from './useEventListener.js';

// ===== 尺寸常量 =====
const GAP_RATIO = 0.08; // 卡片间距占卡片边长的比例（与 flip-clock 一致）
const WIDTH_USAGE = 0.92; // 横排时整体横向占用率（与数字模式的 widthRatio 一致）
const VERTICAL_WIDTH_USAGE = 0.96; // 竖排时卡片横向占用率（与 flip-clock 一致）
const MIN_CARD_SIZE = 48;
const MAX_CARD_SIZE = 820;

// 与 flip.css 中两段 0.3s 动画的总时长一致：动画结束后把四个文字层落回同一个值
const FLIP_DURATION_MS = 600;

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

// 竖屏判断：宽高不等时以宽高为准（全屏 / PWA 独立窗口下 matchMedia 的
// orientation 有时不触发更新），宽高相等（方形折叠屏）时退回媒体查询。
function detectPortrait(width, height) {
    if (width !== height) {
        return width < height;
    }
    return window.matchMedia('(orientation: portrait)').matches;
}

// 卡片为正方形，边长即 --flip-rectsize。
// 横排：横向受「可用宽度 / 卡片数与间距」限制，纵向受可用高度限制。
// 竖排：卡片纵向堆叠，横向可占满屏宽，纵向按卡片数等分可用高度。
// 卡片高度与字号无关，因此不能复用数字模式的文本二分算法。
function calcCardSize({ viewportWidth, viewportHeight, cardCount, reservedHeight, isVertical }) {
    const factor = cardCount + (cardCount - 1) * GAP_RATIO;
    const availableHeight = Math.max(1, viewportHeight - reservedHeight);

    if (isVertical) {
        return clamp(
            Math.min(viewportWidth * VERTICAL_WIDTH_USAGE, availableHeight / factor),
            MIN_CARD_SIZE,
            MAX_CARD_SIZE
        );
    }

    return clamp(
        Math.min((viewportWidth * WIDTH_USAGE) / factor, availableHeight),
        MIN_CARD_SIZE,
        MAX_CARD_SIZE
    );
}

// ===== 翻页控制（移植自 flip-clock，DOM 操作与 Vue 渲染分工明确）=====
// 卡片上四个 .text-wrapper 的文字全部由这里命令式改写：
// 若交给 Vue 绑定渲染，每次翻页都会触发 re-render，
// 与这里强制的回流/classList 操作互相打架。
function createCardView(card) {
    return {
        card,
        textTop: card.querySelector('.half.top .text-wrapper'),
        textBottom: card.querySelector('.half.bottom .text-wrapper'),
        flapTop: card.querySelector('.flap-top'),
        textFlapTop: card.querySelector('.flap-top .text-wrapper'),
        flapBottom: card.querySelector('.flap-bottom'),
        textFlapBottom: card.querySelector('.flap-bottom .text-wrapper'),
        animationTimer: null,
    };
}

function setCardValue(view, value) {
    view.textTop.textContent = value;
    view.textBottom.textContent = value;
    view.textFlapTop.textContent = value;
    view.textFlapBottom.textContent = value;
}

function finishCardAnimation(view, value) {
    if (view.animationTimer) {
        clearTimeout(view.animationTimer);
        view.animationTimer = null;
    }
    setCardValue(view, value);
    view.flapTop.classList.remove('flipping');
    view.flapBottom.classList.remove('flipping');
}

function initCard(view, value) {
    finishCardAnimation(view, value);
}

function flipCard(view, newValue) {
    const oldValue = view.textTop.textContent;
    // 先收尾上一次未完成的动画，避免快速连翻时文字层错位
    finishCardAnimation(view, oldValue);

    if (reducedMotionQuery.matches) {
        setCardValue(view, newValue);
        return;
    }

    // 上半张：新值翻下，下半张：旧值翻下 —— 与 flip.css 的关键帧配合
    view.textTop.textContent = newValue;
    view.textBottom.textContent = oldValue;
    view.textFlapTop.textContent = oldValue;
    view.textFlapBottom.textContent = newValue;

    void view.flapTop.offsetWidth; // 强制回流，保证动画可重入
    view.flapTop.classList.add('flipping');
    view.flapBottom.classList.add('flipping');

    view.animationTimer = setTimeout(() => {
        finishCardAnimation(view, newValue);
    }, FLIP_DURATION_MS);
}

// 12 小时制：0 点显示 12、13 点显示 1；不补零（与 flip-clock 一致）
function to12Hour(hours) {
    const value = Number(hours) % 12;
    return String(value === 0 ? 12 : value);
}

function formatAriaTime(parts, showSeconds, is12h) {
    const hours = is12h ? to12Hour(parts.hours) : parts.hours;
    const period = is12h ? `${Number(parts.hours) >= 12 ? '下午' : '上午'} ` : '';
    const seconds = showSeconds ? `:${parts.seconds}` : '';

    return `当前时间 ${period}${hours}:${parts.minutes}${seconds}`;
}

export function useFlipCards({ rootRef, timeParts, showSeconds, is12h }) {
    const views = new Map();
    // null 表示该位尚未落值（首次显示或刚由隐藏切回显示）——直接落值不翻页
    const past = { hours: null, minutes: null, seconds: null };

    let rafId = 0;
    let snapToken = 0;
    let cleanupWatch = null;

    // ---------- 尺寸 ----------
    function computeSize() {
        const { width, height } = getViewportSize();
        const cardCount = showSeconds.value ? 3 : 2;
        const isVertical = detectPortrait(width, height);

        // 竖排时卡片改为纵向堆叠；把判定结果写到根节点上供 CSS 使用，
        // 让排列方向与尺寸计算同源，不会因两套 orientation 判定而脱节。
        if (rootRef.value) {
            rootRef.value.dataset.orientation = isVertical ? 'portrait' : 'landscape';
        }

        // 翻页模式不显示日期，#main-content 的 padding-top 也由 no-date-pad 移除，
        // 因此垂直方向只需扣除底部预留（避免被底部固定工具栏视觉遮挡）。
        const size = calcCardSize({
            viewportWidth: width,
            viewportHeight: height,
            cardCount,
            reservedHeight: clamp(height * 0.06, 64, 80),
            isVertical,
        });
        const nextValue = `${size.toFixed(2)}px`;
        const currentValue = document.documentElement.style.getPropertyValue('--flip-rectsize');

        if (currentValue !== nextValue) {
            document.documentElement.style.setProperty('--flip-rectsize', nextValue);
        }
    }

    function scheduleSize({ snap = false } = {}) {
        if (rafId) {
            window.cancelAnimationFrame(rafId);
        }

        if (snap) {
            // 缩放/旋转瞬间禁用过渡，避免卡片尺寸"追"着视口动画
            const root = document.documentElement;
            const token = ++snapToken;
            root.classList.add('autofit-snap');
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    if (token === snapToken) {
                        root.classList.remove('autofit-snap');
                    }
                });
            });
        }

        rafId = requestAnimationFrame(() => {
            rafId = 0;
            nextTick(computeSize);
        });
    }

    // ---------- 翻页 ----------
    function applyParts(parts) {
        if (!views.size) {
            return;
        }

        const next = {
            hours: is12h.value ? to12Hour(parts.hours) : parts.hours,
            minutes: parts.minutes,
            // 秒隐藏时不驱动秒卡（卡片仍在 DOM 中，仅被 CSS 折叠）
            seconds: showSeconds.value ? parts.seconds : null,
        };

        for (const [key, value] of Object.entries(next)) {
            if (value === null || value === past[key]) {
                continue;
            }

            const view = views.get(key);
            if (!view) {
                continue;
            }

            if (past[key] === null) {
                initCard(view, value);
            } else {
                flipCard(view, value);
            }
            past[key] = value;
        }

        rootRef.value?.setAttribute(
            'aria-label',
            formatAriaTime(parts, showSeconds.value, is12h.value)
        );
    }

    onMounted(() => {
        const root = rootRef.value;
        if (!root) {
            return;
        }

        for (const card of root.querySelectorAll('.flip-clock')) {
            views.set(card.dataset.card, createCardView(card));
        }

        applyParts(timeParts.value);
        computeSize();

        cleanupWatch = watch([timeParts, showSeconds, is12h], ([, seconds, use12h], prev) => {
            if (seconds !== prev[1]) {
                // 秒由隐藏切回显示：重新落值，不补一次翻页；隐藏时同样重置
                past.seconds = null;
                scheduleSize();
            }

            if (use12h !== prev[2]) {
                // 12 / 24 制切换：小时卡直接落值，不补一次翻页
                past.hours = null;
            }

            applyParts(timeParts.value);
        });
    });

    onUnmounted(() => {
        if (rafId) {
            window.cancelAnimationFrame(rafId);
        }
        for (const view of views.values()) {
            if (view.animationTimer) {
                clearTimeout(view.animationTimer);
            }
        }
        views.clear();
        cleanupWatch?.();
    });

    useEventListener(window, 'resize', () => scheduleSize({ snap: true }), { passive: true });
    useEventListener(
        () => window.visualViewport,
        'resize',
        () => scheduleSize({ snap: true }),
        { passive: true }
    );
    useEventListener(document, 'fullscreenchange', () => scheduleSize({ snap: true }));
    useEventListener(document, 'webkitfullscreenchange', () => scheduleSize({ snap: true }));
    useEventListener(() => document.fonts, 'loadingdone', () => scheduleSize());

    // 系统切换到「减少动态效果」时，立即收尾进行中的翻页
    useEventListener(reducedMotionQuery, 'change', event => {
        if (!event.matches) {
            return;
        }
        for (const view of views.values()) {
            finishCardAnimation(view, view.textTop.textContent);
        }
    });
}
