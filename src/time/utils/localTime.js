const localFormatter = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
});

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export function getLocalTimeParts(date = new Date()) {
    const parts = Object.fromEntries(
        localFormatter.formatToParts(date).map(part => [part.type, part.value])
    );
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);

    return {
        hours: parts.hour,
        minutes: parts.minute,
        seconds: parts.second,
        year,
        month,
        day,
        weekDay: WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()],
    };
}
