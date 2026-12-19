// ============================================================
// PWA Service Worker 模板（每个 PWA 应用独立一份）
// 由 vite.config.js 构建时按应用注入参数、输出到 /<app>/sw.js：
//   __APP_PATH__        应用路径（如 /time/），仅拦截本应用作用域内的请求
//   __CACHE_PREFIX__    缓存前缀（如 time-pwa-），激活时只清理本应用的旧缓存
//   __CACHE_VERSION__   本应用资源内容 hash（前 12 位），改动本应用资源即换新缓存
//   __PRECACHE_ASSETS__ 安装时预缓存的应用壳 URL（本应用 HTML + 本应用产物）
// 各应用 SW 相互独立：独立注册、独立作用域、独立缓存命名空间，互不影响。
//
// 离线策略要点（2026-09-11 加强）：
//   1. 安装逐条预缓存，单个 URL 拉取失败不再阻断整份 SW 安装/激活。
//   2. 带 hash 的 /assets 产物内容不可变：缓存命中即返回，绝不等待网络。
//   3. 页面/字体等走"网络优先 + 超时兜底"：离线或网络假死时快速回退缓存。
//   4. 本作用域内导航无缓存时兜底返回应用壳 HTML。
// ============================================================
const APP_PATH = '__APP_PATH__'
const CACHE_PREFIX = '__CACHE_PREFIX__'
const CACHE_NAME = `${CACHE_PREFIX}__CACHE_VERSION__`
const PRECACHE_ASSETS = __PRECACHE_ASSETS__

// 网络等待上限：超过即视为不可达，立即回退缓存（离线且网络假死时不再死等）
const NETWORK_TIMEOUT_MS = 3000

// 带超时的网络请求：超时用 AbortController 中止，不残留后台请求
function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      controller.abort()
      reject(new Error('network timeout'))
    }, timeoutMs)
    fetch(request, { signal: controller.signal }).then(
      res => {
        clearTimeout(timer)
        resolve(res)
      },
      err => {
        clearTimeout(timer)
        reject(err)
      }
    )
  })
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      // 逐条预缓存：个别资源（如 CDN 抖动 / 一次性 5xx）失败不阻断安装，
      // 否则 addAll 一旦抛错 SW 永不激活、离线功能整体失效。
      Promise.all(PRECACHE_ASSETS.map(url => cache.add(url).catch(() => {})))
    )
  )
  self.skipWaiting()
})

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .concat(keys.filter(k => k.startsWith('tool-pwa-'))) // 清理迁移期统一 SW 的遗留缓存
            .filter((k, i, arr) => arr.indexOf(k) === i)
            .map(k => caches.delete(k))
        )
      )
  )
  self.clients.claim()
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return

  // 仅处理本应用路径与构建产物
  const isOwnPage = url.pathname === APP_PATH.slice(0, -1) || url.pathname.startsWith(APP_PATH)
  const isBundle = url.pathname.startsWith('/assets/')
  if (!isOwnPage && !isBundle) return

  event.respondWith(
    (async () => {
      // 统一在 async 流程里处理：缓存命中 → 网络优先(+超时) → 缓存回退
      const cache = await caches.open(CACHE_NAME)

      // 带 hash 的构建产物内容不可变：缓存命中直接返回，零网络等待（离线秒开）
      if (isBundle) {
        const bundled = await cache.match(event.request)
        if (bundled) return bundled
      }

      // 网络优先 + 超时兜底：在线保持新鲜，离线/假死快速回退缓存
      try {
        const res = await fetchWithTimeout(event.request, NETWORK_TIMEOUT_MS)
        if (res && res.status === 200) {
          try {
            await cache.put(event.request, res.clone())
          } catch (e) {
            /* 写缓存失败（如配额）不影响响应 */
          }
        }
        return res
      } catch (e) {
        const cached = await cache.match(event.request)
        if (cached) return cached
        // 导航请求无缓存时兜底返回应用壳（保证"打不开"变成能打开壳页）
        if (event.request.mode === 'navigate') {
          const shell = await cache.match(APP_PATH)
          if (shell) return shell
        }
        return new Response('', { status: 503, statusText: 'Offline' })
      }
    })()
  )
})