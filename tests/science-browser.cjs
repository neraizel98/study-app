const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');const root=path.dirname(__dirname);
const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||fs.statSync(f).isDirectory())return res.writeHead(404).end();res.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(fs.readFileSync(f));});
(async()=>{let browser;await new Promise(r=>server.listen(0,'127.0.0.1',r));try{browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'}),base='http://127.0.0.1:'+server.address().port,errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE',e.message);});await page.route('**/*',r=>!r.request().url().startsWith(base)||/firebase-sync.js|app-shell.js/.test(r.request().url())?r.fulfill({body:'',contentType:'application/javascript'}):r.continue());await page.addInitScript(()=>{if(!localStorage.getItem('SmartStudy_ActiveUser'))localStorage.setItem('SmartStudy_ActiveUser','science-browser');});await page.goto(base+'/science.html?level=level1&unit=l1-physics-heat');await page.waitForSelector('#scienceScene svg, #scienceScene canvas');assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.science-heading h1')).webkitTextFillColor),'rgb(14, 116, 144)');assert.equal(await page.evaluate(()=>ScienceApp.getState().model.condition),3);assert.match(await page.locator('#sceneCaption').textContent(),/숟가락/);assert.equal(await page.evaluate(()=>ScienceApp.getState().playing),false);assert.equal(await page.locator('#sceneControls select option').count(),4);await page.locator('.science-transport button').first().click();await page.waitForTimeout(220);const moving=await page.evaluate(()=>ScienceApp.getState().model.time);assert.ok(moving>0);await page.locator('.science-transport button').first().click();const paused=await page.evaluate(()=>ScienceApp.getState().model.time);await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>ScienceApp.getState().model.time),paused);await page.locator('.science-transport button').nth(1).click();assert.equal(await page.evaluate(()=>ScienceApp.getState().model.time),0);await page.selectOption('#scienceCondition','1');await page.reload();assert.equal(await page.locator('#scienceCondition').inputValue(),'1');
for(const width of [360,390,1280]){await page.setViewportSize({width,height:900});for(const id of ['l1-life-plants','l1-life-ecosystem','l1-physics-force','l1-physics-heat','l1-chemistry-states','l1-chemistry-mixtures','l1-earth-motion','l1-earth-water']){console.log('model',width,id);await page.goto(base+'/science.html?unit='+id);await page.waitForSelector('#scienceScene svg, #scienceScene canvas');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,id+' overflow '+width);for(let step=0;step<(await page.locator('.science-step-controls button').count());step++){await page.locator('.science-step-controls button').nth(step).click();assert.ok((await page.locator('#scienceScene').innerHTML()).length>300);}if(id==='l1-earth-motion'){for(const value of ['0','1','2']){await page.selectOption('#scienceCondition',value);assert.ok((await page.locator('#sceneCaption').textContent()).length>20);}}if(process.env.SCIENCE_SCREENSHOTS&&(width===390||['l1-earth-motion','l1-physics-heat'].includes(id))){fs.mkdirSync(process.env.SCIENCE_SCREENSHOTS,{recursive:true});await page.locator('.science-visual-panel').screenshot({path:path.join(process.env.SCIENCE_SCREENSHOTS,id+'-'+width+'.png')});}}}
if(process.env.SCIENCE_SCREENSHOTS){for(const width of [390,1280]){await page.setViewportSize({width,height:900});await page.goto(base+'/science.html');await page.waitForSelector('.science-unit-card');await page.screenshot({fullPage:true,path:path.join(process.env.SCIENCE_SCREENSHOTS,'catalog-'+width+'.png')});for(const id of ['l1-physics-heat','l1-earth-motion']){await page.goto(base+'/science.html?unit='+id);await page.waitForSelector('#scienceScene svg, #scienceScene canvas');if(id==='l1-physics-heat')await page.locator('#scienceLessons button').nth(1).click();await page.selectOption('#scienceCondition','0');await page.evaluate(()=>ScienceApp.getState().model.time=1);await page.locator('.science-step-controls button').first().click();await page.screenshot({fullPage:true,path:path.join(process.env.SCIENCE_SCREENSHOTS,id+'-study-'+width+'.png')});}}}
await page.goto(base+'/science.html?unit=l1-physics-heat');await page.click('#scienceStartQuiz');await page.waitForSelector('#scienceQuiz:not([hidden])');assert.equal(await page.evaluate(()=>ScienceApp.getState().session.questions.length),10);for(let i=0;i<10;i++){const index=await page.evaluate(i=>{const s=ScienceApp.getState().session,q=s.questions[s.index];return i===0?(q.answerIndex+1)%4:q.answerIndex;},i);await page.locator('#scienceQuizChoices button').nth(index).click();if(i===4){const currentSession=await page.evaluate(()=>ScienceApp.getState().session.sessionId);await page.click('#scienceLeaveQuiz');await page.click('#scienceStartQuiz');assert.equal(await page.evaluate(()=>ScienceApp.getState().session.sessionId),currentSession);await page.reload();await page.waitForSelector('#scienceQuiz:not([hidden])');assert.equal(await page.locator('#scienceQuizProgress').textContent(),'5 / 10 · 첫 풀이');}await page.click('#scienceNextQuestion');}await page.waitForSelector('#scienceResults:not([hidden])');await page.waitForFunction(()=>ScienceApp.getState().session.persisted===true);assert.equal(await page.evaluate(()=>SciencePolicy.validMasteryEvidence(SmartStudy.LocalRepository.listReports('science-browser').find(r=>r.sessionId===ScienceApp.getState().session.sessionId))),true);assert.match(await page.locator('#scienceFirstScore').textContent(),/9 \/ 10/);const sid=await page.evaluate(()=>ScienceApp.getState().session.sessionId);await page.reload();await page.waitForSelector('#scienceResults:not([hidden])');await page.click('#scienceRetryWrong');const correct=await page.evaluate(()=>ScienceApp.getState().session.questions[0].answerIndex);await page.locator('#scienceQuizChoices button').nth(correct).click();await page.click('#scienceNextQuestion');assert.match(await page.locator('#scienceFirstScore').textContent(),/9 \/ 10/);await page.waitForFunction(()=>ScienceApp.getState().session.persisted===true);assert.equal(await page.evaluate(()=>ScienceApp.getState().session.sessionId),sid);assert.equal(await page.evaluate(()=>SmartStudy.LocalRepository.listReports('science-browser').filter(r=>r.sessionId===ScienceApp.getState().session.sessionId).length),1);await page.goto(base+'/today.html');await page.waitForSelector('#tasks .task');const scheduled=await page.evaluate(()=>SmartStudy.LearningBudgetPolicy.scienceDomains('science-browser',SmartStudy.LearningPlan.today()).length);const subjects=await page.evaluate(()=>SmartStudy.LearningPlan.getPlan('science-browser').tasks.map(t=>t.subject));assert.equal(subjects.filter(s=>s!=='science'&&s!=='daily_arithmetic').length,8);assert.equal(subjects.filter(s=>s==='science').length,scheduled);assert.equal(subjects.filter(s=>s==='daily_arithmetic').length,scheduled>0?1:0);if(scheduled>0)assert.equal(subjects.at(-1),'daily_arithmetic');assert.equal(await page.locator('#optionalScience').count(),0);await page.reload();await page.waitForSelector('#tasks .task');assert.equal(await page.evaluate(()=>SmartStudy.LearningPlan.getPlan('science-browser').tasks.filter(t=>t.subject==='science').length),scheduled);
await page.goto(base+'/science.html?unit=l1-life-plants');
const explanationGrade=page.locator('#scienceExplanationGrade');
const explanations=new Set();
for(const grade of ['6','7','8','9','10','11','12']){
    await explanationGrade.selectOption(grade);
    explanations.add(await page.locator('#lessonBody').innerText());
}
assert.equal(explanations.size,7,'식물 단원 학년별 설명');
const missingExplanations=await page.evaluate(()=>ScienceData.units.flatMap(unit=>unit.lessons
    .filter(lesson=>!ScienceExplanations.describe(unit,lesson,6)&&!ScienceExtendedExplanations[lesson.id])
    .map(lesson=>lesson.id)));
assert.deepEqual(missingExplanations,[]);
assert.match(await page.locator('#scienceGlossary').innerText(),/광합성[\s\S]*증산[\s\S]*물관/);
assert.doesNotMatch(await page.locator('#scienceScene').innerText(),/\\to|\\text|\$/);
// A failed durable flush must not claim a saved result or add mastery evidence.
await page.goto(base+'/science.html?unit=l1-life-plants');await page.click('#scienceStartQuiz');await page.evaluate(()=>{window.originalScienceFlush=SmartStudy.LocalRepository.flush;SmartStudy.LocalRepository.flush=async()=>{throw new Error('test storage full');};});for(let i=0;i<10;i++){const a=await page.evaluate(()=>{const s=ScienceApp.getState().session;return s.questions[s.index].answerIndex;});await page.locator('#scienceQuizChoices button').nth(a).click();await page.click('#scienceNextQuestion');}await page.waitForFunction(()=>ScienceApp.getState().session.saveError.includes('test storage full'));assert.match(await page.locator('#scienceSaveStatus').textContent(),/저장하지 못했어요/);assert.equal(await page.locator('#scienceRetrySave').isVisible(),true);assert.equal(await page.evaluate(()=>ScienceApp.getState().session.timerRecorded),undefined);await page.evaluate(()=>SmartStudy.LocalRepository.flush=window.originalScienceFlush);await page.click('#scienceRetrySave');await page.waitForFunction(()=>ScienceApp.getState().session.persisted===true);
// Changing students while the page is open cannot save the prior student's draft or answers.
await page.goto(base+'/science.html?unit=l1-physics-force');await page.click('#scienceStartQuiz');await page.evaluate(()=>SmartStudy.LocalRepository.setActiveUser('science-browser-other'));await page.locator('#scienceQuizChoices button').first().click();assert.match(await page.locator('#scienceCatalog').textContent(),/학생이 바뀌었어요/);assert.equal(await page.evaluate(()=>SmartStudy.LocalRepository.listReports('science-browser-other').length),0);await page.reload();await page.waitForSelector('#scienceStudy:not([hidden])');assert.equal(await page.evaluate(()=>ScienceApp.getState().session),null);await page.click('#scienceStartQuiz');await page.evaluate(()=>{SmartStudy.LocalRepository.flush=()=>new Promise(resolve=>window.releaseScienceFlush=resolve);});for(let i=0;i<10;i++){const a=await page.evaluate(()=>{const s=ScienceApp.getState().session;return s.questions[s.index].answerIndex;});await page.locator('#scienceQuizChoices button').nth(a).click();await page.click('#scienceNextQuestion');}await page.waitForFunction(()=>typeof window.releaseScienceFlush==='function');await page.evaluate(()=>{SmartStudy.LocalRepository.setActiveUser('science-during-flush');window.releaseScienceFlush();});await page.waitForFunction(()=>document.getElementById('scienceCatalog').textContent.includes('학생이 바뀌었어요'));assert.equal(await page.evaluate(()=>SmartStudy.LocalRepository.listReports('science-during-flush').length),0);assert.equal(await page.evaluate(()=>Object.keys(SmartStudy.LocalRepository.getTimerScores('science-during-flush')||{}).length),0);
// Check both modeled and text-only middle 1 lessons through the same navigation.
await page.goto(base+'/science.html');
await page.waitForFunction(()=>ScienceData.middle1Units.length===7);
const middleUnits=await page.evaluate(()=>ScienceData.middle1Units.map(unit=>({
    id:unit.id, scenes:unit.lessons.map(lesson=>lesson.sceneId)
})));
for(const {id,scenes} of middleUnits){
    await page.goto(base+'/science.html?level=level2&unit='+id);
    await page.waitForSelector('#lessonBody p');
    for(const [index,scene] of scenes.entries()){
        await page.locator('#scienceLessons button').nth(index).click();
        assert.equal(await page.locator('#scienceVisualPanel').isVisible(),scene!=='middle1-reading',id);
        if(scene!=='middle1-reading')await page.waitForSelector('#scienceScene svg, #scienceScene canvas');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,id);
    }
}
// Grade 7 uses the regular science catalog, lesson, and durable quiz path.
await page.goto(base+'/science.html');
await page.click('[data-level="level2"]');
await page.click('[data-domain="physics"]');
await page.locator('.science-unit-card[href$="m1-physics-heat"]').click();
await page.waitForSelector('#lessonBody p');
assert.equal(await page.locator('#scienceExplanationGrade').isVisible(),false);
assert.match(await page.locator('#unitContext').innerText(),/Level 2/);
assert.equal(await page.locator('#scienceLessonSources a').count()>0,true);
await page.click('#scienceStartQuiz');
await page.waitForSelector('#scienceQuiz:not([hidden])');
const middleItems=await page.evaluate(()=>ScienceApp.getState().session.questions);
assert.equal(new Set(middleItems.map(item=>item.id)).size,10);
assert.ok(middleItems.every(item=>item.levelId==='level2'&&item.unitId==='m1-physics-heat'));
for(const item of middleItems){
    await page.locator('#scienceQuizChoices button').nth(item.answerIndex).click();
    await page.click('#scienceNextQuestion');
}
await page.waitForFunction(()=>ScienceApp.getState().session.persisted===true);
await page.reload();
await page.waitForSelector('#scienceResults:not([hidden])');
assert.match(await page.locator('#scienceFirstScore').textContent(),/10 \/ 10/);
// Middle 2 uses the normal Level 2 list and preserves the selected unit through reload.
await page.goto(base+'/science.html');
await page.waitForFunction(()=>ScienceData.middle2Units.length===8);
const middle2Units=await page.evaluate(()=>ScienceData.middle2Units.map(unit=>({
    id:unit.id,domain:unit.domainId,scenes:unit.lessons.map(lesson=>lesson.sceneId)
})));
for(const {id,domain,scenes} of middle2Units){
    await page.goto(base+'/science.html?level=level2&domain='+domain);
    await page.locator('.science-unit-card[href$="'+id+'"]').click();
    await page.waitForSelector('#lessonBody p');
    assert.equal(await page.locator('#scienceExplanationGrade').isVisible(),false);
    assert.ok(await page.locator('#scienceLessonSources a').count());
    for(const [index,scene] of scenes.entries()){
        await page.locator('#scienceLessons button').nth(index).click();
        const hasModel=!['middle1-reading','science-reading'].includes(scene);
        assert.equal(await page.locator('#scienceVisualPanel').isVisible(),hasModel,id);
        if(hasModel)await page.waitForSelector('#scienceScene svg, #scienceScene canvas');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,id);
    }
}
await page.click('#scienceStartQuiz');
await page.waitForSelector('#scienceQuiz:not([hidden])');
const middle2Items=await page.evaluate(()=>ScienceApp.getState().session.questions);
assert.equal(new Set(middle2Items.map(q=>q.id)).size,10);
assert.ok(middle2Items.every(q=>q.unitId===middle2Units.at(-1).id&&q.levelId==='level2'));
for(const item of middle2Items){
    await page.locator('#scienceQuizChoices button').nth(item.answerIndex).click();
    await page.click('#scienceNextQuestion');
}
await page.waitForFunction(()=>ScienceApp.getState().session.persisted===true);
await page.reload();
await page.waitForSelector('#scienceResults:not([hidden])');
assert.match(await page.locator('#scienceFirstScore').textContent(),/10 \/ 10/);
// Middle 3 uses the normal Level 2 list and preserves the selected unit through reload.
await page.goto(base+'/science.html');
await page.waitForFunction(()=>ScienceData.middle3Units.length===8);
const middle3Units=await page.evaluate(()=>ScienceData.middle3Units.map(unit=>({
    id:unit.id,domain:unit.domainId,scenes:unit.lessons.map(lesson=>lesson.sceneId)
})));
for(const {id,domain,scenes} of middle3Units){
    await page.goto(base+'/science.html?level=level2&domain='+domain);
    await page.locator('.science-unit-card[href$="'+id+'"]').click();
    await page.waitForSelector('#lessonBody p');
    assert.equal(await page.locator('#scienceExplanationGrade').isVisible(),false);
    assert.ok(await page.locator('#scienceLessonSources a').count());
    for(const [index,scene] of scenes.entries()){
        await page.locator('#scienceLessons button').nth(index).click();
        const hasModel=!['middle1-reading','science-reading'].includes(scene);
        assert.equal(await page.locator('#scienceVisualPanel').isVisible(),hasModel,id);
        if(hasModel)await page.waitForSelector('#scienceScene svg, #scienceScene canvas');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,id);
    }
}
await page.click('#scienceStartQuiz');
await page.waitForSelector('#scienceQuiz:not([hidden])');
const middle3Items=await page.evaluate(()=>ScienceApp.getState().session.questions);
assert.equal(new Set(middle3Items.map(q=>q.id)).size,10);
assert.ok(middle3Items.every(q=>q.unitId===middle3Units.at(-1).id&&q.levelId==='level2'));
for(const item of middle3Items){
    await page.locator('#scienceQuizChoices button').nth(item.answerIndex).click();
    await page.click('#scienceNextQuestion');
}
await page.waitForFunction(()=>ScienceApp.getState().session.persisted===true);
await page.reload();
await page.waitForSelector('#scienceResults:not([hidden])');
assert.match(await page.locator('#scienceFirstScore').textContent(),/10 \/ 10/);
// High 1 uses the normal Level 3 list and preserves the selected unit through reload.
await page.goto(base+'/science.html');
await page.waitForFunction(()=>ScienceData.high1Units.length===6);
const high1Units=await page.evaluate(()=>ScienceData.high1Units.map(unit=>({
    id:unit.id,domain:unit.domainId,scenes:unit.lessons.map(lesson=>lesson.sceneId)
})));
for(const {id,domain,scenes} of high1Units){
    await page.goto(base+'/science.html?level=level3&domain='+domain);
    await page.locator('.science-unit-card[href$="'+id+'"]').click();
    await page.waitForSelector('#lessonBody p');
    assert.equal(await page.locator('#scienceExplanationGrade').isVisible(),false);
    assert.ok(await page.locator('#scienceLessonSources a').count());
    for(const [index,scene] of scenes.entries()){
        await page.locator('#scienceLessons button').nth(index).click();
        const hasModel=!['middle1-reading','science-reading'].includes(scene);
        assert.equal(await page.locator('#scienceVisualPanel').isVisible(),hasModel,id);
        if(hasModel)await page.waitForSelector('#scienceScene svg, #scienceScene canvas');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,id);
    }
}
await page.click('#scienceStartQuiz');
await page.waitForSelector('#scienceQuiz:not([hidden])');
const high1Items=await page.evaluate(()=>ScienceApp.getState().session.questions);
assert.equal(new Set(high1Items.map(q=>q.id)).size,10);
assert.ok(high1Items.every(q=>q.unitId===high1Units.at(-1).id&&q.levelId==='level3'));
for(const item of high1Items){
    await page.locator('#scienceQuizChoices button').nth(item.answerIndex).click();
    await page.click('#scienceNextQuestion');
}
await page.waitForFunction(()=>ScienceApp.getState().session.persisted===true);
await page.reload();
await page.waitForSelector('#scienceResults:not([hidden])');
assert.match(await page.locator('#scienceFirstScore').textContent(),/10 \/ 10/);
await page.goto(base+'/science.html?level=level9&unit=bad');assert.match(await page.locator('#scienceCatalog').textContent(),/요청한 레벨/);assert.deepEqual(errors,[]);console.log('science browser: eight models x 3 widths, available meaningful stages, independent orbit conditions, reduced-motion, actual play/pause/reset, condition/draft restore, save failure/retry, user isolation, 10 answers, retry, first score, single report, invalid scope passed');}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
