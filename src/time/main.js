import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
import { migrateLegacyStorage } from './utils/storage.js';

migrateLegacyStorage();

const app = createApp(App);

// Vue 生产构建只把组件内异常打印到 console、不重新抛出，全局 error 事件收不到
app.config.errorHandler = (err, instance, info) => {
    console.error(err, info);
};

app.mount('#app');

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        let updateNotified = false;
        let reloading = false;
        let reloadPending = false; // 全屏期间新 SW 已接管控制器：等退出全屏后再刷新

        function notifyUpdateAvailable() {
            if (updateNotified) {
                return;
            }

            updateNotified = true;
            window.dispatchEvent(new window.CustomEvent('time-pwa-update'));
        }

        function triggerSkipWaiting(worker) {
            if (worker && worker.state !== 'redundant') {
                try {
                    worker.postMessage({ type: 'SKIP_WAITING' });
                } catch (e) {
                    // postMessage 失败时不阻塞，至少调用一次 skipWaiting 的尝试已做
                    console.warn('Failed to post SKIP_WAITING to service worker:', e);
                }
            }
        }

        function isFullscreen() {
            return !!(document.fullscreenElement || document.webkitFullscreenElement);
        }

        navigator.serviceWorker
            .register('/time/sw.js', {
                scope: '/time/',
            })
            .then(registration => {
                // 新版本就绪：全屏时不打扰（不提醒、不跳过等待、不刷新），
                // 退出全屏后再由 handleFullscreenChange 走正常更新流程
                function handleNewVersion(worker) {
                    if (isFullscreen()) {
                        return;
                    }
                    notifyUpdateAvailable();
                    triggerSkipWaiting(worker);
                }

                // 退出全屏：补齐全屏期间积压的更新（挂起的刷新，或激活 waiting 的新 SW）
                function handleFullscreenChange() {
                    if (isFullscreen() || reloading) {
                        return;
                    }
                    if (reloadPending) {
                        reloadPending = false;
                        reloading = true;
                        window.location.reload();
                        return;
                    }
                    const waiting = registration.waiting;
                    if (waiting && navigator.serviceWorker.controller) {
                        notifyUpdateAvailable();
                        triggerSkipWaiting(waiting);
                    }
                }
                document.addEventListener('fullscreenchange', handleFullscreenChange);
                document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

                // 页面加载时若已有 waiting 的新 SW（如上一会话全屏期间留待更新的），
                // 此时不在全屏中：立即激活进入正常更新流程
                if (registration.waiting && navigator.serviceWorker.controller) {
                    handleNewVersion(registration.waiting);
                }

                registration.addEventListener('updatefound', () => {
                    const worker = registration.installing;
                    if (!worker) {
                        return;
                    }

                    worker.addEventListener('statechange', () => {
                        // 新 SW 安装完成且旧 SW 仍在控制：非全屏立即跳过等待激活，
                        // 全屏则什么都不做，等退出全屏后再更新
                        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                            handleNewVersion(worker);
                        }
                    });
                });

                // 定期检查更新（每小时），避免用户长时间不刷新页面错过更新
                setInterval(
                    () => {
                        registration.update().catch(() => {});
                    },
                    60 * 60 * 1000
                );
            })
            .catch(error => {
                console.warn('Service Worker registration failed:', error);
            });

        // 新 SW 接管控制后自动刷新页面，加载新版本资源
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (reloading) {
                return;
            }
            if (isFullscreen()) {
                // 全屏中禁止中途刷新：挂起，退出全屏后由 handleFullscreenChange 处理
                reloadPending = true;
                return;
            }
            reloading = true;
            window.location.reload();
        });
    });
}