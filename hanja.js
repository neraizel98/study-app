/**
 * hanja.js - 한자 퀴즈 엔진 및 UI 핸들링
 */

// DOM 요소
const studyView = $('studyView');
const quizView = $('quizView');
const studyModeBtn = $('studyModeBtn');
const quizModeBtn = $('quizModeBtn');
const levelBtns = document.querySelectorAll('.level-btn');
const studyControls = $('studyControls');

const mainHanja = $('mainHanja');
const hanjaMeaning = $('hanjaMeaning');
const radicalBadge = $('radicalBadge');
const hanjaIndex = $('hanjaIndex');
const prevBtn = $('prevBtn');
const nextBtn = $('nextBtn');

const quizQNum = $('quizQNum');
const quizScoreEl = $('quizScoreEl');
const quizProgressBar = $('quizProgressBar');
const quizHanja = $('quizHanja');
const quizChoices = document.querySelectorAll('.choice-btn');
const resultModal = $('resultModal');
const resultTitle = $('resultTitle');
const resultScore = $('resultScore');
const resultMessage = $('resultMessage');
const scoreCard = $('scoreCard');
const retryBtn = $('retryBtn');
const retryWrongBtn = $('retryWrongBtn');
const studyAgainBtn = $('studyAgainBtn');
const kakaoReportBtn = $('kakaoReportBtn');

const idiomTextEl = $('idiomText');
const idiomEumEl = $('idiomEum');
const idiomMeanEl = $('idiomMean');
const toggleEumBtn = $('toggleEumBtn');
const toggleMeanBtn = $('toggleMeanBtn');

const phaseBadge = $('phaseBadge');
const phaseFeedback = $('phaseFeedback');
const studyStrokeBtn = $('studyStrokeBtn');
const studyStrokeContainer = $('studyStrokeContainer');

// 상태 변수
const requestedLevel = new URLSearchParams(window.location.search).get('level');
let currentLevel = Object.prototype.hasOwnProperty.call(vocabHanja, requestedLevel) ? requestedLevel : 'level8';
const isReviewMode = new URLSearchParams(window.location.search).get('mode') === 'review';
let currentMode = 'study';
let currentIndex = 0;
let studyWords = [];
let quizWords = [];
let quizIndex = 0;
let quizScore = 0;
let quizHistory = [];
let retryWrongList = [];
let quizSessionData = { id: '', startTime: 0, total: 0, currentScore: 0, initialScore: null, roundCount: 1 };
let quizActiveTimer = null;
let currentQuizBand = { name: 'standard', score: null, wrongRatio: 0.45 };

let isIdiomEumVisible = false;
let isIdiomMeanVisible = false;
let studyWriterInstance = null;
let writerInstance = null; // 퀴즈용
let isPhaseTransition = false;
let currentQuizType = 'meaning'; // 'meaning' | 'reverse' | 'radical' | 'idiom' | 'relation' | 'writing'
let currentCorrectAnswer = '';

// hanzi-writer-data는 아래 한국 표준 자형을 호환되는 중국 표준 자형
// 파일명으로 제공합니다. 동일 글자의 획순 데이터로 연결해 로딩 오류를 막습니다.
const STROKE_DATA_ALIASES = Object.freeze({
    '擧': '舉',
    '氷': '冰',
    '査': '查',
    '飮': '飲',
    '窓': '窗',
    '淸': '清'
});

function getStrokeDataCharacter(character) {
    return STROKE_DATA_ALIASES[character] || character;
}

function $(id) { return document.getElementById(id); }
function getQuizPool(q) {
    return Object.values(vocabHanja || {}).find(list => list.some(item => item.hanja === q.hanja))
        || vocabHanja[currentLevel]
        || [];
}

// ============================================================
// STUDY MODE
// ============================================================
function updateCard() {
    const d = studyWords[currentIndex];
    mainHanja.textContent = d.hanja;
    hanjaMeaning.textContent = `${d.eum} [${d.meaning}]`;
    const basic = String(d.radical || '').match(/^([^()]+)\((\d+)획\)$/);
    radicalBadge.textContent = '부수: ' + (basic ? basic[1] : d.radical || '확인 중');
    const totalBadge = $('totalStrokesBadge');
    if (totalBadge) totalBadge.textContent = basic ? '총 ' + basic[2] + '획' : '총획수 확인 중';
    hanjaIndex.textContent = `${currentIndex + 1} / ${studyWords.length}`;

    // 사자성어
    if (d.idiom) {
        $('relationSection').nextElementSibling.style.display = 'block';
        idiomTextEl.textContent = d.idiom;
        idiomEumEl.textContent = d.idiomEum;
        idiomMeanEl.textContent = d.idiomMean;
        isIdiomEumVisible = false;
        isIdiomMeanVisible = false;
        idiomEumEl.classList.add('hidden');
        idiomMeanEl.classList.add('hidden');
        toggleEumBtn.innerHTML = '🔉 독음 보기';
        toggleMeanBtn.innerHTML = '📖 뜻 보기';
    } else {
        $('relationSection').nextElementSibling.style.display = 'none';
    }

    // 유의어/반의어
    if (d.synonym || d.antonym) {
        $('relationSection').style.display = 'block';
        $('synonym').textContent = d.synonym || '-';
        $('antonym').textContent = d.antonym || '-';
    } else {
        $('relationSection').style.display = 'none';
    }

    // 획순 캔버스 초기화
    studyStrokeContainer.innerHTML = '';
    studyStrokeContainer.classList.remove('active');
    studyStrokeBtn.innerHTML = '🖌️ 획순 보기';
    studyWriterInstance = null;
}

function handleNext() {
    if (currentIndex < studyWords.length - 1) {
        currentIndex++;
        updateCard();
    }
}

function handlePrev() {
    if (currentIndex > 0) {
        currentIndex--;
        updateCard();
    }
}

// ============================================================
// QUIZ MODE
// ============================================================
function startQuiz(customList) {
    let reviewWords = null;
    if (!customList && isReviewMode && typeof WrongNote !== 'undefined') {
        const active = (WrongNote.getAll().hanja || []).filter(item => (!item.isMastered || LearningPolicy.isDue(item)));
        const allWords = Object.values(vocabHanja || {}).flat();
        reviewWords = active.map(item => allWords.find(word => word.hanja === item.hanja)).filter(Boolean);
        reviewWords = [...new Map(reviewWords.map(word => [word.hanja, word])).values()];
        if (!reviewWords.length) {
            alert('복습할 한자 오답이 없습니다!');
            window.location.href = 'wrong_note.html';
            return;
        }
    }
    if (!customList && !reviewWords) {
        currentQuizBand = typeof AdaptiveQuiz !== 'undefined'
            ? AdaptiveQuiz.getBand('hanja', currentLevel, [document.querySelector('.level-btn.active')?.textContent])
            : { name: 'standard', score: null, wrongRatio: 0.45 };
        const pool = vocabHanja[currentLevel] || [];
        const wrongItems = typeof WrongNote !== 'undefined' ? (WrongNote.getAll().hanja || []) : [];
        quizWords = typeof AdaptiveQuiz !== 'undefined'
            ? AdaptiveQuiz.mix(pool, wrongItems, item => item.hanja, item => item.hanja, pool.length, currentQuizBand.wrongRatio)
            : Utils.shuffle([...pool]);
    } else {
        quizWords = customList || Utils.shuffle(reviewWords);
    }
    if (window.HanjaQuiz) {
        const sourceWords = quizWords, optionPool = isReviewMode || customList ? Object.values(vocabHanja).flat() : vocabHanja[currentLevel] || [];
        const dueCharacters = typeof WrongNote !== 'undefined' ? (WrongNote.getAll().hanja || []).filter(w => !w.deleted && !w.invalid && (!w.isMastered || LearningPolicy.isDue(w))).map(w => w.hanja) : [];
        const count = customList || reviewWords ? sourceWords.length : 10;
        quizWords = HanjaQuiz.select({ words: sourceWords, pool: optionPool, count, priority: dueCharacters,
            rank: window.QuizExposure?.select ? candidates => QuizExposure.select(window.SmartStudy.LocalRepository.getActiveUser(), 'hanja', candidates, count, { review: isReviewMode || !!customList, key: item => item.hanja }).items : undefined });
    }
    if (!quizWords.length) { alert('이 범위에서 출제할 수 있는 한자 문제가 없습니다.'); return; }
    quizIndex = 0;
    quizScore = 0;
    quizHistory = [];
    retryWrongList = [];

    // 세션 정보 초기화
    if (!customList) {
        quizActiveTimer?.destroy();
        quizActiveTimer = typeof ActiveTimeTracker !== 'undefined' ? ActiveTimeTracker.create() : null;
        quizSessionData = {
            id: Date.now().toString(),
            startTime: Date.now(),
            total: quizWords.length,
            currentScore: 0,
            initialScore: null,
            roundCount: 1
        };
        quizSessionData.reviewRequired = quizWords.some(q => q.exposure?.reviewRequired);
    } else {
        quizSessionData.roundCount++;
    }

    showQuestion();
}

function showQuestion() {
    const q = quizWords[quizIndex];
    quizQNum.textContent = `문제 ${quizIndex + 1} / ${quizWords.length}${quizSessionData.reviewRequired ? ' · 반복 복습' : ''}`;
    quizScoreEl.textContent = `${quizScore}점`;
    quizProgressBar.style.width = `${((quizIndex) / quizWords.length) * 100}%`;

    // 모든 영역 초기화
    $('phase1Area').style.display = 'none';
    $('phase2Area').style.display = 'none';
    $('phase3Area').style.display = 'none';
    $('quizChoices').style.display = 'none';
    phaseFeedback.style.display = 'none';
    quizHanja.style.fontSize = '';

    currentQuizType = q.questionType || pickQuizType(q);
    const dispatch = {
        meaning: setupMeaningQuiz,
        reverse: setupReverseQuiz,
        sound: setupSoundQuiz,
        radical: setupRadicalQuiz,
        idiom:   setupIdiomQuiz,
        relation: setupRelationQuiz,
        writing: setupWritingQuiz
    };
    dispatch[currentQuizType](q);
}

function pickQuizType(q) {
    const writingChance = currentQuizBand.name === 'challenge' ? 0.3
        : currentQuizBand.name === 'foundation' ? 0.1 : 0.18;
    if (Math.random() < writingChance) return 'writing';
    const pool = ['meaning', 'meaning', 'reverse', 'radical'];
    if (q.idiom) pool.push('idiom', ...(currentQuizBand.name === 'challenge' ? ['idiom'] : []));
    if (q.antonym || q.synonym) pool.push('relation', ...(currentQuizBand.name === 'challenge' ? ['relation'] : []));
    return pool[Math.floor(Math.random() * pool.length)];
}

function showChoices(choiceList, correct) {
    const prepared = quizWords[quizIndex];
    if (prepared?.quizChoices?.length) { choiceList = prepared.quizChoices; correct = prepared.answer; }
    currentCorrectAnswer = correct;
    const shuffled = Utils.shuffle([...choiceList]);
    const btns = document.querySelectorAll('.choice-btn');
    $('quizChoices').style.display = 'grid';
    btns.forEach((btn, i) => {
        btn.textContent = shuffled[i];
        btn.onclick = () => checkAnswer(shuffled[i], correct);
    });
}

function setupSoundQuiz(q) {
    phaseBadge.textContent = '음 찾기'; $('phase1Area').style.display = 'block';
    $('quizQuestionLabel').textContent = '이 한자의 음은?'; quizHanja.textContent = q.hanja;
    showChoices(q.quizChoices, q.eum);
}

function setupMeaningQuiz(q) {
    phaseBadge.textContent = '뜻·음 맞추기';
    $('phase1Area').style.display = 'block';
    $('quizQuestionLabel').textContent = '이 한자의 뜻과 음은?';
    quizHanja.textContent = q.hanja;
    const correct = `${q.eum} [${q.meaning}]`;
    const others = Utils.shuffle(getQuizPool(q).filter(v => v.hanja !== q.hanja)).slice(0, 3);
    showChoices([correct, ...others.map(o => `${o.eum} [${o.meaning}]`)], correct);
}

function setupReverseQuiz(q) {
    phaseBadge.textContent = '한자 찾기';
    $('phase1Area').style.display = 'block';
    $('quizQuestionLabel').textContent = '다음 훈음에 해당하는 한자는?';
    quizHanja.textContent = `${q.eum} [${q.meaning}]`;
    quizHanja.style.fontSize = '1.6rem';
    const correct = q.hanja;
    const others = Utils.shuffle(getQuizPool(q).filter(v => v.hanja !== q.hanja)).slice(0, 3);
    showChoices([correct, ...others.map(o => o.hanja)], correct);
}

function setupRadicalQuiz(q) {
    phaseBadge.textContent = '부수 맞추기';
    $('phase1Area').style.display = 'block';
    $('quizQuestionLabel').textContent = '이 한자의 부수는?';
    quizHanja.textContent = q.hanja;
    const correct = q.radical;
    const others = Utils.shuffle(
        getQuizPool(q).filter(v => v.hanja !== q.hanja && v.radical !== q.radical)
    ).slice(0, 3);
    showChoices([correct, ...others.map(o => o.radical)], correct);
}

function setupIdiomQuiz(q) {
    // q.hanja가 사자성어 안에 없는 경우 fallback
    const idiomChars = [...q.idiom];
    const blankIdx = idiomChars.indexOf(q.hanja);
    if (blankIdx === -1) { setupMeaningQuiz(q); return; }

    phaseBadge.textContent = '사자성어 완성';
    $('phase2Area').style.display = 'block';
    $('tenseBadge').textContent = '사자성어 완성';

    const blanked = idiomChars.map((c, i) => i === blankIdx ? '<span style="display:inline-block; width:1.1em; height:1.15em; border:2.5px solid var(--accent); border-radius:4px; vertical-align:middle; margin:0 2px;"></span>' : c).join('');
    $('phase2Context').innerHTML = `
        <p style="color:var(--text-sub); font-size:0.9rem; margin-bottom:12px;">빈칸에 들어갈 한자를 고르세요</p>
        <div style="font-size:2.2rem; letter-spacing:8px; font-family:'Noto Serif KR',serif; color:var(--text);">${blanked}</div>
        <p style="color:var(--text-sub); font-size:0.82rem; margin-top:10px;">(${q.idiomEum}) — ${q.idiomMean}</p>
    `;

    const correct = q.hanja;
    const others = Utils.shuffle(getQuizPool(q).filter(v => v.hanja !== q.hanja)).slice(0, 3);
    showChoices([correct, ...others.map(o => o.hanja)], correct);
}

function setupRelationQuiz(q) {
    phaseBadge.textContent = '유의어·반의어';
    $('phase1Area').style.display = 'block';

    const useAntonym = q.relationKind ? q.relationKind === 'antonym' : q.antonym && (!q.synonym || Math.random() < 0.5);
    const relType = useAntonym ? '반의어' : '유의어';
    const correct = useAntonym ? q.antonym : q.synonym; // "水(수)" 형태

    $('quizQuestionLabel').textContent = `다음 한자의 ${relType}는?`;
    quizHanja.textContent = `${q.hanja}(${q.eum})`;
    quizHanja.style.fontSize = '2.8rem';

    // 오답: 같은 포맷으로 vocab에서 랜덤 3개
    const others = Utils.shuffle(
        getQuizPool(q).filter(v => v.hanja !== q.hanja && `${v.hanja}(${v.eum})` !== correct)
    ).slice(0, 3).map(v => `${v.hanja}(${v.eum})`);
    showChoices([correct, ...others], correct);
}

const writingQuizContainer = $('writingQuizContainer');
const writingHintBtn = $('writingHintBtn');
const writingFinishBtn = $('writingFinishBtn');
const writingResetBtn = $('writingResetBtn');

let writingComplete = false, writingAssisted = false;
function startWritingAttempt() {
    writingComplete = false;
    writingFinishBtn.disabled = true;
    writerInstance?.quiz({
        onMistake: () => { writingAssisted = true; },
        onComplete: summary => { if (summary.totalMistakes > 0) writingAssisted = true; writingComplete = true; writingFinishBtn.disabled = false; }
    });
}
function setupWritingQuiz(q) {
    writingAssisted = false;
    writingComplete = false;
    writingFinishBtn.disabled = true;
    const strokeCharacter = getStrokeDataCharacter(q.hanja);
    phaseBadge.textContent = '한자 쓰기';
    $('phase3Area').style.display = 'block';
    $('writingQuestionLabel').textContent = `[ ${q.eum} (${q.meaning}) ] 을(를) 써보세요${strokeCharacter !== q.hanja ? ` · 표준 획순 자형 ${strokeCharacter}` : ''}`;
    phaseFeedback.style.display = 'none';

    writingQuizContainer.innerHTML = '';
    writerInstance = HanziWriter.create('writingQuizContainer', strokeCharacter, {
        width: 250,
        height: 250,
        showCharacter: false,
        showOutline: false,
        strokeColor: '#23845c',
        outlineColor: '#ede5d6',
        drawingColor: '#008289',
        drawingWidth: 20,
        padding: 5,
        onLoadCharDataError: () => {
            writerInstance = null;
            writingQuizContainer.textContent = '획순 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
        }
    });
    startWritingAttempt();
}

function checkAnswer(selected, correct) {
    if (isPhaseTransition) return;
    isPhaseTransition = true;

    const normalizeAnswer = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
    const isOk = normalizeAnswer(selected) === normalizeAnswer(correct) && (currentQuizType !== 'writing' || !writingAssisted);
    if (isOk) {
        quizScore += 10;
        quizSessionData.currentScore++;
    }

    const currentWord = quizWords[quizIndex];
    quizHistory.push({
        assisted: currentQuizType === 'writing' && writingAssisted,
        questionType: currentQuizType,
        word: currentWord.hanja,
        question: currentWord.question || `${currentWord.hanja} (${currentWord.eum})`,
        questionId: currentWord.questionId,
        exposure: currentWord.exposure,
        choices: currentWord.quizChoices,
        selectedAnswer: selected,
        correctAnswer: correct,
        explanation: `${currentWord.meaning} · 음: ${currentWord.eum}`,
        isOk
    });

    // 오답 노트 저장
    if (typeof WrongNote !== 'undefined') {
        const q = quizWords[quizIndex];
        const status = isOk ? 'correct' : 'wrong';
        const lvName = document.querySelector('.level-btn.active')?.textContent || '기본';
        WrongNote.save('hanja', {
            assisted: currentQuizType === 'writing' && writingAssisted,
            question: `${q.hanja} (${q.eum})`,
            selectedAnswer: selected, correctAnswer: correct,
            hanja: q.hanja,
            meaning: q.meaning,
            eum: q.eum,
            unitId: Object.keys(vocabHanja).find(key => vocabHanja[key].some(w => w.hanja === q.hanja)) || currentLevel,
            level: lvName
        }, status, quizSessionData.id, quizSessionData.roundCount);
    }

    const feedbackOk = isOk ? '정답입니다! ✨' : `아쉬워요! 정답은 [ ${correct} ] 입니다.`;
    phaseFeedback.textContent = (currentQuizType === 'writing') ? (writingAssisted ? '끝까지 썼어요! 다음에는 도움 없이 다시 확인해요 ✏️' : '도움 없이 완성했어요! ✨') : feedbackOk;
    phaseFeedback.className = `phase-feedback ${isOk ? 'correct' : 'wrong'}`;
    phaseFeedback.style.display = 'block';

    setTimeout(() => {
        isPhaseTransition = false;
        nextQuestion();
    }, 1500);
}

function nextQuestion() {
    quizIndex++;
    if (quizIndex < quizWords.length) {
        showQuestion();
    } else {
        showResult();
    }
}

function showResult() {
    quizProgressBar.style.width = '100%';
    resultScore.textContent = `${quizScore} / ${quizWords.length * 10}점`;

    // 최초 점수 기록
    if (quizSessionData.initialScore === null) {
        quizSessionData.initialScore = quizSessionData.currentScore;
    }

    scoreCard.innerHTML = '';
    retryWrongList = [];

    quizHistory.forEach((r, i) => {
        const row = document.createElement('div');
        row.className = 'score-row';
        const badge = r.isOk ? '<span class="sc-badge pass">PASS</span>' : '<span class="sc-badge fail">FAIL</span>';

        const wData = Object.values(vocabHanja || {}).flat().find(v => v.hanja === r.word);
        let expBoxHtml = '';
        let expHtml = '';

        if (currentMode === 'study' || !r.isOk) {
            let exText = `<br>부수: ${wData.radical}`;
            if (wData.idiom) exText += `<br>사자성어: ${wData.idiom} (${wData.idiomMean})`;
            if (wData.synonym) exText += `<br>유의어: ${wData.synonym}`;
            if (wData.antonym) exText += `<br>반의어: ${wData.antonym}`;
            expBoxHtml = `<div id="exp_${i}" class="result-explanation-box" style="margin-top:10px;">[ ${wData.meaning} ] ${wData.eum}${exText}</div>`;
        } else {
            expHtml = !r.isOk ? `<span style="font-size:0.8rem; color:#eb0000; margin-left:auto;">다시 풀기</span>` : '';
        }

        row.innerHTML = `
            <div style="display:flex; flex-direction:column; width:100%;">
                <div class="sc-top" style="display:flex; align-items:center; flex-wrap:wrap; width:100%; gap:10px;">
                    <span class="sc-num">Q${i+1}</span>
                    <span class="sc-word">${r.word}</span>
                    ${expHtml}
                </div>
                <div class="sc-badges" style="margin-top:8px;">${badge}</div>
                ${expBoxHtml}
            </div>
        `;
        scoreCard.appendChild(row);
        if (!r.isOk) retryWrongList.push(r.word);
    });

    const isCompleted = (retryWrongList.length === 0);
    const timeSpent = quizActiveTimer?.getSeconds() || 0;

    if (typeof saveQuizResult === 'function') {
        const lvName = document.querySelector('.level-btn.active').textContent;
        saveQuizResult(quizSessionData.id, 'hanja', lvName, quizSessionData.total, quizSessionData.currentScore, quizSessionData.initialScore, timeSpent, isCompleted, {
            category: 'hanja',
            review: isReviewMode || quizSessionData.reviewRequired,
            familiarAttempt: Boolean(quizSessionData.reviewRequired),
            unitId: currentLevel,
            unitTitle: lvName,
            attempts: quizHistory.map(r => ({
                assisted: Boolean(r.assisted),
                questionType: r.questionType,
                questionId: r.questionId,
                word: r.word,
                hanja: r.word,
                exposure: r.exposure,
                choices: r.choices,
                question: r.question || r.word,
                selectedAnswer: r.selectedAnswer,
                correctAnswer: r.correctAnswer,
                correct: !!r.isOk,
                explanation: r.explanation || ''
            }))
        });
        if (!isReviewMode && typeof StudyTimer !== 'undefined' && quizSessionData.initialScore !== null) {
            StudyTimer.recordResult('hanja', currentLevel, quizSessionData.initialScore, quizSessionData.total, quizSessionData.id);
            if (_hanjaTimerCtrl) _hanjaTimerCtrl.refresh();
        }

        const result = UserSession.addEXP(quizScore);
        if (result && result.levelUp) {
            if (window.SmartStudyCelebrate) SmartStudyCelebrate(`레벨 ${result.user.level} 달성!`, '꾸준히 쌓은 경험치로 한 단계 올라갔어요.', `Lv.${result.user.level}`); else alert(`🎊 축하합니다! 레벨 ${(result.user.level)}로 레벨업하셨습니다!`);
        }
    }

    if (retryWrongList.length > 0) {
        retryWrongBtn.style.display = '';
        retryWrongBtn.textContent = `🔄 틀린 ${retryWrongList.length}문제 다시 풀기`;
        retryBtn.style.display = 'none';
    } else {
        retryWrongBtn.style.display = 'none';
        retryBtn.style.display = '';
    }

    if (kakaoReportBtn) kakaoReportBtn.style.display = 'block';
    resultModal.classList.remove('hidden');
}

// ============================================================
// MODE & EVENTS
// ============================================================
let _hanjaTimerCtrl = null;

function setMode(mode) {
    currentMode = mode;
    isPhaseTransition = false;
    if (mode === 'study') {
        studyModeBtn.classList.add('active'); quizModeBtn.classList.remove('active');
        studyView.classList.add('view-active'); studyControls.classList.add('view-active');
        quizView.classList.remove('view-active');
        studyWords = Utils.shuffle([...vocabHanja[currentLevel]]);
        currentIndex = 0;
        updateCard();
        if (_hanjaTimerCtrl) _hanjaTimerCtrl.startTimer();
    } else {
        if (!isReviewMode && quizModeBtn.classList.contains('stb-locked')) return;
        quizModeBtn.classList.add('active'); studyModeBtn.classList.remove('active');
        quizView.classList.add('view-active');
        studyView.classList.remove('view-active'); studyControls.classList.remove('view-active');
        if (_hanjaTimerCtrl) _hanjaTimerCtrl.stopTimer();
        startQuiz();
    }
}

nextBtn.addEventListener('click', handleNext);
prevBtn.addEventListener('click', handlePrev);
studyModeBtn.addEventListener('click', () => setMode('study'));
quizModeBtn.addEventListener('click', () => setMode('quiz'));

retryBtn.addEventListener('click', () => { resultModal.classList.add('hidden'); startQuiz(); });
retryWrongBtn.addEventListener('click', () => {
    resultModal.classList.add('hidden');
    const wrongWords = quizWords.filter(w => retryWrongList.includes(w.hanja));
    startQuiz(wrongWords);
});
studyAgainBtn.addEventListener('click', () => { resultModal.classList.add('hidden'); setMode('study'); });

if (kakaoReportBtn) {
    kakaoReportBtn.addEventListener('click', () => {
        const pct = Math.round((quizSessionData.currentScore / quizSessionData.total) * 100);
        const lvName = document.querySelector('.level-btn.active').textContent;
        KakaoShare.sendReport('hanja', quizSessionData.currentScore, quizSessionData.total, pct, quizSessionData.initialScore, quizSessionData.roundCount, {
            sessionId: quizSessionData.id,
            levelInfo: lvName,
            startTime: quizSessionData.startTime,
            endTime: Date.now(),
            timeSpentSeconds: quizActiveTimer?.getSeconds() || 0
        });
    });
}

writingHintBtn.addEventListener('click', () => {
    if (writerInstance) {
        writingAssisted = true;
        writingComplete = false;
        writingFinishBtn.disabled = true;
        writerInstance.cancelQuiz();
        writerInstance.animateCharacter({ onComplete: startWritingAttempt });
    }
});

writingFinishBtn.addEventListener('click', () => {
    if (isPhaseTransition || !writingComplete || !writerInstance) return;
    // Actual stroke completion is required; assistance is recorded separately.
    checkAnswer('__writing_done__', '__writing_done__');
});

writingResetBtn.addEventListener('click', () => { if (writerInstance) { writingAssisted = true; startWritingAttempt(); } });

levelBtns.forEach(btn => {
    if (btn.classList.contains('disabled')) return;
    btn.addEventListener('click', () => {
        levelBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentLevel = btn.dataset.level;
        currentIndex = 0;
        if (_hanjaTimerCtrl) _hanjaTimerCtrl.refresh();
        if (currentMode === 'study') { studyWords = Utils.shuffle([...vocabHanja[currentLevel]]); updateCard(); }
        else { startQuiz(); }
    });
});

toggleEumBtn.addEventListener('click', () => {
    isIdiomEumVisible = !isIdiomEumVisible;
    idiomEumEl.classList.toggle('hidden', !isIdiomEumVisible);
    toggleEumBtn.innerHTML = isIdiomEumVisible ? '🔉 독음 숨기기' : '🔉 독음 보기';
});

toggleMeanBtn.addEventListener('click', () => {
    isIdiomMeanVisible = !isIdiomMeanVisible;
    idiomMeanEl.classList.toggle('hidden', !isIdiomMeanVisible);
    toggleMeanBtn.innerHTML = isIdiomMeanVisible ? '📖 뜻 숨기기' : '📖 뜻 보기';
});

studyStrokeBtn.addEventListener('click', () => {
    const d = studyWords[currentIndex];
    if (!studyWriterInstance) {
        studyStrokeContainer.innerHTML = '';
        studyStrokeContainer.classList.add('active');
        studyStrokeBtn.innerHTML = '✨ 애니메이션 재생 중...';
        const strokeCharacter = getStrokeDataCharacter(d.hanja);
        studyWriterInstance = HanziWriter.create('studyStrokeContainer', strokeCharacter, {
            width: 200, height: 200, showCharacter: false, showOutline: true, strokeColor: '#23845c',
            outlineColor: '#ede5d6', padding: 5,
            onLoadCharDataError: () => {
                studyWriterInstance = null;
                studyStrokeContainer.textContent = '획순 데이터를 불러오지 못했습니다. 인터넷 연결 후 다시 눌러 주세요.';
                studyStrokeBtn.innerHTML = '🖌️ 획순 다시 시도';
            }
        });
        studyWriterInstance.animateCharacter({ onComplete: () => { studyStrokeBtn.innerHTML = '🖌️ 획순 다시 보기'; } });
    } else { studyWriterInstance.animateCharacter(); }
});

// ============================================================
// APP ENTRY POINT (EXPLICIT INIT)
// ============================================================
window.HanjaEngine = {
    init: function() {
        console.log('[HanjaEngine] Initializing...');
        const data = window.vocabHanja || {};
        if (Object.keys(data).length === 0) return false;

        // A free-learning entry should open the recommended grade, not always level8.
        if (!requestedLevel && !isReviewMode) {
            const user = window.SmartStudy?.LocalRepository?.getActiveUser?.();
            const recommended = user && window.SmartStudy?.LearningProgress?.recommendScope?.(user, 'hanja')?.context?.unitId;
            if (recommended && data[recommended]) currentLevel = recommended;
        }

        // 학습 타이머 초기화
        if (typeof StudyTimer !== 'undefined') {
            _hanjaTimerCtrl = StudyTimer.initBar('hanja', quizModeBtn, {
                getContext: () => currentLevel,
                getAliases: () => [document.querySelector('.level-btn.active')?.textContent],
                getLabel: () => document.querySelector('.level-btn.active')?.textContent || currentLevel,
                isLearningActive: () => currentMode === 'study',
                isLockBypassed: () => isReviewMode
            });
        }

        levelBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.level === currentLevel));
        const mode = isReviewMode ? 'quiz' : 'study';
        setMode(mode);
        return true;
    }
};
