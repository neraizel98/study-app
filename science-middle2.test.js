const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('middle 2 science enters the normal quiz engine with three fresh rounds per unit', () => {
    const reports = [];
    const user = 'middle2-test';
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
    const priorMiddle = JSON.stringify(data.middle1Units);
    load('ScienceMiddle2.js');
    load('ScienceMiddle2.js');
    assert.equal(JSON.stringify(data.middle1Units), priorMiddle);
    assert.equal(JSON.stringify(data.units), legacy, 'grade 8 registration must preserve Level 1 banks');
    assert.equal(data.middle2Units.length, 8);
    assert.equal(data.levels.find(level => level.id === 'level2').available, true);
    assert.equal(data.levels.find(level => level.id === 'level3').available, false);

    const html = fs.readFileSync('science.html', 'utf8');
    const cache = fs.readFileSync('service-worker.js', 'utf8');
    const asset = html.match(/src="(ScienceMiddle2\.js[^"]+)"/)[1];
    assert.ok(html.indexOf(asset) < html.indexOf('science-app.js'));
    assert.ok(cache.includes("'./" + asset + "'"));

    const waveforms=[0,1,2].map(condition=>models.render('sound',{condition,step:1,time:0}).svg
        .match(/data-waveform="sound" d="([^"]+)"/)[1]);
    assert.equal(new Set(waveforms).size,3,'the oscilloscope must respond to both controls');
    const ids = new Set();
    const prompts = new Set();
    for (const unit of data.middle2Units) {
        assert.equal(policy.findUnit('level2', unit.id), unit);
        assert.equal(policy.findUnit('level1', unit.id), null);
        assert.ok(unit.curriculumMapping.every(code => /^9과(?:0[89]|1[0-5])-\d{2}$/.test(code)));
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
