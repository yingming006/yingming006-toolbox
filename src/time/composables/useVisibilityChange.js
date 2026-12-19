import { useEventListener } from './useEventListener.js';

export function useVisibilityChange(handler) {
    useEventListener(document, 'visibilitychange', handler);
}
