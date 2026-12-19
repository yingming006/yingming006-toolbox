import { ref, readonly } from 'vue';
import { getLunar } from '../utils/lunar.js';
import { pad2 } from '../utils/format.js';
import { getLocalTimeParts } from '../utils/localTime.js';
import { clearTimer } from '../utils/timer.js';
import { useVisibilityChange } from './useVisibilityChange.js';

export function useClock() {
    const initialParts = getLocalTimeParts();

    const timeParts = ref({
        hours: initialParts.hours,
        minutes: initialParts.minutes,
        seconds: initialParts.seconds,
    });

    const dateParts = ref({
        year: String(initialParts.year),
        month: String(initialParts.month),
        day: String(initialParts.day),
        lunarText: '',
        weekDay: initialParts.weekDay,
    });

    let timeTimer = null;
    let lastDay = '';
    let clockActive = false;

    const clearTimeoutId = clearTimer(clearTimeout);

    function computeDateKey(year, month, day) {
        return `${year}-${pad2(month)}-${pad2(day)}`;
    }

    function updateTimeValues() {
        const now = new Date();
        const parts = getLocalTimeParts(now);
        timeParts.value = {
            hours: parts.hours,
            minutes: parts.minutes,
            seconds: parts.seconds,
        };
        updateDateValues(parts);

        scheduleNextTimeUpdate();
    }

    function scheduleNextTimeUpdate() {
        const delay = 1000 - (Date.now() % 1000);
        timeTimer = setTimeout(updateTimeValues, delay);
    }

    function updateDateValues(parts) {
        const { year, month, day, weekDay } = parts;
        const dateKey = computeDateKey(year, month, day);

        if (dateKey !== lastDay) {
            lastDay = dateKey;
            const lunar = getLunar(new Date(year, month - 1, day, 12));
            dateParts.value = {
                year: String(year),
                month: String(month),
                day: String(day),
                lunarText: `${lunar.monthInChinese}月${lunar.dayInChinese}`,
                weekDay,
            };
        }
    }

    function handleVisibilityChange() {
        if (clockActive && document.visibilityState === 'visible') {
            timeTimer = clearTimeoutId(timeTimer);
            updateTimeValues();
        }
    }

    function startClock() {
        clockActive = true;
        timeTimer = clearTimeoutId(timeTimer);
        updateTimeValues();
    }

    function stopClock() {
        clockActive = false;
        timeTimer = clearTimeoutId(timeTimer);
    }

    useVisibilityChange(handleVisibilityChange);

    return {
        timeParts: readonly(timeParts),
        dateParts: readonly(dateParts),
        startClock,
        stopClock,
    };
}
