(function(){
 'use strict';const app=window.SmartStudy,names={science:'과학',reading:'국어',english:'영어',math:'수학',hanja:'한자'},colors={science:'#0e7490',reading:'#c2672f',english:'#23845c',math:'#2f68c8',hanja:'#a3324b'},renders=new WeakMap();
 const group=s=>['english','grammar','english_reading'].includes(s)?'english':['math','math_formula'].includes(s)?'math':s==='korean_vocab'?'reading':s;
 const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!=null)node.textContent=text;return node;};
 function scores(snapshot){const result=Object.fromEntries(Object.keys(names).map(s=>[s,{correct:0,total:0}]));for(const a of snapshot.initialAttempts||[]){const q=snapshot.questions?.find(q=>q.id===a.questionId),s=group(a.subject||q?.subject);if(!result[s]||typeof a.correct!=='boolean')continue;result[s].total++;if(a.correct)result[s].correct++;}if(snapshot.mode==='paper'){const weighted=window.MockPaper.scores(snapshot);for(const [s,n] of Object.entries(weighted))if(result[s])result[s].points=n;}return result;}
 const points=score=>score.total?(score.points??Math.round(score.correct/score.total*100)):null;
 function weeklyLowest(records){
  const weeks=new Map();
  for(const {payload} of records){
   if(payload?.status!=='submitted'||!payload.scheduledWeekId)continue;
   const week=weeks.get(payload.scheduledWeekId)||{};
   for(const [subject,score] of Object.entries(scores(payload))){
    const value=points(score);
    if(Number.isFinite(value)&&(week[subject]==null||value<week[subject]))week[subject]=value;
   }
   if(Object.keys(week).length)weeks.set(payload.scheduledWeekId,week);
  }
  return weeks;
 }
 // Screen-leave/translation record from the exam screen; exams before this record show "기록 없음".
 const duration=sec=>{const t=Math.max(0,Math.round(Number(sec)||0)),m=Math.floor(t/60),r=t%60;return m?`${m}분${r?` ${r}초`:''}`:`${r}초`;};
 function integrity(payload){const x=payload?.integrity;if(!x&&payload?.recovery?.source==='verified-server-reports')return {text:'서버 답안으로 복구 · 화면 이탈·번역 기록은 복구되지 않음',warning:false,recorded:false};if(!x||typeof x!=='object')return {text:'화면 이탈·번역 기록 없음 (기록 기능 이전 시험)',warning:false,recorded:false};if(x.source==='paper-omr')return {text:'종이 시험 · OMR 채점',warning:false,recorded:true};const leaves=Math.max(0,Number(x.leaves)||0),translated=x.translationDetected===true;
  return {text:`${leaves?`화면 이탈 ${leaves}회 · 총 ${duration(x.awaySeconds)}${leaves>1&&x.longestAwaySeconds?` (최장 ${duration(x.longestAwaySeconds)})`:''}`:'화면 이탈 없음'} · ${translated?'번역 감지됨':'번역 감지 없음'}`,warning:leaves>0||translated,recorded:true};}
 function status(chip,published){chip.textContent=published?'공개 완료':'학생 공개 대기';chip.classList.toggle('is-published',!!published);}
 // A printed round has questions only: no score, no screen record, nothing to publish.
 function paperCard(r,user,onScored){const card=el('section','mock-result-card is-paper'),top=el('div','mock-result-head'),n=Number(r.payload.attemptNo)||1;top.append(el('h3',null,`${r.payload.scheduledWeekId} 주 · ${n}회차 · 종이 시험 · 채점 전`),el('span','mock-status is-paper','종이 시험'));card.append(top);
  const foot=el('div','mock-result-foot'),note=el('p','mock-result-note',`${new Date(r.payload.generatedAt).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} 시험지 생성 · ${r.payload.questions?.length||0}문항 · 온라인 ${n}회차 대신 사용`),again=el('button','mock-publish mock-paper-reprint','출력하기');again.type='button';
  again.onclick=()=>{try{if(!app.MockPaperAdmin.reprint(r.payload))note.textContent='팝업이 차단되었습니다. 팝업을 허용한 뒤 출력하기를 다시 눌러 주세요.';}catch(e){note.className='mock-admin-error';note.textContent=app.MockPaperAdmin?.errorText?.(e)||e.message;}};foot.append(note,again);
  // The parent photographs the filled OMR card; the scored round then shows like an online result.
  if(app.MockPaperOmr){const omr=app.MockPaperOmr.mount(user,r.payload,{onSaved:onScored});foot.append(omr.camera,omr.trigger,omr.input,omr.cameraInput);card.append(foot,omr.panel);}else card.append(foot);return card;}
 async function render(user,host,options={}){const generation={};renders.set(host,generation);const alive=()=>host.isConnected&&window._adminData?.userId===user&&renders.get(host)===generation;host.classList.add('mock-admin');host.textContent='모의고사 기록을 확인하는 중...';let records;try{records=await app.MockPublication.list(user,{weeks:12});}catch(e){if(alive())host.textContent='시험 기록을 받지 못했습니다. Firebase 규칙과 계정 연결을 확인하고 다시 선택해 주세요.';return;}if(!alive())return;
  const weeklyScores=weeklyLowest(records);
  host.replaceChildren();
  const head=el('div','mock-admin-head'),titles=el('div');titles.append(el('h2',null,'모의고사 통계'),el('p','mock-admin-sub','채점된 회차 중 주별 과목별 최저점 · 채점된 종이 시험 포함 · 성적이 없는 과목은 빈칸'));
  const select=el('select','mock-admin-range');select.setAttribute('aria-label','조회 기간');for(const n of [4,8,12]){const o=el('option',null,`최근 ${n}주`);o.value=n;select.append(o);}
  head.append(titles,select);const chartCard=el('div','mock-admin-chart'),chart=el('div','weekly-score-chart'),tableHost=el('div','mock-admin-results');chartCard.append(chart);host.append(head);
  if(app.MockPaperAdmin){const paperHost=el('section','mock-paper-admin');host.append(paperHost);app.MockPaperAdmin.renderRounds(user,paperHost,{records,notice:options.notice,learnerName:window._adminData?.ud?.id||user,onChange:notice=>render(user,host,{notice})});}
  const learningHost=el('div','mock-learning-admin');host.append(chartCard,learningHost,tableHost);
  const learning=app.MockLearningAdmin?await app.MockLearningAdmin.mount(user,learningHost,records):null;if(!alive()||!learningHost.isConnected)return;
  function paint(){chart.replaceChildren();tableHost.replaceChildren();const count=Number(select.value),weeks=Array.from({length:count},(_,i)=>app.WeeklySchedule.weekDates(Date.now(),i-count+1)[0]);const canvas=document.createElement('canvas');canvas.setAttribute('aria-label','주간 과목별 모의고사 성적 추이');chart.append(canvas);if(window._adminWeekCharts?.mock)window._adminWeekCharts.mock.destroy();window._adminWeekCharts=window._adminWeekCharts||{};
   const font={family:"'Pretendard Variable', Pretendard, sans-serif",size:12};
   if(window.Chart)window._adminWeekCharts.mock=new Chart(canvas,{type:'line',data:{labels:weeks.map(w=>w.slice(5)),datasets:Object.keys(names).map(s=>({label:names[s],borderColor:colors[s],backgroundColor:colors[s],borderWidth:2.5,tension:.3,pointRadius:4,pointHoverRadius:6,spanGaps:false,data:weeks.map(w=>weeklyScores.get(w)?.[s]??null)}))},options:{responsive:true,maintainAspectRatio:false,scales:{y:{min:0,max:100,ticks:{stepSize:20,color:'#6e6559',font,callback:v=>`${v}점`},grid:{color:'#efe7d8'},border:{display:false}},x:{ticks:{color:'#6e6559',font},grid:{display:false}}},plugins:{legend:{position:'bottom',labels:{color:'#2b2620',font,usePointStyle:true,pointStyle:'circle',boxWidth:8,boxHeight:8,padding:16}},tooltip:{callbacks:{label:c=>`${c.dataset.label} ${c.parsed.y}점`}}}}});
   for(const r of [...records].filter(r=>weeks.includes(r.payload.scheduledWeekId)).sort((a,b)=>Number(b.payload.submittedAt||b.payload.generatedAt)-Number(a.payload.submittedAt||a.payload.generatedAt))){if(r.payload.status==='paper'){tableHost.append(paperCard(r,user,notice=>render(user,host,{notice})));continue;}const card=el('section','mock-result-card'),top=el('div','mock-result-head'),chip=el('span','mock-status');top.append(el('h3',null,`${r.payload.scheduledWeekId} 주 · ${r.payload.attemptNo||1}회차`),chip);status(chip,r.published);card.append(top);
    const sc=scores(r.payload),grid=el('div','mock-score-grid');for(const s of Object.keys(names).filter(s=>s!=='science'||['science75-v1','science125-v1'].includes(r.payload.examVersion))){const box=el('div','mock-score');box.style.setProperty('--subject',colors[s]);const pct=points(sc[s]);box.append(el('span','mock-score-name',names[s]),el('strong',null,pct==null?'—':`${pct}점`),el('small',null,sc[s].total?`${sc[s].correct}/${sc[s].total} 정답`:'자료 없음'));
     // Per-교시 time: online elapsed time, a paper round's entered time, or "시간 기록 없음" (never 0초 for an unrecorded paper round).
     const time=app.MockExam?.sectionTime?.(r.payload,s);if(time)box.append(el('small',`mock-score-time${time.recorded?'':' is-empty'}`,time.text));grid.append(box);}card.append(grid);
    const record=integrity(r.payload);card.append(el('p',`mock-integrity${record.warning?' is-warning':''}${record.recorded?'':' is-empty'}`,record.text));
    const foot=el('div','mock-result-foot'),note=el('p','mock-result-note',`${new Date(r.payload.submittedAt).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})} 제출 · ${r.payload.questions?.length||0}문항`);
    const publish=el('button','mock-publish',r.published?'공개 완료':'학습자에게 공개');publish.type='button';publish.disabled=!!r.published;publish.onclick=async()=>{publish.disabled=true;publish.textContent='서버 저장 확인 중...';try{await app.MockPublication.publish(user,r.assessmentId);r.published=true;publish.textContent='공개 완료';status(chip,true);learning?.refresh();}catch(e){publish.disabled=false;publish.textContent='학습자에게 공개';note.className='mock-admin-error';note.textContent=app.MockPaperAdmin?.errorText?.(e)||e.message;}};foot.append(note,publish);card.append(foot);
    const detail=el('details','mock-answers');detail.append(el('summary',null,'전체 문항별 답안과 해설'));const english=el('p','mock-answers-english');english.textContent='영어 세부 · '+['english','grammar','english_reading'].map(s=>{const attempts=(r.payload.initialAttempts||[]).filter(a=>(a.subject||r.payload.questions?.find(q=>q.id===a.questionId)?.subject)===s);return `${{english:'단어',grammar:'문법',english_reading:'독해'}[s]} ${attempts.filter(a=>a.correct).length}/${attempts.length}`;}).join(' · ');detail.append(english);
    for(const a of r.payload.initialAttempts||[]){const q=r.payload.questions?.find(q=>q.id===a.questionId),empty=a.selectedAnswer==null||a.selectedAnswer==='',state=a.correct?'correct':empty?'empty':'wrong',row=el('div',`mock-answer is-${state}`),meta=el('div','mock-answer-meta');meta.append(el('span','mock-answer-badge',a.correct?'정답':empty?'미응답':'오답'),el('span','mock-answer-subject',names[group(a.subject||q?.subject)]||''));row.append(meta,el('p','mock-answer-q',q?.question||a.question||''),el('p','mock-answer-a',`학생 답: ${a.selectedAnswer??'미응답'} · 정답: ${q?.answer??a.correctAnswer}`));if(q?.explanation)row.append(el('p','mock-answer-x',q.explanation));detail.append(row);}card.append(detail);learning?.decorateCard(r,card);tableHost.append(card);
   }if(!weeklyScores.size)tableHost.append(el('p','mock-admin-empty','새 종합 모의고사 제출 기록이 없습니다. 기존 3과목 시험의 점수는 기존 기록에서 확인할 수 있습니다.'));
  }select.onchange=paint;paint();
 }
 app.MockAdmin={render,scores,integrity};
})();
