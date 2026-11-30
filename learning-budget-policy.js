(function(root){
    'use strict';
    const subjects=Object.freeze(['reading','korean_vocab','english','grammar','english_reading','math','math_formula','hanja']);
    const allocations=Object.freeze({
        30:Object.freeze([5,4,3,3,5,6,2,2]),
        45:Object.freeze([8,6,4,4,7,10,3,3]),
        60:Object.freeze([10,8,5,5,10,14,4,4])
    });
    function quizType(subject, item) {
        if(subject==='math')return item.generator||(item.requiredConceptIds?.length===1?item.requiredConceptIds[0]:null);
        if(subject==='math_formula'){
            const type=item.noteType||item.conceptId;
            return ['percentage-combined','formula-quantity-conditions','formula-area-inverse','formula-area-remaining'].includes(type)?'calculation':type||null;
        }
        if(subject==='grammar')return Number.isInteger(item.lessonIndex)?'lesson:'+item.lessonIndex:item.conceptId||null;
        if(subject==='hanja'){
            if(String(item.templateFamily||item.conceptId||'').startsWith('hanja-two-clues:'))return 'reverse';
            return item.questionType||null;
        }
        if(subject==='english'){
            const type=item.qType||item.questionType;
            if(type===1||type==='definition')return 'meaning';
            if(type===2||type===8)return 'context';
            if(typeof type==='string')return type;
            if(String(item.conceptId||'').startsWith('word-definition:')||item.sourceType==='학습한 단어 뜻 확인')return 'meaning';
            if(['학습한 단어 · 미출제 예문 빈칸','학습한 예문 빈칸 재확인'].includes(item.sourceType))return 'context';
            return null;
        }
        return item.skill||item.questionType||String(item.conceptId||'').replace(/^reading:|^reading-skill:/,'')||item.type||null;
    }
    const api={
        version:2,subjects,allocations,quizType,
        scienceDomains(user,date){
            const domains=['life','physics','chemistry','earth'],weekday=new Date(date+'T12:00:00+09:00').getUTCDay();
            if(weekday>=1&&weekday<=4)return [domains[weekday-1]];
            if(weekday!==5)return [];
            let seed=2166136261;
            for(const character of String(user)+':'+date)seed=Math.imul(seed^character.charCodeAt(0),16777619)>>>0;
            for(let i=domains.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[domains[i],domains[j]]=[domains[j],domains[i]];}
            return domains.slice(0,2);
        },
        allocate(budget){
            if(!allocations[budget])throw new Error('지원하지 않는 하루 목표입니다.');
            return subjects.map((subject,i)=>({subject,minutes:allocations[budget][i]}));
        },
        validateConfiguration(budget,minimums={}){
            const conflicts=this.allocate(budget).filter(t=>Number(minimums[t.subject])>t.minutes)
                .map(t=>({...t,minimumMinutes:Number(minimums[t.subject])}));
            return {valid:conflicts.length===0,conflicts};
        },
        explicitMinimum(subject,context,config={}){
            const level=context?.levelId||context?.unitId;
            const value=config.levels?.[subject]?.[level]??config[subject];
            return value!=null&&value!==''?Math.max(0,Number(value)||0):0;
        },
        conflictsForTasks(tasks,config){
            return tasks.map(t=>({...t,minimumMinutes:this.explicitMinimum(t.subject,t.context,config)}))
                .filter(t=>t.minimumMinutes>t.minutes);
        },
        activeTask(subject){
            try{
                const app=root.SmartStudy,repo=app.LocalRepository,user=repo.getActiveUser();
                const intent=JSON.parse(root.sessionStorage.getItem('SmartStudy_TodayFlow'));
                if(!user||intent?.user!==user||intent.date!==app.LearningPlan.today())return null;
                const plan=repo.getPreference(`SmartStudy_DailyPlan_${encodeURIComponent(user)}_${intent.date}`,null);
                const task=plan?.tasks.find(t=>t.id===intent.taskId&&t.subject===subject&&t.context);
                if(!task||plan.userId!==user||plan.date!==intent.date)return null;
                const current=new URL(root.location.href),target=new URL(task.targetUrl,current);
                const allowed=subject==='math'?['math.html','math_viewer.html','math_quiz.html']:[target.pathname.split('/').pop()];
                if(!allowed.includes(current.pathname.split('/').pop()))return null;
                for(const name of ['level','unit','stage','semester','formula'])
                    if(target.searchParams.has(name)&&current.searchParams.get(name)!==target.searchParams.get(name))return null;
                return task;
            }catch(_){return null;}
        },
        migrate(plan){
            if(!plan||plan.allocationPolicyVersion===this.version)return plan;
            if(plan.tasks?.some(t=>t.status!=='ready'||t.startedAt||t.completedAt||t.submittedAt))return plan;
            if(subjects.some(s=>!plan.tasks?.some(t=>t.subject===s)))return plan;
            const rows=this.allocate(plan.budget);
            for(const task of plan.tasks){const row=rows.find(t=>t.subject===task.subject);if(row)task.minutes=row.minutes;}
            plan.allocationPolicyVersion=this.version;
            return plan;
        }
    };
    (root.SmartStudy=root.SmartStudy||{}).LearningBudgetPolicy=api;
    if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
