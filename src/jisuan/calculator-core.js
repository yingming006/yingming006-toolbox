function factory() {
    let BigCtor = null;

    function configureBig(big) {
        BigCtor = big;
        BigCtor.PE = 1000000;
        BigCtor.NE = -1000000;
        BigCtor.DP = 50;
        return BigCtor;
    }

    function getBig() {
        if (!BigCtor) {
            throw new Error('Big is not configured');
        }
        return BigCtor;
    }

    function formatThousand(str) {
        const parts = str.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return parts.join('.');
    }

    function getChineseUnit(str) {
        const Big = getBig();
        try {
            const num = new Big(str);
            const absNum = num.abs();

            if (absNum.lt(10000)) return '';

            let result = '';
            if (absNum.gte(1000000000000)) {
                let val = num.div(1000000000000);
                let formatted = val.toFixed(2);
                formatted = formatted.replace(/\.00$/, '');
                result = formatted + ' 万亿';
            } else if (absNum.gte(100000000)) {
                let val = num.div(100000000);
                let formatted = val.toFixed(2);
                formatted = formatted.replace(/\.00$/, '');
                result = formatted + ' 亿';
            } else if (absNum.gte(10000)) {
                let val = num.div(10000);
                let formatted = val.toFixed(2);
                formatted = formatted.replace(/\.00$/, '');
                result = formatted + ' 万';
            }
            return result;
        } catch (e) {
            return '';
        }
    }

    function trimTrailingEmptyExpressions(expressions) {
        const trimmed = expressions.slice();
        while (trimmed.length > 0 && String(trimmed[trimmed.length - 1]).trim() === '') {
            trimmed.pop();
        }
        return trimmed;
    }

    function restoreSavedExpressions(expressions, appendFilledRow, appendEmptyRow) {
        const restored = trimTrailingEmptyExpressions(Array.isArray(expressions) ? expressions : []);
        if (restored.length === 0) {
            return false;
        }
        restored.forEach(expr => appendFilledRow(expr));
        appendEmptyRow();
        return true;
    }

    function normalizeNumberString(numStr) {
        if (!numStr) {
            throw new Error('Invalid number');
        }

        let sign = 1;
        let index = 0;
        while (index < numStr.length && (numStr[index] === '+' || numStr[index] === '-')) {
            if (numStr[index] === '-') sign *= -1;
            index++;
        }

        const value = numStr.slice(index);
        if (!value) {
            throw new Error('Invalid number');
        }

        return sign < 0 ? '-' + value : value;
    }

    function parseBigValue(numStr) {
        const Big = getBig();
        return new Big(normalizeNumberString(numStr));
    }

    function isValueToken(token) {
        return token && typeof token === 'object' && typeof token.div === 'function';
    }

    function evaluateExpression(exprStr) {
        const Big = getBig();

        if (/\d\s+\d/.test(exprStr)) throw new Error('Invalid space between numbers');
        const str = exprStr.replace(/\s+/g, '')
            .replace(/×/g, '*').replace(/x/gi, '*').replace(/÷/g, '/').replace(/∕/g, '/').replace(/⁄/g, '/')
            .replace(/（/g, '(').replace(/）/g, ')')
            .replace(/，/g, ',').replace(/－/g, '-').replace(/−/g, '-')
            .replace(/(\d),(\d)/g, '$1$2');

        function parseTokens(s) {
            const tokens = [];
            let currentNumStr = '';

            for (let i = 0; i < s.length; i++) {
                const char = s[i];

                if (char === '(') {
                    if (currentNumStr && !/^[+-]+$/.test(currentNumStr)) {
                        throw new Error('Missing operator before parentheses');
                    }

                    let depth = 1;
                    let j = i + 1;
                    while (j < s.length && depth > 0) {
                        if (s[j] === '(') depth++;
                        else if (s[j] === ')') depth--;
                        j++;
                    }
                    if (depth !== 0) throw new Error('Mismatched parentheses');

                    const inner = s.substring(i + 1, j - 1);
                    let result = new Big(parseTokens(inner));

                    if (currentNumStr && /^[+-]+$/.test(currentNumStr)) {
                        const normalizedSign = normalizeNumberString(currentNumStr + '1');
                        if (normalizedSign[0] === '-') {
                            result = result.times(-1);
                        }
                        currentNumStr = '';
                    }

                    tokens.push(result);
                    i = j - 1;
                } else if (char === '%') {
                    if (currentNumStr) {
                        tokens.push(parseBigValue(currentNumStr).div(100));
                        currentNumStr = '';
                    } else if (tokens.length > 0 && isValueToken(tokens[tokens.length - 1])) {
                        tokens[tokens.length - 1] = tokens[tokens.length - 1].div(100);
                    } else {
                        throw new Error('Invalid percentage');
                    }
                } else if (['+', '-', '*', '/'].includes(char)) {
                    const isUnary = i === 0 || ['+', '-', '*', '/', '('].includes(s[i - 1]);
                    if (isUnary) {
                        if (char === '+') {
                            if (i !== 0) throw new Error('Invalid unary plus');
                            currentNumStr += char;
                        } else if (char === '-') {
                            currentNumStr += char;
                        } else {
                            throw new Error('Invalid operator placement');
                        }
                    } else {
                        if (currentNumStr) tokens.push(parseBigValue(currentNumStr));
                        tokens.push(char);
                        currentNumStr = '';
                    }
                } else {
                    currentNumStr += char;
                }
            }

            if (currentNumStr) tokens.push(parseBigValue(currentNumStr));
            if (tokens.length === 0 || ['+', '-', '*', '/'].includes(tokens[tokens.length - 1])) {
                throw new Error('Incomplete');
            }

            const nextTokens = [];
            for (let i = 0; i < tokens.length; i++) {
                if (tokens[i] === '*' || tokens[i] === '/') {
                    const op = tokens[i];
                    const left = nextTokens.pop();
                    const right = tokens[++i];
                    if (!isValueToken(left) || !isValueToken(right)) {
                        throw new Error('Invalid expression');
                    }
                    nextTokens.push(op === '*' ? left.times(right) : left.div(right));
                } else {
                    nextTokens.push(tokens[i]);
                }
            }

            let finalResult = nextTokens[0];
            for (let i = 1; i < nextTokens.length; i += 2) {
                const op = nextTokens[i];
                const right = nextTokens[i + 1];
                if (!isValueToken(finalResult) || !isValueToken(right)) {
                    throw new Error('Invalid expression');
                }
                if (op === '+') finalResult = finalResult.plus(right);
                else if (op === '-') finalResult = finalResult.minus(right);
                else throw new Error('Invalid expression');
            }

            return finalResult.toString();
        }

        return parseTokens(str);
    }

    return {
        configureBig,
        evaluateExpression,
        formatThousand,
        getChineseUnit,
        restoreSavedExpressions,
        trimTrailingEmptyExpressions,
    };
}

const api = factory();

// 浏览器全局挂载（兼容旧用法，正常入口走 ES Module 导入）
if (typeof globalThis !== 'undefined') {
    globalThis.CalculatorCore = api;
}

export const {
    configureBig,
    evaluateExpression,
    formatThousand,
    getChineseUnit,
    restoreSavedExpressions,
    trimTrailingEmptyExpressions,
} = api;
