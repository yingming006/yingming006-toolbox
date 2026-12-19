import { nextTick, onMounted, onUnmounted, unref, watch } from 'vue';
import { useEventListener } from './useEventListener.js';

const DEFAULT_MIN_SIZE = 56;
const DEFAULT_MAX_SIZE = 820;
const DEFAULT_WIDTH_RATIO = 0.92;
const DEFAULT_HEIGHT_RATIO = 0.72;
const MEASURE_ITERATIONS = 14;

function resolveOption(value, fallback) {
    const resolved = typeof value === 'function' ? value() : unref(value);
    return Number.isFinite(resolved) ? resolved : fallback;
}

export function getViewportSize() {
    const docWidth = document.documentElement
        ? document.documentElement.clientWidth
        : window.innerWidth;
    const docHeight = document.documentElement
        ? document.documentElement.clientHeight
        : window.innerHeight;
    const viewport = window.visualViewport;

    // The layout viewport (clientWidth/clientHeight) stays stable while a
    // mobile browser reports transient visualViewport sizes during rotation;
    // taking the smaller of the two guarantees the computed size never
    // exceeds the actually visible area.
    return {
        width: viewport ? Math.min(viewport.width, docWidth) : docWidth,
        height: viewport ? Math.min(viewport.height, docHeight) : docHeight,
    };
}

function createMeasureNode(target) {
    const node = target.cloneNode(true);

    node.setAttribute('aria-hidden', 'true');
    node.removeAttribute('tabindex');
    node.style.position = 'fixed';
    node.style.left = '0';
    node.style.top = '0';
    node.style.width = 'max-content';
    node.style.maxWidth = 'none';
    node.style.height = 'auto';
    node.style.maxHeight = 'none';
    node.style.visibility = 'hidden';
    node.style.pointerEvents = 'none';
    node.style.transform = 'none';
    node.style.transition = 'none';
    node.style.contain = 'layout style';
    node.style.whiteSpace = 'nowrap';
    node.style.zIndex = '-1';

    document.body.appendChild(node);
    return node;
}

function measureAt(node, fontSize) {
    node.style.fontSize = `${fontSize}px`;
    const rect = node.getBoundingClientRect();

    return {
        width: Math.max(rect.width, node.scrollWidth),
        height: Math.max(rect.height, node.scrollHeight),
    };
}

function measureVisualText(node, fontSize) {
    const dom = measureAt(node, fontSize);
    return { ...dom, height: fontSize };
}

export function useAutoFitTimeSize({
    targetRef,
    variableName,
    dependencies = [],
    minSize = DEFAULT_MIN_SIZE,
    maxSize = DEFAULT_MAX_SIZE,
    widthRatio = DEFAULT_WIDTH_RATIO,
    heightRatio = DEFAULT_HEIGHT_RATIO,
    heightLimit,
    visualHeightLimit,
    heightReserve = 0,
    fitMetric = 'dom',
    shouldSkip,
    observeVariables = [],
}) {
    let rafId = 0;
    let cleanupWatch = null;
    let cleanupObserver = null;
    let snapToken = 0;

    function calculate() {
        const target = targetRef.value;
        if (!target || !document.body || (shouldSkip && shouldSkip())) {
            return;
        }

        const { width, height } = getViewportSize();
        const reserve = Math.max(0, resolveOption(heightReserve, 0));
        const availableWidth = Math.max(1, width * resolveOption(widthRatio, DEFAULT_WIDTH_RATIO));
        const resolvedHeightLimit = resolveOption(heightLimit, NaN);
        const resolvedVisualHeightLimit = resolveOption(visualHeightLimit, NaN);
        const availableHeight = Math.max(
            1,
            (Number.isFinite(resolvedHeightLimit)
                ? resolvedHeightLimit
                : height * resolveOption(heightRatio, DEFAULT_HEIGHT_RATIO)) - reserve
        );
        const lowerBound = Math.max(1, resolveOption(minSize, DEFAULT_MIN_SIZE));
        const upperBound = Math.max(lowerBound, resolveOption(maxSize, DEFAULT_MAX_SIZE));
        const measure = fitMetric === 'visual' ? measureVisualText : measureAt;

        let low = lowerBound;
        let high = upperBound;

        for (let i = 0; i < MEASURE_ITERATIONS; i += 1) {
            const mid = (low + high) / 2;
            // 每次迭代都用全新克隆：真机(Chrome/Android)上复用同一个隐藏克隆节点时，
            // 第一次改字号之后的 font-size 变更不会触发文本重新布局，
            // getBoundingClientRect/scrollWidth 会一直返回首次(最大字号)的陈旧宽度，
            // 导致二分搜索塌缩到 minSize。全新克隆每次都是首次测量，度量正确。
            const measureNode = createMeasureNode(target);
            const size = measure(measureNode, mid);
            measureNode.remove();
            const fitsVisualHeight =
                fitMetric !== 'visual' ||
                !Number.isFinite(resolvedVisualHeightLimit) ||
                size.height <= resolvedVisualHeightLimit;
            const fitsWidth = size.width <= availableWidth;
            const fitsHeight = size.height <= availableHeight;
            const fits = fitsWidth && fitsHeight && fitsVisualHeight;

            if (fits) {
                low = mid;
            } else {
                high = mid;
            }
        }

        const nextValue = `${low.toFixed(2)}px`;
        const currentValue = document.documentElement.style.getPropertyValue(variableName);
        if (currentValue !== nextValue) {
            document.documentElement.style.setProperty(variableName, nextValue);
        }
    }

    function enableSnap() {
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

    function schedule({ snap = false } = {}) {
        if (rafId) {
            window.cancelAnimationFrame(rafId);
        }

        rafId = requestAnimationFrame(() => {
            rafId = 0;
            nextTick(() => {
                if (snap) {
                    enableSnap();
                }
                calculate();
            });
        });
    }

    function observeVariableChanges() {
        if (!observeVariables.length || typeof MutationObserver === 'undefined') {
            return;
        }

        const styleValues = new Map(
            observeVariables.map(name => [
                name,
                document.documentElement.style.getPropertyValue(name),
            ])
        );
        const observer = new MutationObserver(() => {
            let changed = false;

            for (const name of observeVariables) {
                const current = document.documentElement.style.getPropertyValue(name);
                if (current !== styleValues.get(name)) {
                    styleValues.set(name, current);
                    changed = true;
                }
            }

            if (changed) {
                schedule();
            }
        });

        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['style'],
        });
        cleanupObserver = () => observer.disconnect();
    }

    function scheduleAfterFontsLoad() {
        if (!document.fonts) {
            return;
        }

        document.fonts.ready.then(schedule).catch(() => {});
    }

    onMounted(() => {
        schedule();
        scheduleAfterFontsLoad();
        observeVariableChanges();

        if (dependencies.length) {
            cleanupWatch = watch(dependencies, schedule, { flush: 'post' });
        }
    });

    onUnmounted(() => {
        if (rafId) {
            window.cancelAnimationFrame(rafId);
        }
        cleanupWatch?.();
        cleanupObserver?.();
    });

    useEventListener(window, 'resize', () => schedule({ snap: true }), { passive: true });
    useEventListener(
        () => window.visualViewport,
        'resize',
        () => schedule({ snap: true }),
        {
            passive: true,
        }
    );
    useEventListener(document, 'fullscreenchange', () => schedule({ snap: true }));
    useEventListener(document, 'webkitfullscreenchange', () => schedule({ snap: true }));
    useEventListener(() => document.fonts, 'loadingdone', schedule);

    return {
        refresh: schedule,
    };
}
