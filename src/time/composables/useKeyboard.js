const SHORTCUT_TOAST_DURATION_MS = 1500;

export function useKeyboard(ctx) {
    function cycleMode(direction) {
        if (!ctx.modes || !ctx.currentMode) {
            return;
        }
        const currentIndex = ctx.modes.indexOf(ctx.currentMode.value);
        const nextIndex =
            direction === 'next'
                ? (currentIndex + 1) % ctx.modes.length
                : (currentIndex - 1 + ctx.modes.length) % ctx.modes.length;
        ctx.setMode(ctx.modes[nextIndex]);
    }

    function getModeLabel() {
        const labels = {
            digital: '数字时钟',
            flip: '翻页时钟',
            stopwatch: '秒表',
            timer: '计时器',
        };
        return labels[ctx.currentMode?.value] || '';
    }

    function getThemeLabel() {
        // 「自动」不是一套配色，单独提示
        if (ctx.isAutoTheme?.value) {
            return '自动';
        }
        const theme = ctx.themes?.find(t => t.id === ctx.currentTheme?.value);
        return theme ? theme.label : '配色';
    }

    function getShortcutLabel(shortcut) {
        return typeof shortcut.label === 'function' ? shortcut.label() : shortcut.label;
    }

    const SHARED_SHORTCUTS = {
        t: {
            action: () => {
                ctx.toggleTheme();
            },
            label: getThemeLabel,
            toast: true,
        },
        h: {
            action: () => {
                ctx.toggleToolbar();
            },
            label: () => (ctx.showToolbar?.value ? '显示工具栏' : '隐藏工具栏'),
            toast: true,
        },
        F11: {
            action: e => {
                e.preventDefault();
                ctx.toggleFullscreen();
            },
            label: () => (ctx.isFullscreen?.value ? '退出全屏' : '进入全屏'),
            // 全屏状态异步变化，按动作前的状态生成提示
            labelBefore: true,
            toast: true,
        },
        ArrowLeft: {
            action: () => {
                cycleMode('prev');
            },
            label: () => getModeLabel(),
            toast: true,
        },
        ArrowRight: {
            action: () => {
                cycleMode('next');
            },
            label: () => getModeLabel(),
            toast: true,
        },
    };

    // 字体只有翻页模式不提供（翻页数字固定用 FlipClockFont），
    // 故 F 键不进 SHARED_SHORTCUTS，只在数字 / 秒表 / 计时器三套里挂载。
    const FONT_SHORTCUT = {
        action: () => {
            ctx.toggleFont();
        },
        label: () => ctx.fonts?.[ctx.currentFontIndex?.value]?.name || '字体',
        toast: true,
    };

    const DIGITAL_SHORTCUTS = {
        f: FONT_SHORTCUT,
        s: {
            action: () => {
                ctx.toggleSeconds();
            },
            label: () => (ctx.showSeconds?.value ? '显示秒' : '隐藏秒'),
            toast: true,
        },
        d: {
            action: () => {
                ctx.toggleDate();
            },
            label: () => (ctx.showDate?.value ? '显示日期' : '隐藏日期'),
            toast: true,
        },
    };

    // 翻页模式不显示日期，故只保留秒的显隐
    const FLIP_SHORTCUTS = {
        s: DIGITAL_SHORTCUTS.s,
    };

    const STOPWATCH_SHORTCUTS = {
        f: FONT_SHORTCUT,
        s: {
            action: () => {
                ctx.toggleStopwatchSeconds();
            },
            label: () => (ctx.showStopwatchSeconds?.value ? '显示秒' : '隐藏秒'),
            toast: true,
        },
        ' ': {
            action: () => {
                if (ctx.stopwatchIsRunning?.value) {
                    ctx.stopwatchPause();
                } else {
                    ctx.stopwatchStart();
                }
            },
            label: () =>
                ctx.stopwatchIsRunning?.value
                    ? '暂停'
                    : ctx.stopwatchIsReset?.value
                      ? '开始'
                      : ctx.stopwatchIsMaxed?.value
                        ? '已达上限'
                        : '继续',
            labelBefore: true,
            toast: true,
        },
        r: {
            action: () => {
                ctx.stopwatchReset();
            },
            label: '重置',
            toast: true,
        },
    };

    const TIMER_SHORTCUTS = {
        f: FONT_SHORTCUT,
        ' ': {
            action: () => {
                if (ctx.timerIsRunning?.value) {
                    ctx.timerPause();
                } else {
                    ctx.timerStart();
                }
            },
            label: () =>
                ctx.timerIsRunning?.value
                    ? '暂停'
                    : ctx.timerIsReset?.value
                      ? '开始'
                      : ctx.timerIsFinished?.value
                        ? '重新开始'
                        : '继续',
            labelBefore: true,
            toast: true,
        },
        r: {
            action: () => {
                ctx.timerReset();
            },
            label: '重置',
            toast: true,
        },
    };

    function handleKeydown(e) {
        const target = e.target;
        const isInputFocused =
            target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
        const isInsideOverlay = target?.closest?.(
            '[role="dialog"], [role="menu"], [aria-modal="true"]'
        );

        if (
            isInputFocused ||
            isInsideOverlay ||
            document.querySelector('[aria-modal="true"]') ||
            e.ctrlKey ||
            e.altKey ||
            e.metaKey ||
            e.repeat
        ) {
            return;
        }

        const key = e.key;
        const modeShortcuts =
            ctx.currentMode?.value === 'stopwatch'
                ? STOPWATCH_SHORTCUTS
                : ctx.currentMode?.value === 'timer'
                  ? TIMER_SHORTCUTS
                  : ctx.currentMode?.value === 'flip'
                    ? FLIP_SHORTCUTS
                    : DIGITAL_SHORTCUTS;
        const activeShortcuts = { ...SHARED_SHORTCUTS, ...modeShortcuts };
        const shortcut = activeShortcuts[key] || activeShortcuts[e.code];

        if (shortcut) {
            e.preventDefault();
            const labelBefore = shortcut.labelBefore ? getShortcutLabel(shortcut) : null;
            shortcut.action(e);
            if (shortcut.toast) {
                const label = shortcut.labelBefore ? labelBefore : getShortcutLabel(shortcut);
                const displayKey =
                    key === 'ArrowLeft'
                        ? '←'
                        : key === 'ArrowRight'
                          ? '→'
                          : key === ' '
                            ? 'Space'
                            : key.toUpperCase();
                ctx.showToast(`${label} (${displayKey})`, SHORTCUT_TOAST_DURATION_MS);
            }
        }
    }

    function start() {
        document.addEventListener('keydown', handleKeydown);
    }

    function stop() {
        document.removeEventListener('keydown', handleKeydown);
    }

    return { start, stop };
}
