import { inject } from 'vue';

export const APP_CONTEXT = Symbol('appContext');

export function useAppContext() {
    const ctx = inject(APP_CONTEXT);
    if (!ctx) {
        throw new Error('App context not provided');
    }
    return ctx;
}
