import { ref } from 'vue';

const DEFAULT_TOAST_DURATION_MS = 3000;
// 同时可见的提示条数：锚点上方只放得下一条，再多就会顶出视口
const MAX_VISIBLE_TOASTS = 2;

// 提示队列是模块级单例：快捷键反馈、首访引导、静态正文区的复制失败提示共用同一队列，
// 避免各处各自渲染导致叠放错位
const toasts = ref([]);
const timers = new Map();
let nextToastId = 0;

// 移除指定提示；返回是否真的移除（用于区分「提示已到时自动消失」与「仍在显示」）
export function removeToast(id) {
    const timer = timers.get(id);
    if (timer) {
        clearTimeout(timer);
        timers.delete(id);
    }
    const index = toasts.value.findIndex(item => item.id === id);
    if (index === -1) {
        return false;
    }
    toasts.value.splice(index, 1);
    return true;
}

export function showToast(message, duration = DEFAULT_TOAST_DURATION_MS) {
    const id = ++nextToastId;
    // 最新的排在数组最前：渲染时它落在锚点（top: 80px），更早的依次向上堆叠
    toasts.value.unshift({ id, message });
    // 先插入再裁剪：超出上限时移除最旧的一条（数组末位、位于最上方）。
    // 顺序反过来会让中间提示先下移、再被顶回原位，产生来回跳动。
    while (toasts.value.length > MAX_VISIBLE_TOASTS) {
        removeToast(toasts.value[toasts.value.length - 1].id);
    }
    timers.set(id, setTimeout(() => removeToast(id), duration));
    return id;
}

export function useToast() {
    return {
        toasts,
        showToast,
        removeToast,
    };
}
