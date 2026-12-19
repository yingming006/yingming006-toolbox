import { watch } from 'vue';

function preventTouchMove(event) {
    event.preventDefault();
}

export function useLock({ isFullscreen }) {
    function applyLock(locked) {
        if (locked) {
            window.scrollTo({ top: 0, behavior: 'auto' });
            document.body.classList.add('locked');
            document.addEventListener('touchmove', preventTouchMove, { passive: false });
        } else {
            document.body.classList.remove('locked');
            document.removeEventListener('touchmove', preventTouchMove);
        }
    }

    // 锁定完全跟随全屏：进入全屏自动锁定（防止内容区滚动），退出全屏自动解除
    watch(isFullscreen, isFull => applyLock(isFull));
}
