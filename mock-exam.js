(function (root) {
    'use strict';
    const app = root.SmartStudy = root.SmartStudy || {};
    const areas = Object.freeze({ reading: 11, korean_vocab: 4, english: 4, grammar: 4, english_reading: 7, math: 12, math_formula: 3, hanja: 10 });
    // 국어 영역은 독해와 어휘를 합쳐 15문항이다. 어휘 학습 기록이 모자라면 독해로 채운다.
    const KOREAN = Object.freeze({ total: 15, vocabularyMax: 4 });
    const definitions = Object.freeze([
        { id: 'reading', name: '국어', subjects: ['reading', 'korean_vocab'], minutes: 20 },
        { id: 'english', name: '영어', subjects: ['english', 'grammar', 'english_reading'], minutes: 20 },
        { id: 'math', name: '수학', subjects: ['math', 'math_formula'], minutes: 20 },
        { id: 'hanja', name: '한자', subjects: ['hanja'], minutes: 10 }
    ]);
    const SCIENCE = {id:'science',name:'과학',subjects:['science'],minutes:25};
    const definitions25 = Object.freeze(definitions.map(s => ({ ...s, minutes: s.id === 'hanja' ? 25 : 35 })));
    function contract(value){
        const version=value?.examVersion||'legacy55-v1';
        if(version==='classic100-v1'||version==='science125-v1')return {version,total:version==='science125-v1'?125:100,sectionCount:25,definitions:version==='science125-v1'?[...definitions25,{...SCIENCE,minutes:35}]:definitions25};
        return version==='science75-v1'?{version,total:75,definitions:[...definitions,SCIENCE]}:version==='legacy55-v1'?{version,total:55,definitions}:null;
    }
    const hasScience = value => contract(value)?.definitions.some(s=>s.id==='science') === true;
    function validSnapshot(d){
        const c=contract(d);if(!c||!Array.isArray(d.questions)||d.questions.length!==c.total)return false;
        if(c.total===55)return !d.sections?.length||d.sections.length===4&&d.sections.every((s,i)=>s.id===definitions[i].id);
        if(!Array.isArray(d.sections)||d.sections.length!==c.definitions.length||!d.sections.every((s,i)=>s.id===c.definitions[i].id&&JSON.stringify(s.subjects)===JSON.stringify(c.definitions[i].subjects)&&s.durationSeconds===c.definitions[i].minutes*60))return false;
        let offset=0;return c.definitions.every(section=>{const count=c.sectionCount||(section.id==='science'?20:section.id==='hanja'?10:15),rows=d.questions.slice(offset,offset+count);offset+=count;return rows.length===count&&rows.every(q=>section.subjects.includes(q.subject));});
    }
    const clone = value => JSON.parse(JSON.stringify(value));
    const repo = () => app.LocalRepository;
    const key = (user, week) => `SmartStudy_MockExam_${encodeURIComponent(user)}_${week}`;
    const indexKey = user => `SmartStudy_MockExam_Index_${encodeURIComponent(user)}`;
    function weekId(now = Date.now()) {
        const date = new Date(now + 9 * 3600000);
        date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
        return date.toISOString().slice(0, 10);
    }
    function assertUser(user) {
        if (!user || repo().getActiveUser() !== user) throw new Error('계정이 바뀌었습니다. 현재 계정으로 다시 열어 주세요.');
    }
    function list(user, week = weekId()) {
        const prefix=key(user,''),recovered=(repo().keys?.()||[]).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
        const slots=new Set([week,...repo().getPreference(indexKey(user),[]),...recovered]);
        return [...slots].map(slot=>repo().getPreference(key(user,slot),null))
            .filter(d=>d?.userId===user&&d.scheduledWeekId===week)
            .map(clone).sort((a,b)=>(Number(a.attemptNo)||1)-(Number(b.attemptNo)||1)||a.startedAt-b.startedAt);
    }
    // A paper round (status 'paper') occupies its round number and question history only;
    // the week's current online exam is the latest round that was taken on screen.
    const MAX_ATTEMPTS = 3, isPaper = draft => draft?.status === 'paper';
    function get(user, reference = weekId()) {
        if(String(reference).startsWith('mock:'))return getById(user,reference);
        return list(user,reference).filter(d=>!isPaper(d)).at(-1)||null;
    }
    function getById(user, assessmentId) {
        const prefix=`mock:${user}:`;if(!String(assessmentId).startsWith(prefix))return null;
        const rest=String(assessmentId).slice(prefix.length),match=rest.match(/^(\d{4}-\d{2}-\d{2}):(?:first|attempt-(\d+)-[A-Za-z0-9-]+)$/);
        const candidates=[...repo().getPreference(indexKey(user),[])];
        if(match){candidates.push(match[1]);if(match[2])candidates.push(`${match[1]}~${match[2]}`,`${match[1]}~${match[2]}~${encodeURIComponent(assessmentId)}`);}
        const ownPrefix=key(user,'');for(const stored of repo().keys?.()||[])if(stored.startsWith(ownPrefix))candidates.push(stored.slice(ownPrefix.length));
        for(const slot of new Set(candidates)){
            const draft=repo().getPreference(key(user,slot),null);
            if(draft?.userId===user&&draft.assessmentId===assessmentId){
                const slots=repo().getPreference(indexKey(user),[]);
                if(repo().getActiveUser()===user&&!slots.includes(slot))repo().setPreference(indexKey(user),[...slots,slot]);
                return clone(draft);
            }
        }
        return null;
    }
    function restore(user, records) {
        assertUser(user);
        for(const row of records||[]){
            const d=row.payload||row.snapshot;if(!d||row.learnerId&&row.learnerId!==user||d.userId!==user||d.kind!=='mock'||!/^\d{4}-\d{2}-\d{2}$/.test(d.scheduledWeekId)||!String(d.assessmentId).startsWith(`mock:${user}:${d.scheduledWeekId}:`)||!validSnapshot(d)
                ||(isPaper(d)?d.mode!=='paper'||!(Number(d.attemptNo)>=1&&Number(d.attemptNo)<=MAX_ATTEMPTS)
                    :d.status!=='submitted'||!d.submittedAt||!Array.isArray(d.sections)||d.sections.length!==contract(d).definitions.length||!d.sections.every(s=>s.state==='ended'&&Array.isArray(s.initialAttempts))||d.sections.reduce((n,s)=>n+s.initialAttempts.length,0)!==contract(d).total))continue;
            // Never replace this device's in-progress/submitted answers. The only replacement is the
            // parent's OMR-scored result over this device's copy of the same printed paper round.
            const existing=getById(user,d.assessmentId),scored=isPaperResult(d);
            if(existing&&!(scored&&isPaper(existing))){if(scored&&!isPaper(existing))savePaperReports(existing,row.published===true);continue;}
            const restored=hydrateSnapshot(d),n=Number(restored.attemptNo)||1;
            // A paper round never takes the week slot, which belongs to this device's online first exam.
            restored.storageSlot=existing?.storageSlot||(n===1&&d.mode!=='paper'?restored.scheduledWeekId:`${restored.scheduledWeekId}~${n}~${encodeURIComponent(restored.assessmentId)}`);
            restored.syncStatus='synced';restored.resultVisibility=row.published===true?'published':'withheld';write(restored);
            if(scored)savePaperReports(restored,row.published===true);
        }
    }
    // An OMR-scored paper round has no learner device that submitted it, so the learner's device
    // keeps its subject reports (as an online submission does), and they sync from here as usual.
    const isPaperResult = draft => draft?.mode === 'paper' && draft.status === 'submitted' && draft.integrity?.source === 'paper-omr';
    function savePaperReports(draft, published) {
        const old = repo().listReports(draft.userId), ids = new Set(old.map(r => r.sessionId));
        const added = reportsFor(draft).filter(r => !ids.has(r.sessionId)).map(r => ({ ...r, metadata: { ...r.metadata, resultVisibility: published ? 'published' : 'withheld' } }));
        if (added.length) repo().saveReports(draft.userId, [...old, ...added]);
        return added.length;
    }
    function write(draft) {
        assertUser(draft.userId);
        const slot=draft.storageSlot||draft.scheduledWeekId;
        repo().setPreference(key(draft.userId,slot),draft);
        const slots=repo().getPreference(indexKey(draft.userId),[]);
        if(!slots.includes(slot))repo().setPreference(indexKey(draft.userId),[...slots,slot]);
        return clone(draft);
    }
    function validateBank(bank) {
        const c=contract(bank);if(!c)return false;
        const items = bank?.items || [], science=items.filter(q=>q.subject==='science'), counts = Object.fromEntries(Object.keys(areas).map(subject => [subject, items.filter(q => q.subject === subject).length]));
        return bank?.complete === true && (bank.policyId!=='transfer-20261024'||root.MockExamQuality?.evaluate(items).complete===true&&items.every(q=>!q.repeated)) && items.length === c.total && new Set(items.map(q => q.id)).size === c.total && science.length===(hasScience(bank)?(c.sectionCount||20):0) && (!hasScience(bank)||bank.quotas?.science===(c.sectionCount||20)&&science.every(q=>q.kind==='choice'&&q.choices?.length===4&&q.levelId==='level1'&&q.unitId&&q.context?.levelId===q.levelId&&q.context?.unitId===q.unitId))
            && items.every(q => q.id && q.question && (q.kind === 'written' ? typeof q.answer === 'string'
                : Array.isArray(q.choices) && q.choices.length >= 2 && q.choices.includes(q.answer) && new Set(q.choices).size === q.choices.length))
            && (bank.policyId==='weekly-transfer-20261024'
                // Only the bank's labelled oldest-first fallback may repeat earlier-week content, and every item must pass the integrity check.
                ? items.every(q=>!q.repeated||q.noveltyKind==='re-exposure'&&Number.isFinite(q.lastExposedAt))&&(!root.MockExamQuality?.validateItem||items.every(q=>root.MockExamQuality.validateItem(q).ok))&&Object.entries(areas).every(([subject])=>Number.isInteger(bank.quotas?.[subject])&&bank.quotas[subject]>=0&&counts[subject]===bank.quotas[subject])&&counts.english+counts.grammar+counts.english_reading===(c.sectionCount||15)&&counts.math+counts.math_formula===(c.sectionCount||15)&&counts.hanja===(c.sectionCount||10)
                : Object.entries(areas).every(([subject, count]) => ['reading', 'korean_vocab'].includes(subject) || counts[subject] === count))
            && counts.reading + counts.korean_vocab === (c.sectionCount||KOREAN.total) && (bank.policyId==='weekly-transfer-20261024'||counts.korean_vocab <= KOREAN.vocabularyMax);
    }
    function create(user, bank, now = Date.now(), options = {}) {
        assertUser(user);
        const scheduledWeekId = options.scheduledWeekId || weekId(now), old = get(user, scheduledWeekId);
        if(old&&!options.retake)return old;
        if(!old&&!options.retake&&(list(user,scheduledWeekId).length||repo().listReports(user).some(r=>r.metadata?.mockExam&&r.metadata?.scheduledWeekId===scheduledWeekId)))throw new Error('이전 응시 기록이 있습니다. 새 회차로 시험을 준비해 주세요.');
        if(options.retake&&old&&!old.submittedAt)throw new Error('진행 중인 시험을 먼저 제출해 주세요.');
        const previous=list(user,scheduledWeekId),attemptNo=options.retake?Math.max(1,...previous.map(d=>Number(d.attemptNo)||1),Number(options.previousAttemptNo)||0)+1:1;
        if(attemptNo>MAX_ATTEMPTS)throw new Error(`이번 주 모의고사 ${MAX_ATTEMPTS}회차까지 모두 사용했어요. 종이 시험 회차도 포함됩니다.`);
        if(options.retake){
            const oldIds=new Set(previous.flatMap(d=>d.questions||[]).map(q=>q.id));
            const oldContent=new Set(previous.flatMap(d=>d.questions||[]).map(q=>app.MockExamBank.fingerprint?.(q)||[q.subject,q.question,q.answer].join('|')));
            if((bank.items||[]).some(q=>oldIds.has(q.id)||oldContent.has(app.MockExamBank.fingerprint?.(q)||[q.subject,q.question,q.answer].join('|'))))throw new Error('이전 회차와 겹치는 문제를 다시 구성해 주세요.');
        }
        if (!validateBank(bank)) throw new Error(`정규 ${contract(bank)?.total||55}문항 시험 준비 중입니다. 부족한 학습 범위와 문항을 확인해 주세요.`);
        const sectionMinutes = options.sectionMinutes || app.LearningPlan?.getSettings?.(user)?.weekly?.mockSectionMinutes || {};
        const sections = contract(bank).definitions.map((section, index) => {
            const proposed = contract(bank).total!==55?section.minutes:Number(sectionMinutes[section.id]);
            return { ...section, durationSeconds: Number.isFinite(proposed) && proposed >= 5 && proposed <= 60 ? proposed * 60 : section.minutes * 60,
                state: index === 0 ? 'active' : 'pending', startedAt: index === 0 ? now : null, deadline: null, endedAt: null, timedOut: false,
                activeSeconds: 0, elapsedSeconds: 0, initialAttempts: null };
        });
        sections[0].deadline = now + sections[0].durationSeconds * 1000;
        const assessmentId=attemptNo===1?`mock:${user}:${scheduledWeekId}:first`:`mock:${user}:${scheduledWeekId}:attempt-${attemptNo}-${root.crypto?.randomUUID?.()||now.toString(36)}`;
        return write({ schemaVersion: 1, examVersion:contract(bank).version, assessmentId, storageSlot:attemptNo===1?scheduledWeekId:`${scheduledWeekId}~${attemptNo}~${encodeURIComponent(assessmentId)}`, userId: user, scheduledWeekId,
            scheduledDate: options.scheduledDate || new Date(now + 9 * 3600000).toISOString().slice(0, 10), scopeCutoffAt: bank.scopeCutoffAt || now,
            kind: 'mock', attemptNo, parentAttemptId: old?.assessmentId||options.parentAttemptId||null, bankVersion: bank.version || 'unknown', quotas: Object.fromEntries([...Object.keys(areas),...(hasScience(bank)?['science']:[])].map(subject=>[subject,bank.items.filter(q=>q.subject===subject).length])),
            evidenceWindowDays: bank.evidenceWindowDays || null, repeatAvoidanceDays: bank.repeatAvoidanceDays || null,
            repeatPolicy:bank.repeatPolicy||null,quality:bank.quality?clone(bank.quality):null,policyId:bank.policyId||null,weeklyCoverage:bank.weeklyCoverage?clone(bank.weeklyCoverage):null,
            newQuestionCount: bank.items.filter(q => !q.repeated).length, reexposureCount: bank.items.filter(q => q.repeated).length,
            scopeCompleteness: { required: contract(bank).total, actual: contract(bank).total, complete: true }, restricted: false,
            questions: clone(bank.items), sections, cursor: 0, responses: {}, startedAt: now, submittedAt: null,
            resultVisibility: 'withheld', status: 'in-progress', syncStatus: 'not-submitted', break: null,
            integrity: { ...blankIntegrity(), pledgedAt: options.pledged ? now : null } });
    }
    // Screen-leave and translation records for the guardian. A leave is counted when it
    // starts; its away time is closed on return or, at the latest, at submission.
    const EVENT_LIMIT = 50;
    function blankIntegrity() { return { leaves: 0, awaySeconds: 0, longestAwaySeconds: 0, translationDetected: false, events: [], awayStartedAt: null, pledgedAt: null }; }
    function integrityOf(draft) {
        const record = draft.integrity = { ...blankIntegrity(), ...(draft.integrity || {}) };
        if (!Array.isArray(record.events)) record.events = [];
        return record;
    }
    function pushEvent(record, event) { record.events = [...record.events, event].slice(-EVENT_LIMIT); }
    function closeAway(draft, end) {
        const record = draft.integrity; if (!record?.awayStartedAt) return;
        const seconds = Math.max(0, Math.floor((end - record.awayStartedAt) / 1000));
        record.awaySeconds = (Number(record.awaySeconds) || 0) + seconds;
        record.longestAwaySeconds = Math.max(Number(record.longestAwaySeconds) || 0, seconds);
        const event = (record.events || []).filter(e => e.type === 'leave' && e.at === record.awayStartedAt).at(-1);
        if (event) event.seconds = seconds;
        record.awayStartedAt = null;
    }
    function activate(draft, index, now) {
        const section = draft.sections[index];
        if (!section) { draft.submittedAt = now; draft.status = 'submitted'; draft.syncStatus = 'pending'; closeAway(draft, now); return; }
        section.state = 'active'; section.startedAt = now; section.deadline = now + section.durationSeconds * 1000; draft.cursor = 0;
    }
    function questionsFor(draft, section) { return draft.questions.filter(q => section.subjects.includes(q.subject)); }
    function endSection(draft, index, now, timedOut) {
        const section = draft.sections[index];
        if (section.state !== 'active') return;
        section.state = 'ended'; section.endedAt = now; section.timedOut = timedOut;
        section.elapsedSeconds = Math.max(0, Math.min(section.durationSeconds, Math.floor((now - section.startedAt) / 1000)));
        section.initialAttempts = questionsFor(draft, section).map(q => attemptFor(q, draft.responses[q.id] ?? ''));
        if (index === 1) draft.break = { startedAt: now, deadline: now + 5 * 60000, endedAt: null };
        else activate(draft, index + 1, now);
    }
    // One graded first attempt; shared by online sections and parent-scored paper rounds.
    function attemptFor(q, selectedAnswer) {
            const grade = app.MockExamBank.grade(q, selectedAnswer);
            return { questionId: q.id, subject: q.subject, question: q.question, selectedAnswer,
                correct: typeof grade === 'boolean' ? grade : grade.correct === true, correctAnswer: q.answer ?? grade.answer,
                unanswered: selectedAnswer === '', status: selectedAnswer === '' ? 'unanswered' : ((typeof grade === 'boolean' ? grade : grade.correct) ? 'correct' : 'wrong'),
                context: clone(q.context || {}), choices: q.choices || [], explanation: q.explanation || '', answerKind: q.kind || 'choice',
                ...(q.answerFormat ? { answerFormat: q.answerFormat, acceptedAnswers: clone(q.acceptedAnswers || []) } : {}),
                passageId: q.passageId || null, passageTitle: q.passageTitle || '', passageText: q.passageLines || q.passageText || [],
                sourceType: q.sourceType || '', sourceReportIds: q.sourceReportIds || q.evidenceReportIds || [],
                givens:q.givens||'', dataTable:q.dataTable?clone(q.dataTable):null, familyId:q.familyId||null, sourceRefs:clone(q.sourceRefs||[]),
                conceptId: q.conceptId || null, sourceQuestionId: q.sourceQuestionId || null,
                repeated: !!q.repeated, assisted: false, generator: q.generator || null,
                fingerprint:q.fingerprint||null,templateFamily:q.templateFamily||null,noveltyKind:q.noveltyKind||null,cognitiveDemand:q.cognitiveDemand||null,difficulty:q.difficulty||null };
    }
    function reconcileDraft(draft, now) {
        for (let i = 0; i < 6 && !draft.submittedAt; i++) {
            if (draft.break && !draft.break.endedAt) {
                if (now < draft.break.deadline) break;
                draft.break.endedAt = draft.break.deadline; activate(draft, 2, draft.break.deadline);
            }
            const index = draft.sections.findIndex(section => section.state === 'active');
            if (index < 0 || now < draft.sections[index].deadline) break;
            endSection(draft, index, draft.sections[index].deadline, true);
        }
        return draft;
    }
    function reconcile(user, week, now = Date.now()) {
        assertUser(user); const draft = get(user, week); if (!draft) return null;
        if (draft.submittedAt) return draft;
        const before = JSON.stringify(draft); reconcileDraft(draft, now);
        return before === JSON.stringify(draft) ? draft : write(draft);
    }
    function answer(user, week, questionId, response, now = Date.now()) {
        assertUser(user); const draft = reconcile(user, week, now); if (!draft || draft.submittedAt) return draft;
        const section = draft.sections.find(s => s.state === 'active'), question = draft.questions.find(q => q.id === questionId);
        if (!section || !question || !section.subjects.includes(question.subject)) return draft;
        const value = String(response ?? '');
        if (question.kind !== 'written' && !question.choices.map(String).includes(value)) throw new Error('보기 중 하나를 선택해 주세요.');
        draft.responses[questionId] = value.slice(0, 2000); return write(draft);
    }
    function move(user, week, cursor, now = Date.now()) {
        const draft = reconcile(user, week, now), section = draft?.sections.find(s => s.state === 'active');
        if (!section || draft.submittedAt) return draft;
        draft.cursor = Math.max(0, Math.min(questionsFor(draft, section).length - 1, Number(cursor) || 0)); return write(draft);
    }
    // The UI supplies only ActiveTimeTracker deltas. A deadline's elapsed time is
    // deliberately never used to infer learning time, including after reload.
    function recordActivity(user, week, sectionId, seconds, now = Date.now()) {
        assertUser(user); const draft = get(user, week), section = draft?.sections.find(s => s.id === sectionId);
        if (!draft || draft.submittedAt || !section || section.state !== 'active' || draft.break && !draft.break.endedAt) return draft;
        const delta = Math.max(0, Math.floor(Number(seconds) || 0));
        if (!delta || !Number.isFinite(delta)) return draft;
        const elapsed = Math.max(0, Math.floor((Math.min(now, section.deadline) - section.startedAt) / 1000));
        const previous = Math.max(0, Number(section.activeSeconds) || 0), next = Math.min(section.durationSeconds, elapsed, previous + delta);
        if (next <= previous) return draft;
        section.activeSeconds = next; return write(draft);
    }
    // Leaving during the break is allowed; only an active section counts.
    function markLeave(user, week, now = Date.now()) {
        assertUser(user); const draft = reconcile(user, week, now);
        if (!draft || draft.submittedAt || draft.break && !draft.break.endedAt || !draft.sections.some(s => s.state === 'active')) return draft;
        const record = integrityOf(draft); if (record.awayStartedAt) return draft;
        record.leaves += 1; record.awayStartedAt = now; pushEvent(record, { type: 'leave', at: now, seconds: 0 }); return write(draft);
    }
    function markReturn(user, week, now = Date.now()) {
        assertUser(user); const draft = get(user, week); if (!draft?.integrity?.awayStartedAt) return draft;
        reconcileDraft(draft, now); closeAway(draft, draft.submittedAt ? Math.min(now, draft.submittedAt) : now); return write(draft);
    }
    // The translation guard may report the same signal repeatedly; keep one event per change.
    function markTranslation(user, week, signal, now = Date.now()) {
        assertUser(user); const draft = get(user, week); if (!draft || draft.submittedAt) return draft;
        const record = integrityOf(draft), name = String(signal || 'unknown').slice(0, 40);
        if (record.translationDetected && record.events.filter(e => e.type === 'translation').at(-1)?.signal === name) return draft;
        record.translationDetected = true; pushEvent(record, { type: 'translation', at: now, seconds: 0, signal: name }); return write(draft);
    }
    function finishSection(user, week, now = Date.now(), expectedSectionId) {
        const before = get(user, week), previousId = expectedSectionId || before?.sections.find(s => s.state === 'active')?.id;
        const draft = reconcile(user, week, now); if (!draft || draft.submittedAt) return draft;
        const index = draft.sections.findIndex(s => s.state === 'active');
        if (index < 0 || draft.sections[index].id !== previousId) return draft;
        endSection(draft, index, now, false); return write(draft);
    }
    function skipBreak(user, week, now = Date.now()) {
        const draft = reconcile(user, week, now);
        if (draft?.break && !draft.break.endedAt) { draft.break.endedAt = now; activate(draft, 2, now); return write(draft); }
        return draft;
    }
    function reportsFor(draft) {
        return draft.sections.filter(s => s.state === 'ended').flatMap(section => section.subjects.filter(subject=>section.initialAttempts.some(a=>a.subject===subject)).map(subject => {
            const attempts = section.initialAttempts.filter(a => a.subject === subject);
            const score = attempts.filter(a => a.correct).length, context = attempts[0]?.context || {}, formula = subject === 'math_formula';
            return { sessionId: `${draft.assessmentId}:${subject}`, subject: formula ? 'math' : subject, level: `${section.name} 종합 모의고사`,
                round: draft.attemptNo||1, date: section.endedAt, createdAt: section.endedAt, updatedAt: section.endedAt, totalQuestions: attempts.length,
                initialScore: score, finalScore: score, timeSpentSeconds: Math.max(0, Number(section.activeSeconds) || 0) * attempts.length / questionsFor(draft, section).length,
                isCompleted: score === attempts.length, metadata: { ...context, assessment: true, examTraining: true, mockExam: true, kind: 'mock', assessmentId: draft.assessmentId,
                    assessmentSubject: subject, ...(formula ? { source: 'math-formula' } : {}), ...(draft.mode === 'paper' ? { mode: 'paper' } : {}), resultVisibility: 'withheld',
                    scheduledWeekId: draft.scheduledWeekId, scheduledDate: draft.scheduledDate, scopeCutoffAt: draft.scopeCutoffAt,
                    bankVersion: draft.bankVersion, examVersion: draft.examVersion||'legacy55-v1', attemptNo: draft.attemptNo||1, parentAttemptId: draft.parentAttemptId||null, submittedAt: section.endedAt,
                    examComplete: !!draft.submittedAt, status: 'submitted', sectionId: section.id, sectionDeadline: section.deadline,
                    timedOut: section.timedOut, activeSeconds: Math.max(0, Number(section.activeSeconds) || 0) * attempts.length / questionsFor(draft, section).length,
                    elapsedSeconds: Math.max(0, Number(section.elapsedSeconds) || 0) * attempts.length / questionsFor(draft, section).length,
                    sectionElapsedSeconds: Math.max(0, Number(section.elapsedSeconds) || 0), timeAccountingVersion: 'active-v1', ...(draft.mode === 'paper' ? { timeEntered: section.timeEntered === true } : {}),
                    unansweredCount: attempts.filter(a => a.unanswered).length, initialAttempts: clone(attempts), attempts: clone(attempts),
                    requestedCount: draft.quotas?.[subject] ?? areas[subject], actualCount: attempts.length, repeatedCount: attempts.filter(a => a.repeated).length,
                    newQuestionCount: attempts.filter(a => !a.repeated).length, scopeComplete: true,
                    questionContexts: attempts.map(a => ({ questionId: a.questionId, context: a.context, sourceReportIds: a.sourceReportIds })) } };
        }));
    }
    function sameAttemptData(a,b) {
        const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
        return canonical(a)===canonical(b);
    }
    async function saveReports(user, week) {
        assertUser(user); const draft = get(user, week); if (!draft) return [];
        const generated = reportsFor(draft), old = repo().listReports(user), ids = new Set(old.map(r => r.sessionId));
        for (const report of generated) {
            const existing = old.find(r => r.sessionId === report.sessionId);
            if (existing && (existing.metadata?.submittedAt !== report.metadata.submittedAt
                || !sameAttemptData(existing.metadata?.initialAttempts,report.metadata.initialAttempts)))
                throw new Error('다른 기기의 시험 제출 기록이 있습니다. 답안을 합치지 않았습니다. 관리자 확인이 필요합니다.');
        }
        repo().saveReports(user, [...old.map(report => draft.submittedAt && generated.some(r => r.sessionId === report.sessionId)
            ? { ...report, updatedAt: Math.max(Number(report.updatedAt || 0), draft.submittedAt), metadata: { ...report.metadata, examComplete: true } } : report), ...generated.filter(r => !ids.has(r.sessionId))]);
        if(repo().retryPersistence)await repo().retryPersistence();
        else await repo().flush?.();
        assertUser(user);
        const saved = new Set(repo().listReports(user).map(r => r.sessionId));
        if (!generated.every(r => saved.has(r.sessionId))) throw new Error('일부 과목 기록 저장을 확인하지 못했습니다.');
        return generated;
    }
    function hydrateSnapshot(value) {
        const draft=clone(value);if(!hasScience(draft)&&contract(draft)?.sectionCount!==25)return draft;
        const hydrate=a=>{const q=draft.questions?.find(q=>q.id===a.questionId);if(!q)return a;return {...a,passageText:a.passageText||clone(q.passageLines||q.passageText||[]),givens:a.givens||q.givens||'',dataTable:a.dataTable||q.dataTable||null,sourceRefs:a.sourceRefs||q.sourceRefs||[],fingerprint:a.fingerprint||q.fingerprint||null};};
        if(Array.isArray(draft.initialAttempts))draft.initialAttempts=draft.initialAttempts.map(hydrate);
        for(const s of draft.sections||[])if(Array.isArray(s.initialAttempts))s.initialAttempts=s.initialAttempts.map(hydrate);
        if(contract(draft)?.sectionCount===25)for(const r of draft.reports||[])for(const key of ['initialAttempts','attempts'])if(Array.isArray(r.metadata?.[key]))r.metadata[key]=r.metadata[key].map(hydrate);
        return draft;
    }
    function submissionSnapshot(draft) {
        if (!draft?.submittedAt || draft.sections.some(s => s.state !== 'ended')) throw new Error('모든 과목 제출을 먼저 완료해 주세요.');
        const result={ ...clone(draft), initialAttempts: draft.sections.flatMap(s => clone(s.initialAttempts)), reports: reportsFor(draft) };
        if(hasScience(result)||contract(result)?.sectionCount===25){
            // Source documents live immutably in questions. Keep every first answer/choice/score,
            // but do not copy the same passage into sections, top-level answers and both report arrays.
            const compact=a=>{const out={...a};for(const key of ['passageText','givens','dataTable','sourceRefs','fingerprint'])delete out[key];return out;};
            result.initialAttempts=result.initialAttempts.map(compact);
            result.sections=result.sections.map(s=>({...s,initialAttempts:s.initialAttempts.map(compact)}));
            result.reports=result.reports.map(r=>{const m={...r.metadata};delete m.attempts;m.initialAttempts=m.initialAttempts.map(a=>{if(contract(result)?.sectionCount===25)return compact(a);const out={...a};delete out.fingerprint;if(Array.isArray(out.passageText)&&out.givens===out.passageText.join('\n'))delete out.givens;return out;});return {...r,metadata:m};});
            result.sourceSnapshotVersion='questions-v1';
        }
        return result;
    }
    // Minutes per section of a printed round (the limits printed on its pages; the defaults otherwise).
    const PAPER_ORDER = Object.freeze(['reading', 'math', 'english', 'hanja', 'science']), PAPER_EXTRA_MINUTES = 30;
    function paperTimeLimits(paper) {
        const minutes = paper?.paper?.timeLimits || {};
        return Object.fromEntries((contract(paper)?.definitions||definitions).map(section => { const proposed = contract(paper)?.total!==55?section.minutes:Number(minutes[section.id]);
            return [section.id, Number.isInteger(proposed) && proposed >= 5 && proposed <= 60 ? proposed : section.minutes]; }));
    }
    // The parent's optional per-교시 times. Empty means "not recorded" (null); otherwise a whole
    // number of minutes from 0 to the section's limit + 30.
    function paperMinutes(paper, entered) {
        const limits = paperTimeLimits(paper), result = {};
        for (const section of contract(paper)?.definitions||definitions) {
            const raw = entered?.[section.id], text = raw == null ? '' : String(raw).trim();
            if (text === '') { result[section.id] = null; continue; }
            const value = Number(text), max = limits[section.id] + PAPER_EXTRA_MINUTES;
            if (!/^\d+(\.0+)?$/.test(text) || !Number.isInteger(value) || value < 0 || value > max) throw new Error(`${section.name} 걸린 시간은 0~${max}분 사이의 숫자(분)로 적어 주세요.`);
            result[section.id] = value;
        }
        return result;
    }
    // Per-section time for result screens. Online sections use their recorded elapsedSeconds; a paper
    // round has a time only where the parent entered one (timeEntered), otherwise "시간 기록 없음".
    const durationText = seconds => { const total = Math.max(0, Math.round(Number(seconds) || 0)), m = Math.floor(total / 60), r = total % 60; return m ? `${m}분${r ? ` ${r}초` : ''}` : `${r}초`; };
    function sectionTime(draft, sectionId) {
        const paper = draft?.mode === 'paper', section = (Array.isArray(draft?.sections) ? draft.sections : []).find(s => s?.id === sectionId);
        const order = paper ? PAPER_ORDER : (draft?.sections || []).map(s => s?.id), seconds = Number(section?.elapsedSeconds);
        const recorded = !!section && section.state === 'ended' && section.elapsedSeconds != null && Number.isFinite(seconds) && (!paper || section.timeEntered === true);
        return { id: sectionId, period: order.indexOf(sectionId) + 1, recorded, seconds: recorded ? Math.max(0, Math.round(seconds)) : null,
            text: recorded ? `걸린 시간 ${durationText(seconds)}` : '시간 기록 없음' };
    }
    // A printed round scored from its OMR card: the same submitted record an online exam produces
    // (four ended sections, 55 graded first attempts, subject reports), with no screen record.
    // options.minutes ({reading, english, math, hanja}) are the optional per-교시 times; an entered
    // time is stored like an online one (elapsedSeconds), and timeEntered tells the two cases apart.
    function paperResult(paper, responses, now = Date.now(), options = {}) {
        if (!isPaper(paper) || paper.mode !== 'paper' || paper.kind !== 'mock' || !validSnapshot(paper)) throw new Error('채점할 종이 시험지가 아닙니다.');
        const entered = paperMinutes(paper, options?.minutes);
        const answers = {};
        for (const q of paper.questions) {
            const raw = responses?.[q.id], value = q.kind === 'written' ? String(raw ?? '').trim().slice(0, 2000) : raw == null ? '' : String(raw);
            if (value && q.kind !== 'written' && !(q.choices || []).map(String).includes(value)) throw new Error('보기에 없는 답이 있습니다. 답안을 다시 확인해 주세요.');
            answers[q.id] = value;
        }
        const minutes = paperTimeLimits(paper), startedAt = Number(paper.startedAt || paper.generatedAt) || now;
        const draft = { ...clone(paper), status: 'submitted', mode: 'paper', responses: answers, cursor: 0, break: null, startedAt, submittedAt: now, resultVisibility: 'withheld', syncStatus: 'synced',
            scopeCompleteness: { required: contract(paper).total, actual: contract(paper).total, complete: true }, restricted: false, integrity: { source: 'paper-omr' } };
        draft.sections = contract(paper).definitions.map(section => {
            const time = entered[section.id], ended = { ...section, durationSeconds: minutes[section.id] * 60,
                state: 'ended', startedAt, deadline: null, endedAt: now, timedOut: false, activeSeconds: 0, elapsedSeconds: time == null ? 0 : time * 60, timeEntered: time != null };
            ended.initialAttempts = questionsFor(draft, ended).map(q => attemptFor(q, answers[q.id]));
            return ended;
        });
        return submissionSnapshot(draft);
    }
    function validPaperGrading(payload) {
        try {
            const questions=payload.questions, expected=new Map(questions.map(q=>[q.id,attemptFor(q,payload.responses?.[q.id]??'')]));
            if(expected.size!==questions.length)return false;
            const matches=(rows,ids)=>Array.isArray(rows)&&rows.length===ids.length&&new Set(rows.map(a=>a.questionId)).size===ids.length&&rows.every(a=>{
                const e=expected.get(a.questionId);
                return ids.includes(a.questionId)&&e&&['subject','selectedAnswer','correct','correctAnswer'].every(k=>a[k]===e[k]);
            });
            if(!matches(payload.initialAttempts,questions.map(q=>q.id)))return false;
            const definitions=contract(payload).definitions;
            if(payload.sections.length!==definitions.length)return false;
            for(const [i,s] of payload.sections.entries()){
                const definition=definitions[i];
                if(s.id!==definition.id||s.name!==definition.name||JSON.stringify(s.subjects)!==JSON.stringify(definition.subjects)||!matches(s.initialAttempts,questionsFor(payload,definition).map(q=>q.id)))return false;
            }
            const reports=reportsFor(payload);
            return payload.reports.length===reports.length&&reports.every(r=>{
                const saved=payload.reports.filter(x=>x.sessionId===r.sessionId);
                return saved.length===1&&['subject','totalQuestions','initialScore','finalScore'].every(k=>saved[0][k]===r[k])&&matches(saved[0].metadata?.initialAttempts,r.metadata.initialAttempts.map(a=>a.questionId));
            });
        } catch (_) { return false; }
    }
    async function sync(user, week) {
        assertUser(user); let draft = get(user, week); if (!draft?.submittedAt) return { synced: false, reason: 'incomplete' };
        const assessmentId=draft.assessmentId;
        try {
            await saveReports(user, assessmentId); assertUser(user);
            if (!app.MockPublication?.submit) throw new Error('클라우드 저장 준비 중입니다.');
            let timeout;
            const saved = await Promise.race([app.MockPublication.submit(user, submissionSnapshot(draft)),
                new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('클라우드 저장이 지연되고 있습니다. 다시 저장해 주세요.')), 15000); })]).finally(() => clearTimeout(timeout));
            if (saved !== true && saved?.saved !== true && saved?.synced !== true) throw new Error('클라우드 저장을 확인하지 못했습니다.');
            assertUser(user); draft = getById(user, assessmentId); draft.syncStatus = 'synced'; delete draft.syncError; write(draft); return { synced: true };
        } catch (error) {
            if (repo().getActiveUser() === user) { draft = getById(user, assessmentId); draft.syncStatus = 'pending'; draft.syncError = String(error.message || error); write(draft); }
            return { synced: false, reason: String(error.message || error) };
        }
    }
    app.MockExam = { areas, definitions, contract, validSnapshot, maxAttempts: MAX_ATTEMPTS, isPaper, weekId, key, list, get, getById, restore, create, validateBank, questionsFor, reconcile, answer, move, recordActivity, finishSection,
        skipBreak, markLeave, markReturn, markTranslation, reportsFor, saveReports, submissionSnapshot, hydrateSnapshot, paperResult, validPaperGrading, paperTimeLimits, paperMinutes, sectionTime, paperExtraMinutes: PAPER_EXTRA_MINUTES, isPaperResult, sync };
    if (typeof module !== 'undefined' && module.exports) module.exports = app.MockExam;
})(typeof window !== 'undefined' ? window : globalThis);
