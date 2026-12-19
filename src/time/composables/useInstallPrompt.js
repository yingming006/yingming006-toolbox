import { ref, onMounted, onUnmounted } from 'vue';

export function useInstallPrompt() {
    const canInstall = ref(false);
    let deferredPrompt = null;

    function handleBeforeInstallPrompt(event) {
        event.preventDefault();
        deferredPrompt = event;
        canInstall.value = true;
    }

    function handleAppInstalled() {
        deferredPrompt = null;
        canInstall.value = false;
    }

    async function installApp() {
        const prompt = deferredPrompt;
        if (!prompt) {
            return;
        }

        deferredPrompt = null;
        canInstall.value = false;

        try {
            // prompt() 返回 Promise，未 await 时被拒（如事件已过期）会成为未处理拒绝
            await prompt.prompt();
            await prompt.userChoice;
        } catch {
            /* ignore */
        }
    }

    onMounted(() => {
        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);
    });

    onUnmounted(() => {
        window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.removeEventListener('appinstalled', handleAppInstalled);
    });

    return {
        canInstall,
        installApp,
    };
}
