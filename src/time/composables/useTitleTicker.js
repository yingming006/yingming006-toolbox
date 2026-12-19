import { getLocalTimeParts } from '../utils/localTime.js';
import { clearTimer } from '../utils/timer.js';
import { useVisibilityChange } from './useVisibilityChange.js';

const TITLE_UPDATE_INTERVAL_MS = 1000;
const clearTitleInterval = clearTimer(clearInterval);

export function useTitleTicker(ctx) {
    const BASE_TITLE = document.title;

    let titleInterval = null;
    let isActive = false;

    function formatClockTitle() {
        const now = getLocalTimeParts();
        const h = now.hours;
        const m = now.minutes;
        if (ctx.showSeconds?.value) {
            return `${h}:${m}:${now.seconds}`;
        }
        return `${h}:${m}`;
    }

    function updateTitle() {
        if (!document.hidden) {
            document.title = BASE_TITLE;
            return;
        }

        // 数字与翻页两种时钟都在后台标签页标题里走字
        if (ctx.currentMode?.value !== 'digital' && ctx.currentMode?.value !== 'flip') {
            return;
        }
        document.title = formatClockTitle();
    }

    function startInterval() {
        titleInterval = clearTitleInterval(titleInterval);
        titleInterval = setInterval(updateTitle, TITLE_UPDATE_INTERVAL_MS);
    }

    function handleVisibilityChange() {
        if (!isActive) {
            return;
        }

        if (document.hidden) {
            startInterval();
        } else {
            document.title = BASE_TITLE;
            titleInterval = clearTitleInterval(titleInterval);
        }
    }

    useVisibilityChange(handleVisibilityChange);

    function start() {
        isActive = true;
        if (document.hidden) {
            startInterval();
        }
    }

    function stop() {
        isActive = false;
        titleInterval = clearTitleInterval(titleInterval);
        document.title = BASE_TITLE;
    }

    return { start, stop };
}
