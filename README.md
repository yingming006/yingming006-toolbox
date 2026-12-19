# YINGMING006.CN 在线工具箱

简洁、开箱即用的在线工具集合，纯前端实现，所有数据均在浏览器本地处理。

在线体验：[https://yingming006.cn/](https://yingming006.cn/)

## 功能

- **全屏时钟**（`/time/`）：数字时钟 / 翻页时钟 / 在线秒表 / 在线倒计时四种模式，支持全屏、防息屏、日期与农历、多主题、12/24 小时制，可安装为 PWA 离线使用。
- **草纸计算器**（`/jisuan/`）：按行连续计算并保留每一步过程，基于大数库支持高精度运算。
- **在线白板**（`/baiban/`）：画笔、橡皮、缩放、拖拽、本地保存与导出图片。
- **Base64 编码解码**（`/base64/`）：文本与图片互转，支持 Data URL 与图片预览。
- **字数统计**（`/zishu/`）：中英文、标点、段落统计与阅读时间预估，支持去空格、标点转换等文本处理。

## 本地运行

需要 Node.js `>=20.19.0` 或 `>=22.12.0`。

```bash
npm install
npm run build    # 构建到 dist/
npm run preview  # 构建并本地预览
```

## 目录结构

```
index.html          首页（工具导航）
src/
  time/             全屏时钟（Vue 3 + PWA，含 flip / stopwatch / timer 三个模式入口）
  jisuan/           草纸计算器
  baiban/           在线白板
  base64/           Base64 编码解码
  zishu/            字数统计
  sw.template.js    Service Worker 模板
public/             静态资源（公共样式、图标、字体、PWA manifest 等）
vite.config.js      多页构建与 PWA 配置
```

## 许可证

[MIT](./LICENSE)
