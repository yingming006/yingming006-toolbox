/**
 * base64 工具核心纯函数
 * 同时支持浏览器全局挂载与 ES Module / Node 测试导入。
 */
function factory() {
  'use strict';

  function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;

    for (let index = 0; index < bytes.length; index += chunkSize) {
      const chunk = bytes.subarray(index, index + chunkSize);
      binary += String.fromCharCode(...chunk);
    }

    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const normalized = base64
      .replace(/[\r\n\s]+/g, '')
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    if (!normalized) {
      return null;
    }

    const padding = normalized.length % 4;
    const completed = padding ? normalized + '='.repeat(4 - padding) : normalized;

    if (!/^[A-Za-z0-9+/]+=*$/.test(completed)) {
      return null;
    }

    try {
      const binary = atob(completed);
      return Uint8Array.from(binary, (char) => char.charCodeAt(0));
    } catch {
      return null;
    }
  }

  function parseBase64Input(input) {
    const trimmed = input.trim();
    if (!trimmed) {
      return null;
    }

    const dataUrlMatch = trimmed.match(/^data:([^,]*);base64,([\s\S]+)$/i);
    if (dataUrlMatch) {
      const mime = (dataUrlMatch[1].split(';')[0] || '').toLowerCase();
      const bytes = base64ToBytes(dataUrlMatch[2]);
      if (!bytes) {
        return null;
      }

      return { bytes, mime, src: trimmed };
    }

    const bytes = base64ToBytes(trimmed);
    if (!bytes) {
      return null;
    }

    return { bytes, mime: '', src: '' };
  }

  function detectImageMime(bytes) {
    if (bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
      return 'image/png';
    }

    if (bytes.length >= 3 &&
      bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }

    if (bytes.length >= 6 &&
      bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return 'image/gif';
    }

    if (bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
      return 'image/webp';
    }

    // AVIF：ISO BMFF 的 ftyp 之后须带 'avif'/'avis' 品牌；
    //    仅判定 ftyp 会把 mp4/heic 等其他 ISO BMFF 容器误判为 AVIF
    if (bytes.length >= 12 &&
      bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70 &&
      ((bytes[8] === 0x61 && bytes[9] === 0x76 && bytes[10] === 0x69 && bytes[11] === 0x66) || // 'avif'
       (bytes[8] === 0x61 && bytes[9] === 0x76 && bytes[10] === 0x69 && bytes[11] === 0x73))) { // 'avis'
      return 'image/avif';
    }

    const text = new TextDecoder()
      .decode(bytes.subarray(0, Math.min(bytes.length, 256)))
      .trimStart()
      .toLowerCase();
    if (text.startsWith('<svg') || (text.startsWith('<?xml') && text.includes('<svg'))) {
      return 'image/svg+xml';
    }

    return '';
  }

  return { bytesToBase64, base64ToBytes, parseBase64Input, detectImageMime };
}

const api = factory();

// 浏览器全局挂载（兼容旧用法，正常入口走 ES Module 导入）
if (typeof globalThis !== 'undefined') {
  for (const key of Object.keys(api)) {
    globalThis[key] = api[key];
  }
}

export const { bytesToBase64, base64ToBytes, parseBase64Input, detectImageMime } = api;
