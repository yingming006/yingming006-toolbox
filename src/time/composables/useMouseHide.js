import { ref, onUnmounted } from 'vue';

const CURSOR_HIDE_DELAY_MS = 3000;

export function useMouseHide() {
    const hideCursor = ref(false);
    let cursorTimer = null;
    let freezeCount = 0;

    function clearCursorTimer() {
        if (cursorTimer) {
            clearTimeout(cursorTimer);
            cursorTimer = null;
        }
    }

    function showCursor() {
        hideCursor.value = false;
    }

    function startCursorTimer() {
        if (freezeCount > 0) {
            return;
        }
        cursorTimer = setTimeout(() => {
            hideCursor.value = true;
        }, CURSOR_HIDE_DELAY_MS);
    }

    function restartTimer() {
        clearCursorTimer();
        showCursor();
        startCursorTimer();
    }

    function onTimeAreaActivity() {
        if (freezeCount > 0) {
            return;
        }
        restartTimer();
    }

    function onToolbarEnter() {
        clearCursorTimer();
        showCursor();
    }

    function onToolbarLeave() {
        if (freezeCount > 0) {
            return;
        }
        restartTimer();
    }

    function freeze() {
        freezeCount++;
        clearCursorTimer();
        showCursor();
    }

    function unfreeze() {
        if (freezeCount > 0) {
            freezeCount--;
        }
        if (freezeCount === 0) {
            restartTimer();
        }
    }

    function start() {
        restartTimer();
    }

    onUnmounted(() => {
        clearCursorTimer();
    });

    return {
        hideCursor,
        onTimeAreaActivity,
        onToolbarEnter,
        onToolbarLeave,
        freeze,
        unfreeze,
        start,
    };
}
