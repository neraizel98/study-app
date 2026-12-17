const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('middle 3 science enters the normal quiz engine with three fresh rounds per unit', () => {
    const reports = [];
    const user = 'middle3-test';
    const context = vm.createContext({ SmartStudy: {
        LocalRepository: { listReports: () => reports, getActiveUser: () => user }
    } });
    context.window = context;
    const load = file => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
    for (const file of ['ScienceData.js', 'ScienceLifeEarthExpansion.js', 'SciencePhysicalExpansion.js',
        'science-extension-models.js', 'science-models.js', 'quiz-exposure.js', 'science-policy.js']) load(file);
    const {ScienceData: data, ScienceModels: models, SciencePolicy: policy} = context;
    const legacy = JSON.stringify(data.units);
    load('ScienceMiddle1.js');
    load('ScienceMiddle2.js');
    const priorMiddle = JSON.stringify([data.middle1Units,data.middle2Units]);
    load('ScienceMiddle3.js');
    load('ScienceMiddle3.js');
    assert.equal(JSON.stringify([data.middle1Units,data.middle2Units]), priorMiddle);
    assert.equal(JSON.stringify(data.units), legacy, 'grade 9 registration must preserve Level 1 banks');
    assert.equal(data.middle3Units.length, 8);
    assert.equal(data.levels.find(level => level.id === 'level2').available, true);
    assert.equal(data.levels.find(level => level.id === 'level3').available, false);

    const html = fs.readFileSync('science.html', 'utf8');
    const cache = fs.readFileSync('service-worker.js', 'utf8');
    const asset = html.match(/src="(ScienceMiddle3\.js[^"]+)"/)[1];
    assert.ok(html.indexOf(asset) < html.indexOf('science-app.js'));
    assert.ok(cache.includes("'./" + asset + "'"));

    const ids = new Set();
    const prompts = new Set();
    for (const unit of data.middle3Units) {
        assert.equal(policy.findUnit('level2', unit.id), unit);
        assert.equal(policy.findUnit('level1', unit.id), null);
        assert.ok(unit.curriculumMapping.every(code => /^9과(?:1[6-9]|2[0-3])-\d{2}$/.test(code)));
        assert.ok(unit.sourceRefs.length && unit.lessons.length);
        for (const lesson of unit.lessons) {
            if (['middle1-reading', 'science-reading'].includes(lesson.sceneId)) {
                assert.ok(lesson.body.length && lesson.reason, lesson.id);
                continue;
            }
            const scene = models.render(lesson.sceneId, {condition: lesson.modelCondition, step: 0, time: 0});
            assert.ok(scene.controls[lesson.modelCondition] && scene.svg.includes('<svg'), lesson.id);
            assert.doesNotMatch(scene.sceneTitle, /모형 연결 확인 필요|지원하지 않는/);
        }
        for (let round = 1; round <= 3; round++) {
            const selected = policy.selectQuestions(user, unit, 10);
            assert.equal(selected.items.length, 10, unit.id);
            assert.equal(selected.freshCount, 10, unit.id+' round '+round);
            assert.equal(selected.reviewRequired, false);
            const attempts = selected.items.map(item => {
                assert.ok(!ids.has(item.id), item.id);
                ids.add(item.id);
                const prompt = item.question.normalize('NFKC').replace(/\s+/g, '');
                assert.ok(!prompts.has(prompt), item.id);
                prompts.add(prompt);
                assert.equal(item.levelId, 'level2');
                assert.equal(item.unitId, unit.id);
                assert.equal(new Set(item.choices).size, 4);
                assert.equal(item.choices[item.answerIndex], item.correctAnswer);
                assert.ok(item.explanation && item.sourceRefs.length);
                return {questionId:item.id, question:item.question, correctAnswer:item.correctAnswer,
                    givens:item.givens, exposure:item.exposure, correct:true, round:1};
            });
            const report={userId:user, sessionId:unit.id+'-'+round, subject:'science', totalQuestions:10, date:Date.now(),
                metadata:{source:'science', levelId:'level2', unitId:unit.id, initialAttempts:attempts}};
            assert.equal(policy.validMasteryEvidence(report), true);
            reports.push(report);
        }
    }
    assert.equal(ids.size, 240);
});
