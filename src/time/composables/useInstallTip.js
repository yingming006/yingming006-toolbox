import { watch } from 'vue';
import { storageKey } from '../utils/storage.js';
import { showToast } from './useToast.js';

// 安装提示：浏览器支持安装且用户尚未安装过时，在首次可安装时提示一次，
// 与其他提示共用同一队列，超时后自动消失。
const INSTALL_TIP_MESSAGE = '点工具栏「安装应用」装到桌面，离线可用';
const INSTALL_TIP_DURATION_MS = 6000;
// 首访先让「单击时间区域」引导展示完，老访客可更早看到安装提示
const INSTALL_TIP_DELAY_FIRST_VISIT_MS = 6500;
const INSTALL_TIP_DELAY_RETURNING_MS = 1200;

export function useInstallTip(canInstall) {
    watch(canInstall, installable => {
        if (!installable) {
            return;
        }

        let delay = INSTALL_TIP_DELAY_RETURNING_MS;
        try {
            if (localStorage.getItem(storageKey('hasSeenInstallTip'))) {
                return;
            }
            localStorage.setItem(storageKey('hasSeenInstallTip'), 'true');
            if (!localStorage.getItem(storageKey('hasSeenFirstTip'))) {
                delay = INSTALL_TIP_DELAY_FIRST_VISIT_MS;
            }
        } catch {
            /* ignore */
        }

        window.setTimeout(() => {
            showToast(INSTALL_TIP_MESSAGE, INSTALL_TIP_DURATION_MS);
        }, delay);
    });
}
