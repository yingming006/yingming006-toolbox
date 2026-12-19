import { useEventListener } from './useEventListener.js';
import { useVisibilityChange } from './useVisibilityChange.js';

export function useWakeLock() {
    let wakeLockSentinel = null;
    let requesting = false;

    async function requestWakeLock() {
        // 已持有唤醒锁或正在请求时无需重复申请
        if (!('wakeLock' in navigator) || wakeLockSentinel || requesting) {
            return;
        }
        // 页面不可见时请求会被拒绝，回到前台后再申请
        if (document.visibilityState !== 'visible') {
            return;
        }

        requesting = true;
        try {
            const sentinel = await navigator.wakeLock.request('screen');
            sentinel.addEventListener('release', () => {
                if (wakeLockSentinel === sentinel) {
                    wakeLockSentinel = null;
                }
            });
            wakeLockSentinel = sentinel;
        } catch {
            wakeLockSentinel = null;
        } finally {
            requesting = false;
        }
    }

    async function releaseWakeLock() {
        if (wakeLockSentinel) {
            try {
                await wakeLockSentinel.release();
            } catch {
                /* ignore */
            }
            wakeLockSentinel = null;
        }
    }

    function handleVisibilityChange() {
        if (document.visibilityState === 'visible' && !wakeLockSentinel) {
            requestWakeLock();
        }
    }

    // Safari 要求唤醒锁请求必须发生在用户手势内，页面加载时的首次请求会被拒绝；
    // 因此在用户交互时补一次申请，成功持有前每次手势都重试。
    // WebKit 会记住本次手势授权，之后回到前台的重请求可直接通过。
    function handleUserGesture() {
        requestWakeLock();
    }

    function start() {
        requestWakeLock();
    }

    function stop() {
        releaseWakeLock();
    }

    useVisibilityChange(handleVisibilityChange);
    useEventListener(document, 'touchend', handleUserGesture, { passive: true });
    useEventListener(document, 'mousedown', handleUserGesture);
    useEventListener(document, 'keydown', handleUserGesture);

    return { start, stop };
}
