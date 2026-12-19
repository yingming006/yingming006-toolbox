// Big 由 index.html 中的经典脚本 /jisuan/big.min.js 提供（UMD 经典脚本无法以模块方式打包）
import {
    configureBig,
    evaluateExpression as evaluateExpressionCore,
    restoreSavedExpressions as restoreSavedExpressionsCore,
    trimTrailingEmptyExpressions as trimTrailingEmptyExpressionsCore,
    formatThousand,
    getChineseUnit,
} from './calculator-core.js';
import { initKeypad } from './keypad.js';

configureBig(Big);

// ================= UI 与 核心逻辑 =================
const toastEl = document.getElementById('toast');
let toastTimeout;
function showToast(message) {
    toastEl.innerText = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toastEl.classList.remove('show'); }, 1500);
}

function getVisibleText(containerEl, formattedString) {
    const containerWidth = containerEl.clientWidth;
    const contentWidth = containerEl.scrollWidth;

    if (contentWidth <= containerWidth) return formattedString;

    const tester = document.createElement('span');
    const style = window.getComputedStyle(containerEl);
    tester.style.fontFamily = style.fontFamily;
    tester.style.fontSize = style.fontSize;
    tester.style.fontWeight = style.fontWeight;
    tester.style.letterSpacing = style.letterSpacing;
    tester.style.whiteSpace = 'nowrap';
    tester.style.position = 'absolute';
    tester.style.visibility = 'hidden';
    document.body.appendChild(tester);

    let low = 0, high = formattedString.length, visibleLength = 0;

    while (low <= high) {
        let mid = Math.floor((low + high) / 2);
        tester.innerText = '= ' + formattedString.substring(0, mid) + '...';
        if (tester.clientWidth <= containerWidth) {
            visibleLength = mid; low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    document.body.removeChild(tester);
    return formattedString.substring(0, visibleLength);
}

function evaluateExpression(exprStr) {
    return evaluateExpressionCore(exprStr);
}

const appContainer = document.getElementById('app');
const clearBtn = document.getElementById('clearBtn');
const STORAGE_PREFIX = 'yingming006:jisuan:';
const STORAGE_KEY = `${STORAGE_PREFIX}data`;
const THEME_KEY = `${STORAGE_PREFIX}theme`;
const LEGACY_STORAGE_KEY = 'calculator-data';

function readStoredValue(storage, key, legacyKey) {
    let value = storage.getItem(key);
    if (value === null) {
        value = storage.getItem(legacyKey);
        if (value !== null) {
            storage.setItem(key, value);
        }
    }
    storage.removeItem(legacyKey);
    return value;
}

function restoreRowsFromData(data) {
    appContainer.innerHTML = '';
    return restoreSavedExpressionsCore(
        data,
        expr => createNewRow(expr, false, false),
        () => createNewRow("", false, true)
    );
}

function saveData() {
    const inputs = document.querySelectorAll('.expr-input');
    const data = trimTrailingEmptyExpressionsCore(Array.from(inputs).map(input => input.value));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadData() {
    const savedData = readStoredValue(localStorage, STORAGE_KEY, LEGACY_STORAGE_KEY);
    if (savedData) {
        try {
            const data = JSON.parse(savedData);
            return restoreRowsFromData(data);
        } catch (e) {
            console.error('Failed to load data:', e);
        }
    }
    return false;
}

// ================= 主题切换（localStorage 持久化，与全站约定一致） =================
const themeBtn = document.getElementById('themeBtn');

// 太阳 SVG (深色模式下显示，提示点击可切换到浅色)
const sunIcon = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

// 月亮 SVG (浅色模式下显示，提示点击可切换到深色)
const moonIcon = `<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;

function setJisuanTheme(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);
    if (persist) localStorage.setItem(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#0f1115' : '#ffffff';
    themeBtn.innerHTML = theme === 'dark' ? sunIcon : moonIcon;
    themeBtn.setAttribute('title', theme === 'dark' ? '切换至浅色模式' : '切换至深色模式');
}

themeBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    setJisuanTheme(current === 'dark' ? 'light' : 'dark', true);
});

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (!localStorage.getItem(THEME_KEY)) {
        setJisuanTheme(e.matches ? 'dark' : 'light', false);
    }
});

// 同步按钮图标（主题已由 head 脚本设置）
setJisuanTheme(document.documentElement.getAttribute('data-theme') || 'light', false);

// ================= 页内键盘（keypad.js）与按键路由 =================
// 有外接键盘则收起、无外接键盘则弹出（检测策略详见 keypad.js 顶部注释）；
// 这里负责把键盘按键分发到"当前编辑行"。
const rowStates = new WeakMap(); // textarea -> { input, resultDiv, hintDiv, exact }

function getTargetRow() {
    const active = document.activeElement;
    if (active && active.classList && active.classList.contains('expr-input') && rowStates.has(active)) {
        return rowStates.get(active);
    }
    const inputs = document.querySelectorAll('.expr-input');
    const last = inputs[inputs.length - 1];
    return last && rowStates.has(last) ? rowStates.get(last) : null;
}

function insertAtCaret(input, text) {
    const v = input.value;
    const start = typeof input.selectionStart === 'number' ? input.selectionStart : v.length;
    const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : start;
    input.value = v.slice(0, start) + text + v.slice(end);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const caret = start + text.length;
    input.focus({ preventScroll: true });
    try { input.setSelectionRange(caret, caret); } catch (e) { /* 兼容旧浏览器 */ }
    // 把光标行滚到可见区，避免被底部页内键盘遮挡
    try { input.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 忽略 */ }
}

function backspaceAtCaret(input) {
    const v = input.value;
    const start = typeof input.selectionStart === 'number' ? input.selectionStart : v.length;
    const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : start;
    if (start === end) {
        if (start === 0) return;
        input.value = v.slice(0, start - 1) + v.slice(end);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const caret = start - 1;
        input.focus({ preventScroll: true });
        try { input.setSelectionRange(caret, caret); } catch (e) { /* 忽略 */ }
    } else {
        input.value = v.slice(0, start) + v.slice(end);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus({ preventScroll: true });
        try { input.setSelectionRange(start, start); } catch (e) { /* 忽略 */ }
    }
}

// "()" 智能括号键：根据光标前上下文决定插入左括号还是右括号
function insertParenToggle(row) {
    const input = row.input;
    const v = input.value;
    const start = typeof input.selectionStart === 'number' ? input.selectionStart : v.length;
    const before = v.slice(0, start).replace(/[（）]/g, m => m === '（' ? '(' : ')');
    const opens = (before.match(/\(/g) || []).length;
    const closes = (before.match(/\)/g) || []).length;
    const lastNonSpace = before.trimEnd();

    if (opens - closes > 0) {
        // 已有未闭合左括号，优先补右括号
        insertAtCaret(input, ')');
    } else {
        // 无未闭合左括号：若光标前是运算符/括号起点/空，则开括号
        const lastChar = lastNonSpace[lastNonSpace.length - 1] || '';
        if (lastChar === '' || /[\s+\-*/%÷×−（(,.]/.test(lastChar)) {
            insertAtCaret(input, '(');
        } else {
            insertAtCaret(input, '×(');
        }
    }
}

function clearRow(row) {
    row.input.value = '';
    row.input.dispatchEvent(new Event('input', { bubbles: true }));
    row.input.focus();
}

// 与键盘 Enter / 键盘" ="共用的结算动作：把当前行结果带入下一行继续算
function handleEquals(row) {
    if (!row) return;
    const input = row.input;
    const expr = input.value.trim().replace(/\n/g, '');
    if (expr === '' || row.exact === null) {
        ensureEmptyRow();
        const inputs = document.querySelectorAll('.expr-input');
        const nextInput = inputs[inputs.length - 1];
        nextInput.focus();
        return;
    }

    const isJustANumber = /^-?\d[\d,]*(\.\d+)?$/.test(expr);
    if (!isJustANumber) {
        const formattedFullStr = formatThousand(row.exact);
        // 后续计算沿用当前可见部分，与点击结果复制的行为保持一致。
        const visibleFormattedText = getVisibleText(row.resultDiv, formattedFullStr);
        const cleanTextToInherit = visibleFormattedText.replace(/,/g, '');
        ensureEmptyRow();
        const inputs = document.querySelectorAll('.expr-input');
        const nextInput = inputs[inputs.length - 1];
        nextInput.value = cleanTextToInherit;
        nextInput.dispatchEvent(new Event('input'));
        nextInput.focus();
    } else {
        ensureEmptyRow();
        const inputs = document.querySelectorAll('.expr-input');
        const nextInput = inputs[inputs.length - 1];
        nextInput.focus();
    }
    saveData();
}

const keypad = initKeypad({
    onKey(key) {
        const row = getTargetRow();
        if (!row) return;
        if (key === '=') {
            handleEquals(row);
        } else if (key === 'C') {
            clearRow(row);
        } else if (key === '⌫') {
            backspaceAtCaret(row.input);
        } else if (key === '()') {
            insertParenToggle(row);
        } else {
            insertAtCaret(row.input, key);
        }
    },
    onAutoHide() {
        showToast('检测到外接键盘，已隐藏键盘');
    },
});

window.onload = () => {
    if (!loadData()) {
        createNewRow();
    }
};
let undoTimeout = null;
let undoData = null;
const undoEl = document.createElement('div');
undoEl.className = 'undo-tip';
undoEl.innerHTML = '撤销<span class="undo-progress"></span>';
document.body.appendChild(undoEl);

undoEl.addEventListener('click', () => {
    if (undoData !== null) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(undoData));
        restoreRowsFromData(undoData);
        undoData = null;
    }
    clearTimeout(undoTimeout);
    undoEl.classList.remove('show');
});

clearBtn.addEventListener('click', () => {
    const inputs = document.querySelectorAll('.expr-input');
    undoData = Array.from(inputs).map(input => input.value);
    localStorage.removeItem(STORAGE_KEY);
    appContainer.innerHTML = '';
    createNewRow();
    window.scrollTo({ top: 0, behavior: 'auto' });
    undoEl.classList.add('show');
    const progress = undoEl.querySelector('.undo-progress');
    progress.style.transition = 'none';
    progress.style.transform = 'scaleX(1)';
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            progress.style.transition = 'transform 3s linear';
            progress.style.transform = 'scaleX(0)';
        });
    });
    clearTimeout(undoTimeout);
    undoTimeout = setTimeout(() => {
        undoEl.classList.remove('show');
        undoData = null;
    }, 3000);
});

function ensureEmptyRow() {
    const inputs = document.querySelectorAll('.expr-input');
    const lastInput = inputs[inputs.length - 1];
    if (!lastInput || lastInput.value.trim() !== '') {
        createNewRow("", false);
    }
}

function autoResize(textarea) {
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
}

function createNewRow(initialExpression = "", shouldFocus = true, shouldEnsureTrailingEmpty = true) {
    const rowDiv = document.createElement('div');
    rowDiv.className = 'calc-row';

    const exprDiv = document.createElement('div');
    exprDiv.className = 'expr-container';
    const input = document.createElement('textarea');
    input.className = 'expr-input';
    input.placeholder = '计算公式';
    input.autocomplete = 'off';
    input.rows = 1;
    input.value = initialExpression;
    exprDiv.appendChild(input);

    const wrapperDiv = document.createElement('div');
    wrapperDiv.className = 'result-wrapper';

    const hintDiv = document.createElement('div');
    hintDiv.className = 'zh-hint';

    const resultDiv = document.createElement('div');
    resultDiv.className = 'result-container status-empty';
    resultDiv.innerText = '=';
    resultDiv.title = "点击复制";

    wrapperDiv.appendChild(hintDiv);
    wrapperDiv.appendChild(resultDiv);

    rowDiv.appendChild(exprDiv);
    rowDiv.appendChild(wrapperDiv);
    appContainer.appendChild(rowDiv);

    const rowState = { input, resultDiv, hintDiv, exact: null };
    rowStates.set(input, rowState);

    // 页内键盘显示时输入框置 readonly（屏蔽系统软键盘），由 keypad 模块统一同步
    input.readOnly = keypad.isVisible();

    input.addEventListener('input', function () {
        autoResize(this);
        const expr = this.value.trim();

        if (expr === '') {
            resultDiv.innerText = '=';
            resultDiv.className = 'result-container status-empty';
            hintDiv.innerText = '';
            rowState.exact = null;
        } else {
            try {
                rowState.exact = evaluateExpression(expr);

                const formattedResult = formatThousand(rowState.exact);
                resultDiv.innerText = '= ' + formattedResult;
                resultDiv.className = 'result-container status-active';
                hintDiv.innerText = getChineseUnit(rowState.exact);

            } catch (e) {
                resultDiv.innerText = '=';
                resultDiv.className = 'result-container status-empty';
                hintDiv.innerText = '';
                rowState.exact = null;
            }
            if (shouldEnsureTrailingEmpty) {
                ensureEmptyRow();
            }
        }
        saveData();
    });

    resultDiv.addEventListener('click', async function () {
        if (!rowState.exact) return;

        try {
            const formattedFullStr = formatThousand(rowState.exact);
            // 长结果只复制当前可见部分，避免把屏幕未展示的数字带入剪贴板。
            const visibleFormattedText = getVisibleText(this, formattedFullStr);
            const cleanTextToCopy = visibleFormattedText.replace(/,/g, '');

            await navigator.clipboard.writeText(cleanTextToCopy);
            showToast('已复制');
        } catch (err) {
            showToast('复制失败');
        }
    });

    input.addEventListener('keydown', function (e) {
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && !/^[\d+\-*/xX×÷().,，％%（）－−∕⁄\s]$/.test(e.key)) {
            e.preventDefault();
        }
        if (e.key === 'Enter') {
            e.preventDefault();
            handleEquals(rowState);
        }
    });

    if (shouldFocus) input.focus();
    autoResize(input);
    if (initialExpression !== "") {
        input.dispatchEvent(new Event('input'));
        setTimeout(() => { input.selectionStart = input.selectionEnd = input.value.length; }, 0);
    }
}
