const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('high1 science has six standalone banks, each supplying three fresh rounds',()=>{
    const reports=[];
    const context=vm.createContext({SmartStudy:{LocalRepository:{listReports:()=>reports}}});
    context.window=context;
    const load=file=>vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
    for(const file of ['ScienceData.js','ScienceLifeEarthExpansion.js','SciencePhysicalExpansion.js',
        'ScienceMiddle1.js','ScienceMiddle2.js','ScienceMiddle3.js','quiz-exposure.js','science-policy.js'])load(file);
    const {ScienceData:data,SciencePolicy:policy}=context;
    const previous=()=>JSON.stringify([data.units,data.middle1Units,data.middle2Units,data.middle3Units]);
    const snapshot=previous();
    load('ScienceHigh1.js');
    load('ScienceHigh1.js');
    assert.equal(previous(),snapshot);
    assert.equal(data.high1Units.length,6);
    assert.ok(data.levels.find(level=>level.id==='level3').available);
    const html=fs.readFileSync('science.html','utf8');
    const asset=html.match(/src="(ScienceHigh1\.js[^"]+)"/)[1];
    assert.ok(html.indexOf(asset)<html.indexOf('science-app.js'));
    assert.ok(fs.readFileSync('service-worker.js','utf8').includes("'./"+asset+"'"));
    const ids=new Set(), prompts=new Set();
    for(const unit of data.high1Units){
        assert.equal(policy.findUnit('level3',unit.id),unit);
        assert.equal(policy.findUnit('level2',unit.id),null);
        assert.ok(unit.curriculumMapping.every(code=>/^10통과[12]-0[1-3]-\d{2}$/.test(code)));
        assert.ok(unit.lessons.every(lesson=>lesson.body.length&&lesson.reason));
        assert.equal(new Set(unit.lessons.map(lesson=>lesson.title)).size,unit.lessons.length);
        assert.equal(unit.lessons.length,unit.id==='h1-physics-science-foundation'?4:6);
        assert.equal(new Set(unit.questions.map(item=>item.lessonId)).size,unit.lessons.length);
        for(let round=1;round<=3;round++){
            const selection=policy.selectQuestions('high1-test',unit,10);
            assert.equal(selection.items.length,10);
            assert.equal(selection.freshCount,10);
            assert.equal(selection.reviewRequired,false);
            const initialAttempts=selection.items.map(item=>{
                const prompt=item.question.normalize('NFKC').replace(/\s+/g,'');
                assert.ok(!ids.has(item.id)&&!prompts.has(prompt),item.id);
                ids.add(item.id);prompts.add(prompt);
                assert.equal(item.levelId,'level3');
                assert.equal(item.unitId,unit.id);
                assert.equal(new Set(item.choices).size,4);
                assert.equal(item.choices[item.answerIndex],item.correctAnswer);
                assert.ok(item.explanation&&item.sourceRefs.length);
                return {questionId:item.id,question:item.question,correctAnswer:item.correctAnswer,
                    givens:item.givens,exposure:item.exposure,correct:true,round:1};
            });
            const report={userId:'high1-test',sessionId:unit.id+'-'+round,subject:'science',totalQuestions:10,date:Date.now(),
                metadata:{source:'science',levelId:'level3',unitId:unit.id,initialAttempts}};
            assert.ok(policy.validMasteryEvidence(report));
            reports.push(report);
        }
    }
    assert.equal(ids.size,180);
});
