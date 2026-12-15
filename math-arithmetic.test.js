const { test } = require('node:test');
const assert = require('node:assert/strict');
const arithmetic = require('./math-arithmetic.js');

test('new rounds fill inline blanks with correct values and exclude previous prompts', () => {
    const day = '2026-12-15', user = 'learner';
    const exclude = arithmetic.makeSet(day, user).map(task => task.prompt);
    const number = text => {
        const [n, d] = text.replace(/[()]/g, '').split('/').map(Number);
        return d === undefined ? n : n / d;
    };
    for (let round = 2; round <= 31; round++) {
        const options = { round, exclude };
        const tasks = arithmetic.makeSet(day, user, options);
        assert.deepEqual(tasks, arithmetic.makeSet(day, user, options), 'resume uses the same questions');
        assert.equal(tasks.length, 20);
        assert.equal(new Set(tasks.map(task => task.title)).size, 6);
        for (const task of tasks) {
            assert(!exclude.includes(task.prompt), task.prompt);
            exclude.push(task.prompt);
            assert(task.lines.every(line => {
                const blanks = line.filter(part => typeof part !== 'string').length;
                return blanks >= 1 && blanks <= 2;
            }));
            assert.deepEqual(task.lines.flat().filter(part => typeof part !== 'string'), task.steps);
            const [a, op, b] = task.prompt.split(' ');
            const expected = op === '×' ? number(a) * number(b) : number(a) / number(b);
            assert(Math.abs(number(task.steps.at(-1).value) - expected) < 1e-10);
            assert(arithmetic.check(task.steps, task.steps.map(step => step.value)).every(Boolean));
        }
    }
});

test('records first-try accuracy and elapsed time independently, without inventing legacy time', () => {
    const state = {firstChecks:[...Array(17).fill(true),false,false,false],startedAt:1000};
    assert.deepEqual(arithmetic.results(state, 64000), {
        firstCorrect:17,total:20,firstAccuracy:85,elapsedMs:63000,partialTiming:false
    });
    assert.equal(arithmetic.results({...state,startedAt:undefined},64000).elapsedMs,null);
    assert.equal(arithmetic.results(state,999).elapsedMs,null);
    assert.equal(arithmetic.results({...state,partialTiming:true},64000).partialTiming,true);
});

test('daily practice is stable in Korea and covers all six operations', () => {
    const day = arithmetic.today(Date.parse('2026-12-10T15:00:00Z'));
    assert.equal(day, '2026-12-11');
    const set = arithmetic.makeSet(day, 'learner');
    assert.deepEqual(set, arithmetic.makeSet(day, 'learner'));
    assert.notDeepEqual(set, arithmetic.makeSet('2026-12-12', 'learner'));
    assert.equal(set.length, 20);
    assert.deepEqual(set.slice(0,6).map(item => item.title), ['정수 곱셈', '정수 나눗셈', '소수 곱셈', '소수 나눗셈', '분수 곱셈', '분수 나눗셈']);
    const extras = date => arithmetic.makeSet(date, 'learner').slice(-2).map(item=>item.title);
    assert.equal(new Set(['2026-12-11','2026-12-12','2026-12-13'].flatMap(extras)).size, 6);
});

test('answers and intermediate steps agree with the displayed numbers across daily sets', () => {
    const number = text => {
        const [n,d] = text.replace(/[()]/g, '').split('/').map(Number);
        return d === undefined ? n : n / d;
    };
    for (let i=1;i<=31;i++) {
        const set = arithmetic.makeSet('2026-12-'+String(i).padStart(2,'0'), 'learner');
        const [,div,,,fm,fd] = set;
        assert.equal(set.length,20);
        assert.equal(new Set(set.map(task=>task.prompt)).size,20);
        const counts=new Map();
        for (const task of set) {
            counts.set(task.title,(counts.get(task.title)||0)+1);
            const [a,op,b] = task.prompt.split(' ');
            const expected = op === '×' ? number(a)*number(b) : number(a)/number(b);
            const values = task.steps.map(step => step.value);
            assert(Math.abs(number(values.at(-1))-expected)<1e-10, task.prompt);
            assert(arithmetic.check(task.steps, values).every(Boolean), task.prompt);
            assert(!arithmetic.check(task.steps, ['', ...values.slice(1)])[0], task.prompt);
        }
        assert.deepEqual([...counts.values()].sort(),[3,3,3,3,4,4]);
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
