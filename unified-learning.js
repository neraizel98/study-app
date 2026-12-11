(function(root){
    'use strict';
    const app=root.SmartStudy=root.SmartStudy||{}, local=app.LocalRepository, plan=app.LearningPlan;
    if(!plan)return;
    const budgetPolicy=app.LearningBudgetPolicy;
    const baseIds=budgetPolicy.subjects, ids=[...baseIds,'science'], allocations=budgetPolicy.allocations;
    const day=at=>new Date(at).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
    const subjectOf=r=>r.metadata?.source==='math-formula'?'math_formula':r.subject;
    // level_jun5 is 준5급; stripping 'level' alone printed '_jun5급'.
    const hanjaGrade=unitId=>unitId==='level_jun5'?'준5급':`${String(unitId).replace('level','')}급`;
    const previousContext=plan.contextOf,previousCatalog=plan.catalog,previousTarget=plan.target;
    function contextOf(subject,r){
        const m=r?.metadata||r||{};
        if(subject==='science'){const unit=root.ScienceData?.units.find(u=>u.levelId===m.levelId&&u.id===m.unitId);return unit?{levelId:unit.levelId,unitId:unit.id,domainId:unit.domainId,title:unit.title}:null;}
        if(subject==='math_formula')return m.formulaNumber||/^formula-\d+$/.test(m.unitId||'')?{unitId:m.unitId||`formula-${m.formulaNumber}`,title:m.formulaTitle||'',levelId:'formula'}:null;
        if(subject==='grammar')return m.stageId&&m.unitId?{levelId:m.stageId,unitId:m.unitId,title:m.unitTitle||''}:null;
        if(subject==='hanja')return m.unitId?{unitId:m.unitId,title:m.unitTitle||''}:null;
        return previousContext(subject,r);
    }
    function evidence(user,daily=false){
        if(local.areReportsPersisted?.(user)===false)return [];
        const unique=new Map();
        for(const r of local.listReports(user)||[]){
            if((r.userId&&r.userId!==user)||(r.learnerId&&r.learnerId!==user))continue;
            const m=r.metadata||{}, attempts=m.initialAttempts||m.attempts||[], total=Number(r.totalQuestions);
            if(!r.sessionId||m.assessment||m.status==='draft'||!Number.isInteger(total)||total<1||attempts.length<total)continue;
            const pending = r.subject==='english_reading' && m.writingPack === true ? Number(m.pendingWritingCount || 0) : 0;
            const scored = pending ? attempts.filter(a=>!(a.correct===null&&a.gradingStatus==='review_pending')) : attempts;
            if(m.writingPack && (!Number.isInteger(pending)||pending<0||attempts.length!==total+pending||scored.length!==total))continue;
            if(scored.slice(0,total).some(a=>typeof a.correct!=='boolean'))continue;
            const at=Number(m.submittedAt||r.createdAt||r.date||0);
            if(!Number.isFinite(at)||at<=0)continue;
            const subject=subjectOf(r),context=contextOf(subject,r);
            if(!context)continue;
            if(subject==='english_reading'&&total<5)continue;
            if(subject==='science'&&root.SciencePolicy&&!(daily?root.SciencePolicy.validEvidence(r):root.SciencePolicy.validMasteryEvidence(r)))continue;
            if(subject==='science'&&(total!==10||attempts.length!==10||(!daily&&(m.review||m.hintUsed||attempts.some(a=>a.round&&a.round!==1||a.assisted||a.hintUsed||a.exposure?.review)))))continue;
            const entry={subject,context,at,report:r,attempts:scored.slice(0,total)};
            const key=`${subject}:${r.sessionId}`;
            if(!unique.has(key)||Number(r.updatedAt||r.date)>Number(unique.get(key).report.updatedAt||unique.get(key).report.date))unique.set(key,entry);
        }
        return [...unique.values()];
    }
    function rawCatalog(subject,profile){
        if(subject==='science')return (root.ScienceData?.units||[]).filter(u=>u.levelId==='level1'&&(!profile.scienceDomain||u.domainId===profile.scienceDomain)).map(u=>({label:`Level 1 · ${u.title}`,context:{levelId:u.levelId,unitId:u.id,domainId:u.domainId,title:u.title}}));
        if(subject==='hanja')return Object.keys(root.vocabHanja||{}).map(unitId=>({label:`한자 ${hanjaGrade(unitId)}`,context:{unitId,title:`한자 ${hanjaGrade(unitId)}`}}));
        if(subject==='grammar')return Object.entries(root.EnglishGrammarData||{}).filter(([id])=>profile.allGrades||id===(root.SmartStudy?.SubjectProgression&&profile.userId?root.SmartStudy.SubjectProgression.resolve('grammar',root.SmartStudy.SubjectProgression.profileGroup('grammar',profile.grade),profile.userId):(root.EnglishCurriculum?.grammarForProfile(profile.grade)||'elementary'))).flatMap(([levelId,data])=>(data.units||[]).map(u=>({label:`${data.title} · ${u.title}`,context:{levelId,unitId:u.id,title:u.title}})));
        if(subject==='math_formula'){
            const grades={'초6':6,'중1':7,'중2':8,'중3':9,'고1':10,'고2':11,'고3':12};
            return (root.MATH_FORMULAS||[]).filter(f=>!f.enrichment&&grades[f.level]<=profile.grade).map(f=>({label:`${f.level} · ${f.number}. ${f.title}`,context:{levelId:'formula',unitId:`formula-${f.number}`,title:`${f.number}. ${f.title}`}}));
        }
        return previousCatalog(subject,profile);
    }
    function catalog(subject,profile){
        const rows=rawCatalog(subject,profile),progression=root.SmartStudy?.SubjectProgression;
        if(!progression||!profile.userId||profile.allGrades||!['reading','grammar','english_reading'].includes(subject))return rows;
        return rows.map(row=>{
            const internal=subject==='reading'?root.KoreanReadingCurriculum?.gradeOfUnit(row.context.unitId):row.context.levelId;
            const title=String(row.context.title||'').replace(/^(?:중|고)[1-3](?:학년)?\s*[·:.-]?\s*/, '');
            return {...row,label:`${progression.label(subject,internal)} · ${title}`,context:{...row.context,title}};
        });
    }
    function target(subject,context){
        if(subject==='science')return `science.html?level=${encodeURIComponent(context?.levelId||'level1')}&unit=${encodeURIComponent(context?.unitId||'')}`;
        if(subject==='math_formula')return `math_formula.html?formula=${encodeURIComponent((context?.unitId||'formula-1').replace('formula-',''))}&mode=study`;
        if(subject==='grammar')return `english_grammar.html?stage=${encodeURIComponent(context?.levelId||'elementary')}&unit=${encodeURIComponent(context?.unitId||'e1')}`;
        if(subject==='hanja')return `hanja.html?level=${encodeURIComponent(context?.unitId||'level8')}`;
        return previousTarget(subject,context);
    }
    function mastery(user,subject,context){
        if(!root.ConceptMastery||!root.LearningPolicy)return null;
        const rawSubject=subject==='math_formula'?'math':subject;
        const metadata={...context,stageId:context?.levelId};
        if(subject==='math_formula'){
            const f=(root.MATH_FORMULAS||[]).find(f=>`formula-${f.number}`===context?.unitId);
            metadata.semesterId=f?.level;
        }
        return root.ConceptMastery.evaluate(local.listReports(user),rawSubject,root.LearningPolicy.context(rawSubject,metadata));
    }
    // Promotion: a unit the learner has clearly outgrown (high first-attempt average over several
    // quizzes, or many quizzes at a solid average) is no longer suggested; the next one is.
    // Mastery checks with spaced reviews stay as they are; this only stops "100점이 뻔한" repeats.
    const PROMOTION={windowDays:30,recent:5,minSessions:3,highAverage:.9,manySessions:8,solidAverage:.8,lastAtLeast:.8};
    function performance(subject,context,entries){
        const since=Date.now()-PROMOTION.windowDays*86400000;
        const sessions=entries.filter(e=>e.subject===subject&&Number(e.report.totalQuestions)>=5&&e.at>=since&&plan.contextKey(subject,e.context)===plan.contextKey(subject,context)
            &&!e.report.metadata?.writingPack&&!e.report.metadata?.review&&!e.report.metadata?.hintUsed&&e.attempts.every(a=>!a.assisted&&!a.hintUsed)
            &&(subject!=='reading'||!root.KoreanReadingCurriculum||root.KoreanReadingCurriculum.isCurrentPassageId(e.report.metadata?.passageId)))
            .sort((a,b)=>b.at-a.at);
        const scores=sessions.map(e=>e.attempts.filter(a=>a.correct).length/e.attempts.length);
        const recent=scores.slice(0,PROMOTION.recent),average=recent.length?recent.reduce((a,b)=>a+b,0)/recent.length:0;
        return {sessions:sessions.length,average,last:scores[0]??0};
    }
    function outgrown(stats){
        if(stats.last<PROMOTION.lastAtLeast)return false;
        return (stats.sessions>=PROMOTION.minSessions&&stats.average>=PROMOTION.highAverage)
            ||(stats.sessions>=PROMOTION.manySessions&&stats.average>=PROMOTION.solidAverage);
    }
    function recommend(subject,profile,entries,user){
        const choices=catalog(subject,profile), same=(a,b)=>plan.contextKey(subject,a)===plan.contextKey(subject,b);
        const stats=new Map(choices.map(c=>[plan.contextKey(subject,c.context),performance(subject,c.context,entries)]));
        const statsOf=c=>stats.get(plan.contextKey(subject,c.context));
        // A curriculum lesson may move on after successful practice. This is not mastery:
        // repeated answers remain excluded from ConceptMastery and adaptive score evidence.
        const readingPassed=c=>{
            if(subject!=='reading'||!root.KoreanReadingCurriculum)return false;
            const e=entries.filter(e=>e.subject==='reading'&&same(e.context,c.context)&&root.KoreanReadingCurriculum.isCurrentPassageId(e.report.metadata?.passageId))
                .sort((a,b)=>b.at-a.at)[0];
            return Boolean(e&&!e.report.metadata?.hintUsed&&e.attempts.every(a=>!a.assisted&&!a.hintUsed)
                &&e.attempts.filter(a=>a.correct).length/e.attempts.length>=.8);
        };
        const isOutgrown=c=>readingPassed(c)||outgrown(statsOf(c));
        const todayEntry=entries.filter(e=>e.subject===subject&&day(e.at)===plan.today()).sort((a,b)=>b.at-a.at).find(e=>choices.some(c=>same(c.context,e.context)&&!outgrown(statsOf(c))));
        if(todayEntry)return {...choices.find(c=>same(c.context,todayEntry.context)),reason:'오늘 과목 화면에서 제출한 기록을 연결했어요.',todayEvidence:true};
        const diagnostic=root.SmartStudy.MockLearning?.recommend(user,subject,choices,plan.contextKey.bind(plan));
        if(diagnostic)return diagnostic;
        const automatic=app.MockLearning?.recommendUnit(user,subject,choices,plan.contextKey.bind(plan));
        if(automatic)return automatic;
        const english=['english','grammar','english_reading'].includes(subject);
        const wrong=local.getWrongAnswers(user)?.[subject==='math_formula'?'math':subject]||[];
        for(const item of wrong){
            if(english&&(item.source==='mock-exam'||String(item.sessionId||'').startsWith('mock:')))continue;
            if(item.deleted||item.invalid||item.quarantined||item.isMastered||Number(item.dueAt||0)>Date.now())continue;
            const choice=choices.find(c=>same(c.context,contextOf(subject,item)));
            // An outgrown unit's wrong answers stay in the wrong-note review instead of pulling the plan back.
            if(choice&&!isOutgrown(choice))return {...choice,reason:'복습할 오답이 있는 범위를 먼저 확인해요.'};
        }
        const assessments=(local.listReports(user)||[]).filter(r=>r.metadata?.assessment&&(!r.metadata.mockExam||r.metadata.resultVisibility==='published')&&(!english||!r.metadata.mockExam)&&subjectOf(r)===subject).sort((a,b)=>Number(b.date)-Number(a.date));
        const assessed=new Set();
        for(const report of assessments)for(const attempt of report.metadata.initialAttempts||report.metadata.attempts||[]){
            const c=attempt.context||contextOf(subject,report),id=plan.contextKey(subject,c);
            if(assessed.has(id))continue;
            const sameAttempts=(report.metadata.initialAttempts||report.metadata.attempts||[]).filter(a=>plan.contextKey(subject,a.context||contextOf(subject,report))===id);
            assessed.add(id);if(!sameAttempts.some(a=>a.correct===false))continue;
            const corrected=entries.some(e=>e.subject===subject&&e.at>Number(report.metadata.submittedAt||report.date)&&same(e.context,c)&&!e.report.metadata?.writingPack&&!e.report.metadata?.review&&e.attempts.every(a=>!a.assisted&&!a.hintUsed)&&e.attempts.filter(a=>a.correct).length/e.attempts.length>=.8);
            const choice=choices.find(x=>same(x.context,c));
            if(choice&&!corrected)return {...choice,reason:'주간 평가에서 확인된 약점을 먼저 보충해요.'};
        }
        const scheduled=choices.find(c=>!isOutgrown(c)&&mastery(user,subject,c.context)?.concepts.some(x=>x.reviewDue));
        if(scheduled)return {...scheduled,reason:'시간을 두고 기억을 확인할 차례예요. 새 문제 실력과 복습 결과를 따로 기록해요.'};
        // Submission confirms today's activity; passing is only a provisional recommendation signal.
        const passed=c=>entries.filter(e=>e.subject===subject&&same(e.context,c.context)&&!e.report.metadata?.writingPack&&(subject!=='reading'||!root.KoreanReadingCurriculum||root.KoreanReadingCurriculum.isCurrentPassageId(e.report.metadata?.passageId))).sort((a,b)=>b.at-a.at)[0];
        const secure=c=>{const state=mastery(user,subject,c.context);if(state)return state.concepts.length>0&&state.concepts.every(x=>x.name!=='foundation');const e=passed(c);return e&&!e.report.metadata?.review&&!e.report.metadata?.hintUsed&&e.attempts.every(a=>!a.assisted&&!a.hintUsed)&&e.attempts.filter(a=>a.correct).length/e.attempts.length>=.8;};
        const weak=choices.find(c=>{
            const latest=passed(c);
            return latest&&latest.attempts.filter(a=>a.correct).length/latest.attempts.length<.6;
        });
        if(weak)return {...weak,dailyRotation:true,reason:'최근에 어려웠던 범위를 먼저 보충해요.'};
        const open=choices.filter(c=>!isOutgrown(c));
        const pending=open.filter(c=>!secure(c));
        const anchor=pending[0]||open[0];
        const sameLevel=(a,b)=>a?.levelId?a.levelId===b?.levelId&&a.semesterId===b?.semesterId:a?.unitId===b?.unitId;
        const pool=(pending.length?pending:open).filter(c=>sameLevel(c.context,anchor?.context));
        // Stable throughout one Seoul day, rotating across the current internal level.
        const dateNumber=Math.floor(Date.parse(plan.today()+'T00:00:00+09:00')/86400000);
        let learnerSeed=0;
        for(const character of String(user)+subject)learnerSeed=(learnerSeed*31+character.charCodeAt(0))>>>0;
        const choice=pool.length?pool[(dateNumber+learnerSeed)%pool.length]:[...choices].sort((a,b)=>(passed(a)?.at||0)-(passed(b)?.at||0))[0];
        if(!choice)return null;
        // Name the level just outgrown so the step up is visible on the today page.
        const before=choices.slice(0,choices.indexOf(choice)).filter(isOutgrown).at(-1);
        if(before){
            if(readingPassed(before))return {...choice,reason:`${before.label}의 학습 퀴즈를 마쳐 다음 읽기 범위를 제안해요. 새로운 문제의 숙달 평가는 별도로 확인해요.`,promotedFrom:before.context};
            const s=statsOf(before);
            return {...choice,reason:`${before.label}은(는) 최근 첫 시도 평균 ${Math.round(s.average*100)}%(${s.sessions}회)로 충분히 익혔어요. 한 단계 높은 범위를 제안해요.`,promotedFrom:before.context};
        }
        return {...choice,dailyRotation:true,reason:'현재 수준의 학습 범위를 날짜에 따라 골랐어요.'};
    }
    function upgrade(p){
        if(!p||p.date!==plan.today())return p;
        if(p.curriculumVersion===1){
            const submitted=evidence(p.userId).some(e=>day(e.at)===p.date&&p.tasks.some(t=>t.subject===e.subject&&plan.contextKey(t.subject,t.context)===plan.contextKey(e.subject,e.context)));
            if(submitted)return p;
            const before=p.allocationPolicyVersion;budgetPolicy.migrate(p);
            const currentPlacement=root.SmartStudy?.SubjectProgression?JSON.stringify(['reading','grammar','english_reading'].map(subject=>root.SmartStudy.SubjectProgression.resolve(subject,root.SmartStudy.SubjectProgression.profileGroup(subject,p.profile.grade),p.userId))):null;
            if((p.recommendationVersion==='20261024-internal-levels'&&p.placementSignature===currentPlacement&&(!root.SmartStudy.MockLearning||p.diagnosticSignature===root.SmartStudy.MockLearning.signature(p.userId)))||p.tasks.some(t=>t.status!=='ready'||t.startedAt||t.completedAt))return before!==p.allocationPolicyVersion?plan.savePlan(p):p;
        }
        if(p.tasks.some(t=>t.status!=='ready'||t.startedAt||t.completedAt))return p;
        p.profile={...p.profile,userId:p.userId};
        const entries=evidence(p.userId), settings=plan.getSettings(p.userId), original=p.tasks;
        const course=root.EnglishCourse?.build(root.EnglishReadingData||{units:[]},root.vocabData||{},local.listReports(p.userId),local.getWrongAnswers(p.userId),Date.now(),{grade:p.profile.grade,userId:p.userId});
        p.tasks=baseIds.map((subject,index)=>{
            const existing=original.find(t=>t.subject===subject),scope=settings.scopes?.[subject];
            const assigned=Boolean(existing?.required||scope?.mode==='assigned');
            const assignedChoice=scope?.mode==='assigned'?catalog(subject,{...p.profile,allGrades:true}).find(c=>c.context.unitId===scope.unitId&&(!scope.levelId||c.context.levelId===scope.levelId)&&(!scope.semesterId||String(c.context.semesterId)===String(scope.semesterId))):null;
            let rec=recommend(subject,p.profile,entries,p.userId);
            if(['english','grammar','english_reading'].includes(subject)&&course&&!assigned&&!rec?.todayEvidence&&!rec?.promotedFrom&&!rec?.diagnostic&&!rec?.dailyRotation){
                const step=course.steps.find(s=>s.id===({english:'words',grammar:'grammar',english_reading:'reading'}[subject]));
                const params=new URLSearchParams(step.href.split('?')[1]);
                const linked=subject==='english'?{unitId:params.get('level')}:subject==='grammar'?{levelId:params.get('stage'),unitId:params.get('unit')}:{levelId:course.unit.gradeId||'grade6',unitId:course.unit.id};
                const found=catalog(subject,p.profile).find(c=>plan.contextKey(subject,c.context)===plan.contextKey(subject,linked));
                if(found)rec={...found,reason:'영어 통합 과정과 같은 단어·문법·독해 범위예요.'};
            }
            const context=assigned?(assignedChoice?.context||existing?.context||null):rec?.context||null;
            const linkedPassage=subject==='english_reading'&&course&&!assigned&&!rec?.todayEvidence&&!rec?.promotedFrom&&!rec?.diagnostic&&!rec?.dailyRotation&&context?.unitId===course.unit.id?`&passage=${encodeURIComponent(course.passage.id)}`:'';
            const diagnostic=assigned?null:rec?.diagnostic||null;
            const grammarFocus=subject==='grammar'&&String(rec?.quizFocus).match(/^lesson:(\d+)$/)?.[1];
            const focus=diagnostic?.kind==='word'?'&word='+encodeURIComponent(diagnostic.word):diagnostic?.kind==='lesson'?'&lesson='+encodeURIComponent(diagnostic.lessonIndex):!assigned&&rec?.skill?'&skill='+encodeURIComponent(rec.skill):!assigned&&grammarFocus?'&lesson='+grammarFocus:'';
            return {...(existing||{}),diagnostic,quizFocus:assigned?null:rec?.quizFocus||null,id:`${p.date}-${subject}`,subject,context,minutes:allocations[p.budget][index],targetUrl:target(subject,context)+linkedPassage+focus,
                reasonText:assigned?(existing?.reasonText||'보호자가 지정한 단원을 학습해요.'):rec?.reason||'현재 학년에 맞는 자료가 없습니다.',required:Boolean(assigned),assignmentMode:assigned?'assigned':'auto',status:'ready',startedAt:null,sessionId:null,completedAt:null};
        }).concat(original.filter(t=>t.subject==='science').map(task=>{
            if(task.required)return task;
            const choices=catalog('science',{...p.profile,scienceDomain:task.domainId});
            const focus=app.MockLearning?.recommendUnit(p.userId,'science',choices,plan.contextKey.bind(plan));
            return focus?{...task,context:focus.context,quizFocus:focus.quizFocus||null,targetUrl:target('science',focus.context),reasonText:focus.reason}:{...task,quizFocus:null};
        })).concat(original.filter(t=>t.subject==='daily_arithmetic'));
        const counts=app.MockLearning?.adaptationFor(p.userId)?.counts;
        const config=local.getTimerConfig?.()||{};
        for(const group of [['english','grammar','english_reading'],['reading','korean_vocab'],['math','math_formula']]){
            const candidates=p.tasks.filter(t=>group.includes(t.subject)&&!t.required&&t.context&&counts?.[t.subject]?.total>=4)
                .map(task=>({task,rate:counts[task.subject].correct/counts[task.subject].total})).sort((a,b)=>a.rate-b.rate);
            const weak=candidates[0],strong=candidates[candidates.length-1];
            if(weak?.rate<0.7&&strong?.rate>=0.85&&strong.task.minutes>Math.max(2,budgetPolicy.explicitMinimum(strong.task.subject,strong.task.context,config))){
                strong.task.minutes--;
                weak.task.minutes++;
            }
        }
        if(root.SmartStudy.MockLearning)p.diagnosticSignature=root.SmartStudy.MockLearning.signature(p.userId);
        p.curriculumVersion=1;p.recommendationVersion='20261024-internal-levels';p.placementSignature=root.SmartStudy?.SubjectProgression?JSON.stringify(['reading','grammar','english_reading'].map(subject=>root.SmartStudy.SubjectProgression.resolve(subject,root.SmartStudy.SubjectProgression.profileGroup(subject,p.profile.grade),p.userId))):null;p.allocationPolicyVersion=budgetPolicy.version;p.settingsSnapshot=plan.settingsSignature(settings);
        return plan.savePlan(p);
    }
    function ensureScience(p){
        if(!p||p.date!==plan.today()||!root.ScienceData?.units?.length)return p;
        let changed=false;
        if(!p.scienceSchedule){p.scienceSchedule={version:1,domains:budgetPolicy.scienceDomains(p.userId,p.date)};changed=true;}
        for(const domainId of p.scienceSchedule.domains){
            const id=`${p.date}-science-${domainId}`;
            if(p.tasks.some(t=>t.id===id))continue;
            const rec=recommend('science',{...p.profile,userId:p.userId,scienceDomain:domainId},evidence(p.userId),p.userId);
            if(!rec)continue;
            p.tasks.push({id,subject:'science',domainId,context:rec.context,quizFocus:rec.quizFocus||null,minutes:5,targetUrl:target('science',rec.context),
                reasonText:rec.reason,required:false,dailyRequired:true,assignmentMode:'auto',status:'ready',startedAt:null,sessionId:null,completedAt:null});
            changed=true;
        }
        return changed?plan.savePlan(p):p;
    }
    function ensureArithmetic(p) {
        if(!p||p.date!==plan.today())return p;
        const weekday=new Date(p.date+'T12:00:00+09:00').getUTCDay();
        if(weekday<1||weekday>5)return p;
        const subject='daily_arithmetic', questionCount=20;
        let task=p.tasks.find(t=>t.subject===subject),changed=false;
        if(!task){
            task={id:`${p.date}-${subject}`,subject,context:{unitId:subject,title:'정수·소수·분수 곱셈과 나눗셈'},
                questionCount,minutes:0,targetUrl:`math_arithmetic.html?planDay=${encodeURIComponent(p.date)}`,
                dailyRequired:true,status:'ready',startedAt:null,completedAt:null};
            p.tasks.push(task);
            changed=true;
        }else if(p.tasks.at(-1)!==task){
            p.tasks.splice(p.tasks.indexOf(task),1);
            p.tasks.push(task);
            changed=true;
        }
        const record=local.getPreference(`SmartStudy_DailyArithmetic_${encodeURIComponent(p.userId)}_${p.date}`,null);
        if(task.status!=='completed'&&record?.version===1&&record.index===questionCount&&Array.isArray(record.firstChecks)
            &&record.firstChecks.length===questionCount&&record.firstChecks.every(v=>typeof v==='boolean')){
            const finished=Number.isFinite(record.finishedAt)?new Date(record.finishedAt):null;
            const finishedDay=finished&&(root.StudyPeriods?.daily?.(finished)||day(record.finishedAt));
            const at=finishedDay===p.date?record.finishedAt:Date.now();
            Object.assign(task,{status:'completed',completedAt:at,submittedAt:at});
            changed=true;
        }
        return changed?plan.savePlan(p):p;
    }
    const oldGet=plan.getPlan.bind(plan), oldCreate=plan.createPlan.bind(plan), oldRefresh=plan.refreshEvidence.bind(plan);
    plan.getPlan=function(user,date){return ensureArithmetic(ensureScience(upgrade(oldGet(user,date))));};
    plan.createPlan=function(user){return ensureArithmetic(ensureScience(upgrade(oldCreate(user))));};
    plan.contextOf=contextOf;plan.catalog=catalog;plan.target=target;
    const oldSelect=plan.selectContext.bind(plan);
    plan.selectContext=function(planId,user,taskId,context){
        const p=this.getPlan(user),task=p?.tasks.find(t=>t.id===taskId);
        if(!p?.curriculumVersion&&task?.subject!=='science')return oldSelect(planId,user,taskId,context);
        if(p.id!==planId||!task||task.required||task.status==='completed')throw Error('완료했거나 보호자가 지정한 과제는 변경할 수 없습니다.');
        const choice=catalog(task.subject,p.profile).find(c=>this.contextKey(task.subject,c.context)===this.contextKey(task.subject,context));
        if(!choice)throw Error('학습 자료에 없는 단원입니다.');
        if(task.subject==='science'&&choice.context.domainId!==(task.domainId||task.context?.domainId))throw Error('오늘 과학은 같은 분야 안에서 단원을 선택해 주세요.');
        if(outgrown(performance(task.subject,choice.context,evidence(user))))throw Error('충분히 익힌 범위예요. 오늘 학습에서는 다음 범위를 선택하고, 이 범위는 자유 복습에서 풀어 주세요.');
        if(this.contextKey(task.subject,task.context)===this.contextKey(task.subject,choice.context))return p;
        task.previousContexts=[...(task.previousContexts||[]),task.context].slice(-10);task.context=choice.context;task.diagnostic=null;task.quizFocus=null;task.targetUrl=target(task.subject,choice.context);task.status='ready';task.startedAt=null;task.studyConfirmed=false;task.sessionId=null;task.reasonText='선택한 범위를 공통 기록으로 확인해요.';return this.savePlan(p);
    };
    plan.refreshEvidence=function(user){
        let p=this.getPlan(user);if(!p)return oldRefresh(user);
        if(!p.curriculumVersion)p=oldRefresh(user)||p;
        const entries=evidence(user,true);let changed=false;
        for(const t of p.tasks){
            if(!p.curriculumVersion&&t.subject!=='science')continue;
            if(t.status==='completed'||!t.context)continue;
            const e=entries.find(e=>e.subject===t.subject&&day(e.at)===p.date&&this.contextKey(t.subject,e.context)===this.contextKey(t.subject,t.context));
            if(!e)continue;
            Object.assign(t,{status:'completed',sessionId:e.report.sessionId,submittedAt:e.at,completedAt:Date.now()});changed=true;
        }
        return changed?this.savePlan(p):p;
    };
    function activity(user,date){
        const u=local.getUser?.(user)||{},d=u.dailyStats?.date===date?u.dailyStats:{},f=u.formulaStudyTime?.date===date?u.formulaStudyTime:{};
        const seconds=Object.fromEntries(ids.map(s=>[s,s==='math_formula'?Math.max(0,Number(f.studySeconds||0)+Number(f.quizSeconds||0)):Math.max(0,Number(d.learningTime?.[s]||0)+Number(d.quizTime?.[s]||0))]));
        return {seconds,total:Object.values(seconds).reduce((a,b)=>a+b,0)};
    }
    function nextTask(tasks){
        const pending=(tasks||[]).filter(t=>t.status!=='completed');
        const regular=pending.filter(t=>t.subject!=='daily_arithmetic');
        const available=regular.filter(t=>t.context);
        return available.find(t=>t.required)||available.find(t=>t.status==='in_progress')||available[0]
            ||(!regular.length&&pending.find(t=>t.subject==='daily_arithmetic'&&t.context))||null;
    }
    app.LearningProgress={recommendScope:(user,subject)=>recommend(subject,plan.getProfile(user),evidence(user),user),performance,outgrown,promotion:PROMOTION,mastery,nextTask,subjects:ids,baseSubjects:baseIds,evidence,dailyEvidence:user=>evidence(user,true),contextOf,subjectOf,activity,allocations};
})(window);
