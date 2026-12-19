import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { transform } from 'esbuild'
import { fileURLToPath, URL } from 'node:url'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, cpSync, mkdirSync, existsSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { THEME_COLORS } from './src/time/utils/theme.js'

const root = fileURLToPath(new URL('.', import.meta.url))

// PWA 应用清单：每个应用独立生成自己的 Service Worker（/<app>/sw.js），
// 独立注册、独立作用域、独立缓存命名空间。
// extraPrecache：走 public 绝对路径、不在 HTML 引用里的本应用资源，需显式预缓存，
// 否则装后首次离线进入该功能会缺资源（time 的翻页模式字体即属此类）。
// 注：flip-clock 已于 2026-10-25 退役（全量 301 到 /time/flip/），
// 仅保留 public/flip-clock/sw.js 作为一次性卸载脚本，故不在此列。
export const PWA_APPS = [
  {
    name: 'time',
    path: '/time/',
    cachePrefix: 'time-pwa-',
    // 本应用的全部 HTML 入口：离线导航到任一模式页都要能拿到对应的壳
    pages: ['/time/', '/time/flip/', '/time/stopwatch/', '/time/timer/'],
    extraPrecache: ['/time/fonts/flipClockFont.ttf'],
  },
]

// time 的模式落地页：各自独立 HTML 入口（/time/<mode>/），输出 dist/time/<mode>/index.html
export const TIME_MODE_ENTRIES = ['flip', 'stopwatch', 'timer']

// 所有工具目录（新增/删除工具时须同步此处与 AGENTS.md「同步清单」）
export const TOOLS = [
  'time',
  'jisuan',
  'zishu',
  'base64',
  'baiban',
]

// 注入 time 的主题色变量（原独立 vite.config 的 transformIndexHtml 插件）
function injectThemeColors() {
  return {
    name: 'inject-theme-colors',
    transformIndexHtml(html) {
      // 只处理 time 的入口（含主题色占位符的页面），其它 MPA 页原样返回
      if (!html.includes('themeColors')) {
        return html
      }
      // 占位符必须存在：一旦源 HTML 改写丢失占位符则直接报错，而不是静默缺色
      const placeholder = 'var themeColors = __TIME_THEME_COLORS__;'
      if (!html.includes(placeholder)) {
        throw new Error('src/time/index.html 缺少主题色占位符 __TIME_THEME_COLORS__，构建中止')
      }
      return html.replace(
        placeholder,
        `var themeColors = ${JSON.stringify(THEME_COLORS)};`
      )
    },
  }
}

// 按应用生成独立 Service Worker：注入应用路径、缓存前缀、版本 hash 与本应用预缓存清单
// 输出 /time/sw.js（与迁移前 URL 一致，已安装 PWA 可原地更新）
// 在 closeBundle 阶段执行（此时构建 HTML 已落盘），早于 finalizeDist 的目录上移
function buildServiceWorkers() {
  return {
    name: 'build-pwa-service-workers',
    apply: 'build',
    async closeBundle() {
      const distDir = resolve(root, 'dist')
      const template = readFileSync(new URL('./src/sw.template.js', import.meta.url), 'utf8')

      for (const app of PWA_APPS) {
        // 页面清单：一个应用可以有多个 HTML 入口（如 time 的四个模式页），
        // 页面 URL 相对 app.path 解析回构建期的源文件 dist/src/<app>/<sub>/index.html
        const pageFiles = (app.pages ?? [app.path]).map(pageUrl => ({
          url: pageUrl,
          file: resolve(distDir, 'src', app.name, `${pageUrl.slice(app.path.length)}index.html`),
        }))

        // 本应用引用的构建产物（/assets/*.js|css）：所有页面合并去重
        const assetUrls = new Set()
        for (const page of pageFiles) {
          if (!existsSync(page.file)) {
            throw new Error(`未找到 PWA 页面 HTML: ${page.file}`)
          }
          const html = readFileSync(page.file, 'utf8')
          for (const m of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
            assetUrls.add(m[1])
          }
        }

        // 补全动态导入 chunk（defineAsyncComponent 等按需加载的组件）：它们不会出现在
        // HTML 的 src/href 里，但必须预缓存，否则已安装 PWA 离线首次进入该功能会请求失败；
        // 同时参与版本 hash，保证只改动这些 chunk 时也能触发 SW 更新。
        // 主入口 JS 以 import("./xxx.js") 形式引用动态 chunk，据此解析出 /assets/ 路径。
        for (const entry of [...assetUrls].filter(u => u.endsWith('.js'))) {
          const file = resolve(distDir, entry.slice(1))
          if (!existsSync(file)) continue
          const code = readFileSync(file, 'utf8')
          for (const m of code.matchAll(/import\(["']([^"']+\.js)["']\)/g)) {
            const ref = m[1]
            const url = ref.startsWith('/assets/') ? ref : `/assets/${ref.replace(/^\.\//, '')}`
            assetUrls.add(url)
          }
        }

        const extraAssets = app.extraPrecache ?? []
        const precacheUrls = [...pageFiles.map(page => page.url), ...assetUrls, ...extraAssets]

        // 版本 hash：只收集本应用自身的产物与模板，改别的应用不影响本应用缓存；
        // 预缓存清单里的资源全部参与 hash，保证「清单内容变化 → 缓存版本变化」。
        // 页面 HTML 也参与 hash：页面文案/标题变化时同样要触发 SW 更新
        const versionHash = createHash('sha256')
        for (const page of pageFiles) {
          versionHash.update(page.url)
          versionHash.update(readFileSync(page.file))
        }
        for (const fileName of [...assetUrls, ...extraAssets].sort()) {
          const file = resolve(distDir, fileName.slice(1)) // '/assets/x.js' -> dist/assets/x.js
          if (existsSync(file)) {
            versionHash.update(fileName)
            versionHash.update(readFileSync(file))
          }
        }
        versionHash.update(template)

        const source = template
          .replaceAll('__APP_PATH__', app.path)
          .replaceAll('__CACHE_PREFIX__', app.cachePrefix)
          .replaceAll('__CACHE_VERSION__', versionHash.digest('hex').slice(0, 12))
          .replaceAll('__PRECACHE_ASSETS__', JSON.stringify([...new Set(precacheUrls)]))

        const outFile = resolve(distDir, app.name, 'sw.js')
        mkdirSync(resolve(distDir, app.name), { recursive: true })
        writeFileSync(outFile, source)
        console.log(`[build-pwa-service-workers] 生成 ${app.path}sw.js`)
      }
    },
  }
}

// 经典脚本例外：jisuan 的 big.min.js 是 UMD 经典脚本（模块上下文 top-level this
// 为 undefined 会崩溃），保持经典脚本直接部署（不做打包/hash），构建时复制到对应
// dist 目录。
// 同时把 Vite 输出的 dist/src/<tool>/ 入口 HTML 上移到 dist/<tool>/，
// 使工具以 /<tool>/ 路径访问。
function finalizeDist() {
  return {
    name: 'finalize-dist',
    apply: 'build',
    async closeBundle() {
      const distDir = resolve(root, 'dist')
      const srcOut = resolve(distDir, 'src')
      if (existsSync(srcOut)) {
        for (const name of readdirSync(srcOut)) {
          const from = resolve(srcOut, name)
          const to = resolve(distDir, name)
          if (existsSync(to)) {
            // 目标已存在（如 copy 出来的 jisuan/big.min.js），递归合并
            cpSync(from, to, { recursive: true })
            rmSync(from, { recursive: true })
          } else {
            renameSync(from, to)
          }
        }
        rmSync(srcOut, { recursive: true, force: true })
      }

      const jisuanDist = resolve(distDir, 'jisuan')
      mkdirSync(jisuanDist, { recursive: true })
      cpSync(resolve(root, 'src/jisuan/big.min.js'), resolve(jisuanDist, 'big.min.js'))

      // 对静态 CSS 与 JavaScript 做压缩
      await minifyStaticJs(distDir, ['common'])
      await minifyStaticCss(distDir, ['common'])

      // 最终产物清理：所有 HTML 去掉注释（HTML 注释剥离 + 内联 script/style esbuild 压缩），
      // 保证构建后的页面不含任何注释（源码注释保留，不随构建泄漏到线上）
      await cleanBuiltHtmlFiles(distDir)
    },
  }
}

// 内联 <script>/<style> 中可安全交给 esbuild 压缩的类型（其余如 JSON-LD 等保持原样）
const JS_INLINE_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'])
// 用于把 HTML 拆成「script/style 块」与「普通片段」，确保 HTML 注释剥离不触及脚本/样式内容
// 注释匹配两侧均不带空白（无 \s?），避免误吞与注释相邻的文字/空格（如「a <!--x--> b」应保留 a b）
const INLINE_BLOCK_SPLIT_RE = /(<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>)|<!--[\s\S]*?-->/gi

// 构建产物去注释：普通片段中剥离 HTML 注释；内联 script/style 走 esbuild 压缩去除 JS/CSS 注释（语义等价）
async function cleanBuiltHtml(html) {
  const parts = html.split(INLINE_BLOCK_SPLIT_RE)
  const out = []
  for (const part of parts) {
    if (!part) continue
    const m = part.match(/^<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>$/i)
    if (m) {
      const tag = m[1].toLowerCase()
      const attrs = m[2]
      const body = m[3]
      const hasSrc = /\bsrc\s*=/.test(attrs)
      const typeMatch = /type\s*=\s*["']([^"']+)["']/i.exec(attrs)
      const type = typeMatch ? typeMatch[1].toLowerCase() : ''
      if (tag === 'script' && !hasSrc && JS_INLINE_TYPES.has(type) && body.trim()) {
        const r = await transform(body, { loader: 'js', minify: true, legalComments: 'none' })
        out.push(`<script${attrs}>${r.code.trim()}</script>`)
      } else if (tag === 'style' && !hasSrc && body.trim()) {
        const r = await transform(body, { loader: 'css', minify: true })
        out.push(`<style${attrs}>${r.code.trim()}</style>`)
      } else {
        out.push(part)
      }
    } else if (/^<!--[\s\S]*?-->$/.test(part.replace(/^\s+|\s+$/g, ''))) {
      // HTML 注释：直接剥离（拆分为独立片段，脚本/样式内内容不受影响）
      continue
    } else {
      out.push(part)
    }
  }
  return out.join('')
}

// 遍历 dist 下所有 HTML 并清理注释
async function cleanBuiltHtmlFiles(distDir) {
  const stack = [distDir]
  const htmlFiles = []
  while (stack.length) {
    const dir = stack.pop()
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, name.name)
      if (name.isDirectory()) stack.push(full)
      else if (name.name.endsWith('.html')) htmlFiles.push(full)
    }
  }
  for (const file of htmlFiles) {
    const before = readFileSync(file, 'utf8')
    const after = await cleanBuiltHtml(before)
    if (after !== before) writeFileSync(file, after)
  }
}

async function minifyStaticJs(distDir, relDirs) {
  for (const rel of relDirs) {
    const dir = resolve(distDir, rel)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.js')) continue
      const file = resolve(dir, name)
      const code = readFileSync(file, 'utf8')
      const result = await transform(code, {
        loader: 'js',
        minify: true,
        legalComments: 'none',
      })
      writeFileSync(file, result.code)
    }
  }
}

async function minifyStaticCss(distDir, relDirs) {
  for (const rel of relDirs) {
    const dir = resolve(distDir, rel)
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.css')) continue
      const file = resolve(dir, name)
      const code = readFileSync(file, 'utf8')
      const result = await transform(code, { loader: 'css', minify: true })
      writeFileSync(file, result.code)
    }
  }
}

export default defineConfig({
  plugins: [vue(), injectThemeColors(), buildServiceWorkers(), finalizeDist()],
  publicDir: 'public',
  server: {
    host: true,
  },
  build: {
    minify: 'esbuild',
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        ...Object.fromEntries(TOOLS.map(t => [t, fileURLToPath(new URL(`./src/${t}/index.html`, import.meta.url))])),
        ...Object.fromEntries(
          TIME_MODE_ENTRIES.map(m => [
            `time-${m}`,
            fileURLToPath(new URL(`./src/time/${m}/index.html`, import.meta.url)),
          ])
        ),
      },
      output: {
        entryFileNames: chunk => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name].[hash].js'),
        assetFileNames: 'assets/[name].[hash].[ext]',
      },
    },
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
