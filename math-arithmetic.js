(function (root) {
    'use strict';
    const dailyCount = 20;
    const answer = (label, value, format, expression = '') => ({ label, value: String(value), format, expression });
    const integer = (label, value, expression) => answer(label, value, 'integer', expression);
    const decimal = (n, places) => {
        const digits = String(n).padStart(places + 1, '0');
        return digits.slice(0, -places) + '.' + digits.slice(-places);
    };
    const today = (now = Date.now()) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);

    function makeSet(day, user, options) {
        let seed = 2166136261;
        const seedKey = day + ':' + user + (options ? ':' + options.round : '');
        for (const char of seedKey) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
        const pick = (min, max) => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return min + Math.floor(seed / 4294967296 * (max - min + 1));
        };
        const makeRound = () => {
            const a = pick(12, options ? 199 : 89) * (pick(0, 1) ? -1 : 1), tens = pick(2, 8) * 10, ones = pick(2, 9);
            const multiplicand = a < 0 ? `(${a})` : String(a);
            const divisor = pick(3, 9), quotientTens = pick(2, 8) * 10, quotientOnes = pick(2, 9);
            const dividend = divisor * (quotientTens + quotientOnes);
            const x = pick(13, options ? 95 : 48), y = pick(12, options ? 88 : 37), d = pick(3, options ? 29 : 9), q = pick(12, options ? 99 : 43);
            const xPlaces = pick(1, 2), yPlaces = pick(1, 2), productPlaces = xPlaces + yPlaces;
            const f = pick(2, options ? 12 : 5), g = f + pick(2, options ? 13 : 5), h = pick(2, options ? 12 : 5), j = h + pick(2, options ? 13 : 6);
            if (options) {
                const line = (...parts) => parts;
                const task = (title, prompt, lines) => ({
                    title, prompt, lines, steps: lines.flat().filter(part => typeof part !== 'string')
                });
                return [
                    task('정수 곱셈', `${multiplicand} × ${tens + ones}`, [
                        line(`${multiplicand} × ${tens} = `, integer('십의 자리 부분곱', a * tens)),
                        line(`${multiplicand} × ${ones} = `, integer('일의 자리 부분곱', a * ones)),
                        line(`(${multiplicand} × ${tens}) + (${multiplicand} × ${ones}) = `, integer('곱', a * (tens + ones)))
                    ]),
                    task('정수 나눗셈', `${dividend} ÷ ${divisor}`, [
                        line(`${dividend} − (${divisor} × ${quotientTens}) = `, integer('빼고 남은 수', divisor * quotientOnes)),
                        line(`${quotientTens} + (${dividend} − ${divisor * quotientTens}) ÷ ${divisor} = `, integer('몫', quotientTens + quotientOnes))
                    ]),
                    task('소수 곱셈', `${decimal(x, xPlaces)} × ${decimal(y, yPlaces)}`, [
                        line(`${x} × ${y} = `, integer('정수로 계산한 곱', x * y)),
                        line(`(${x} × ${y}) ÷ ${10 ** productPlaces} = `, answer('소수로 쓴 곱', decimal(x * y, productPlaces), 'decimal'))
                    ]),
                    task('소수 나눗셈', `${decimal(d * q, 2)} ÷ ${decimal(d, 1)}`, [
                        line('= ', answer('10배 한 나뉘는 수', decimal(d * q, 1), 'decimal'), ' ÷ ', integer('10배 한 나누는 수', d)),
                        line('= ', answer('몫', decimal(q, 1), 'decimal'))
                    ]),
                    task('분수 곱셈', `${f}/${g} × ${h}/${j}`, [
                        line(`${f} × ${h} = `, integer('분자', f * h), `, ${g} × ${j} = `, integer('분모', g * j)),
                        line(`(${f} × ${h})/(${g} × ${j}) = `, answer('분수로 쓴 곱', `${f * h}/${g * j}`, 'fraction'))
                    ]),
                    task('분수 나눗셈', `${f}/${g} ÷ ${h}/${j}`, [
                        line(`= ${f}/${g} × `, answer('나누는 수의 역수', `${j}/${h}`, 'fraction')),
                        line('= ', answer('분수로 쓴 몫', `${f * j}/${g * h}`, 'fraction'))
                    ])
                ];
            }
            return [
                { title: '정수 곱셈', prompt: `${multiplicand} × ${tens + ones}`, steps: [
                    integer('십의 자리 부분곱', a * tens, `${multiplicand} × ${tens} =`),
                    integer('일의 자리 부분곱', a * ones, `${multiplicand} × ${ones} =`),
                    integer('두 부분곱을 더한 답', a * (tens + ones), '① + ② =')] },
                { title: '정수 나눗셈', prompt: `${dividend} ÷ ${divisor}`, steps: [
                    integer(`몫의 십의 자리 숫자`, quotientTens / 10),
                    integer('십의 자리 몫에 해당하는 양', divisor * quotientTens, `${divisor} × (① × 10) =`),
                    integer('빼고 남은 수', divisor * quotientOnes, `${dividend} − ② =`),
                    integer('몫', quotientTens + quotientOnes, `① × 10 + (③ ÷ ${divisor}) =`)] },
                { title: '소수 곱셈', prompt: `${decimal(x, xPlaces)} × ${decimal(y, yPlaces)}`, steps: [
                    integer('소수점을 빼고 계산한 곱', x * y, `${x} × ${y} =`), integer('두 수의 소수 자릿수 합', productPlaces),
                    answer('①의 오른쪽 끝에서 왼쪽으로 ②자리 옮겨 소수점 찍기', decimal(x * y, productPlaces), 'decimal')] },
                { title: '소수 나눗셈', prompt: `${decimal(d * q, 2)} ÷ ${decimal(d, 1)}`, steps: [
                    answer('10을 곱한 나뉘는 수', decimal(d * q, 1), 'decimal', `${decimal(d * q, 2)} × 10 =`),
                    integer('10을 곱한 나누는 수', d, `${decimal(d, 1)} × 10 =`),
                    answer('몫', decimal(q, 1), 'decimal', '① ÷ ② =')] },
                { title: '분수 곱셈', prompt: `${f}/${g} × ${h}/${j}`, steps: [
                    integer('약분하기 전 분자', f * h, `${f} × ${h} =`), integer('약분하기 전 분모', g * j, `${g} × ${j} =`),
                    answer('분수로 쓴 답', `${f * h}/${g * j}`, 'fraction', '①/② =')] },
                { title: '분수 나눗셈', prompt: `${f}/${g} ÷ ${h}/${j}`, steps: [
                    integer('뒤집은 나누는 수의 분자', j), integer('뒤집은 나누는 수의 분모', h),
                    integer('곱셈으로 바꾼 뒤 약분하기 전 분자', f * j, `${f} × ① =`),
                    integer('곱셈으로 바꾼 뒤 약분하기 전 분모', g * h, `${g} × ② =`),
                    answer('분수로 쓴 몫', `${f * j}/${g * h}`, 'fraction', '③/④ =')] }
            ];
        };
        const tasks = [], seen = new Set(options?.exclude);
        const add = task => {
            if (seen.has(task.prompt)) return false;
            seen.add(task.prompt);
            tasks.push(task);
            return true;
        };
        const first = makeRound();
        first.forEach((initial, type) => {
            let candidate = initial;
            while (!add(candidate)) candidate = makeRound()[type];
        });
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
    function elapsed(startedAt, now) {
        return Number.isFinite(startedAt) && startedAt > 0 && now >= startedAt ? now - startedAt : null;
    }
    function results(state, now) {
        const firstCorrect = state.firstChecks.slice(0, dailyCount).filter(value => value === true).length;
        return {
            firstCorrect,
            total: dailyCount,
            firstAccuracy: Math.round(firstCorrect / dailyCount * 100),
            elapsedMs: elapsed(state.startedAt, now),
            partialTiming: state.partialTiming === true
        };
    }
    const api = { dailyCount, today, makeSet, check, elapsed, results };
    root.MathArithmetic = api;
    if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
