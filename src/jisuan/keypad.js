// ================= 页内计算器键盘（触屏输入面板） =================
//
// 设计目标（用户需求）：
//   有外接键盘 -> 不弹出虚拟键盘（页内键盘收起，textarea 恢复可编辑）
//   无外接键盘 -> 弹出虚拟键盘（页内键盘显示，textarea 置 readonly 以屏蔽系统软键盘）
//
// 检测策略（无标准 API 能直接查询"是否连接外接键盘"，采用启发式组合）：
//   1. 初始值：触屏设备（coarse pointer / maxTouchPoints>0）默认显示页内键盘；桌面默认隐藏。
//   2. 运行时：keydown 事件里检测实体键盘按键。
//      - 页内键盘显示期间所有 textarea 是 readonly，系统软键盘不会弹出，
//        因此此时收到的 keydown 只可能来自实体键盘（含蓝牙键盘），据此判定"已连接外接键盘"并自动收起键盘。
//   3. 收口：用户在输入区用触屏点一下，视为"外接键盘已断开/想用触屏"，重新显示页内键盘。
//   4. 兜底：标题栏提供手动开/关按钮（localStorage 记忆，覆盖启发式判定无法覆盖的场景）。
//
// 页面其他部分通过如下 API 与键盘交互：
//   initKeypad({ onKey, onAutoHide }) -> { isVisible, setVisible, toggle, syncReadOnly }

const KEYPAD_STORE_KEY = 'yingming006:jisuan:keypad';

// 4 列经典计算器布局（用户指定）：
//   C ⌫ () ÷ / 789× / 456− / 123+ / 0.%=
//   ÷×+ 四则与 % 均普通键色，仅 = 使用强调色
const KEY_LAYOUT = [
    ['C', '⌫', '()', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['0', '.', '%', '='],
];

// 功能键 / 运算符键样式分组（运算符与 = 使用强调色，贴近经典计算器）
const FN_KEYS = new Set(['C', '⌫', '()', '%']);
const OP_KEYS = new Set(['÷', '×', '−', '+', '=']);

// 实体键盘特征键（单个可见字符键 + 常见导航/编辑键）
const NAV_KEYS = new Set([
    'Enter', 'Backspace', 'Delete', 'Escape', 'Tab',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'Home', 'End', 'PageUp', 'PageDown',
]);

function isTouchLikely() {
    try {
        if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) return true;
    } catch (e) { /* 忽略 */ }
    if (window.matchMedia && window.matchMedia('(any-pointer: coarse)').matches) return true;
    return false;
}

// 是否为"看起来像实体键盘输入"的 keydown（排除修饰组合键与 IME 合成事件）
function isHardwareKey(e) {
    if (e.isComposing || e.keyCode === 229) return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const key = e.key;
    if (typeof key !== 'string' || key.length === 0) return false;
    if (key.length === 1) return true;
    return NAV_KEYS.has(key);
}

export function initKeypad({ onKey, onAutoHide } = {}) {
    let visible = false;
    let pref = null;        // 'on' | 'off' | null（null = 自动判定）
    let hardwareSeen = false; // 检测到过一次实体键盘输入

    try {
        pref = localStorage.getItem(KEYPAD_STORE_KEY);
    } catch (e) { /* 忽略 */ }

    // ---------- 构建 DOM ----------
    const bar = document.createElement('div');
    bar.id = 'keypad';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '计算器键盘');

    const grid = document.createElement('div');
    grid.className = 'keypad-grid';
    KEY_LAYOUT.forEach(row => {
        row.forEach(item => {
            const label = typeof item === 'string' ? item : item.label;
            if (label === '') return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'key'
                + (OP_KEYS.has(label) ? ' key-op' : '')
                + (FN_KEYS.has(label) ? ' key-fn' : '')
                + (label === '=' ? ' key-equals' : '')
                + (typeof item === 'object' && item.wide ? ' key-wide' : '');
            btn.dataset.key = label;
            btn.textContent = label;
            btn.setAttribute('aria-label', label === '()' ? '括号' : label);
            grid.appendChild(btn);
        });
    });

    bar.appendChild(grid);
    document.body.appendChild(bar);

    // 点击键盘时不让按钮抢走输入框焦点（也避免触发系统光标/选择）
    bar.addEventListener('pointerdown', e => e.preventDefault());
    bar.addEventListener('click', e => {
        const keyEl = e.target.closest('.key');
        if (keyEl && keyEl.dataset.key) onKey && onKey(keyEl.dataset.key);
    });

    // ---------- 状态应用 ----------
    const toggleBtn = document.getElementById('keypadToggle');

    function apply() {
        document.body.classList.toggle('keypad-visible', visible);
        syncReadOnly();
        if (toggleBtn) toggleBtn.classList.toggle('on', visible);
    }

    function syncReadOnly() {
        document.querySelectorAll('.expr-input').forEach(t => { t.readOnly = visible; });
    }

    function setVisible(v, { persist = false } = {}) {
        visible = v;
        if (persist) {
            pref = v ? 'on' : 'off';
            try { localStorage.setItem(KEYPAD_STORE_KEY, pref); } catch (e) { /* 忽略 */ }
        }
        apply();
    }

    function toggle() {
        hardwareSeen = false;   // 手动切换后重置自动判定状态
        setVisible(!visible, { persist: true });
    }

    if (toggleBtn) toggleBtn.addEventListener('click', toggle);

    // ---------- 初始状态 ----------
    if (pref === 'on') visible = true;
    else if (pref === 'off') visible = false;
    else visible = isTouchLikely();
    hardwareSeen = false;
    apply();

    // ---------- 实体键盘检测：有外接键盘则不弹虚拟键盘 ----------
    document.addEventListener('keydown', e => {
        if (!visible) return;               // 已隐藏无需处理
        if (pref === 'on') return;          // 用户手动强制开启，尊重选择
        if (!isHardwareKey(e)) return;      // 排除系统/IME 事件
        hardwareSeen = true;
        setVisible(false);
        onAutoHide && onAutoHide();
    }, true);

    // ---------- 触屏重新唤出：外接键盘断开后点一下输入框即恢复 ----------
    document.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'touch') return;
        if (pref === 'off') return;         // 用户手动关闭，不自动唤出
        if (pref === 'on') return;          // 用户手动开启，无需处理
        if (!hardwareSeen || visible) return;
        const target = e.target && e.target.closest ? e.target.closest('.expr-input') : null;
        if (!target) return;
        e.preventDefault();                 // 阻止默认聚焦（避免系统软键盘在 readonly 生效前弹出）
        setVisible(true);
        target.focus({ preventScroll: true });
    }, true);

    return {
        isVisible: () => visible,
        setVisible,
        toggle,
        syncReadOnly,
    };
}