(function(root){
 'use strict';
 const app=root.SmartStudy=root.SmartStudy||{},DAY=86400000;
 const quotas=Object.freeze({reading:11,korean_vocab:4,english:4,grammar:4,english_reading:7,math:12,math_formula:3,hanja:10});
 const version='20261116-mock25-v1';
 const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'').trim();
 // Choice order, case, and spacing are presentation, not a new question.
 function fingerprint(q){const lines=q.passageLines||q.passageText||q.sentences||[];return [q.subject,normalize(q.question||q.prompt),normalize(q.answer??q.correctAnswer),...(q.subject==='science'?[normalize(q.givens)]:[]),...(Array.isArray(lines)?lines:[lines]).map(normalize)].join('|');}
 function choiceKey(value){
  const text=normalize(value).replace(/\$/g,'');
  const fraction=text.match(/^(-?\d+)\/(\d+)([a-z%²³]*)$/)||text.match(/^\\frac\{(-?\d+)\}\{(\d+)\}([a-z%²³]*)$/);
  if(fraction&&Number(fraction[2])!==0)return `number:${Number(fraction[1])/Number(fraction[2])}:${fraction[3]}`;
  const decimal=text.match(/^(-?\d+(?:\.\d+)?)([a-z%²³]*)$/);
  return decimal?`number:${Number(decimal[1])}:${decimal[2]}`:text;
 }
 function valid(q){if(q?.kind==='written')return Boolean(q.question&&q.answer&&q.explanation&&(q.answerFormat!=='english-form'||Array.isArray(q.acceptedAnswers)&&q.acceptedAnswers.length&&q.acceptedAnswers.every(a=>typeof a==='string'&&a.trim())&&q.acceptedAnswers.includes(q.answer)));return Boolean(q&&q.question&&!/아직 개발 중|임시 문제/.test(q.question)&&Array.isArray(q.choices)&&q.choices.length>=2&&q.choices.every(c=>typeof c==='string'&&c.trim())&&new Set(q.choices.map(choiceKey)).size===q.choices.length&&q.choices.filter(c=>c===q.answer).length===1);}
 // Typed answers compare values, so 4/9, $rac{4}{9}$km and 0.444… style units do not matter.
 function writtenKey(value){
  const text=normalize(value).replace(/\$/g,'').replace(/^([^가-힣]*?)[가-힣]+$/,'$1'),key=choiceKey(text);
  return key.startsWith('number:')?key.split(':').slice(0,2).join(':'):key;
 }
 function grade(q,response){
  if(q?.kind==='written'){
   if(response===undefined||response===null||String(response).trim()==='')return {correct:false,status:'unanswered',answer:q.answer};
   const englishKey=value=>String(value??'').normalize('NFKC').trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/\s+([,.;!?])/g,'$1').replace(/[.!?]+$/,'');
   const correct=q.answerFormat==='english-form'
    ? (q.acceptedAnswers||[q.answer]).some(answer=>englishKey(response)===englishKey(answer))
    : writtenKey(response)===writtenKey(q.answer);return {correct,status:correct?'correct':'wrong',answer:q.answer};
  }
  if(!valid(q))return {correct:false,status:'invalid',answer:q?.answer??null};
  if(response===undefined||response===null||response==='')return {correct:false,status:'unanswered',answer:q.answer};
  if(typeof response!=='string'||!q.choices.includes(response))return {correct:false,status:'invalid',answer:q.answer};
  const correct=response===q.answer;return {correct,status:correct?'correct':'wrong',answer:q.answer};
 }
 const CAPS=Object.freeze({math:{unit:5,concept:2},math_formula:{unit:2,concept:1},grammar:{unit:2},hanja:{unit:5}});
 const MIX=Object.freeze({math:{challenge:.1,standard:.3},hanja:{challenge:.1,standard:.4}});
 const WRITTEN_MATH=2,HANJA_HISTORY_DAYS=120,HANJA_CURRENT_SHARE=5,HANJA_CURRENT_DAYS=14;
 const componentNames=Object.freeze({reading:'국어 독해',korean_vocab:'국어 어휘',english:'영어 단어',grammar:'영어 문법',english_reading:'영어 독해',math:'수학',math_formula:'수학 공식',hanja:'한자'});
 // Comparisons and "choose the formula" items need their options; numeric results can be typed.
 const writable=q=>!/ 중 |더 큰|더 작은|고르|알맞은 것/.test(q.question)&&writtenKey(q.answer).startsWith('number:');
 function hash(value){let result=2166136261;for(const ch of value){result^=ch.charCodeAt(0);result=Math.imul(result,16777619);}return result>>>0;}
 function random(seed){let state=hash(seed)||1;return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};}
 function shuffle(values,rng){const copy=[...values];for(let i=copy.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
 function contextOf(subject,r){
  const m=r.metadata||{},existing=app.LearningPlan?.contextOf(subject,r);if(existing)return existing;
  if(subject==='grammar'&&m.stageId&&m.unitId)return {levelId:m.stageId,unitId:m.unitId,title:m.unitTitle||''};
  if(subject==='math_formula'&&(m.formulaNumber||/^formula-\d+$/.test(m.unitId||'')))return {levelId:'formula',unitId:m.unitId||`formula-${m.formulaNumber}`,title:m.formulaTitle||''};
  if(subject==='hanja'&&m.unitId)return {unitId:m.unitId,title:m.unitTitle||''};
  return null;
 }
 // Pending writing is retained in the report, while only verified first answers establish learned scope.
 function firstAttempts(report){
  const m=report.metadata||{},all=m.initialAttempts||m.attempts||[],total=Number(report.totalQuestions);
  if(!Number.isInteger(total)||total<1||!Array.isArray(all))return null;
  if(m.writingPack){
   const pending=Number(m.pendingWritingCount||0),scored=all.filter(a=>!(a?.correct===null&&a.gradingStatus==='review_pending'));
   if(!Number.isInteger(pending)||pending<0||all.length!==total+pending||scored.length!==total||scored.some(a=>!a||typeof a.correct!=='boolean'||a.round&&a.round!==1))return null;
   return scored;
  }
  return all.length>=total&&all.slice(0,total).every(a=>a&&typeof a.correct==='boolean')?all.slice(0,total):null;
 }
 // Exposure review can establish a reading syllabus without establishing new mastery.
 function scopeReviewAllowed(r){
  const m=r.metadata||{},a=firstAttempts(r);
  return !m.review||(r.subject==='english_reading'&&!m.hintUsed&&a&&a.length===Number(r.totalQuestions)&&a.every(x=>(!x.round||x.round===1)&&!x.assisted&&!x.hintUsed));
 }
 // windowDays(subject) lets hanja look back further: earlier grades studied months ago are still "previously studied".
 function learnedScopes(reports,now,windowDays=()=>21){
  const groups=new Map(),unique=new Map();
  for(const r of reports){
   if(!r||typeof r!=='object')continue;
   const m=r.metadata||{},subject=m.source==='math-formula'?'math_formula':r.subject,at=Number(m.submittedAt||r.createdAt||r.date),total=Number(r.totalQuestions),attempts=firstAttempts(r);
   if(!quotas[subject]||!r.sessionId||m.assessment||m.assessmentId||m.mockExam||m.examTraining||!scopeReviewAllowed(r)||m.status==='draft'||m.status==='partial'||!Number.isInteger(total)||total<1||!attempts||!Number.isFinite(at)||at>now||at<now-(Number(windowDays(subject))||21)*DAY)continue;
   const c=contextOf(subject,r);if(!c)continue;
   const sessionKey=`${subject}:${r.sessionId}`;const entry={r,subject,at,context:c,attempts:attempts.slice(0,total)};
   if(!unique.has(sessionKey)||Number(r.updatedAt||r.date)>Number(unique.get(sessionKey).r.updatedAt||unique.get(sessionKey).r.date))unique.set(sessionKey,entry);
  }
  for(const e of [...unique.values()].sort((a,b)=>b.at-a.at)){
   const key=[e.subject,e.context.levelId||'',e.context.semesterId||'',e.context.unitId].join(':');
   const g=groups.get(key)||{subject:e.subject,context:e.context,attempts:[],reportIds:[],passageIds:new Set(),lastAt:e.at};
   g.attempts.push(...e.attempts);g.reportIds.push(e.r.sessionId);
   if(e.r.metadata?.passageId)g.passageIds.add(e.r.metadata.passageId);
   for(const a of e.attempts)if(a.passageId)g.passageIds.add(a.passageId);
   groups.set(key,g);
  }
  return [...groups.values()];
 }
 function core(subject,question,answer){return [subject,normalize(question).replace(/\$/g,''),normalize(answer).replace(/\$/g,'')].join('|');}
 // Each key maps to its latest exposure time, so the fallback can re-expose the oldest material first.
 function recentQuestions(reports,now,strict=false){
  const seen=new Map(),ids=new Map(),cores=new Map(),passageIds=new Map();
  const mark=(map,key,at)=>{if(key&&!(map.get(key)>=at))map.set(key,at);};
  for(const r of reports){if(!r||typeof r!=='object')continue;const at=Number(r.metadata?.submittedAt||r.createdAt||r.date);if(!Number.isFinite(at)||at>now||(!strict&&at<now-14*DAY))continue;
   const attempts=r.metadata?.initialAttempts||r.metadata?.attempts||[],questions=r.metadata?.questions||r.metadata?.questionSnapshot||[];
   for(const a of Array.isArray(attempts)?attempts:[]){if(!a)continue;const subject=a.subject||a.assessmentSubject||(r.metadata?.source==='math-formula'?'math_formula':r.subject);mark(seen,fingerprint({...a,subject,answer:a.correctAnswer??a.answer}),at);mark(cores,core(subject,a.question||a.prompt,a.correctAnswer??a.answer),at);if(a.fingerprint)mark(seen,a.fingerprint,at);if(a.passageId)mark(passageIds,String(a.passageId),at);if(a.questionId)mark(ids,String(a.questionId),at);}
   for(const q of Array.isArray(questions)?questions:[]){if(!q)continue;mark(seen,fingerprint(q),at);mark(cores,core(q.subject,q.question||q.prompt,q.answer??q.correctAnswer),at);if(q.fingerprint)mark(seen,q.fingerprint,at);if(q.passageId)mark(passageIds,String(q.passageId),at);if(q.id)mark(ids,String(q.id),at);}
  }
  return {seen,ids,cores,passageIds};
 }
 // Authored passage pools. Extension files push passages of the same shape into these globals
 // (window.MockKoreanTransfer / window.MockEnglishTransfer, or MockRetakeReading.korean/.english):
 //   Korean : {id:'mock-kr-g7-c', grade:7, title, lines:[paragraph,...], questions:[{id, skill, question, answer, choices:[4], explanation, evidenceLines:[0-based], difficulty, cognitiveDemand}]}
 //   English: {id:'mock-en-middle1-c', gradeId:'middle1', title, lines:[sentence,...], glossary:[{word,meaning}], questions:[same as Korean]}
 // Every round uses every pool; stored history decides what is fresh. Duplicate passage ids are used once.
 function passagePool(language, expanded=false){
  const rows=language==='korean'?[...root.MockKoreanTransfer||[],...root.MockRetakeReading?.korean||[]]:[...root.MockEnglishTransfer||[],...root.MockRetakeReading?.english||[]];
  // Supplement the larger exam with existing, same-grade texts the learner has NEVER seen.
  // Keep the original passage/question IDs so ordinary study exposure excludes them as well.
  // This widens text supply, not the evidenced grade or reading-skill scope; no repeated wording variants.
  if(expanded&&language==='korean')for(const p of root.ReadingPassages||[]){
   const questions=(p.questions||[]).filter(q=>Array.isArray(q.choices)&&q.choices.includes(q.answer)).map(q=>({...q,skill:skillOf(q.skill)||'fact',difficulty:q.difficulty||'standard',cognitiveDemand:/추론|근거|주장|의미|평가|관점|구조/.test(q.skill||'')?'reasoning':'application'}));
   if(questions.length)rows.push({id:p.id,grade:p.grade,title:p.title,lines:p.paragraphs||p.lines||p.sentences||[p.text||p.passage||''],questions});
  }
  if(expanded&&language==='english')for(const u of root.EnglishReadingData?.units||[])for(const p of u.passages||[]){
   const questions=(p.questions||[]).filter(q=>Array.isArray(q.choices)&&q.choices[q.answerIndex]!=null).map(q=>({...q,question:q.prompt,answer:q.choices[q.answerIndex],skill:q.type,difficulty:q.difficulty||'standard',cognitiveDemand:['main','inference','evidence','reference','structure'].includes(q.type)?'reasoning':'application'}));
   if(questions.length)rows.push({id:p.id,gradeId:u.gradeId||'grade6',title:p.title,lines:p.sentences,glossary:[],questions});
  }
  const ids=new Set();return rows.filter(p=>p&&p.id&&Array.isArray(p.questions)&&!ids.has(p.id)&&ids.add(p.id));
 }
 const skillOf=skill=>/중심|주제|제목/.test(skill||'')?'main':/내용 확인|정보 확인|사실/.test(skill||'')?'fact':/근거|주장/.test(skill||'')?'evidence':/추론|관점|심리|의미|평가|갈등|태도|정서|화자|상징|비유|표현|시점/.test(skill||'')?'inference':/구조|전개|역할|기능|설명 방식/.test(skill||'')?'structure':null;
 const q=(skill,question,answer,wrong,explanation)=>({skill,question,answer,choices:[answer,...wrong],explanation});
 // All passages below are newly authored educational fiction/exposition.
 // They assess an evidenced reading skill; they do not expand a unit's factual syllabus.
 const koreanPassages=[
  {id:'mock-library-box',title:'반납함을 옮긴 까닭',lines:['학교 도서관의 책 반납함은 문 안쪽에 있었다.','수업이 끝난 뒤 도서관 문이 잠기면 학생들은 책을 돌려줄 수 없었다.','사서는 반납함을 복도에 두자고 제안했다.','그러나 비상 통로를 막지 않도록 벽 안쪽의 빈 공간을 먼저 확인했다.','반납함을 옮긴 뒤 학생들은 문이 잠긴 시간에도 책을 반납할 수 있었다.','이 변화는 이용자의 불편을 줄이면서 안전도 고려한 결과였다.'],questions:[q('main','이 글의 중심 내용은?','안전을 고려한 반납함 이동으로 이용자의 불편을 줄였다.',['도서관 문이 잠기는 시간을 늦추어 반납의 불편을 줄였다.','사서는 비상 통로 앞 복도로 반납함을 옮기자고 제안했다.','반납함을 문 안쪽에 두어 책을 더 안전하게 보관했다.'],'마지막 문장이 편의와 안전을 함께 정리한다.'),q('fact','반납함을 옮기기 전에 확인한 것은?','비상 통로를 막지 않는 빈 공간',['문이 잠기는 시간과 반납 권수','복도를 지나는 학생들의 수','반납함이 들어갈 도서관 문 안쪽 공간'],'4행에 안전한 위치를 확인했다고 나온다.'),q('evidence','기존 반납함의 불편을 직접 보여 주는 내용은?','문이 잠기면 책을 돌려줄 수 없었다.',['사서는 반납함을 복도에 두자고 제안했다.','비상 통로를 막지 않을 빈 공간을 확인했다.','반납함은 도서관 문 안쪽에 있었다.'],'2행이 기존 위치의 문제를 직접 제시한다.'),q('inference','사서의 결정에서 알 수 있는 태도는?','편의를 개선할 때 안전 조건도 살핀다.',['안전을 위해 이용자의 불편은 참게 한다.','학생들이 요청할 때만 위치를 바꾼다.','반납함 위치는 사서 혼자 정해야 한다.'],'제안에 이어 비상 통로를 확인한 행동이 근거이다.'),q('structure','마지막 문장은 어떤 역할을 하는가?','앞의 변화가 지닌 의미를 정리한다.',['변화 뒤에 생긴 새 문제를 제시한다.','반납함을 옮긴 과정을 차례로 나열한다.','사서가 제안한 까닭을 처음 밝힌다.'],'편의와 안전이라는 결과를 종합한다.')]},
  {id:'mock-rain-record',title:'비 오는 날의 기록',lines:['지우는 비가 오는 날마다 교실 앞 신발장 바닥이 젖는다고 생각했다.','확인하기 위해 일주일 동안 날씨와 바닥 상태를 함께 적었다.','비가 온 세 날 중 우산을 입구에서 접은 두 날은 바닥이 많이 젖었다.','다른 한 날에는 우산을 밖에서 털고 들어왔고 바닥이 거의 젖지 않았다.','지우는 비 자체뿐 아니라 우산을 다루는 방법도 영향을 줄 수 있다고 말했다.','친구들은 다음 비 오는 날에도 같은 방법으로 기록을 이어 가기로 했다.'],questions:[q('main','이 글의 중심 내용은?','기록을 통해 젖은 바닥의 원인을 살피고 추가 확인을 계획했다.',['일주일의 기록으로 바닥이 젖는 원인이 우산임을 확정했다.','비가 오는 날에는 신발장 바닥이 젖는다는 생각이 옳았다.','우산을 입구에서 접으면 바닥이 덜 젖는다는 사실을 새로 알아냈다.'],'관찰 결과와 추가 확인 계획을 함께 포괄한다.'),q('fact','바닥이 거의 젖지 않은 날 학생들이 한 행동은?','우산을 밖에서 털고 들어왔다.',['우산을 입구에서 접고 들어왔다.','신발장 바닥을 미리 닦아 두었다.','우산을 교실 밖에 두고 들어왔다.'],'4행에 직접 제시되어 있다.'),q('evidence','우산을 다루는 방법도 영향을 줄 수 있다는 근거는?','우산을 밖에서 턴 날은 바닥이 거의 젖지 않았다.',['비가 온 날마다 신발장 바닥이 젖는다고 생각했다.','일주일 동안 날씨와 바닥 상태를 함께 적었다.','다음 비 오는 날에도 기록을 이어 가기로 했다.'],'같은 비 오는 날에도 행동에 따라 바닥 상태가 달랐다.'),q('inference','추가로 기록하려는 이유로 가장 적절한 것은?','관찰한 결과가 다른 날에도 나타나는지 확인하려고',['비가 온 날의 수를 더 정확하게 세어 보려고','우산을 입구에서 접는 방법이 낫다는 것을 보이려고','지우의 처음 생각이 맞았다는 것을 확정하려고'],'관찰은 제한된 기간이므로 다음 날의 확인이 필요하다.'),q('structure','2~4행의 전개 방식은?','관찰 방법과 비교 결과를 제시한다.',['문제의 원인과 해결책을 차례로 제시한다.','지우의 생각과 친구들의 반론을 대비한다.','날짜 순서에 따라 날씨 변화를 나열한다.'],'날씨·바닥을 기록한 방법과 상황별 결과를 설명한다.')]},
  {id:'mock-poster',title:'두 장의 안내문',lines:['학급은 물을 아끼자는 안내문 두 장을 만들었다.','첫 안내문에는 물을 아끼자는 말만 크게 적었다.','둘째 안내문에는 양치할 때 컵을 쓰고 수도꼭지를 잠그라는 행동을 적었다.','친구들은 둘째 안내문을 보면 무엇을 해야 할지 바로 알 수 있다고 말했다.','학급은 두 안내문을 번갈아 붙이고 실제 행동도 살펴보기로 했다.','좋은 안내는 목적을 전하는 데 더해 실천 방법을 알려 주어야 한다.'],questions:[q('main','글쓴이가 강조하는 좋은 안내의 조건은?','목적과 구체적인 실천 방법을 함께 알린다.',['물을 아끼자는 목적을 크고 분명하게 알린다.','목적보다 실천 방법 한 가지를 짧게 알린다.','친구들이 직접 만든 문장으로 목적을 알린다.'],'마지막 문장이 목적과 실천 방법을 함께 강조한다.'),q('fact','둘째 안내문에 적은 행동은?','양치할 때 컵을 쓰고 수도꼭지를 잠근다.',['물을 아끼자는 말을 크게 적어 붙인다.','양치할 때 컵을 쓰고 물을 받아 둔다.','세수할 때 수도꼭지를 잠그고 물을 받는다.'],'3행에 행동 두 가지가 제시된다.'),q('evidence','둘째 안내문이 이해하기 쉽다는 근거는?','친구들이 무엇을 해야 할지 바로 알 수 있다고 말했다.',['첫 안내문에는 물을 아끼자는 말만 크게 적었다.','학급은 두 안내문을 번갈아 붙이고 실제 행동도 살펴보기로 했다.','학급은 물을 아끼자는 안내문 두 장을 만들었다.'],'4행이 안내를 읽은 친구들의 반응을 직접 제시한다.'),q('inference','두 안내문을 번갈아 붙이며 행동을 보는 까닭은?','안내 방식이 실천에 어떤 영향을 주는지 살피려고',['친구들이 어느 안내문을 더 좋아하는지 물어보려고','두 안내문 중 더 눈에 띄는 위치를 찾으려고','첫 안내문이 더 효과적이라는 것을 증명하려고'],'5행은 안내 방식의 효과를 실제 행동으로 확인하는 계획이다.'),q('structure','첫째와 둘째 안내문을 함께 설명한 방식은?','두 대상의 차이를 비교한다.',['한 대상의 변화 과정을 나열한다.','문제와 해결 방법을 차례로 제시한다.','두 대상의 공통점을 묶어 설명한다.'],'1~4행이 목적만 있는 안내와 행동을 제시한 안내를 대비한다.')]},
  {id:'mock-paper-bridge',title:'종이 다리를 만드는 팀',lines:['민호의 팀은 종이 한 장으로 장난감 자동차를 받칠 다리를 만들었다.','처음에는 종이를 평평하게 놓았지만 자동차를 올리자 가운데가 처졌다.','민호는 실패한 종이를 버리려 했고 유나는 종이를 접어 보자고 제안했다.','팀은 같은 종이를 여러 번 접어 다시 양쪽 받침 위에 올렸다.','이번에는 자동차를 올려도 다리가 곧바로 처지지 않았다.','민호는 실패한 결과도 다음 방법을 찾는 단서가 된다는 것을 깨달았다.'],questions:[q('main','이 이야기의 주제로 가장 적절한 것은?','실패를 살피고 방법을 바꾸면 새로운 해결책을 찾을 수 있다.',['종이를 접어서 쓰면 평평한 종이보다 무거운 물건을 더 잘 받친다.','친구의 제안을 따르면 어떤 실험이든 성공할 수 있다.','실패한 재료는 버리고 새 재료로 다시 시작해야 한다.'],'처음 실패 뒤 같은 재료를 접어 개선한 사건과 깨달음이 근거이다.'),q('fact','팀이 두 번째 시도에서 바꾼 것은?','같은 종이를 여러 번 접었다.',['새 종이를 받아 평평하게 놓았다.','받침 사이의 거리를 더 좁혔다.','종이 두 장을 겹쳐서 올렸다.'],'4행에 직접 제시되어 있다.'),q('evidence','두 번째 시도의 결과를 보여 주는 문장은?','자동차를 올려도 다리가 곧바로 처지지 않았다.',['자동차를 올리자 다리의 가운데가 처졌다.','같은 종이를 여러 번 접어 받침 위에 올렸다.','유나는 종이를 접어 보자고 제안했다.'],'5행은 변화 뒤에 관찰한 결과이다.'),q('inference','마지막에 민호의 생각은 어떻게 달라졌는가?','실패를 버릴 대상으로만 보던 데서 개선의 단서로 보게 되었다.',['유나의 제안을 의심하던 데서 친구의 생각을 믿게 되었다.','평평한 종이가 더 튼튼하다고 보던 생각을 끝까지 지켰다.','종이 다리는 만들기 어렵다고 보던 데서 쉽다고 여기게 되었다.'],'3행의 버리려던 행동과 6행의 깨달음을 연결한다.'),q('structure','2행과 5행을 함께 제시한 효과는?','방법을 바꾸기 전과 후의 결과를 비교하게 한다.',['실패한 원인이 자동차의 무게임을 밝혀 준다.','민호와 유나의 의견이 어떻게 달랐는지 보여 준다.','다리를 만드는 과정을 순서대로 설명해 준다.'],'평평한 종이와 접은 종이의 결과를 대비한다.')]}
 ];
 const englishPassages=[
  {id:'mock-moon-picture',sourcePassageId:'er1-p0',title:'Two Moon Pictures',lines:['Jin looks at two pictures of the moon.','The first picture shows a thin curve.','The second picture shows a wider bright part.','Jin draws the two shapes in his notebook.','He learns that the pictures show a change in the moon.'],questions:[q('fact','What does Jin look at?','Two pictures of the moon',['Three pictures of the moon','Two pictures of the sun','The notebook of a friend'],'첫 문장에 달 사진 두 장을 본다고 나온다.'),q('main','What is the passage mainly about?','Jin compares two moon shapes.',['Jin draws a thin curve only.','Jin takes two moon pictures.','The moon stops changing its shape.'],'서로 다른 달 모양을 보고 기록하는 내용이다.'),q('reference','Who does “He” in sentence 5 refer to?','Jin',['the moon','the notebook','the first picture'],'앞 문장에서 그림을 그린 사람 Jin을 가리킨다.'),q('evidence','Which sentence shows that Jin keeps a record?','Sentence 4',['Sentence 1','Sentence 2','Sentence 3'],'4문장의 공책 그림이 기록의 근거이다.')]},
  {id:'mock-moon-observe',sourcePassageId:'er1-p0',title:'A Bright Part',lines:['Sora draws the moon on Monday.','The moon looks like a thin curve.','Three nights later, she looks at the moon again.','The bright part is wider, so she draws a new shape.','Her notebook shows the change over time.'],questions:[q('fact','When does Sora first draw the moon?','On Monday',['On Thursday','On Sunday','Every night'],'첫 문장에 Monday라고 제시한다.'),q('main','What does the notebook show?','A change in the moon over time',['A thin curve drawn on Monday','A moon shape that never changes','The days Sora goes to school'],'마지막 문장이 공책 기록의 의미를 정리한다.'),q('reference','Who does “she” in sentence 3 refer to?','Sora',['Monday','the moon','the bright part'],'앞 두 문장의 주인공 Sora를 가리킨다.'),q('evidence','Which sentence shows a different moon shape?','Sentence 4',['Sentence 1','Sentence 2','Sentence 3'],'4문장에서 밝은 부분이 더 넓어져 새 모양을 그린다.')]}
 ];
 function buildLegacy(user,now=Date.now(),options={}){
  const retake=Number(options.attemptNo)>1,strict=options.profile!=='legacy',buildVersion=strict?version:'20261019-mock-bank-v3';
  const expanded=strict&&!['legacy55-v1','science75-v1'].includes(options.examVersion);
  now=Number(now);if(!Number.isFinite(now))now=Date.now();
  // The parent's device supplies the learner's server reports; the learner's own device reads local ones.
  const reports=(options.reports||app.LocalRepository?.listReports(user)||[]).filter(r=>(!r.userId||r.userId===user)&&(!r.learnerId||r.learnerId===user));
  let scopes=learnedScopes(reports,now,subject=>strict&&subject==='hanja'?HANJA_HISTORY_DAYS:21);
  const weekDate=new Date(now+9*3600000);weekDate.setUTCDate(weekDate.getUTCDate()-(weekDate.getUTCDay()+6)%7);
  const weekStart=Date.parse(weekDate.toISOString().slice(0,10)+'T00:00:00+09:00');
  const currentSubjects=new Set(scopes.filter(g=>g.lastAt>=weekStart).map(g=>g.subject));
  // This week's units come first. Other units studied inside the evidence window are kept as the next
  // fresh source (then oldest-first re-exposure), so a subject is never blocked while older studied units remain.
  const primaryScope=g=>!strict||!currentSubjects.has(g.subject)||g.lastAt>=weekStart;
  const weeklyCoverage=Object.fromEntries(Object.keys(quotas).map(subject=>{
   const dates=reports.filter(r=>{const m=r.metadata||{};return (m.source==='math-formula'?'math_formula':r.subject)===subject&&!m.assessment&&!m.assessmentId&&!m.mockExam&&!m.examTraining&&scopeReviewAllowed(r)&&m.status!=='draft'&&m.status!=='partial'&&Number(r.totalQuestions)>0&&firstAttempts(r)!==null;}).map(r=>Number(r.metadata?.submittedAt||r.createdAt||r.date)).filter(at=>Number.isFinite(at)&&at<=now);
   const days=new Set(dates.filter(at=>at>=weekStart).map(at=>new Date(at+9*3600000).toISOString().slice(0,10))),newThisWeek=dates.length>0&&Math.min(...dates)>=weekStart;
   return [subject,{days:days.size,newThisWeek,weight:quotas[subject]*(newThisWeek?Math.min(5,days.size)/5:1)}];
  }));
  const history=[...reports];
  if(strict)for(const week of app.LocalRepository?.getPreference?.(`SmartStudy_MockExam_Index_${encodeURIComponent(user)}`,[])||[]){
   const draft=app.LocalRepository.getPreference(`SmartStudy_MockExam_${encodeURIComponent(user)}_${week}`,null);
   if(draft?.userId===user&&draft.questions?.length)history.push({date:draft.startedAt||now,metadata:{questions:draft.questions}});
  }
  for(const r of options.history||[]){const d=r.payload||r.snapshot||r;if(d?.userId===user&&Array.isArray(d.questions))history.push({date:d.startedAt||d.submittedAt||now,metadata:{questions:d.questions}});}
  const recent=recentQuestions(history,now,strict);
  const rng=random(`${user}:${Math.floor((now+9*3600000)/DAY)}:${buildVersion}:${options.attemptNo||1}`),pools=Object.fromEntries(Object.keys(quotas).map(s=>[s,[]])),reserve=Object.fromEntries(Object.keys(quotas).map(s=>[s,[]])),used=new Set(),meta=new Map(),rejected=[],sameWeek=Object.fromEntries(Object.keys(quotas).map(s=>[s,0]));
  function generated(factory){const previous=root.Math.random;root.Math.random=rng;try{return factory();}finally{root.Math.random=previous;}}
  // Latest time this exact content (passage, question core, fingerprint or source ID) was shown; null when never.
  function exposedAt(candidate,fp){
   const times=[candidate.passageId&&recent.passageIds.get(String(candidate.passageId)),recent.cores.get(core(candidate.subject,candidate.question,candidate.answer)),recent.seen.get(fp),recent.ids.get(candidate.id),candidate.sourceQuestionId&&recent.ids.get(String(candidate.sourceQuestionId))].filter(Number.isFinite);
   return times.length?Math.max(...times):null;
  }
  function add(g,item){
   const candidate={...item,subject:g.subject,context:{...g.context},kind:item.kind||'choice',choices:(item.choices||[]).map(String),answer:String(item.answer??''),explanation:item.explanation||'',evidenceReportIds:[...g.reportIds],sourceType:item.sourceType||'학습 범위의 검증 문항',repeated:Boolean(item.repeated),difficulty:item.difficulty||'basic',noveltyKind:item.noveltyKind||(item.repeated?'reexposure':'recall'),cognitiveDemand:item.cognitiveDemand||'recall'};
   if(strict&&candidate.repeated)return;
   if(!valid(candidate))return;
   // Not self-contained or not uniquely answerable: never shipped, not even as a fallback.
   const integrity=root.MockExamQuality?.validateItem?.(candidate);if(integrity&&!integrity.ok){rejected.push({subject:g.subject,question:candidate.question,errors:integrity.errors});return;}
   const fp=fingerprint(candidate);candidate.id=`mock:${g.subject}:${hash(fp).toString(36)}`;
   if(used.has(fp))return;
   if(strict){
    const at=exposedAt(candidate,fp);
    if(at!==null){
     // Already shown: kept only as an oldest-first fallback, and never inside the same week.
     if(at>=weekStart){sameWeek[g.subject]++;return;}
     Object.assign(candidate,{fingerprint:fp,choices:shuffle(candidate.choices,rng),repeated:true,noveltyKind:'re-exposure',originalNoveltyKind:candidate.noveltyKind,lastExposedAt:at,sourceType:`다시 보는 문항 · ${candidate.sourceType}`});
     used.add(fp);reserve[g.subject].push(candidate);
     meta.set(candidate,{primary:primaryScope(g),recency:g.lastAt||0,unit:[g.subject,g.context.levelId||'',g.context.semesterId||'',g.context.unitId||''].join(':')});
     return;
    }
   }else if(recent.seen.has(fp)||recent.ids.has(candidate.id)||candidate.sourceQuestionId&&recent.ids.has(String(candidate.sourceQuestionId)))return;
   candidate.fingerprint=fp;candidate.choices=shuffle(candidate.choices,rng);used.add(fp);pools[g.subject].push(candidate);
   meta.set(candidate,{primary:primaryScope(g),recency:g.lastAt||0,unit:[g.subject,g.context.levelId||'',g.context.semesterId||'',g.context.unitId||''].join(':')});
  }
  for(const g of scopes){
   const attempts=g.attempts,c=g.context;
   if(strict&&g.subject==='reading'){
    const grade=root.KoreanReadingCurriculum?.gradeOfUnit(c.unitId)||7;
    const skills=new Set(attempts.map(a=>{const p=(root.ReadingPassages||[]).find(p=>p.unitId===c.unitId&&(p.levelId||'level1')===(c.levelId||'level1')&&g.passageIds.has(p.id));const original=p?.questions?.find(q=>q.id===a.questionId||normalize(q.question)===normalize(a.question));return skillOf(a.skill||original?.skill);}).filter(Boolean));
    // Locating a stated fact is a prerequisite of the evidenced higher-order reading skills, not a new syllabus topic.
    if(skills.size)skills.add('fact');
    for(const p of passagePool('korean',expanded))if(Number(p.grade)===grade)for(const item of p.questions)if(skills.size)add(g,{...item,passageId:p.id,passageTitle:p.title,passageLines:p.lines,sourceQuestionId:item.id,conceptId:`reading:${item.skill}`,templateFamily:`new-reading:${p.id}:${item.skill}`,noveltyKind:'new-passage',cognitiveDemand:item.cognitiveDemand||(item.difficulty==='challenge'?'reasoning':'application'),sourceType:'같은 수준의 미노출 지문 · 배운 읽기 기능 적용'});
    continue;
   }
   if(strict&&g.subject==='english_reading'){
    const unit=root.EnglishReadingData?.units?.find(u=>u.id===c.unitId&&(u.gradeId||'grade6')===(c.levelId||'grade6'));
    const skills=new Set();for(const p of unit?.passages||[])if(g.passageIds.has(p.id))for(const a of attempts){const q=p.questions.find(q=>q.id===a.questionId||normalize(q.prompt)===normalize(a.question));if(q)skills.add(q.type);}
    // New quiz packs retain an explicit reading skill even when the original question ID has changed.
    if(expanded)for(const a of attempts){const skill=a.skill||a.questionType;if(['main','fact','reference','evidence','inference','vocabulary','structure','main-idea','detail','sequence','cause-effect'].includes(skill))skills.add(skill);}
    const learnedForm=attempts.some(a=>a.questionType==='rewrite'&&a.skill==='sentence-form');
    for(const p of passagePool('english',expanded))if(p.gradeId===(c.levelId||'grade6')){
     const candidates=[...p.questions,...(learnedForm?root.MockEnglishWriting?.create(p)||[]:[])];
     for(const item of candidates)if(skills.size)add(g,{...item,passageId:p.id,passageTitle:p.title,passageLines:p.lines,glossary:p.glossary||[],sourceQuestionId:item.id,conceptId:item.skill,templateFamily:`new-reading:${p.id}:${item.skill}`,noveltyKind:item.noveltyKind||'new-passage',cognitiveDemand:item.cognitiveDemand||(item.difficulty==='challenge'?'reasoning':'application'),sourceType:item.answerFormat==='english-form'?'모의고사 전용 새 문장 · 배운 형태 변환':'모의고사 전용 새 영어 지문 · 배운 독해 기능 적용'});
    }
    continue;
   }
   if(strict&&g.subject==='math'){
    for(const item of root.MockMathTransfer?.create(g,rng)||[])add(g,item);
    // Exact learned generators provide unseen numeric practice, never labelled reasoning.
    const source=root.MathQuizData?.[c.unitId]||{},known=new Set(attempts.map(a=>a.generator).filter(id=>id&&id!=='math_word_problem'));
    const templates=[...source.word||[],...source.advanced||[],...source.basic||[]],byGenerator=new Map();
    for(const t of templates)if(known.has(t.generator)&&!byGenerator.has(t.generator))byGenerator.set(t.generator,t);
    for(const [generator,t] of byGenerator)for(let i=0;i<80;i++)try{
     const item=generated(()=>root.Utils?.generateMathQuiz(t));if(!item||!Number.isInteger(Number(item.answer))||item.choices?.[Number(item.answer)]===undefined)continue;
     add(g,{...item,answer:String(item.choices[Number(item.answer)]),generator,conceptId:`numeric:${generator}`,templateFamily:`numeric:${generator}`,noveltyKind:'numeric-variation',cognitiveDemand:'recall',sourceType:'학습한 계산 유형 · 미출제 수치 변형',difficulty:'standard'});
    }catch(_){}
    continue;
   }
   if(strict&&g.subject==='math_formula'){for(const item of generated(()=>root.MockMathTransfer?.createFormula(g,rng))||[])add(g,item);continue;}
   if(g.subject==='reading'){
    const currentCourse=root.KoreanReadingCurriculum&&[...g.passageIds].some(id=>root.KoreanReadingCurriculum.isCurrentPassageId(id));
    const learnedSkills=new Set();
    for(const a of attempts){const p=(root.ReadingPassages||[]).find(p=>p.unitId===c.unitId&&(p.levelId||'level1')===(c.levelId||'level1')&&(g.passageIds.has(p.id)||(p.questions||[]).some(q=>q.id===a.questionId)));const original=p?.questions?.find(q=>q.id===a.questionId||normalize(q.question)===normalize(a.question));const skill=skillOf(a.skill||original?.skill);if(p&&original&&skill)learnedSkills.add(skill);}
    for(const p of shuffle([...koreanPassages,...root.MockReadingContent?.korean||[]],rng))for(const [index,item] of p.questions.entries())if(!currentCourse&&learnedSkills.has(item.skill))add(g,{...item,passageId:p.id,passageTitle:p.title,passageLines:p.lines,sourceQuestionId:`${p.id}:${index}`,sourceType:'자체 제작 새 지문 · 학습한 읽기 기능',conceptId:`reading:${item.skill}`,source:{kind:'original',note:'스마트 스터디 자체 제작'}});
    for(const p of root.ReadingPassages||[])if(p.unitId===c.unitId&&(p.levelId||'level1')===(c.levelId||'level1')&&g.passageIds.has(p.id)&&(!currentCourse||root.KoreanReadingCurriculum.isCurrentPassageId(p.id)))for(const item of p.questions||[])if(learnedSkills.has(skillOf(item.skill)))add(g,{...item,sourceQuestionId:item.id,explanation:item.evidence,passageId:p.id,passageLines:p.lines,passageTitle:p.title,repeated:true,sourceType:'학습한 지문 재확인'});
   }
   if(g.subject==='english'){
    const bank=root.vocabData?.[c.unitId]||[],learned=bank.filter(w=>attempts.some(a=>[a.word,a.correctAnswer,a.question].some(v=>normalize(v)===normalize(w.word))));
    for(const w of learned){const distractors=bank.filter(other=>normalize(other.word)!==normalize(w.word)&&normalize(other.meaning)!==normalize(w.meaning)&&!(w.altWords||[]).includes(other.word)&&!(other.altWords||[]).includes(w.word)&&(!w.def||normalize(other.def)!==normalize(w.def))).map(other=>other.word);if(new Set(distractors.map(normalize)).size<3)continue;
     add(g,{question:`“${w.meaning}”의 뜻을 가진 영어 단어는?`,choices:[w.word,...shuffle([...new Set(distractors)],rng).slice(0,3)],answer:w.word,explanation:`${w.word}: ${w.meaning}`,conceptId:`word:${w.word}`,questionType:'meaning',sourceType:'학습한 단어 뜻 확인'});
     if(retake&&w.def&&!String(w.def).toLowerCase().split(/\W+/).includes(w.word.toLowerCase()))add(g,{question:`Which word matches this definition?\n${w.def}`,choices:[w.word,...shuffle([...new Set(distractors)],rng).slice(0,3)],answer:w.word,explanation:`${w.word}: ${w.meaning}\n${w.def}`,conceptId:`word-definition:${w.word}`,sourceType:'학습한 단어 · 영어 뜻 해석',noveltyKind:'definition-interpretation',cognitiveDemand:'recall',difficulty:'standard'});
     const expression=new RegExp(`\\b${w.word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i'),sentence=String(w.ex||'');if(expression.test(sentence))add(g,{question:`${sentence.replace(expression,'_____')} (뜻: ${w.meaning})`,choices:[w.word,...shuffle([...new Set(distractors)],rng).slice(0,3)],answer:w.word,explanation:sentence,conceptId:`word:${w.word}`,questionType:'context',repeated:!retake,sourceType:retake?'학습한 단어 · 미출제 예문 빈칸':'학습한 예문 빈칸 재확인'});
    }
   }
   if(g.subject==='grammar'){
    const unit=root.EnglishGrammarData?.[c.levelId]?.units?.find(u=>u.id===c.unitId);const lessons=new Set();
    for(const [index,lesson] of (unit?.lessons||[]).entries())if(attempts.some(a=>Number.isInteger(a.lessonIndex)&&a.lessonIndex===index||(lesson.examples||[]).some(pair=>pair.some(part=>[a.answer,a.correctAnswer,a.question].some(v=>normalize(v)&&normalize(part)&&(normalize(v)===normalize(part)||normalize(v).includes(normalize(part))))))))lessons.add(index);
    for(const [index,lesson] of (unit?.lessons||[]).entries())if(attempts.some(a=>[lesson.title,lesson.principle].some(rule=>rule&&rule.length>8&&normalize(a.explanation).includes(normalize(rule)))))lessons.add(index);
    if(strict){for(const item of root.MockRetakeGrammar?.create(g,rng)||[])add(g,item);for(const item of root.MockGrammarTransfer||[])if(item.stageId===c.levelId&&item.unitId===c.unitId&&lessons.has(item.lessonIndex))add(g,{...item,templateFamily:`grammar:${c.levelId}:${c.unitId}:${item.lessonIndex}:${item.noveltyKind}`,conceptId:`lesson:${item.lessonIndex}`,cognitiveDemand:item.cognitiveDemand||(item.difficulty==='challenge'?'reasoning':'application'),sourceQuestionId:item.id,sourceType:'새 상황 문법 적용 · 오류 분석'});continue;}
    const learnedAnswers=new Set(attempts.map(a=>normalize(a.correctAnswer??a.answer)));
    for(const item of generated(()=>root.EnglishGrammarQuiz?.generate(c.unitId,250,'foundation'))||[]){
     const exact=attempts.some(a=>normalize(a.question)===normalize(item.question));
     const lessonMatch=[...lessons].some(i=>(unit.lessons[i].examples||[]).some(pair=>pair.some(part=>normalize(item.question).includes(normalize(part))||normalize(item.answer)===normalize(part))));
     // Closed be-verb substitution is one evidenced concept, not every lesson in e2.
     const beMatch=c.unitId==='e2'&&['am','is','are'].some(v=>learnedAnswers.has(v))&&['am','is','are'].includes(item.answer)&&item.question.includes('___');
     if(exact||lessonMatch||beMatch)add(g,{...item,repeated:true,sourceType:'학습한 문법 개념 재확인',conceptId:lessonMatch?`lesson:${[...lessons].find(i=>(unit.lessons[i].examples||[]).some(pair=>pair.some(part=>normalize(item.question).includes(normalize(part))||normalize(item.answer)===normalize(part))))}`:'evidenced-question'});
    }
    if(c.unitId==='e2'&&['am','is','are'].some(v=>learnedAnswers.has(v)))for(const item of [q('be','My sister ___ at school.','is',['am','are','be'],'단수 주어 my sister에는 is를 쓴다.'),q('be','You ___ my friend.','are',['am','is','be'],'you에는 are를 쓴다.'),q('be','I ___ ready for class.','am',['is','are','be'],'I에는 am을 쓴다.'),q('be','The two books ___ on the desk.','are',['am','is','be'],'복수 주어 the two books에는 are를 쓴다.')])add(g,{...item,conceptId:'be-present',sourceType:'학습한 be동사 개념의 새 예문'});
   }
   if(g.subject==='korean_vocab'){
    // 학습한 낱말만 출제한다. 같은 낱말이라도 아직 풀지 않은 유형은 새 문항으로 본다.
    const vocab=root.KoreanVocabData,quiz=root.KoreanVocabQuiz,level=vocab?.levels?.[c.levelId];
    if(vocab&&quiz&&level){
     const levelPool=level.units.flatMap(u=>u.words.map(w=>({...w,levelId:level.id,unitId:u.id,unitTitle:u.title})));
     const seenTypes=new Map();for(const a of attempts){const id=a.wordId||a.wrongNoteId;if(id)seenTypes.set(id,new Set([...(seenTypes.get(id)||[]),a.type]));}
     for(const word of levelPool.filter(w=>seenTypes.has(w.id)))for(const type of quiz.available(word)){
      const item=quiz.question(word,type,levelPool,rng);if(!item)continue;
      add(g,{question:item.question,choices:item.choices,answer:item.answer,explanation:item.explanation,passageTitle:item.passage?.title||'',passageLines:item.passage?.lines||undefined,
       noveltyKind:'recall',cognitiveDemand:'recall',conceptId:`vocab:${word.id}`,wordId:word.id,questionType:type,repeated:seenTypes.get(word.id).has(type),sourceType:'학습한 어휘 확인',difficulty:level.id==='level2'?'standard':'basic'});
     }
    }
   }
   if(g.subject==='english_reading'){
    const unit=root.EnglishReadingData?.units?.find(u=>u.id===c.unitId&&(u.gradeId||'grade6')===(c.levelId||'grade6'));
    for(const p of unit?.passages||[]){if(!g.passageIds.has(p.id))continue;
     const skills=new Set(attempts.map(a=>p.questions.find(q=>q.id===a.questionId||normalize(q.prompt)===normalize(a.question))?.type).filter(Boolean));
     for(const variant of [...englishPassages,...root.MockReadingContent?.english||[]].filter(v=>v.sourcePassageId===p.id)){
      const words=[...(p.vocabulary||[]).map(w=>normalize(w.word)),...(p.sentences||[]).map(normalize)];
      if(!(variant.requiredVocabulary||[]).every(word=>words.some(known=>known.includes(normalize(word)))))continue;
      for(const item of variant.questions)if(skills.has(item.skill))add(g,{...item,passageId:variant.id,passageTitle:variant.title,passageLines:variant.lines,sourcePassageId:p.id,sourceGrammarTags:[...p.grammarTags||[]],sourceVocabulary:[...variant.requiredVocabulary||[]],conceptId:item.skill,sourceType:'자체 제작 새 지문 · 학습한 독해 기능',source:{kind:'original',note:'스마트 스터디 자체 제작'}});
     }
     for(const item of p.questions||[])if(skills.has(item.type))add(g,{question:item.prompt,choices:item.choices,answer:item.choices[item.answerIndex],explanation:item.explanation,sourceQuestionId:item.id,conceptId:item.type,passageId:p.id,passageTitle:p.title,passageLines:p.sentences,repeated:true,sourceType:'학습한 영어 지문 재확인'});
    }
   }
   if(g.subject==='math'){
    const source=root.MathQuizData?.[c.unitId]||{},templates=[...source.basic||[],...source.advanced||[],...source.word||[]];
    const tiers=new Map([...(source.basic||[]).map(t=>[t,'basic']),...(source.word||[]).map(t=>[t,'standard']),...(source.advanced||[]).map(t=>[t,'challenge'])]);
    // The legacy generic word generator draws several unrelated concepts.
    // Its name alone does not prove which concept the child actually learned.
    const generators=new Set(attempts.map(a=>a.generator).filter(value=>value&&value!=='math_word_problem'));
    const distinct=new Map();for(const t of templates){if(t.generator&&generators.has(t.generator))distinct.set(`g:${t.generator}`,t);else if(!t.generator&&attempts.some(a=>normalize(a.question)===normalize(t.question)))distinct.set(`q:${normalize(t.question)}`,t);}
    for(const [key,t] of distinct)for(let index=0;index<(t.generator?6:1);index++)try{const item=generated(()=>root.Utils?.generateMathQuiz(t));if(!item||!Number.isInteger(Number(item.answer))||item.choices?.[Number(item.answer)]===undefined)continue;add(g,{...item,answer:String(item.choices[Number(item.answer)]),generator:t.generator,conceptId:key,difficulty:tiers.get(t)||'basic',sourceType:t.generator?'학습한 계산 유형 · 숫자 변형 재연습':'학습한 계산 문항 재확인',repeated:true});}catch(_){/* An unsupported generator is a shortage, not permission to expand scope. */}
   }
   if(g.subject==='math_formula'){
    const number=Number(c.unitId.replace('formula-',''));if(!(root.MATH_FORMULAS||[]).some(f=>f.number===number))continue;
    const learnedKinds=new Set(attempts.map(a=>a.questionId?.replace(`formula-${number}-`,'')).filter(Boolean));
    for(let index=0;index<8;index++)for(const item of generated(()=>root.MathFormulaReview?.create(number,'foundation')||root.MathFormulaQuiz?.create(number))||[]){
     if(item.kind!=='choice')continue;
     const exact=attempts.some(a=>normalize(a.question)===normalize(item.prompt));
     const supported=exact||item.noteType&&learnedKinds.has(item.noteType);
     // Givens alone ("밑변: 8 cm") do not say which figure they describe.
     const figure=root.MockMathTransfer?.figureOf?.(number),givens=item.givens?(figure?`${figure}의 ${root.MockMathTransfer.describeGivens(item.givens)}입니다.${/원주율/.test(item.givens)?' (원주율 3.14)':''}\n${figure}의 `:item.givens+'\n'):'';
     if(supported)add(g,{question:`${givens}${item.noteType==='formula-recall'?`${c.title||c.unitId}: `:''}${item.prompt}`+(item.unit?` (단위: ${item.unit})`:''),choices:item.choices,answer:item.answer,explanation:item.solution,unit:item.unit,conceptId:item.noteType||'evidenced-formula-question',repeated:true,sourceType:'학습한 공식 적용 유형 · 재연습'});
    }
   }
   if(g.subject==='hanja'){
    if(strict){for(const item of root.MockHanjaTransfer?.create(g,root.vocabHanja?.[c.unitId]||[],rng)||[])add(g,item);continue;}
    const bank=root.vocabHanja?.[c.unitId]||[],level=Number(String(c.unitId).replace(/\D/g,'')),difficulty=level>=7?'basic':level===6?'standard':'challenge';
    for(const w of bank)if(attempts.some(a=>[a.hanja,a.word,a.question,a.correctAnswer].some(v=>normalize(v)===normalize(w.hanja))||String(a.question||'').includes(w.hanja))){
     const answer=`${w.meaning} ${w.eum}`,other=[...new Set(bank.map(x=>`${x.meaning} ${x.eum}`))].filter(v=>v!==answer);if(other.length>=3)add(g,{question:`${w.hanja}의 뜻과 음은?`,choices:[answer,...shuffle(other,rng).slice(0,3)],answer,explanation:`${w.hanja}: ${answer}`,conceptId:`hanja:${w.hanja}`,difficulty,sourceType:'학습한 한자 뜻·음 확인'});
     const others=[...new Set(bank.map(x=>x.hanja))].filter(v=>v!==w.hanja);if(others.length>=3)add(g,{question:`“${w.meaning} ${w.eum}”에 알맞은 한자는?`,choices:[w.hanja,...shuffle(others,rng).slice(0,3)],answer:w.hanja,explanation:`${answer}은 ${w.hanja}이다.`,conceptId:`hanja:${w.hanja}`,difficulty,sourceType:'학습한 한자 읽기 확인'});
    }
   }
  }
  // Recent units come first, caps keep one unit or question type from filling a subject,
  // and a small share of harder items is reserved. Caps are a preference: a learner who
  // studied only one unit still receives a complete exam.
  function select(subject,pool,required){
   if(strict&&['reading','english_reading'].includes(subject)&&required>0){
    const texts=new Map();for(const q of pool){const rows=texts.get(q.passageId)||[];rows.push(q);texts.set(q.passageId,rows);}
    const full=shuffle([...texts.values()].filter(rows=>rows.length>=required),rng).sort((a,b)=>Number(b.some(q=>q.answerFormat==='english-form'))-Number(a.some(q=>q.answerFormat==='english-form'))||b.filter(q=>q.cognitiveDemand==='reasoning').length-a.filter(q=>q.cognitiveDemand==='reasoning').length);
    if(full.length)pool=full[0];else{const ordered=shuffle([...texts.values()],rng).sort((a,b)=>b.length-a.length);let bundled=[];for(const rows of ordered){bundled.push(...rows);if(bundled.length>=required)break;}if(bundled.length>=required)pool=bundled;}
   }
   const order=list=>shuffle(list,rng).sort((a,b)=>(strict?(Number(['application','reasoning'].includes(b.cognitiveDemand))-Number(['application','reasoning'].includes(a.cognitiveDemand))):0)||(meta.get(b)?.recency||0)-(meta.get(a)?.recency||0));
   const ranked=[...order(pool.filter(q=>!q.repeated)),...order(pool.filter(q=>q.repeated))];
   const cap=CAPS[subject]||{},picked=[],units=new Map(),concepts=new Map();
   const fits=q=>(!cap.unit||(units.get(meta.get(q)?.unit)||0)<cap.unit)&&(!cap.concept||(concepts.get(q.conceptId)||0)<cap.concept);
   const take=q=>{picked.push(q);const unit=meta.get(q)?.unit;units.set(unit,(units.get(unit)||0)+1);concepts.set(q.conceptId,(concepts.get(q.conceptId)||0)+1);};
   for(const [tier,share] of Object.entries(strict?{challenge:.25,standard:.6}:(MIX[subject]||{}))){let left=Math.round(required*share);for(const q of ranked)if(left>0&&q.difficulty===tier&&!picked.includes(q)&&fits(q)){take(q);left--;}}
   for(const q of ranked)if(picked.length<required&&!picked.includes(q)&&fits(q))take(q);
   for(const q of ranked)if(picked.length<required&&!picked.includes(q)&&(!strict||!cap.concept||(concepts.get(q.conceptId)||0)<cap.concept))take(q);
   for(const q of ranked)if(picked.length<required&&!picked.includes(q))take(q);
   if(subject==='english_reading'&&required>=2&&!picked.some(q=>q.answerFormat==='english-form')){
    const written=ranked.find(q=>q.answerFormat==='english-form');
    if(written)picked.splice(picked.length-1,1,written);
   }
   return shuffle(picked,rng);
  }
  if(!strict){
  const items=[],shortages={};
  // 어휘를 먼저 뽑고, 모자란 만큼 국어 독해를 더 뽑아 국어 영역 15문항을 맞춘다.
  const order=['korean_vocab',...Object.keys(quotas).filter(s=>s!=='korean_vocab')];
  let vocabularyShort=0,vocabularyItems=[];
  for(const subject of order){
   const required=quotas[subject]+(subject==='reading'?vocabularyShort:0);
   const selected=select(subject,pools[subject],required);
   if(subject==='korean_vocab'){vocabularyShort=required-selected.length;vocabularyItems=selected;continue;}
   if(subject==='math')selected.filter(writable).slice(0,WRITTEN_MATH).forEach(q=>Object.assign(q,{kind:'written',inputHint:'분수는 4/9처럼 쓰고, 단위는 빼도 돼요.'}));
   items.push(...selected);
   if(subject==='reading')items.push(...vocabularyItems); // 국어 영역: 독해 다음에 어휘
   if(selected.length<required)shortages[subject]={required,actual:selected.length,missing:required-selected.length,reason:strict?'학습한 범위에서 아직 풀지 않은 적용·추론 문항이 부족합니다. 이미 푼 문제로 채우지 않았습니다.':'최근 3주 실제 학습의 세부 근거 또는 최근 14일 미출제 문항이 부족합니다.'};
  }
  const quality=strict?(root.MockExamQuality?.evaluate(items)||{complete:false,deficits:{dependency:{reason:'시험 품질 검사 준비가 필요합니다.'}}}):null;
  return {items,quotas:{...quotas},shortages,quality,complete:Object.keys(shortages).length===0&&(!strict||quality.complete),version:buildVersion,policyId:strict?root.MockExamQuality?.policyId:null,scopeCutoffAt:now,evidenceWindowDays:21,repeatAvoidanceDays:strict?null:14,repeatPolicy:strict?'all-stored-history':'14-days',newQuestionCount:items.filter(q=>!q.repeated).length,reexposureCount:items.filter(q=>q.repeated).length};
  }
  const areaSubjects={reading:['reading','korean_vocab'],english:['english','grammar','english_reading'],math:['math','math_formula'],hanja:['hanja']};
  const effectiveQuotas=Object.fromEntries(Object.keys(quotas).map(s=>[s,0])),items=[],shortages={},coverageNotes=[],componentNotes=[],reexposureAudit=[],taken=new Set();
  const studied=new Set(scopes.map(g=>g.subject)),supply=s=>pools[s].length+reserve[s].length;
  function freshPick(subject,required,accept){
   if(required<=0)return [];
   const rows=select(subject,pools[subject].filter(q=>!taken.has(q)&&accept(q)),required);rows.forEach(q=>taken.add(q));return rows;
  }
  // Fallback: previously shown material, oldest last exposure first (so anything unseen for 4+ weeks comes
  // before last week's). A passage is re-shown as a unit. Same-week material never reaches this reserve.
  function reservePick(subject,required,accept,scope){
   if(required<=0)return [];
   const groups=new Map();
   for(const q of reserve[subject])if(!taken.has(q)&&accept(q)){const key=q.passageId?`p:${q.passageId}`:`q:${q.fingerprint}`;const rows=groups.get(key)||[];rows.push(q);groups.set(key,rows);}
   const ordered=shuffle([...groups.values()],rng).map(rows=>({rows,at:Math.max(...rows.map(q=>q.lastExposedAt))})).sort((a,b)=>a.at-b.at),out=[];
   let newestUsedAt=null,oldestUnusedAt=null;
   for(const group of ordered){
    if(out.length<required){for(const q of group.rows)if(out.length<required){out.push(q);taken.add(q);}newestUsedAt=Math.max(newestUsedAt??group.at,group.at);}
    else oldestUnusedAt=Math.min(oldestUnusedAt??group.at,group.at);
   }
   if(out.length)reexposureAudit.push({subject,scope,used:out.length,newestUsedAt,oldestUnusedAt});
   return out;
  }
  // Widening order: (a) fresh items from this week's units, (b) fresh items from other units studied in the
  // evidence window, (c) oldest-first re-exposure from earlier weeks, (d) only then a shortage.
  const primary=q=>meta.get(q)?.primary!==false;
  const fill=(subject,required,accept=()=>true,scope='all')=>{const first=freshPick(subject,required,q=>accept(q)&&primary(q)),second=freshPick(subject,required-first.length,q=>accept(q)&&!primary(q)),fresh=[...first,...second];return [...fresh,...reservePick(subject,required-fresh.length,accept,scope)];};
  // Hanja: half from the grade being studied now (latest hanja study context), half from earlier studied grades;
  // whichever side is short is filled from the other.
  // Current grade = the most advanced grade studied in the last 14 days (several grades are often solved the same
  // day, so the latest session is not the learner's level). Previous = lower studied grades.
  const hanjaOrder=Object.keys(root.vocabHanja||{}),hanjaRank=unitId=>{const i=hanjaOrder.indexOf(unitId);return i<0?-1:i;};
  const hanjaScopes=scopes.filter(g=>g.subject==='hanja'),recentHanja=hanjaScopes.filter(g=>g.lastAt>=now-HANJA_CURRENT_DAYS*DAY);
  const currentHanja=[...(recentHanja.length?recentHanja:hanjaScopes)].sort((a,b)=>hanjaRank(b.context?.unitId)-hanjaRank(a.context?.unitId)||b.lastAt-a.lastAt)[0]?.context?.unitId||null;
  const isCurrentHanja=q=>q.context?.unitId===currentHanja,isPreviousHanja=q=>!isCurrentHanja(q)&&hanjaRank(q.context?.unitId)<hanjaRank(currentHanja),isOtherHanja=q=>!isCurrentHanja(q);
  function hanjaPick(required){
   const current=fill('hanja',Math.min(expanded?13:HANJA_CURRENT_SHARE,required),isCurrentHanja,'current-grade');
   const previous=fill('hanja',required-current.length,isPreviousHanja,'previous-grades');
   const extra=fill('hanja',required-current.length-previous.length,isCurrentHanja,'current-grade-extra');
   return [...current,...previous,...extra,...fill('hanja',required-current.length-previous.length-extra.length,isOtherHanja,'other-grades')];
  }
  for(const [area,subjects] of Object.entries(areaSubjects)){
   const target=expanded?25:area==='hanja'?10:15,examinable=subjects.filter(s=>supply(s)+sameWeek[s]>0);
   // Studied but nothing at all can be generated from that evidence (e.g. only formula-recall answers): not examinable.
   for(const s of subjects)if(studied.has(s)&&!supply(s)&&!sameWeek[s])componentNotes.push({subject:s,reason:expanded?`${componentNames[s]}: 학습 기록은 있지만 출제할 수 있는 문항이 없어 출제 자료 확인이 필요합니다.`:`${componentNames[s]}: 학습 기록은 있지만 그 기록으로 출제할 수 있는 문항이 없어 같은 영역의 다른 과목에 배분했습니다.`});
   // Intended share from the default quotas and this week's coverage weights, independent of how many fresh items exist.
   const weights=new Map(examinable.map(s=>[s,Math.max(.01,weeklyCoverage[s].weight)])),sum=[...weights.values()].reduce((a,b)=>a+b,0),share=new Map(examinable.map(s=>[s,0]));
   for(let i=0;i<target&&examinable.length;i++){const next=[...examinable].sort((a,b)=>{
    const delta=(target*weights.get(b)/sum-share.get(b))-(target*weights.get(a)/sum-share.get(a));
    return Math.abs(delta)>1e-9?delta:expanded?quotas[b]-quotas[a]||subjects.indexOf(a)-subjects.indexOf(b):0;
   })[0];share.set(next,share.get(next)+1);}
   let actual=0;const short=[];
   // A studied component that could not be generated is an error, not permission to silently omit it.
   if(expanded)for(const subject of subjects)if(studied.has(subject)&&!examinable.includes(subject))short.push({subject,required:Math.max(1,Math.round(target*quotas[subject]/subjects.reduce((n,s)=>n+quotas[s],0))),actual:0});
   for(const subject of subjects){
    const required=share.get(subject)||0,selected=shuffle(subject==='hanja'?hanjaPick(required):fill(subject,required),rng);
    effectiveQuotas[subject]=selected.length;actual+=selected.length;
    if(subject==='math')selected.filter(writable).slice(0,WRITTEN_MATH).forEach(q=>Object.assign(q,{kind:'written',inputHint:'분수는 4/9처럼 쓰고, 단위는 빼도 돼요.'}));items.push(...selected);
    if(selected.length<required)short.push({subject,required,actual:selected.length});
    if(weeklyCoverage[subject].newThisWeek&&weeklyCoverage[subject].days)coverageNotes.push({subject,days:weeklyCoverage[subject].days,questions:selected.length});
   }
   // A studied component is never silently replaced by another one: its gap blocks the exam with the reason.
   if(short.length){const required=short.reduce((n,s)=>n+s.required,0),got=short.reduce((n,s)=>n+s.actual,0);
    shortages[area]={required,actual:got,missing:required-got,subjects:short,reason:`${short.map(s=>`${componentNames[s.subject]} ${s.actual}/${s.required}문항`).join(', ')}: 새 문항과 다시 보는 문항(가장 오래전에 본 것부터)을 모두 써도 배정된 비율을 채우지 못했습니다. 다른 과목 문항으로 대신 채우지 않았습니다. 출제 자료 보충이 필요합니다.`};}
   else if(actual<target)shortages[area]={required:target,actual,missing:target-actual,reason:'학습한 범위의 출제 자료를 준비하지 못했습니다. 추가 학습을 요구하는 조건이 아닙니다.'};
  }
  const quality=root.MockExamQuality?.evaluate(items)||{complete:false,summary:{},deficits:{}};
  const hanjaItems=items.filter(q=>q.subject==='hanja');
  return {items,quotas:effectiveQuotas,shortages,quality,qualityAdvisory:true,weeklyCoverage,coverageNotes,componentNotes,complete:items.length===(expanded?100:55)&&!Object.keys(shortages).length,version:buildVersion,policyId:'weekly-transfer-20261024',scopeCutoffAt:now,evidenceWindowDays:21,hanjaEvidenceWindowDays:HANJA_HISTORY_DAYS,repeatAvoidanceDays:null,repeatPolicy:'all-stored-history',reexposurePolicy:'oldest-first-never-same-week',newQuestionCount:items.filter(q=>!q.repeated).length,reexposureCount:items.filter(q=>q.repeated).length,reexposureAudit,freshLeft:Object.fromEntries(Object.keys(quotas).map(s=>[s,pools[s].filter(q=>!taken.has(q)).length])),rejectedCount:rejected.length,rejectedSamples:rejected.slice(0,20),
   hanjaSplit:{currentLevel:currentHanja,current:hanjaItems.filter(isCurrentHanja).length,previous:hanjaItems.filter(isOtherHanja).length}};

 }
 // Science eligibility is restricted to complete, unassisted first submissions in the target week.
 function scienceEvidence(reports,user,now){
  const date=new Date(now+9*3600000);date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
  const start=Date.parse(date.toISOString().slice(0,10)+'T00:00:00+09:00'),unique=new Map();
  for(const r of reports||[]){const m=r?.metadata||{},at=Number(m.submittedAt||r?.createdAt||r?.date),a=m.initialAttempts||m.attempts;
   if(root.SciencePolicy&&!root.SciencePolicy.validMasteryEvidence(r,{now}))continue;
   if(root.ScienceData&&!root.ScienceData.units.some(u=>u.id===m.unitId&&u.levelId===m.levelId))continue;
   if(r?.subject!=='science'||m.source!=='science'||new Set((a||[]).map(x=>x?.questionId)).size!==10||!r.sessionId||(r.userId&&r.userId!==user)||(r.learnerId&&r.learnerId!==user)||Number(r.totalQuestions)!==10||!Array.isArray(a)||a.length!==10||a.some(x=>typeof x?.correct!=='boolean'||x.round&&x.round!==1||x.assisted||x.hintUsed||x.exposure?.review)||m.review||m.hintUsed||m.assessment||m.assessmentId||m.mockExam||m.examTraining||r.draft||m.draft||['draft','partial','active','in-progress'].includes(r.status||m.status)||!m.unitId||m.levelId!=='level1'||!Number.isFinite(at)||at<start||at>now)continue;
   if(!unique.has(r.sessionId))unique.set(r.sessionId,{r,at,unitId:m.unitId,levelId:m.levelId,domainId:m.domainId||m.domain,attempts:a});
  }return [...unique.values()];
 }
 function build(user,now=Date.now(),options={}){
  const expanded=options.profile!=='legacy'&&!['legacy55-v1','science75-v1'].includes(options.examVersion),scienceCount=expanded?25:20;
  const base=buildLegacy(user,now,options),reports=(options.reports||app.LocalRepository?.listReports(user)||[]),evidence=scienceEvidence(reports,user,now);
  base.examVersion=expanded?(evidence.length?'science125-v1':'classic100-v1'):(evidence.length?'science75-v1':'legacy55-v1');
  if(!evidence.length)return base;
  const weights=new Map();for(const e of evidence)weights.set(e.unitId,(weights.get(e.unitId)||0)+e.attempts.length);
  const sum=[...weights.values()].reduce((a,b)=>a+b,0),shares=[...weights].map(([unitId,w])=>({unitId,raw:scienceCount*w/sum,n:Math.floor(scienceCount*w/sum)}));
  let left=scienceCount-shares.reduce((n,x)=>n+x.n,0);for(const row of [...shares].sort((a,b)=>(b.raw-b.n)-(a.raw-a.n)||a.unitId.localeCompare(b.unitId)))if(left-->0)row.n++;
  const source=root.ScienceMockData,all=Array.isArray(source)?source:source?.items||source?.questions||source?.units?.flatMap(u=>(u.questions||[]).map(q=>({...q,unitId:q.unitId||u.id})))||[];
  const history=[...reports];for(const slot of app.LocalRepository?.getPreference?.(`SmartStudy_MockExam_Index_${encodeURIComponent(user)}`,[])||[]){const d=app.LocalRepository.getPreference(`SmartStudy_MockExam_${encodeURIComponent(user)}_${slot}`,null);if(d?.userId===user)history.push({date:d.startedAt,metadata:{questions:d.questions}});}
  for(const row of options.history||[]){const d=row.payload||row.snapshot||row;if(d?.userId===user)history.push({date:d.startedAt||d.submittedAt,metadata:{questions:d.questions}});}
  const recent=recentQuestions(history,now,true),week=new Date(now+9*3600000);week.setUTCDate(week.getUTCDate()-(week.getUTCDay()+6)%7);const start=Date.parse(week.toISOString().slice(0,10)+'T00:00:00+09:00');
  const chosen=[],seen=new Set(),rng=random(`${user}:science:${now}:${options.attemptNo||1}`);
  for(const share of shares){const rows=all.filter(q=>q.unitId===share.unitId&&(!q.levelId||q.levelId==='level1')).map(q=>({...q,subject:'science',kind:'choice',answer:q.answer??q.correctAnswer??q.choices?.[q.answerIndex],context:{levelId:'level1',unitId:q.unitId,domainId:q.domainId,title:evidence.find(e=>e.unitId===q.unitId)?.r.metadata?.unitTitle||q.unitId}})).filter(valid);
   const unique=rows.filter(q=>{const f=fingerprint(q);if(seen.has(f))return false;seen.add(f);return true;});
   const eligible=shuffle(unique,rng).map(q=>({...q,fingerprint:fingerprint(q),lastExposedAt:Math.max(recent.seen.get(fingerprint(q))||0,recent.ids.get(q.id)||0)})).filter(q=>q.lastExposedAt<start).sort((a,b)=>a.lastExposedAt-b.lastExposedAt);
   const selected=[],familyCounts=new Map();
   // Spread new situations first; a soft two-per-family preference never blocks the third retake.
   for(const reserve of [false,true]){const candidates=eligible.filter(q=>Boolean(q.lastExposedAt)===reserve);while(selected.length<share.n&&candidates.length){
    const family=q=>q.familyId||q.id,count=q=>familyCounts.get(family(q))||0;
    candidates.sort((a,b)=>(reserve?a.lastExposedAt-b.lastExposedAt:0)||Number(count(a)>=2)-Number(count(b)>=2)||count(a)-count(b));
    const q=candidates.shift();selected.push(q);familyCounts.set(family(q),count(q)+1);
   }}
   const picked=selected.map(q=>({...q,repeated:!!q.lastExposedAt,noveltyKind:q.lastExposedAt?'re-exposure':'new',sourceType:'과학 평가 전용',sourceReportIds:evidence.filter(e=>e.unitId===q.unitId).map(e=>e.r.sessionId)}));chosen.push(...picked);
   const minimum=expanded?75:60;
   if(unique.length<minimum||picked.length<share.n)base.shortages[`science:${share.unitId}`]={required:share.n,actual:picked.length,missing:Math.max(1,share.n-picked.length),reason:`과학 ${share.unitId}: 단원별 독립 평가${minimum}문항과 이번 회차 ${share.n}문항이 필요합니다.`};
  }
  base.items.push(...chosen);base.quotas.science=chosen.length;base.complete=base.complete&&chosen.length===scienceCount&&!Object.keys(base.shortages).length;
  base.newQuestionCount=base.items.filter(q=>!q.repeated).length;base.reexposureCount=base.items.filter(q=>q.repeated).length;base.scienceAllocation=shares.map(({unitId,n})=>({unitId,count:n}));return base;
 }
 app.MockExamBank={build,grade,quotas,version,fingerprint,learnedScopes,scienceEvidence,writtenKey,componentNames};
})(window);
