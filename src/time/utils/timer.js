export function clearTimer(clearFn) {
    return id => {
        if (id) {
            clearFn(id);
            return null;
        }
        return id;
    };
}

// ===== 倒计时到点提示音 =====
// Web Audio 直接合成，不依赖音频文件；音量取适中值（0~1）。
// 音频上下文须在用户手势中创建/恢复，故在开始计时时预热，到点才能可靠发声。
const BEEP_OFFSETS = [0, 0.34, 0.68];
const TONE_FREQUENCY = 880;
const TONE_DURATION = 0.24;
const TONE_VOLUME = 0.2;

let alertAudioContext = null;

function getAlertAudioContext() {
    if (alertAudioContext) {
        return alertAudioContext;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
        return null;
    }
    try {
        alertAudioContext = new AudioCtor();
    } catch {
        alertAudioContext = null;
    }
    return alertAudioContext;
}

export function prepareTimerSound() {
    const context = getAlertAudioContext();
    if (context && context.state === 'suspended') {
        context.resume().catch(() => {});
    }
}

export function playTimerSound() {
    const context = getAlertAudioContext();
    if (!context) {
        return;
    }

    const playBeeps = () => {
        const startAt = context.currentTime + 0.03;
        for (const offset of BEEP_OFFSETS) {
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.type = 'sine';
            oscillator.frequency.value = TONE_FREQUENCY;
            gain.gain.setValueAtTime(0.0001, startAt + offset);
            gain.gain.exponentialRampToValueAtTime(TONE_VOLUME, startAt + offset + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + TONE_DURATION);
            oscillator.connect(gain).connect(context.destination);
            oscillator.start(startAt + offset);
            oscillator.stop(startAt + offset + TONE_DURATION + 0.02);
        }
    };

    if (context.state === 'suspended') {
        context
            .resume()
            .then(playBeeps)
            .catch(() => {});
        return;
    }
    playBeeps();
}
