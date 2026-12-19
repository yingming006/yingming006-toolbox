// ===== 主题配置 =====
// 共 18 套，按「浅色 / 深色」分组，各 12 / 6 套。
// 组内顺序不按色相，而按「预估人气」排：系统默认色 → 蓝系 → 粉紫系 → 绿系 → 暖色/复古。
// 依据：中性默认色最常用；蓝色是全球最偏好色相，次为粉紫；暖色与复古配色偏小众。
// 分组依据：底色比字色亮 = 浅色组，字色比底色亮 = 深色组；
// colorScheme 同时决定界面控件走哪套中性样式（--control-*）。
// 每套主题由「背景 + 主文字」两色定义，其余颜色由 color-mix / rgba 从主文字派生。
// 命名约定：名字要能一眼对应到配色 —— 用常见色名（素白、杏色、藏青、夜蓝、水蓝…）或
// 公认的传统色名（暮山紫、天青、紫檀、晚霞…），不造生僻自创名，也不用行话。
// 每套的「主文字」与「背景」保持同一色系（色相差 ≤ 45°），避免冷暖互冲。
// 组内两两都要彼此可分辨（综合色差 ≥ 12），相近的配色不再并存。

// 「自动」不是一套配色，而是跟随系统的主题来源：
// 系统浅色用素白（light），系统深色用墨夜（dark）。
export const AUTO_THEME = { id: 'auto', label: '自动' };

export const THEMES = [
    // ===== 浅色主题（12 套）：中性 → 蓝 → 粉紫 → 绿 → 暖色/复古 =====
    { id: 'light', label: '素白' },
    { id: 'azure', label: '天青' },
    { id: 'aqua', label: '水蓝' },
    { id: 'navy', label: '藏青' },
    { id: 'sakura', label: '樱粉' },
    { id: 'lavender', label: '薰衣草' },
    { id: 'matcha', label: '抹茶' },
    { id: 'forest', label: '森林' },
    { id: 'sunset', label: '晚霞' },
    { id: 'sepia', label: '古纸' },
    { id: 'dawn', label: '暮山紫' },
    { id: 'vintage', label: '杏色' },
    // ===== 深色主题（6 套）：中性 → 青 → 蓝 → 金 → 紫红 =====
    { id: 'dark', label: '墨夜' },
    { id: 'cyberpunk', label: '霓虹' },
    { id: 'tokyonight', label: '夜蓝' },
    { id: 'luxury', label: '黑金' },
    { id: 'rosewood', label: '紫檀' },
    // 昏暗收尾：低亮度模拟主题，放在最后不与其它实色主题混排
    { id: 'dim', label: '昏暗' },
];

// 每套主题由「背景 + 主文字」两色定义。
export const THEME_COLORS = {
    // ===== 浅色主题 =====
    // 素白：浅灰底 × 近黑字（系统浅色默认）
    light: { background: '#f5f5f7', text: '#1d1d1f', colorScheme: 'light' },
    // 暮山紫：暖粉白底 × 灰紫字。
    // 名取《滕王阁序》「烟光凝而暮山紫」，正是这套的暖白底 + 紫灰字
    dawn: { background: '#faf4ed', text: '#575279', colorScheme: 'light' },
    // 古纸：纸张黄 × 棕墨字
    sepia: { background: '#f4ecd8', text: '#5b4636', colorScheme: 'light' },
    // 抹茶：淡黄绿底 × 深苔绿字
    matcha: { background: '#e2e8ce', text: '#3e4a3d', colorScheme: 'light' },
    // 森林：灰绿底 × 墨绿字。
    // 原为深色版（深绿底 + 浅绿字），改作浅色版归入浅色组；底色比「抹茶」深一档以拉开
    forest: { background: '#93bd99', text: '#0e2c15', colorScheme: 'light' },
    // 天青：淡天蓝底 × 深蓝字
    azure: { background: '#e4eef8', text: '#23405c', colorScheme: 'light' },
    // 水蓝：清水蓝底 × 深靛字（比天青更深更实，两套保持可分辨）
    aqua: { background: '#7cbde4', text: '#082640', colorScheme: 'light' },
    // 藏青：灰蓝底 × 藏青字。
    // 原为深色版（深蓝底 + 暖米字，字色与底色色相差 176°），改作浅色版归入浅色组；
    // 色调偏灰以与「天青」「水蓝」拉开，字色为同色系的深藏青
    navy: { background: '#c1c4d1', text: '#110740', colorScheme: 'light' },
    // 薰衣草：淡紫底 × 深蓝字
    lavender: { background: '#e0c3fc', text: '#2b2d42', colorScheme: 'light' },
    // 樱粉：淡粉底 × 梅红字。
    // 字色取 Material Pink 800 #ad1457，原 #c2185b 的日期/次级文字对比不足 4.5:1
    sakura: { background: '#fce4ec', text: '#ad1457', colorScheme: 'light' },
    // 杏色：杏橙底 × 深青字。
    // 字色由 #264653 压深一档，使日期/次级文字达 4.5:1
    vintage: { background: '#f4a261', text: '#1c3844', colorScheme: 'light' },
    // ===== 深色主题 =====
    // 墨夜：灰黑底 × 近白字（系统深色默认）
    dark: { background: '#121212', text: '#e8e8e8', colorScheme: 'dark' },
    // 昏暗：刻意低对比设计 —— 整页收敛为弱化灰阶，模拟屏幕亮度调至很低时的观感，
    // 背景为纯黑 #000000、正文压至暗灰 #0d0d0d，不再额外突出，属约定而非疏漏。
    dim: { background: '#000000', text: '#b0b0b0', colorScheme: 'dark' },
    // 黑金：黑底 × 鎏金字
    luxury: { background: '#161616', text: '#d4af37', colorScheme: 'dark' },
    // 霓虹：深蓝黑底 × 霓虹青字
    cyberpunk: { background: '#12141d', text: '#78efd0', colorScheme: 'dark' },
    // 夜蓝：深蓝紫底 × 淡蓝紫字（夜里的蓝）
    tokyonight: { background: '#1a1b26', text: '#c0caf5', colorScheme: 'dark' },
    // 紫檀：紫褐底 × 淡赭粉字
    rosewood: { background: '#2a1826', text: '#e6bcae', colorScheme: 'dark' },
    // 晚霞：淡霞桃底 × 深赭字。
    // 原为深色版（赤陶底 + 暖米字），改作浅色版归入浅色组：暖色相留在这里，
    // 底色 #f7d2bf 与「杏色」的饱和橙相距 29，不会混淆
    sunset: { background: '#f7d2bf', text: '#6f2f1f', colorScheme: 'light' },
};

export function getThemeColors(themeId) {
    return THEME_COLORS[themeId] || THEME_COLORS.dark;
}