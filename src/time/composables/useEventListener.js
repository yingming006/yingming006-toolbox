import { onMounted, onUnmounted } from 'vue';

export function useEventListener(target, event, handler, options) {
    function resolveTarget() {
        return typeof target === 'function' ? target() : target;
    }

    function add() {
        resolveTarget()?.addEventListener?.(event, handler, options);
    }

    function remove() {
        resolveTarget()?.removeEventListener?.(event, handler, options);
    }

    onMounted(add);
    onUnmounted(remove);

    return {
        add,
        remove,
    };
}
