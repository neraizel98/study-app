(function (root) {
    'use strict';
    const dailyCount = 20;
    const integer = (label, value) => ({ label, value: String(value), format: 'integer' });
    const answer = (label, value, format) => ({ label, value: String(value), format });
    const decimal = (n, places) => {
        const digits = String(n).padStart(places + 1, '0');
        return digits.slice(0, -places) + '.' + digits.slice(-places);
    };
    const today = (now = Date.now()) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);

    function makeSet(day, user) {
        let seed = 2166136261;
        for (const char of day + ':' + user) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
        const pick = (min, max) => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return min + Math.floor(seed / 4294967296 * (max - min + 1));
        };
        const makeRound = () => {
            const a = pick(12, 89) * (pick(0, 1) ? -1 : 1), tens = pick(2, 8) * 10, ones = pick(2, 9);
            const multiplicand = a < 0 ? `(${a})` : String(a);
            const divisor = pick(3, 9), quotientTens = pick(2, 8) * 10, quotientOnes = pick(2, 9);
            const dividend = divisor * (quotientTens + quotientOnes);
            const x = pick(13, 48), y = pick(12, 37), d = pick(3, 9), q = pick(12, 43);
            const xPlaces = pick(1, 2), yPlaces = pick(1, 2), productPlaces = xPlaces + yPlaces;
            const f = pick(2, 5), g = f + pick(2, 5), h = pick(2, 5), j = h + pick(2, 6);
            return [
                { title: '정수 곱셈', prompt: `${multiplicand} × ${tens + ones}`, steps: [
                    integer(`${multiplicand} × ${tens}의 부분곱`, a * tens), integer(`${multiplicand} × ${ones}의 부분곱`, a * ones),
                    integer('두 부분곱을 더한 답', a * (tens + ones))] },
                { title: '정수 나눗셈', prompt: `${dividend} ÷ ${divisor}`, steps: [
                    integer(`몫의 십의 자리 숫자`, quotientTens / 10),
                    integer(`나누는 수 × (몫의 십의 자리 숫자 × 10)`, divisor * quotientTens),
                    integer(`위 곱을 ${dividend}에서 뺀 나머지`, divisor * quotientOnes),
                    integer('몫', quotientTens + quotientOnes)] },
                { title: '소수 곱셈', prompt: `${decimal(x, xPlaces)} × ${decimal(y, yPlaces)}`, steps: [
                    integer(`소수점을 빼고 계산한 ${x} × ${y}`, x * y), integer('두 수의 소수 자릿수 합', productPlaces),
                    answer('소수점을 찍은 답', decimal(x * y, productPlaces), 'decimal')] },
                { title: '소수 나눗셈', prompt: `${decimal(d * q, 2)} ÷ ${decimal(d, 1)}`, steps: [
                    answer('두 수에 10을 곱한 뒤의 나뉘는 수', decimal(d * q, 1), 'decimal'),
                    integer('두 수에 10을 곱한 뒤의 나누는 수', d),
                    answer('몫', decimal(q, 1), 'decimal')] },
                { title: '분수 곱셈', prompt: `${f}/${g} × ${h}/${j}`, steps: [
                    integer('약분하기 전 분자', f * h), integer('약분하기 전 분모', g * j),
                    answer('분수로 쓴 답', `${f * h}/${g * j}`, 'fraction')] },
                { title: '분수 나눗셈', prompt: `${f}/${g} ÷ ${h}/${j}`, steps: [
                    integer('뒤집은 나누는 수의 분자', j), integer('뒤집은 나누는 수의 분모', h),
                    integer('곱셈으로 바꾼 뒤 약분하기 전 분자', f * j), integer('곱셈으로 바꾼 뒤 약분하기 전 분모', g * h),
                    answer('분수로 쓴 몫', `${f * j}/${g * h}`, 'fraction')] }
            ];
        };
        const tasks = [], seen = new Set();
        const add = task => {
            if (seen.has(task.prompt)) return false;
            seen.add(task.prompt);
            tasks.push(task);
            return true;
        };
        const first = makeRound();
        first.forEach(add);
        const typeCount = first.length;
        const extraStart = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) % typeCount;
        for (let offset = typeCount; offset < dailyCount; offset += typeCount) {
            const round = makeRound();
            const full = dailyCount - offset >= typeCount;
            for (let i = 0; i < Math.min(typeCount, dailyCount - offset); i++) {
                const type = full ? i : (extraStart + i * 3) % typeCount;
                let task = round[type];
                while (!add(task)) task = makeRound()[type];
            }
        }
        return tasks;
    }

    function rational(value, format) {
        const s = String(value).trim().replace(/^−/, '-');
        if (s.length > 32) return null;
        if (format === 'integer') return /^[+-]?\d+$/.test(s) ? [BigInt(s), 1n] : null;
        if (format === 'fraction') {
            const match = /^(\d+)\s*\/\s*(\d+)$/.exec(s);
            if (match && BigInt(match[2])) return [BigInt(match[1]), BigInt(match[2])];
            return null;
        }
        if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return null;
        const [whole, digits = ''] = s.split('.');
        return [BigInt(whole + digits), 10n ** BigInt(digits.length)];
    }

    function check(steps, values) {
        return steps.map(({ value, format }, i) => {
            const expected = rational(value, format), typed = rational(values[i] ?? '', format);
            return Boolean(typed && typed[0] * expected[1] === expected[0] * typed[1]);
        });
    }
    const api = { dailyCount, today, makeSet, check };
    root.MathArithmetic = api;
    if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
