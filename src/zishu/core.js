/**
 * 字数统计核心纯函数
 * 同时支持浏览器全局挂载与 ES Module / Node 测试导入。
 */
function factory() {
  'use strict';

  function computeStats(text) {
    // 1. 字数 (含空格/全角)
    const totalAll = text.length;

    // 2. 空白字符数
    const spaceMatches = text.match(/\s/g);
    const spaces = spaceMatches ? spaceMatches.length : 0;

    // 3. 字数 (不含空格)
    const noSpace = totalAll - spaces;

    // 4. 纯中文字数
    const cnCharsMatches = text.match(/[\u4e00-\u9fa5]/g) || [];
    const cnChars = cnCharsMatches.length;

    // 5. 不重复中文字数
    const uniqueCn = new Set(cnCharsMatches).size;

    // 6. 英文单词数
    const enWordsMatches = text.match(/\b[a-zA-Z]+\b/g);
    const enWords = enWordsMatches ? enWordsMatches.length : 0;

    // 7. 句子总数
    const sentenceMatches = text.split(/[。！？!?;\n]+/).filter((s) => s.trim().length > 0);
    const sentences = sentenceMatches.length;

    // 8. 段落总数
    const paragraphMatches = text.split('\n').filter((p) => p.trim().length > 0);
    const paragraphs = paragraphMatches.length;

    // 9. 数字个数
    const numbers = (text.match(/\d/g) || []).length;

    // 10. 半角标点个数
    const halfPuncMatches = text.match(/[!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~]/g) || [];
    const halfPunc = halfPuncMatches.length;

    // 11. 全角/中文标点个数
    const fullPuncMatches = text.match(/[\u3000-\u303f\uff00-\uffef]/g) || [];
    const fullPunc = fullPuncMatches.length;

    // 12. 标点符号总数
    const allPunc = halfPunc + fullPunc;

    // 预估效率计算
    const read = noSpace > 0 ? (noSpace / 381.7).toFixed(2) : '0.00';
    const handwrite = noSpace > 0 ? (noSpace / 27.26).toFixed(2) : '0.00';
    const type = noSpace > 0 ? (noSpace / 81.77).toFixed(2) : '0.00';
    const speak = noSpace > 0 ? (noSpace / 163.58).toFixed(2) : '0.00';

    return {
      totalAll,
      spaces,
      noSpace,
      cnChars,
      uniqueCn,
      enWords,
      sentences,
      paragraphs,
      numbers,
      halfPunc,
      fullPunc,
      allPunc,
      read,
      handwrite,
      type,
      speak,
    };
  }

  return { computeStats };
}

const api = factory();

// 浏览器全局挂载（兼容旧用法，正常入口走 ES Module 导入）
if (typeof globalThis !== 'undefined') {
  for (const key of Object.keys(api)) {
    globalThis[key] = api[key];
  }
}

export const { computeStats } = api;
