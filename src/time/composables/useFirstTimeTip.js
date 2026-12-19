import { storageKey } from '../utils/storage.js';
import { showToast, removeToast } from './useToast.js';

// 首次进入的引导提示：与其他提示共用同一队列，超时后自动消失
const FIRST_TIME_TIP_MESSAGE = '单击时间区域，可显示工具栏';
const FIRST_TIME_TIP_DURATION_MS = 6000;

export function useFirstTimeTip() {
    // 当前引导提示的 toast id：用户主动交互（点击时间区域）时提前移除
    let tipToastId = null;

    function init() {
        const hasSeen = localStorage.getItem(storageKey('hasSeenFirstTip'));
        if (hasSeen) {
            return;
        }
        tipToastId = showToast(FIRST_TIME_TIP_MESSAGE, FIRST_TIME_TIP_DURATION_MS);
    }

    function dismiss() {
        if (tipToastId === null) {
            return;
        }
        // 提示已到时自动消失时不再写入「已看过」标记，保持原行为：
        // 引导提示会一直出现，直到用户真正点击时间区域为止
        if (removeToast(tipToastId)) {
            try {
                localStorage.setItem(storageKey('hasSeenFirstTip'), 'true');
            } catch {
                /* ignore */
            }
        }
        tipToastId = null;
    }

    return {
        init,
        dismiss,
    };
}
