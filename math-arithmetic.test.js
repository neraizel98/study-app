const { test } = require('node:test');
const assert = require('node:assert/strict');
const arithmetic = require('./math-arithmetic.js');

test('daily practice is stable in Korea and covers all six operations', () => {
    const day = arithmetic.today(Date.parse('2026-12-10T15:00:00Z'));
    assert.equal(day, '2026-12-11');
    const set = arithmetic.makeSet(day, 'learner');
    assert.deepEqual(set, arithmetic.makeSet(day, 'learner'));
    assert.notDeepEqual(set, arithmetic.makeSet('2026-12-12', 'learner'));
    assert.deepEqual(set.map(item => item.title), ['정수 곱셈', '정수 나눗셈', '소수 곱셈', '소수 나눗셈', '분수 곱셈', '분수 나눗셈']);
});

test('answers and intermediate steps agree with the displayed numbers across daily sets', () => {
    const number = text => {
        const [n,d] = text.replace(/[()]/g, '').split('/').map(Number);
        return d === undefined ? n : n / d;
    };
    for (let i=1;i<=31;i++) {
        const [mul, div, dm, dd, fm, fd] = arithmetic.makeSet('2026-12-'+String(i).padStart(2,'0'), 'learner');
        for (const task of [mul,div,dm,dd,fm,fd]) {
            const [a,op,b] = task.prompt.split(' ');
            const expected = op === '×' ? number(a)*number(b) : number(a)/number(b);
            const values = task.steps.map(step => step.value);
            assert(Math.abs(number(values.at(-1))-expected)<1e-10, task.prompt);
            assert(arithmetic.check(task.steps, values).every(Boolean), task.prompt);
            assert(!arithmetic.check(task.steps, ['', ...values.slice(1)])[0], task.prompt);
        }
        const quotient = Number(div.steps.at(-1).value);
        const [dividend,,divisor] = div.prompt.split(' ').map(Number);
        assert.equal(Number(div.steps[1].value), Math.floor(quotient/10)*10*divisor);
        assert.equal(Number(div.steps[2].value), dividend-Number(div.steps[1].value));
        const [n,d] = fd.prompt.split(' ').at(-1).split('/');
        assert.equal(fd.steps[0].value,d);
        assert.equal(fd.steps[1].value,n);
        const [num,den] = fm.steps.at(-1).value.split('/').map(Number);
        assert(arithmetic.check(fm.steps,[num,den,`${2*num}/${2*den}`]).every(Boolean));
        assert(!arithmetic.check(fm.steps,[num,den,'1/0']).at(-1));
    }
});
