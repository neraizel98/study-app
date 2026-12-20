(async function(){
'use strict';
const $=id=>document.getElementById(id), D=window.ScienceData, R=window.SmartStudy?.LocalRepository;
if(!D){$('scienceCatalog').textContent='과학 자료를 불러오지 못했어요. 새로고침해 주세요.';return;}
await R?.ready;
const user=()=>window.UserSession?.getActiveUser?.()||R?.getActiveUser?.()||'guest';
const owner=user();
const catalogUnits=[...D.units,...(D.middle1Units||[]),...(D.middle2Units||[]),...(D.middle3Units||[]),...(D.high1Units||[])];
const profileGrade=Number(window.SmartStudy?.LearningPlan?.getProfile?.(owner)?.grade);
let explanationGrade=Number.isInteger(profileGrade)&&profileGrade>=6&&profileGrade<=12?profileGrade:6;
const key=id=>'science:draft:'+user()+':'+id;
let selectedLevel='level1',selectedDomain=null;
let unit=null,lesson=0,session=null,model={step:0,condition:0,time:0,speed:1.0},playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,last=0,raf=0;
let orbitRenderer=null,orbitMounting=false,orbitGeneration=0,orbitFailed=false,orbitCopyKey='';
function disposeOrbit(){orbitGeneration++;orbitRenderer?.dispose();orbitRenderer=null;orbitMounting=false;orbitCopyKey='';}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,fn,active=false)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',active);b.onclick=fn;return b;};
function renderExplanation(l) {
    const selected=$('scienceExplanationGrade');
    selected.parentElement.hidden=unit.levelId!=='level1';
    selected.value=String(explanationGrade);
    const authored=window.ScienceExplanations?.describe(unit,l,explanationGrade);
    const extra=window.ScienceExtendedExplanations?.[l.id];
    const paragraphs=authored||[...l.body,...(extra?.slice(0,2)||[])];
    $('lessonReason').open=unit.levelId!=='level1'||explanationGrade>=7;
    if(!authored&&explanationGrade>=10&&extra?.[2])paragraphs.push(extra[2]);
    $('lessonBody').replaceChildren(...paragraphs.map(copy=>{
        const p=document.createElement('p');p.textContent=copy;return p;
    }));
    const glossary=$('scienceGlossary'), terms=window.ScienceExplanations?.glossary(unit)||[];
    glossary.replaceChildren(...terms.map(({term,definition})=>{
        const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
        dt.textContent=term;dd.textContent=definition;row.append(dt,dd);return row;
    }));
    glossary.hidden=!terms.length;
    const references=$('scienceLessonSources');
    const sources=unit.levelId!=='level1'?unit.sourceRefs:[];
    references.replaceChildren(...sources.map(({title,label,name,url})=>{
        const link=document.createElement('a');
        link.href=url;link.textContent=title||label||name||'교육과정 출처';return link;
    }));
    references.hidden=!sources.length;
    const note=$('scienceExplanationNote');
    note.hidden=unit.levelId!=='level1'||explanationGrade===6;
    note.textContent='같은 Level 1 단원을 학년별 설명 깊이로 살펴봐요.';
}
$('scienceExplanationGrade').onchange=event=>{
    if(!unit||!checkOwner())return;
    explanationGrade=Number(event.target.value);
    renderExplanation(unit.lessons[lesson]);
};
function save(){if(!unit||!sameUser())return false;const draft={version:D.version,unitId:unit.id,lesson,model:{...model},prediction:session?.prediction??prediction,session};R?.setPreference(key(unit.id),draft);}
let prediction=null;let studyTimer=null;const sameUser=()=>user()===owner;
function checkOwner(){if(sameUser())return true;playing=false;cancelAnimationFrame(raf);studyTimer?.stopTimer();view('scienceCatalog');$('scienceCatalog').textContent='학생이 바뀌었어요. 새로고침해서 선택한 학생의 학습을 열어 주세요.';return false;}
setInterval(()=>{if(!checkOwner())return;if(session?.status==='quiz'&&!$('scienceQuiz').hidden&&!document.hidden&&document.hasFocus()){session.quizSeconds=(session.quizSeconds||0)+1;}},1000);
function view(id){$('scienceMenu').hidden=id!=='scienceCatalog';if(id!=='scienceStudy'&&(orbitRenderer||orbitMounting))disposeOrbit();['scienceCatalog','scienceStudy','scienceQuiz','scienceResults'].forEach(v=>$(v).hidden=v!==id);}
const domainArtwork={
life:`<svg viewBox="0 0 220 150" aria-hidden="true"><defs><linearGradient id="leaf"><stop stop-color="#a7bd7b"/><stop offset="1" stop-color="#477c5b"/></linearGradient></defs><ellipse cx="110" cy="128" rx="65" ry="8" fill="#d0ddd1"/><path d="M110 124V55" stroke="#719365" stroke-width="7"/><path d="M108 84C68 87 49 60 49 33C85 33 108 54 108 84ZM113 65C119 34 145 19 172 22C166 50 145 68 113 65Z" fill="url(#leaf)" stroke="#587d58"/><path d="M52 35L108 83M113 65L168 25" stroke="#d7dfaa" stroke-width="1.5"/><path d="M110 125L91 141M110 125L128 141" stroke="#9b8262" stroke-width="3"/><circle cx="169" cy="105" r="22" fill="#e5ede1" stroke="#8ba58b"/><circle cx="164" cy="101" r="7" fill="#9db88a"/><circle cx="177" cy="113" r="4" fill="#bbcead"/></svg>`,
physics:`<svg viewBox="0 0 220 150" aria-hidden="true"><path d="M35 120H185" stroke="#b1c9c9" stroke-width="3"/><path d="M54 120V29H155" fill="none" stroke="#607f83" stroke-width="5"/><path d="M144 30L103 92" stroke="#79979b" stroke-width="2"/><circle cx="103" cy="93" r="17" fill="#7caeb6" stroke="#4e808c" stroke-width="2"/><path d="M162 58V102" stroke="#fff" stroke-width="12"/><path d="M162 78V102" stroke="#c07f62" stroke-width="6"/><circle cx="162" cy="106" r="10" fill="#c07f62"/><path d="M70 73Q61 92 72 104" fill="none" stroke="#c49b5d" stroke-width="3"/><path d="M66 101L74 105L76 97" fill="none" stroke="#c49b5d" stroke-width="2"/></svg>`,
chemistry:`<svg viewBox="0 0 220 150" aria-hidden="true"><path d="M91 27H129M97 28V68L65 120Q110 144 155 120L123 68V28" fill="#e7f1ec" stroke="#73949b" stroke-width="3"/><path d="M82 94L69 119Q110 138 151 119L138 94Z" fill="#8bbcc4"/><ellipse cx="110" cy="94" rx="28" ry="6" fill="#c1dfe1"/><circle cx="99" cy="111" r="5" fill="#f2efdf"/><circle cx="123" cy="117" r="4" fill="#f2efdf"/><path d="M160 56L181 72M160 56L143 43" stroke="#9fb7ba" stroke-width="3"/><circle cx="160" cy="56" r="12" fill="#9cbec2"/><circle cx="182" cy="73" r="8" fill="#d3b881"/><circle cx="142" cy="43" r="7" fill="#c4d1bb"/></svg>`,
earth:`<svg viewBox="0 0 220 150" aria-hidden="true"><defs><radialGradient id="globe"><stop stop-color="#7eb9c5"/><stop offset="1" stop-color="#285b74"/></radialGradient></defs><ellipse cx="112" cy="80" rx="86" ry="26" transform="rotate(-20 112 80)" fill="none" stroke="#9fb7bc" stroke-dasharray="4 5"/><circle cx="112" cy="79" r="43" fill="url(#globe)"/><path d="M86 49L100 44L112 58L106 73L91 77L85 62M112 84L130 78L142 88L134 107L119 108Z" fill="#a5ba88"/><path d="M113 36A43 43 0 0 1 113 122Z" fill="#193a51" opacity=".55"/><path d="M96 21L130 139" stroke="#bea672" stroke-width="2" stroke-dasharray="4 4"/><circle cx="36" cy="95" r="13" fill="#e1b970"/><circle cx="185" cy="51" r="4" fill="#e1b970"/></svg>`};

function drawMenu(){
 $('scienceLevels').replaceChildren();D.levels.forEach(l=>{const b=button(l.title+' · '+l.subtitle,()=>{selectedLevel=l.id;catalog();},selectedLevel===l.id);b.dataset.level=l.id;$('scienceLevels').append(b);});
 $('scienceDomains').replaceChildren();D.domains.forEach(d=>{const b=button('',()=>{selectedDomain=d.id;catalog();},selectedDomain===d.id);b.className='science-domain-card';b.dataset.domain=d.id;b.innerHTML='<span class="science-domain-art">'+(domainArtwork[d.id]||'')+'</span><span class="science-domain-copy"><strong>'+escape(d.title)+'</strong><span>'+({life:'살아 있는 것들의 연결',physics:'힘과 에너지의 원리',chemistry:'물질과 변화의 탐구',earth:'지구에서 우주까지'}[d.id]||'탐구하며 원리 찾기')+'</span><em>'+(D.levels.find(l=>l.id===selectedLevel)?.available?'단원 살펴보기 →':'구성 준비 중 →')+'</em></span>';$('scienceDomains').append(b);});
 $('scienceMenuState').textContent=selectedLevel.replace('level','Level ')+' · '+(D.levels.find(l=>l.id===selectedLevel)?.available?'관심 있는 분야를 골라 주세요.':'이 레벨은 준비 중이에요. 선택한 레벨과 분야를 유지해요.');
}
function catalog(){
 history.replaceState(null,'','science.html?level='+encodeURIComponent(selectedLevel)+(selectedDomain?'&domain='+encodeURIComponent(selectedDomain):''));
 save();unit=null;session=null;studyTimer?.stopTimer();cancelAnimationFrame(raf);document.querySelector('.science-prediction')?.remove();view('scienceCatalog');drawMenu();$('scienceCatalog').replaceChildren();
 const level=D.levels.find(l=>l.id===selectedLevel);if(!selectedDomain){$('scienceCatalog').innerHTML='<p class="science-menu-empty">위의 분야를 선택하면 단원이 보여요.</p>';return;}
 if(!level?.available){$('scienceCatalog').innerHTML='<div class="science-menu-empty"><strong>'+escape(level?.title||selectedLevel)+' · '+escape(D.domains.find(d=>d.id===selectedDomain)?.title||'')+'</strong><p>이 레벨의 학습 콘텐츠는 준비 중이에요. 아직 퀴즈를 시작할 수 없어요.</p></div>';return;}
 const units=catalogUnits.filter(u=>u.levelId===selectedLevel&&u.domainId===selectedDomain);for(const u of units){const a=document.createElement('a');a.className='science-unit-card';a.href='science.html?level='+encodeURIComponent(selectedLevel)+'&unit='+encodeURIComponent(u.id);a.innerHTML='<span>'+escape([D.domains.find(d=>d.id===u.domainId)?.title,({middle1:'중1',middle2:'중2',middle3:'중3',high1:'고1'})[u.internalBand]].filter(Boolean).join(' · '))+'</span><h2>'+escape(u.title)+'</h2><p>'+escape(u.goals[0])+'</p><strong>탐구 + 확인 10문항 →</strong>';$('scienceCatalog').append(a);}
}
function hasScene(){return !['middle1-reading','science-reading'].includes(lessonScene());}
function lessonScene(){return unit?.lessons?.[lesson]?.sceneId||unit?.sceneId;}
function lessonDefault(){const l=unit.lessons[lesson],c=l.modelCondition;const spd=model.speed||1.0;if(typeof c==='number')return {condition:c,speed:spd};if(c&&typeof c==='object')return {...c,condition:Number(c.condition??0),speed:spd};const defaults={heat:[3,0],orbit:[0,2],mixtures:[0,2],ecosystem:[0,1],states:[0,2],force:[0,1]};return {condition:defaults[lessonScene()]?.[lesson]??0,speed:spd};}
function chooseLesson(index){lesson=index;orbitFailed=false;const d=lessonDefault();model={...model,...d,step:0,time:0,lessonId:unit.lessons[lesson].id};disposeOrbit();study();save();}
function renderModel(){
    if(!unit||!hasScene())return;
    const kind=lessonScene(),orbit=kind==='orbit',cosmos=kind==='cosmos-local'||kind==='cosmos',moon=kind==='moon-seasons';
    const adapter=cosmos?window.ScienceCosmosModel:(moon?window.ScienceMoonThree:window.ScienceOrbitThree);
    const three=((orbit||cosmos)||(moon&&Number(model.condition)<=1))&&(cosmos||Number(model.step)!==1)&&!orbitFailed&&adapter;
    const copyKey=unit.id+':'+model.condition+':'+model.step;
    const freshCopy=!three||!orbitRenderer||orbitCopyKey!==copyKey;
    let result;
    if(freshCopy){
        result=ScienceModels.render(lessonScene()||unit.model?.kind,model);
        $('sceneTitle').textContent=result.sceneTitle;
        $('sceneLegend').replaceChildren();
        const template=document.createElement('template');template.innerHTML=result.svg;
        const labels=result.legends||[...new Set([...template.content.querySelectorAll('text')].map(n=>n.textContent).filter(Boolean))];
        if(three&&orbit)labels.splice(0,labels.length,...(Number(model.condition)===0?['태양빛은 고정 / 지구와 지표 관찰점이 함께 자전','대륙 모양은 지리를 단순화한 그림이에요']:Number(model.condition)===1?['태양에서 지구로 빛이 전달돼요','자전축 방향 유지 / 자전 애니메이션 생략']:['별이 밀집한 은하 중심과 태양계 위치를 구분해요','은하 전체에 퍼진 물질의 중력 영향을 받아요']));
        if(three&&moon)labels.splice(0,labels.length,...(Number(model.condition)===0?['태양빛을 받는 반구가 밝음 / 달이 공전하며 위상 변화','지구 관찰자 시점과 우주 궤도 시점을 비교해요']:['자전축 23.5° 방향 유지 공전 / 계절에 따른 햇빛 입사각 변화','태양과의 거리 하나로 계절을 설명하지 않아요']));
        for(const label of labels){const li=document.createElement('li');li.textContent=label;$('sceneLegend').append(li);}
        $('sceneCaption').textContent=result.caption;
        $('sceneModelNote').textContent='원리를 살펴보는 모형이에요. 실제 크기·속도·양과 다를 수 있어요.'+(orbitFailed?' 이 기기에서는 기본 도식으로 보여드려요.':'');
        orbitCopyKey=copyKey;
    }
    if(!three){
        if(orbitRenderer||orbitMounting)disposeOrbit();
        $('scienceScene').innerHTML=result.svg;
        $('scienceScene').dataset.renderer='svg';
        return;
    }
    if(orbitRenderer){orbitRenderer.update(model);return;}
    if(orbitMounting)return;
    $('scienceScene').innerHTML=result.svg;
    $('scienceScene').dataset.renderer='loading';
    orbitMounting=true;const generation=++orbitGeneration;
    adapter.mount($('scienceScene'),{
        isCurrent:()=>generation===orbitGeneration&&!!unit&&lessonScene()===kind&&(cosmos||Number(model.step)!==1)&&(!moon||Number(model.condition)<=1)&&!$('scienceStudy').hidden,
        onFallback:()=>{if(generation!==orbitGeneration)return;orbitRenderer=null;orbitMounting=false;orbitFailed=true;orbitCopyKey='';renderModel();},
        onVisibility:visible=>{if(visible){last=0;loop();}}
    }).then(renderer=>{
        if(generation!==orbitGeneration||!unit||lessonScene()!==kind||(!cosmos&&Number(model.step)===1)||(moon&&Number(model.condition)>1)||$('scienceStudy').hidden){renderer.dispose();return;}
        orbitRenderer=renderer;orbitMounting=false;$('scienceScene').dataset.renderer='three';renderer.update(model);last=0;loop();
    }).catch(()=>{if(generation!==orbitGeneration)return;orbitMounting=false;orbitFailed=true;orbitCopyKey='';renderModel();});
}
function renderControls(){const panel=$('sceneControls');panel.replaceChildren();if(!hasScene())return;const transport=document.createElement('div');transport.className='science-transport';transport.append(button(playing?'일시정지':'재생',()=>{playing=!playing;last=0;$('scienceStill').checked=!playing;renderControls();loop();}),button('초기화',()=>{model={...model,...lessonDefault(),time:0};renderControls();renderModel();save();}));const speedGroup=document.createElement('div');speedGroup.className='science-speed-group';speedGroup.setAttribute('role','group');speedGroup.setAttribute('aria-label','재생 배속');const currentSpeed=Number(model.speed)||1.0;[0.5,1.0,2.0].forEach(spd=>{const b=button(spd.toFixed(1)+'x',()=>{model.speed=spd;renderControls();save();},currentSpeed===spd);b.className='science-speed-btn'+(currentSpeed===spd?' is-active':'');b.setAttribute('aria-label',spd.toFixed(1)+'배속');speedGroup.append(b);});transport.append(speedGroup);const timeline=document.createElement('div');timeline.className='science-timeline-wrap';const slider=document.createElement('input');slider.type='range';slider.id='scienceTimeSlider';slider.min='0';slider.max='1';slider.step='0.005';slider.className='science-timeline-slider';slider.setAttribute('aria-label','시간 조작 스크러버');slider.value=String((model.time||0)%1);slider.oninput=e=>{playing=false;$('scienceStill').checked=true;model.time=Number(e.target.value);renderModel();};timeline.append(slider);transport.append(timeline);panel.append(transport);const steps=document.createElement('div');steps.className='science-step-controls';(ScienceModels.render(lessonScene(),model).steps||ScienceModels.steps).forEach((s,i)=>steps.append(button((i+1)+'. '+s,()=>{model.step=i;renderModel();renderControls();save();},model.step===i)));panel.append(steps);const select=document.createElement('select');select.id='scienceCondition';select.setAttribute('aria-label','관찰 조건');ScienceModels.render(lessonScene(),model).controls.forEach((s,i)=>{const option=new Option(s,i);select.add(option);});select.value=model.condition;select.onchange=()=>{const next=Number(select.value);const matching=unit.lessons.findIndex(l=>(l.sceneId||unit.sceneId)===lessonScene()&&(typeof l.modelCondition==='number'?l.modelCondition:l.modelCondition?.condition??0)===next);if(matching>=0&&matching!==lesson){chooseLesson(matching);return;}model.condition=next;model.time=0;model.step=0;renderControls();renderModel();save();};panel.append(select);}
function loop(now){cancelAnimationFrame(raf);if(!unit||!hasScene()||!playing||document.hidden||$('scienceStudy').hidden)return;if(orbitRenderer&&!orbitRenderer.isVisible())return;if(now&&now-last<(orbitRenderer?32:65)){raf=requestAnimationFrame(loop);return;}if(now){const speed=Number(model.speed)||1.0;const isCosmos=['cosmos-local','cosmos'].includes(lessonScene());const baseCycle=isCosmos?90:3.2;model.time+=((Math.min(now-(last||now),150)/1000)*speed)/baseCycle;last=now;if(isCosmos&&model.time>=1){model.time=1;playing=false;$('scienceStill').checked=true;renderControls();}const slider=$('scienceTimeSlider');if(slider)slider.value=String((model.time||0)%1);renderModel();}raf=requestAnimationFrame(loop);}
function study(){if(!checkOwner())return;view('scienceStudy');$('scienceStartQuiz').textContent=session?.status==='quiz'?'퀴즈 이어 풀기':session?.status==='result'?'새로운 10문항 시작':(params.get('mode')==='review'?'복습 10문항 시작':'10문항으로 확인하기');if(!studyTimer&&typeof StudyTimer!=='undefined'){studyTimer=StudyTimer.initBar('science',$('scienceStartQuiz'),{getContext:()=>unit?'science:'+unit.levelId+':'+unit.id:'science:level1',getLabel:()=>unit?.title||'과학',isLearningActive:()=>!!unit&&!$('scienceStudy').hidden&&sameUser(),isLockBypassed:()=>session?.status==='quiz'||!window.SmartStudy?.LearningBudgetPolicy?.activeTask('science')});}studyTimer?.startTimer();$('unitTitle').textContent=unit.title;$('unitContext').innerHTML='<span class="science-level-badge">'+escape(unit.levelId.replace('level','Level '))+'</span><span class="science-context-sep">›</span><span>'+escape(D.domains.find(d=>d.id===unit.domainId)?.title||'')+'</span><span class="science-context-sep">›</span><span class="science-context-current">'+escape(unit.title)+'</span>';$('unitGoal').innerHTML=unit.goals.map(g=>'<span class="science-goal-item">'+escape(g.replace(/\.$/,''))+'</span>').join('');$('scienceLessons').replaceChildren();unit.lessons.forEach((l,i)=>$('scienceLessons').append(button(l.title,()=>chooseLesson(i),i===lesson)));const l=unit.lessons[lesson];$('sceneTitle').textContent=l.title;$('lessonQuestion').textContent=l.question;renderExplanation(l);$('scienceVisualPanel').hidden=!hasScene();$('lessonReasonBody').textContent=l.reason;$('previousLesson').disabled=lesson===0;$('nextLesson').disabled=lesson===unit.lessons.length-1;renderControls();renderModel();loop();}
function predict(){const box=document.createElement('section');box.className='science-prediction';box.innerHTML='<h3>먼저 예상해 볼까요?</h3><p>'+escape(unit.prediction.prompt)+'</p>';unit.prediction.choices.forEach((c,i)=>box.append(button(c,()=>{prediction=i;save();box.innerHTML='<strong>예측을 저장했어요. 모형에서 근거를 찾아봐요.</strong><p>예측은 점수와 오답에 포함하지 않아요.</p>';})));box.append(button('건너뛰고 관찰하기',()=>box.remove()));$('scienceStudy').insertBefore(box,$('scienceStudy').children[3]);}
function open(u){selectedLevel=u.levelId;selectedDomain=u.domainId;unit=u;session=null;lesson=0;prediction=null;model={step:0,condition:u.sceneId==='heat'?3:0,time:0};const draft=R?.getPreference(key(u.id),null);if(draft&&draft.version===D.version){lesson=draft.lesson||0;model=draft.model||model;session=draft.session;prediction=draft.prediction;}if(model.lessonId!==unit.lessons[lesson]?.id)model={...model,...lessonDefault(),lessonId:unit.lessons[lesson]?.id};study();if(prediction===null&&unit.prediction)predict();if(session)session.status==='result'?result():quiz();}
function start(){if(!checkOwner())return;if(session?.status==='quiz'){quiz();return;}if(window.SmartStudy?.LearningBudgetPolicy?.activeTask('science')&&!StudyTimer.getActiveStatus?.('science')?.unlocked)return;if(!user()||user()==='guest'){$('studyStatus').textContent='학습 기록을 저장하려면 먼저 학생을 선택해 주세요.';return;}let picked;try{picked=window.SciencePolicy?.selectQuestions?SciencePolicy.selectQuestions(user(),unit,10,{review:params.get('mode')==='review'}):QuizExposure.select(user(),'science',unit.questions,10);}catch(error){$('studyStatus').textContent=error.message;return;}const items=picked.items||picked.questions||[];if(items.length!==10){$('studyStatus').textContent='이 단원의 확인 문항이 10개 미만이에요. 콘텐츠를 확인해야 해요.';return;}session={sessionId:'science-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),unitId:unit.id,questions:items,answers:[],initialAttempts:[],attempts:[],index:0,round:1,review:!!picked.reviewRequired,exposurePolicy:picked.policyVersion,prediction,startedAt:Date.now(),quizSeconds:0,status:'quiz',reason:picked.reason};save();quiz();}
function quiz(){if(!checkOwner())return;studyTimer?.stopTimer();view('scienceQuiz');const q=session.questions[session.index];$('scienceQuizProgress').textContent=`${session.index+1} / ${session.questions.length} · ${session.round>1?'오답 복습':'첫 풀이'}`;$('scienceQuizType').textContent=session.review?'복습 · 숙달 근거 제외':(q.skill||'개념 확인');$('scienceQuizQuestion').textContent=q.question;$('scienceQuizMedia').hidden=!q.givens;$('scienceQuizMedia').textContent=q.givens||'';$('scienceQuizChoices').replaceChildren();const answer=session.answers[session.index];q.choices.forEach((c,i)=>{const b=button(c,()=>answerQuestion(i),answer===i);b.disabled=answer!==undefined;if(answer!==undefined&&i===q.answerIndex)b.classList.add('is-correct');$('scienceQuizChoices').append(b);});$('scienceQuizFeedback').hidden=answer===undefined;$('scienceQuizFeedback').textContent=answer===undefined?'':(answer===q.answerIndex?'맞았어요. ':'다시 살펴봐요. ')+q.explanation;$('scienceNextQuestion').hidden=answer===undefined;$('scienceNextQuestion').textContent=session.index===session.questions.length-1?'결과 보기':'다음 문제';}
function answerQuestion(i){if(!checkOwner())return;const q=session.questions[session.index],a={questionId:q.id,wrongNoteId:q.id,question:q.question,choices:q.choices,correctAnswer:q.correctAnswer||q.choices[q.answerIndex],answer:q.choices[i],correct:i===q.answerIndex,round:session.round,conceptId:q.conceptId,givens:q.givens||'',explanation:q.explanation,selectedAnswer:q.choices[i],exposure:q.exposure,context:{levelId:unit.levelId,unitId:unit.id,title:unit.title}};session.answers[session.index]=i;session.attempts.push(a);if(session.round===1)session.initialAttempts.push({...a});window.WrongNote?.save('science',{...a,unitId:unit.id,levelId:unit.levelId,unitTitle:unit.title},a.correct?'correct':'wrong',session.sessionId,session.round);save();quiz();}
async function submit(){if(!checkOwner())return;session.status='result';session.saveError='저장 확인 중이에요.';session.initialScore=session.initialAttempts.filter(a=>a.correct).length;const latest=new Map(session.attempts.map(a=>[a.questionId,a]));session.finalScore=[...latest.values()].filter(a=>a.correct).length;const metadata={levelId:unit.levelId,unitId:unit.id,unitTitle:unit.title,domain:unit.domainId,domainId:unit.domainId,source:'science',contentVersion:D.version,attempts:session.initialAttempts,initialAttempts:session.initialAttempts,subsequentAttempts:session.attempts.filter(a=>a.round>1),submittedAt:session.submittedAt||(session.submittedAt=Date.now()),review:session.review,exposurePolicy:session.exposurePolicy,hintUsed:false,prediction};save();result();try{if(typeof window.saveQuizResult!=='function')throw new Error('공통 기록 기능을 불러오지 못했어요.');window.saveQuizResult(session.sessionId,'science',unit.title,10,session.finalScore,session.initialScore,session.quizSeconds||0,true,metadata);await R.flush();if(!checkOwner())return;if(!R.areReportsPersisted(owner)||!R.listReports(owner).some(r=>r.sessionId===session.sessionId))throw new Error('학습 기록의 기기 저장을 확인하지 못했어요.');session.saveError='';session.persisted=true;if(!session.timerRecorded&&!session.review){StudyTimer?.recordResult('science','science:'+unit.levelId+':'+unit.id,session.initialScore,10,session.sessionId);session.timerRecorded=true;}save();}catch(error){if(!checkOwner())return;session.persisted=false;session.saveError='저장하지 못했어요. '+error.message+' 저장을 다시 시도해 주세요.';save();}result();}
function result(){if(!checkOwner())return;studyTimer?.stopTimer();view('scienceResults');$('scienceResultTitle').textContent=unit.title;$('scienceFirstScore').textContent='첫 풀이 '+session.initialScore+' / 10';$('scienceResultMessage').textContent=(session.round>1?'오답 복습 '+(session.finalScore===10?'완료':'진행 중')+' · ':'')+(session.review?'최근 노출을 모두 사용한 복습이에요. 새로운 숙달 근거에는 포함하지 않아요.':'관찰에서 찾은 근거와 해설을 연결해 보세요.');$('scienceRetryWrong').disabled=session.finalScore===10||!session.persisted;$('scienceReturnStudy').disabled=session.saveError==='저장 확인 중이에요.';$('scienceSaveStatus').textContent=session.saveError||(session.persisted?'이 기기에 기록했어요. 통합 성적표와 오답노트에서 확인할 수 있어요.':'기기 저장을 확인해야 해요. 저장을 다시 시도해 주세요.');$('scienceRetrySave').hidden=!!session.persisted;}
$('scienceRetrySave').onclick=async()=>{try{await R.retryPersistence();}catch{}await submit();};$('scienceStartQuiz').onclick=start;$('previousLesson').onclick=()=>chooseLesson(lesson-1);$('nextLesson').onclick=()=>chooseLesson(lesson+1);$('backToCatalog').onclick=()=>{save();unit=null;session=null;document.querySelector('.science-prediction')?.remove();catalog();};$('scienceStill').checked=!playing;$('scienceStill').onchange=e=>{playing=!e.target.checked;renderControls();loop();};$('scienceNextQuestion').onclick=()=>{if(session.index===session.questions.length-1)submit();else{session.index++;save();quiz();}};$('scienceLeaveQuiz').onclick=()=>{save();study();};$('scienceReturnStudy').onclick=study;$('scienceRetryWrong').onclick=()=>{const latest=new Map(session.attempts.map(a=>[a.questionId,a]));session.questions=unit.questions.filter(q=>latest.has(q.id)&&!latest.get(q.id).correct);session.round++;session.index=0;session.answers=[];session.status='quiz';save();quiz();};document.addEventListener('visibilitychange',()=>{last=0;loop();});window.addEventListener('pagehide',()=>{save();cancelAnimationFrame(raf);disposeOrbit();});window.addEventListener('pageshow',event=>{if(event.persisted&&unit&&!$('scienceStudy').hidden){renderModel();last=0;loop();}});const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');reducedMotion.addEventListener('change',event=>{if(event.matches){playing=false;$('scienceStill').checked=true;if(unit){renderControls();renderModel();}cancelAnimationFrame(raf);}});
const params=new URLSearchParams(location.search),id=params.get('unit'),level=params.get('level');selectedLevel=level||'level1';selectedDomain=params.get('domain')||null;
if(level&&!D.levels.some(l=>l.id===level)||id&&!catalogUnits.some(u=>u.id===id&&(!level||u.levelId===level))){selectedLevel='level1';catalog();$('scienceCatalog').prepend(Object.assign(document.createElement('p'),{textContent:'요청한 레벨 또는 단원이 없어요. 위에서 유효한 범위를 선택해 주세요.'}));}else if(id)open(catalogUnits.find(u=>u.id===id));else catalog();
window.ScienceApp={getState:()=>({unit,session,model,playing,selectedLevel,selectedDomain,sceneId:lessonScene(),orbit:orbitRenderer?.getState()||null}),start,save};
})();
