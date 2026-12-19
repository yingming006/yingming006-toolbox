import { onBeforeUnmount } from 'vue';

// 单击切换工具栏、双击切换全屏作用于同一时间区域会互相竞争：
// 单击动作延迟 DOUBLE_CLICK_DELAY_MS 缓冲，缓冲期内再次点击视为双击，
// 取消单击动作并切换全屏。双击仅在「双击目标」（数字/翻页卡片）上生效，
// 冒号、卡片间距、日期区域不触发。
const DOUBLE_CLICK_DELAY_MS = 300;

export function useClockTap({ isDoubleClickTarget, onSingleClick, onDoubleClick }) {
    let singleClickTimer = null;

    function clearSingleClickTimer() {
        if (singleClickTimer) {
            clearTimeout(singleClickTimer);
            singleClickTimer = null;
        }
    }

    function handleClick(event) {
        if (singleClickTimer) {
            // 缓冲期内再次点击：落在双击目标上才视为双击
            clearSingleClickTimer();
            if (isDoubleClickTarget(event.target)) {
                onDoubleClick();
                return;
            }
            // 第二击不在双击目标上（冒号/间距）：不算双击，
            // 按新单击重新计时，避免点击被吞掉后毫无反应。
        }

        singleClickTimer = setTimeout(() => {
            singleClickTimer = null;
            onSingleClick();
        }, DOUBLE_CLICK_DELAY_MS);
    }

    onBeforeUnmount(clearSingleClickTimer);

    return { handleClick };
}
