const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('all science units deliver three fresh ten-question practice quizzes', () => {
    const reports = [];
    const user = 'science-practice-test';
    const context = vm.createContext({ console, SmartStudy: {
        LocalRepository: { listReports: () => reports, getActiveUser: () => user }
    } });
    context.window = context;
    const load = file => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
    for (const file of ['ScienceData.js', 'ScienceLifeEarthExpansion.js', 'SciencePhysicalExpansion.js', 'quiz-exposure.js', 'science-policy.js']) load(file);
    const units = context.ScienceData.units;
    assert.equal(units.length, 32);
    const originals = units.map(unit => JSON.stringify(unit.questions));
    const originalCounts = units.map(unit => unit.questions.length);
    const html = fs.readFileSync('science.html', 'utf8');
    const cache = fs.readFileSync('service-worker.js', 'utf8');
    const scripts = [...html.matchAll(/src="(SciencePractice30[AB]\.js[^"]*)"/g)].map(match => match[1]);
    assert.equal(scripts.length, 2);
    for (const url of scripts) {
        assert(cache.includes("'./" + url + "'"), url + ' must work offline');
        assert(html.indexOf(url) > html.indexOf('SciencePhysicalExpansion.js'));
        assert(html.indexOf(url) < html.indexOf('science-app.js'));
        load(url.split('?')[0]);
    }
    assert.equal(units.reduce((n, unit) => n + unit.questions.length, 0), 960);
    for (const [index, unit] of units.entries()) {
        assert.equal(unit.questions.length, 30, unit.id);
        assert.equal(JSON.stringify(unit.questions.slice(0, originalCounts[index])), originals[index], unit.id);
        assert.equal(new Set(unit.questions.map(q => q.question.normalize('NFKC').replace(/\s+/g, ''))).size, 30, unit.id);
        for (const q of unit.questions) {
            assert.equal(new Set(q.choices).size, 4, q.id);
            assert.equal(q.choices[q.answerIndex], q.correctAnswer, q.id);
            assert(unit.lessons.some(lesson => lesson.id === q.lessonId), q.id);
            assert(q.explanation && q.sourceRefs.length, q.id);
        }
        const seen = new Set();
        for (let round = 1; round <= 3; round++) {
            const selected = context.SciencePolicy.selectQuestions(user, unit, 10);
            assert.equal(selected.items.length, 10);
            assert.equal(selected.freshCount, 10);
            assert.equal(selected.reviewRequired, false);
            for (const q of selected.items) {
                assert.equal(q.unitId, unit.id);
                assert(!seen.has(q.id), q.id + ' repeated on round ' + round);
                seen.add(q.id);
            }
            reports.push({
                userId: user, sessionId: unit.id + '-' + round, subject: 'science',
                date: Date.now(), totalQuestions: 10,
                metadata: { initialAttempts: selected.items.map(q => ({
                    questionId: q.id, question: q.question, correct: true,
                    correctAnswer: q.correctAnswer, givens: q.givens, exposure: q.exposure, round: 1
                })) }
            });
        }
        assert.equal(seen.size, 30);
    }
    for (const url of scripts) load(url.split('?')[0]);
    assert(units.every(unit => unit.questions.length === 30), 'loading expansions twice must be harmless');
});
