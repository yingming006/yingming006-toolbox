import { computeStats } from './core.js';

// ================= 主题切换 =================
const ZISHU_THEME_KEY = 'yingming006:zishu:theme';
const themeBtn = document.getElementById('themeBtn');

// 太阳 SVG (深色模式下显示，提示点击可切换到浅色)
const sunIcon = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

// 月亮 SVG (浅色模式下显示，提示点击可切换到深色)
const moonIcon = `<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;

function setZishuTheme(theme, persist) {
  document.documentElement.setAttribute('data-theme', theme);
  if (persist) localStorage.setItem(ZISHU_THEME_KEY, theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#0f1115' : '#ffffff';
  themeBtn.innerHTML = theme === 'dark' ? sunIcon : moonIcon;
  themeBtn.setAttribute('title', theme === 'dark' ? '切换至浅色模式' : '切换至深色模式');
}

themeBtn.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  setZishuTheme(current === 'dark' ? 'light' : 'dark', true);
});

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  if (!localStorage.getItem(ZISHU_THEME_KEY)) {
    setZishuTheme(e.matches ? 'dark' : 'light', false);
  }
});

// 同步按钮图标（主题已由 head 脚本设置）
setZishuTheme(document.documentElement.getAttribute('data-theme') || 'light', false);

const input = document.getElementById('textInput');

// ================= 历史记录栈 (撤销 / 恢复) =================
let historyStack = [''];
let historyIndex = 0;
let isUndoRedoAction = false;

function saveHistory() {
  if (isUndoRedoAction) return;
  const currentText = input.value;
  if (historyStack[historyIndex] === currentText) return;

  historyStack = historyStack.slice(0, historyIndex + 1);
  historyStack.push(currentText);
  historyIndex = historyStack.length - 1;

  if (historyStack.length > 50) {
    historyStack.shift();
    historyIndex--;
  }
}

function undo() {
  if (historyIndex > 0) {
    isUndoRedoAction = true;
    historyIndex--;
    input.value = historyStack[historyIndex];
    processStats();
    isUndoRedoAction = false;
  }
}

function redo() {
  if (historyIndex < historyStack.length - 1) {
    isUndoRedoAction = true;
    historyIndex++;
    input.value = historyStack[historyIndex];
    processStats();
    isUndoRedoAction = false;
  }
}

// 防抖输入历史保存
let typingTimer;
input.addEventListener('input', () => {
  processStats();
  clearTimeout(typingTimer);
  typingTimer = setTimeout(saveHistory, 400);
});

// 拖拽读取文件
input.addEventListener('dragover', e => e.preventDefault());
input.addEventListener('drop', e => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = ev => {
      input.value = ev.target.result;
      saveHistory();
      processStats();
    };
    reader.readAsText(file);
  }
});

// ================= 文本处理功能 =================
function removeSpaces() {
  saveHistory();
  input.value = input.value.replace(/[ \t]/g, '');
  saveHistory();
  processStats();
}

function removeEmptyLines() {
  saveHistory();
  input.value = input.value.split('\n').filter(line => line.trim() !== '').join('\n');
  saveHistory();
  processStats();
}

function toChinesePunc() {
  saveHistory();
  let val = input.value;
  val = val.replace(/,/g, '，')
    .replace(/\.\.\./g, '……') // 三点省略号须先于单句号替换，否则被 /\./ 规则吞掉
    .replace(/--/g, '——')
    .replace(/\./g, '。')
    .replace(/\?/g, '？')
    .replace(/!/g, '！')
    .replace(/:/g, '：')
    .replace(/;/g, '；')
    .replace(/\(/g, '（')
    .replace(/\)/g, '）')
    .replace(/</g, '《')
    .replace(/>/g, '》')
    .replace(/\[/g, '【')
    .replace(/\]/g, '】')
    .replace(/\{/g, '〔')
    .replace(/\}/g, '〕');

  val = val.replace(/"([^"]*)"/g, '“$1”');
  val = val.replace(/'([^']*)'/g, '‘$1’');

  input.value = val;
  saveHistory();
  processStats();
}

function toEnglishPunc() {
  saveHistory();
  let val = input.value;
  val = val.replace(/，/g, ',')
    .replace(/。/g, '.')
    .replace(/？/g, '?')
    .replace(/！/g, '!')
    .replace(/：/g, ':')
    .replace(/；/g, ';')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/《/g, '<')
    .replace(/》/g, '>')
    .replace(/【/g, '[')
    .replace(/】/g, ']')
    .replace(/〔/g, '{')
    .replace(/〕/g, '}')
    .replace(/……/g, '...')
    .replace(/——/g, '--')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

  input.value = val;
  saveHistory();
  processStats();
}

function clearText() {
  if (!input.value) return;
  saveHistory();
  input.value = '';
  saveHistory();
  processStats();
  input.focus();
}

function copyText() {
  if (!input.value) return;
  navigator.clipboard.writeText(input.value).then(() => {
    const copyBtn = document.getElementById('copyBtn');
    const originalText = copyBtn.innerText;
    copyBtn.innerText = '已复制!';
    copyBtn.style.backgroundColor = 'var(--success)';
    setTimeout(() => {
      copyBtn.innerText = originalText;
      copyBtn.style.backgroundColor = '';
    }, 1200);
  });
}

// ================= 统计逻辑 =================
function processStats() {
  const text = input.value;
  const stats = computeStats(text);

  document.getElementById('m-no-space').innerText = stats.noSpace.toLocaleString();
  document.getElementById('m-cn-chars').innerText = stats.cnChars.toLocaleString();
  document.getElementById('m-en-words').innerText = stats.enWords.toLocaleString();

  document.getElementById('m-total-all').innerText = stats.totalAll.toLocaleString();
  document.getElementById('m-sentences').innerText = stats.sentences.toLocaleString();
  document.getElementById('m-paragraphs').innerText = stats.paragraphs.toLocaleString();
  document.getElementById('m-numbers').innerText = stats.numbers.toLocaleString();
  document.getElementById('m-half-punc').innerText = stats.halfPunc.toLocaleString();
  document.getElementById('m-all-punc').innerText = stats.allPunc.toLocaleString();
  document.getElementById('m-unique-cn').innerText = stats.uniqueCn.toLocaleString();
  document.getElementById('m-spaces').innerText = stats.spaces.toLocaleString();

  document.getElementById('e-read').innerText = stats.read;
  document.getElementById('e-handwrite').innerText = stats.handwrite;
  document.getElementById('e-type').innerText = stats.type;
  document.getElementById('e-speak').innerText = stats.speak;
}

function loadSample() {
  saveHistory();
  input.value = `专业文本统计与处理工具

这是一篇用于测试文本统计功能的示例文章。通过本系统，你可以清晰地了解到这篇文章的各项字符与排版数据！

【标点转换测试】
英文标点: Hello, world! This is a test. "Quote" and 'Single Quote'...
你可以点击顶部的 "转中文标点" 按钮，一键将上面的英文符号替换为中文的全角标点！

【汉字重复度测试】
汉字重复度测试，看看不重复中文字数是如何计算的。`;
  saveHistory();
  processStats();
}

// HTML 内联 onclick 调用的函数需挂到全局
Object.assign(window, {
  undo,
  redo,
  removeSpaces,
  removeEmptyLines,
  toChinesePunc,
  toEnglishPunc,
  clearText,
  copyText,
  loadSample,
});
