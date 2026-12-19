import { ref } from 'vue';
import { useEventListener } from './useEventListener.js';

const MOBILE_PORTRAIT_QUERY =
    '(pointer: coarse) and (max-width: 640px) and (orientation: portrait)';

export function useFullscreen() {
    const isFullscreen = ref(false);

    function getFullscreenElement() {
        return document.fullscreenElement || document.webkitFullscreenElement;
    }

    function isMobilePortrait() {
        return window.matchMedia(MOBILE_PORTRAIT_QUERY).matches;
    }

    function tryLockLandscape() {
        if (!isFullscreen.value || !isMobilePortrait()) {
            return;
        }
        const orientation = window.screen && window.screen.orientation;
        if (!orientation || typeof orientation.lock !== 'function') {
            return;
        }
        orientation.lock('landscape').catch(() => {});
    }

    function releaseLandscapeLock() {
        const orientation = window.screen && window.screen.orientation;
        if (!orientation || typeof orientation.unlock !== 'function') {
            return;
        }
        try {
            orientation.unlock();
        } catch {
            // 全屏退出时浏览器已自动解锁
        }
    }

    // -- 全屏过渡期守卫 ---------------------------------------------------
    // requestFullscreen / exitFullscreen 的效果要等异步的 fullscreenchange 落定，
    // 过渡期间 fullscreenElement 仍是旧值：此时再双击（如进入动画中想退出），
    // 按旧值判断方向只会发起一次同向空调用，切换意图被吞掉。
    // 因此记录在途方向与反向意图，待本次切换落定后补一次反向切换；
    // 若请求被拒（权限/手势限制）不会派发 fullscreenchange，由兜底超时复位，
    // 避免守卫卡死导致后续双击全部失效。
    const FULLSCREEN_SETTLE_TIMEOUT_MS = 1000;
    let launchInFlight = false; // 已发起切换、等待 fullscreenchange 落定
    let launchedEnter = false; // 在途切换方向（true=进入全屏）
    let pendingReverse = false; // 过渡期间又收到切换请求：落定后反向补执行
    let settleTimer = null;

    function clearSettleTimer() {
        if (settleTimer) {
            clearTimeout(settleTimer);
            settleTimer = null;
        }
    }

    function launchFullscreen(enter) {
        if (enter) {
            const el = document.documentElement;
            const requestFullscreen =
                el.requestFullscreen?.bind(el) || el.webkitRequestFullscreen?.bind(el);
            if (!requestFullscreen) {
                return;
            }

            const result = requestFullscreen();
            result?.catch?.(() => {
                // 请求被拒不会有 fullscreenchange：立即复位守卫并丢弃积压意图
                launchInFlight = false;
                pendingReverse = false;
                clearSettleTimer();
            });
        } else if (document.exitFullscreen) {
            // 页面失活（如切后台、进入往返缓存）时会被浏览器拒绝，忽略即可
            document.exitFullscreen().catch(() => {});
        } else {
            document.webkitExitFullscreen?.();
        }
        launchInFlight = true;
        launchedEnter = enter;
        clearSettleTimer();
        settleTimer = setTimeout(() => {
            // 兜底：老式前缀接口无 promise 也无 change 事件时复位
            launchInFlight = false;
            pendingReverse = false;
            settleTimer = null;
        }, FULLSCREEN_SETTLE_TIMEOUT_MS);
    }

    function handleFullscreenChange() {
        launchInFlight = false;
        clearSettleTimer();
        isFullscreen.value = !!getFullscreenElement();
        document.body.classList.toggle('fullscreen', isFullscreen.value);
        if (isFullscreen.value) {
            tryLockLandscape();
        } else {
            releaseLandscapeLock();
        }
        // 过渡期间积压的反向意图：本次切换已落定，现在补执行。
        // 方向沿用发起时的反向，而非重读 fullscreenElement——
        // 若本次切换中途被取消（如过渡中按 ESC），实际状态会与在途方向相反。
        if (pendingReverse) {
            pendingReverse = false;
            launchFullscreen(!launchedEnter);
        }
    }

    useEventListener(document, 'fullscreenchange', handleFullscreenChange);
    useEventListener(document, 'webkitfullscreenchange', handleFullscreenChange);

    useEventListener(window, 'orientationchange', () => {
        if (isFullscreen.value) {
            tryLockLandscape();
        }
    });

    function toggleFullscreen() {
        if (launchInFlight) {
            // 过渡中方向无法从滞后的 fullscreenElement 判断：先记反向意图，
            // 连续切换则来回翻转，最终只保留最后一次的方向。
            pendingReverse = !pendingReverse;
            return;
        }
        launchFullscreen(!getFullscreenElement());
    }

    return {
        isFullscreen,
        toggleFullscreen,
    };
}
