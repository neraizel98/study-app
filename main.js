const POS_LABEL = {
    'n.': { label: 'n. 명사', cls: 'pos-n' },
    'v.t.': { label: 'v.t. 타동사', cls: 'pos-vt' },
    'v.i.': { label: 'v.i. 자동사', cls: 'pos-vi' },
    'adj.': { label: 'adj. 형용사', cls: 'pos-adj' },
    'adv.': { label: 'adv. 부사', cls: 'pos-adv' },
    'prep.': { label: 'prep. 전치사', cls: 'pos-adv' },
    'conj.': { label: 'conj. 접속사', cls: 'pos-adv' },
};
const TENSE_NAMES = ['현재형', '과거형', '미래형'];

function isVerb(d) {
    return d && (d.pos === 'v.t.' || d.pos === 'v.i.');
}

// tenseExs: [현재 예문, 과거 예문, 미래 예문]
// Vocabulary data moved to VocabEng.js

// ============================================================
// APP STATE
// ============================================================
let currentLevel = 'level1', currentIndex = 0, currentMode = 'study';
const isReviewMode = new URLSearchParams(window.location.search).get('mode') === 'review';
const QUIZ_COUNT = 20;
let quizWords = [], quizIndex = 0, quizScore = 0, quizPhase = 1;
let currentTenseIdx = 0;
let questionResults = [];
let retryWrongList = [];
let quizWrongWordCounts = {}; // 오답 유지
let quizSessionData = { id: null, total: 0, initialScore: null, currentScore: 0, startTime: 0 }; // 세션 관리
let quizActiveTimer = null;
let quizIntegrity = null; // 퀴즈 중 화면 이탈·번역 기록 (보호자 표시용)
let currentQuizBand = { name: 'standard', score: null, wrongRatio: 0.45 };
let showKoEx = false;
let showKoDef = false; // 영문 뜻 한글 풀이는 예문과 따로 켜고 끈다
let studyVocabularyBand = null;
let studyVocabularyKey = "";
let shuffledStudyIndices = []; // 학습 모드용 랜덤 순서

function diagnosticWordFocus() {
    const requested = new URLSearchParams(window.location.search).get('word')?.trim().toLowerCase();
    const user = window.UserSession?.getActiveUser?.() || window.SmartStudy?.LocalRepository?.getActiveUser?.() || '';
    const task = window.SmartStudy?.LearningPlan?.getPlan?.(user)?.tasks?.find(item => item.subject === 'english' && item.diagnostic?.kind === 'word');
    const diagnostic = task?.context?.unitId === currentLevel ? task.diagnostic.word : null;
    return String(diagnostic || requested || '').trim().toLowerCase() || null;
}

// ============================================================
// DOM
// ============================================================
// DOM 엘리먼트 참조 (AppEngine.initDOM에서 지연 초기화됨)
let wordIndexEl, englishWordEl, pronunciationEl, posBadgeEl, koreanMeaningEl;
let verbFormsSec, vPresentEl, vPastEl, vPPEl, englishDefEl, defKoEl, toggleDefKoBtn, exSentEl, exKoEl, toggleKoBtn;
let phrasalSec, phrasalList, togglePhrasalBtn;
let speakWordBtn, speakWordUkBtn, speakDefBtn, speakDefUkBtn, speakExBtn, speakExUkBtn;
let prevBtn, nextBtn, levelBtns;
let studyModeBtn, quizModeBtn, studyView, studyControls, quizView;
let quizQNumEl, phaseBadgeEl, quizScoreEl, quizProgressBar, quizQuestionLabel;
let phase1Area, phase2Area, quizWordEl, quizSpeakBtn, quizSpeakUkBtn, tenseBadgeEl, phase2ContextEl, phaseFeedback;
let quizChoices, quizChoicesParent;
let resultModal, resultEmoji, resultTitle, resultScore, resultMessage, scoreCard;
let retryWrongBtn, retryBtn, studyAgainBtn, kakaoReportBtn;
let phaseVerbFormsArea, vQuizBaseEl, vQuizPastEl, vQuizPPEl;
let phaseSubjectiveArea, subjectiveContextEl, subjectiveInputEl;
let phaseUnscrambleArea, unscrambleTargetEl, unscrambleChipsEl, resetUnscrambleBtn;
let quizSubmitArea, quizSubmitBtn;

// ============================================================
// STUDY MODE
// ============================================================
function updateCard() {
    try {
        const dataList = (window.vocabData || {})[currentLevel];
        if (!dataList) {
            reportCriticalError(`데이터 로드 오류: '${currentLevel}' 레벨 데이터를 찾을 수 없습니다.`);
            return;
        }
    // 랜덤 순서 인덱스가 없으면 생성 (학습 모드용)
    if (!shuffledStudyIndices.length || studyVocabularyKey !== vocabularyBand().name + currentLevel) refreshStudyOrder();
    currentIndex %= shuffledStudyIndices.length;

    const realIdx = shuffledStudyIndices[currentIndex];
    const d = dataList[realIdx];

    wordIndexEl.textContent = `${currentIndex + 1} / ${shuffledStudyIndices.length}${window.EnglishVocabularyProgress?.isGraded(currentLevel) ? " · " + EnglishVocabularyProgress.label(currentLevel, studyVocabularyBand) + " 단계" : ""}`;
    englishWordEl.textContent = d.word;
    window.VocabularyVisual?.render(document.getElementById('vocabularyVisual'), d);
    window.VocabularyConnections?.render(document.getElementById('vocabularyConnections'), d);
    pronunciationEl.textContent = d.pron || '';
    koreanMeaningEl.textContent = d.meaning;
    englishDefEl.textContent = d.def || '';
    exSentEl.textContent = d.ex || '';
    exKoEl.textContent = d.exKo || '';
    const defKo = window.vocabDefKo?.[d.word] || '';
    defKoEl.textContent = defKo;
    toggleDefKoBtn.style.display = defKo ? '' : 'none';
    applyDefKo();

    const showMeaningBtn = $('showMeaningBtn');
    const metaContent = $('metaContent');
    if (showMeaningBtn && metaContent) {
        showMeaningBtn.style.display = 'block';
        metaContent.style.display = 'none';
    }

    // 한글 표시 상태 유지
    if (showKoEx) {
        exKoEl.classList.remove('hidden-text');
        toggleKoBtn.textContent = '👁️ 한글 숨기기';
    } else {
        exKoEl.classList.add('hidden-text');
        toggleKoBtn.textContent = '🙈 한글 보기';
    }

    const pi = POS_LABEL[d.pos] || { label: d.pos, cls: 'pos-n' };
    posBadgeEl.textContent = pi.label; posBadgeEl.className = `pos-badge ${pi.cls}`;
    const isV = isVerb(d);
    verbFormsSec.style.display = isV ? '' : 'none';
    if (isV && d.forms) { vPresentEl.textContent = d.forms[0]; vPastEl.textContent = d.forms[1]; vPPEl.textContent = d.forms[2]; }

        // 구동사 렌더링
        if (d.phrasalVerbs && d.phrasalVerbs.length > 0) {
            phrasalSec.style.display = '';
            phrasalList.innerHTML = d.phrasalVerbs.map((pv, idx) => `
                <div class="phrasal-item">
                    <div class="phrasal-phrase">${formatPhrase(pv.phrase)}</div>
                    <div class="phrasal-meaning-small">${pv.meaning}</div>
                    <div class="phrasal-ex-box">
                        <div class="phrasal-ex-en">
                            <span>${pv.ex}</span>
                            <span class="accent-listen-group"></span>
                        </div>
                        <div class="phrasal-ex-ko">${pv.exKo}</div>
                    </div>
                </div>
            `).join('');
        } else {
            phrasalSec.style.display = 'none';
        }
    } catch (e) {
        console.error('[updateCard Error]', e);
        reportCriticalError('카드 렌더링 중 오류가 발생했습니다: ' + e.message);
    }
}

function formatPhrase(p) {
    // 첫 단어 이후를 강조 (노란색)
    return p.replace(/^(\w+)\s+(.+)$/, '$1 <span class="particle-highlight">$2</span>');
}

function vocabularyBand() {
    if (window.EnglishVocabularyProgress?.isGraded(currentLevel) && typeof LearningPolicy !== 'undefined') { // 레벨 3 중1~3, 레벨 4 고1~3
        return EnglishVocabularyProgress.band(LocalRepository.listReports(UserSession.getActiveUser()),
            (rows, subject, context) => LearningPolicy.evaluate(rows, subject, context), undefined, currentLevel);
    }
    return typeof LearningPolicy !== 'undefined' && typeof LocalRepository !== 'undefined'
        ? LearningPolicy.evaluate(LocalRepository.listReports(UserSession.getActiveUser()), 'english', currentLevel)
        : { name: 'foundation', score: null, wrongRatio: .3 };
}
function vocabularyPool(band = currentQuizBand) {
    return window.EnglishVocabularyProgress
        ? EnglishVocabularyProgress.eligible(currentLevel, band)
        : (window.vocabData || {})[currentLevel] || [];
}
function refreshStudyOrder() {
    studyVocabularyBand = vocabularyBand();
    studyVocabularyKey = studyVocabularyBand.name + currentLevel;
    const data = vocabData[currentLevel];
    const words = window.EnglishVocabularyProgress
        ? EnglishVocabularyProgress.focused(currentLevel, studyVocabularyBand, items => Utils.shuffle(items))
        : Utils.shuffle([...data]);
    shuffledStudyIndices = words.map(word => data.indexOf(word));
    currentIndex = 0;
}
function handleNext() { currentIndex = (currentIndex + 1) % shuffledStudyIndices.length; updateCard(); }
function handlePrev() { currentIndex = (currentIndex - 1 + shuffledStudyIndices.length) % shuffledStudyIndices.length; updateCard(); }

// ============================================================
// TTS
// ============================================================
function speak(t, accent = 'us') { return window.EnglishSpeech?.speak(t, 'us'); }

// ============================================================
// UTILS
// ============================================================
const $ = id => document.getElementById(id);

function createChallengeBadge() {
    const badge = document.createElement('div');
    badge.id = 'challengeBadge';
    badge.className = 'challenge-badge';
    badge.innerHTML = '🔥 도전 문항! (상위 레벨)';
    document.querySelector('.quiz-card').appendChild(badge);
    return badge;
}

// 동사 퀴즈의 보기 생성 로직 (이제 추출된 "실제 정답 형태"를 기준으로 생성)
function getVerbChoices(d, tenseIdx, exactCorrect) {
    const f = d.forms;
    const pool = new Set([
        f[0], f[1], f[2], 'will ' + f[0],
        f[0] + 's', f[0] + 'es', f[0].replace(/y$/, 'ies'), f[0] + 'ing'
    ]);
    const wrong = [...pool].filter(x => x !== exactCorrect).slice(0, 3);
    const extras = ['do ' + f[0], 'to ' + f[0], f[0] + 'ed'];
    for (const e of extras) {
        if (wrong.length >= 3) break;
        if (e !== exactCorrect && !wrong.includes(e)) wrong.push(e);
    }
    return Utils.shuffle([exactCorrect, ...wrong.slice(0, 3)]);
}

// Same meaning or listed synonyms (altWords) would give a second correct option.
function interchangeable(a, b) {
    return a.word === b.word || a.meaning === b.meaning
        || (a.altWords || []).includes(b.word) || (b.altWords || []).includes(a.word);
}

function getWordChoices(cur) {
    const dataList = vocabularyPool().filter(w => !interchangeable(w, cur));
    const others = Utils.shuffle(dataList.filter(w => !isVerb(w))).slice(0, 3);
    if (others.length < 3) {
        const fallback = Utils.shuffle(dataList.filter(w => !others.includes(w))).slice(0, 3 - others.length);
        others.push(...fallback);
    }
    return Utils.shuffle([cur, ...others.slice(0, 3)]);
}

// ============================================================
// BLANK SENTENCE UTILS
// ============================================================
// 문장에서 빈칸을 뚫고, 실제로 뚫린 형태(단수/복수/과거 등)를 함께 리턴하는 함수
function thirdPersonVerb(base) {
    const [verb, ...rest] = base.split(' ');
    const inflected = ({ have: 'has', be: 'is' })[verb] ||
        (/[^aeiou]y$/.test(verb) ? verb.slice(0, -1) + 'ies' : /(?:s|sh|ch|x|z|o)$/.test(verb) ? verb + 'es' : verb + 's');
    return [inflected, ...rest].join(' ');
}

function applyDefKo() {
    defKoEl.classList.toggle('hidden-text', !showKoDef);
    toggleDefKoBtn.textContent = showKoDef ? '👁️ 한글 숨기기' : '🙈 한글 보기';
}

function blankVerbSentence(sentence, forms, tenseIdx = null) {
    if (!sentence || !forms || forms.length !== 3) return null;
    let candidates = [];
    if (tenseIdx === null) {
        const base = forms[0];
        const ing = /ie$/.test(base) ? base.slice(0, -2) + 'ying'
            : /[^e]e$/.test(base) ? base.slice(0, -1) + 'ing' : base + 'ing';
        candidates = [...forms, thirdPersonVerb(base), ing];
        candidates.sort((a, b) => b.length - a.length);
    } else if (tenseIdx === 0) {
        // 현재형일 때 가능한 모든 형태 (가장 긴 것부터 검사하여 carries, catches 등을 먼저 매칭)
        candidates = [thirdPersonVerb(forms[0]), forms[0]];
        candidates.sort((a, b) => b.length - a.length);
    } else if (tenseIdx === 1) {
        candidates = [forms[1]];
    } else {
        candidates = ['will ' + forms[0]];
    }

    for (const c of candidates) {
        const escaped = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/, '\\s+');
        const re = new RegExp('\\b' + escaped + '\\b', 'i');
        if (re.test(sentence)) {
            return {
                html: sentence.replace(re, '<span class="blank-word">( ___ )</span>'),
                matchedWord: sentence.match(re)[0] // 실제 문장 속 형태
            };
        }
    }

    return null;
}

function blankNonVerbSentence(sentence, word) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('\\b' + escaped + '(s|es|d|ed|ing|ly)?\\b', 'i');
    const match = sentence.match(re);
    if (match) {
        return {
            html: sentence.replace(re, '<span class="blank-word">( ___ )</span>'),
            matchedWord: match[0]
        };
    }
    return null;
}

// ============================================================
// QUIZ FLOW
// ============================================================
function startQuiz(wordList) {
    try {

        // 퀴즈 상태 초기화
        quizIndex = 0;
        quizScore = 0;
        quizPhase = 1;
        questionResults = [];
        quizWrongWordCounts = {};

        if (wordList) {
            quizWords = wordList;
            // [Stabilized] 재시험 시 기존 세션 정보 유지 및 회차 증가
            quizSessionData.roundCount = (quizSessionData.roundCount || 0) + 1;
        } else {
            // [신규 세션]
            quizActiveTimer?.destroy();
            quizActiveTimer = typeof ActiveTimeTracker !== 'undefined' ? ActiveTimeTracker.create() : null;
            quizSessionData.id = Date.now().toString();
            quizSessionData.startTime = Date.now();
            quizSessionData.initialScore = null;
            quizSessionData.currentScore = 0;
            quizSessionData.roundCount = 1;
            quizSessionData.integrity = null;
            quizSessionData.reviewRequired = false;

            if (isReviewMode) {
                const wrongAnswers = (typeof WrongNote !== 'undefined' ? (WrongNote.getAll().english || []) : [])
                    .filter(w => !w.isMastered || LearningPolicy.isDue(w))
                    .map(w => w.word);
                if (wrongAnswers.length === 0) {
                    alert('오답 노트가 비어 있습니다!');
                    window.location.href = 'index.html';
                    return;
                }
                const fullData = Object.values(window.vocabData || {}).flat();
                quizWords = wrongAnswers.map(word => fullData.find(item => item && item.word === word)).filter(x => x);
                quizWords = Utils.shuffle(quizWords);
            } else {
                let challengeWords = [];
                currentQuizBand = window.EnglishVocabularyProgress?.isGraded(currentLevel) ? vocabularyBand() : typeof AdaptiveQuiz !== 'undefined'
                    ? AdaptiveQuiz.getBand('english', currentLevel, [document.querySelector('.level-btn.active')?.textContent])
                    : { name: 'foundation', score: null, wrongRatio: 0.3 };
                let dataList = window.EnglishVocabularyProgress
                    ? EnglishVocabularyProgress.focused(currentLevel, currentQuizBand, items => Utils.shuffle(items), Math.floor(QUIZ_COUNT * .3))
                    : vocabularyPool();
                if (window.EnglishVocabularyProgress?.isGraded(currentLevel)) {
                    let notice = document.getElementById('adaptiveNotice');
                    if (!notice) {
                        notice = document.createElement('p'); notice.id = 'adaptiveNotice';
                        notice.style.cssText = 'padding:12px;text-align:center;color:inherit;font-size:.9rem';
                        notice.setAttribute('role', 'status'); quizView.prepend(notice);
                    }
                    notice.textContent = `${EnglishVocabularyProgress.label(currentLevel, currentQuizBand)} 단어 중심 · ${currentQuizBand.reason || '점수에 맞춰 단어를 골라요.'}`;
                }
                if (window.QuizExposure?.practiceWords && !QuizExposure.select) {
                    dataList = QuizExposure.practiceWords(dataList, QUIZ_COUNT);
                }
                if (!dataList.length) {
                    alert('단어 데이터를 불러오지 못했어요. 화면을 새로고침한 뒤 다시 시작해 주세요.');
                    setMode('study'); return;
                }
                const baseCount = (window.QuizExposure?.select ? dataList.length : Math.min(QUIZ_COUNT, dataList.length)) - challengeWords.length;
                const wrongItems = typeof WrongNote !== 'undefined' ? (WrongNote.getAll().english || []) : [];
                const focusWord = diagnosticWordFocus();
                const eligibleFocusPool = window.EnglishVocabularyProgress?.eligible
                    ? EnglishVocabularyProgress.eligible(currentLevel, currentQuizBand)
                    : (window.vocabData?.[currentLevel] || []);
                const focusItem = focusWord ? eligibleFocusPool.find(item => item.word.toLowerCase() === focusWord) : null;
                const selectionPool = focusItem ? dataList.filter(item => item.word !== focusItem.word) : dataList;
                const baseWords = typeof AdaptiveQuiz !== 'undefined'
                    ? AdaptiveQuiz.mix(selectionPool, wrongItems, item => item.word, item => item.word, Math.max(0, baseCount - (focusItem ? 1 : 0)), currentQuizBand.wrongRatio)
                    : Utils.shuffle([...selectionPool]).slice(0, Math.max(0, baseCount - (focusItem ? 1 : 0)));
                quizWords = [...(focusItem ? [focusItem] : []), ...Utils.shuffle([...baseWords, ...challengeWords])].slice(0, QUIZ_COUNT);
                if (window.QuizExposure?.select) quizWords = [...(focusItem ? [focusItem] : []), ...Utils.shuffle([...baseWords, ...challengeWords])];
            }
            quizSessionData.total = quizWords.length;
        }

        // qType 할당 로직
        if (quizWords.length > 0) {
            quizWords = quizWords.map(w => ({ ...w }));
            quizWords.forEach(w => {
                if (!w._keepQType) {
                    const rand = Math.random();
                    if (currentQuizBand.name === 'foundation') {
                        w.qType = Math.random() < .5 ? 1 : 2;
                    } else if (w.phrasalVerbs && w.phrasalVerbs.length > 0 && rand < 0.3) {
                        w.qType = 3 + Math.floor(Math.random() * 4); // 3~6: 구동사
                    } else if (isVerb(w) && w.forms && rand < 0.5) {
                        w.qType = 7; // 동사 3단 변화
                    } else if (w.comp && w.sup && rand < 0.65) {
                        w.qType = 11; // 비교급/최상급
                    } else if (w.ex && rand < 0.85) {
                        const baseSubjective = currentLevel === 'level1' ? 0.45 : 0.65;
                        const subjectiveProb = currentQuizBand.name === 'challenge'
                            ? Math.min(0.85, baseSubjective + 0.2)
                            : currentQuizBand.name === 'foundation'
                                ? Math.max(0.25, baseSubjective - 0.2)
                                : baseSubjective;
                        if (Math.random() < subjectiveProb) {
                            w.qType = 8; // 주관식 빈칸
                        } else {
                            w.qType = 2; // 문맥 객관식
                        }
                    } else if (rand < 0.93) {
                        w.qType = 10; // 품사 맞히기
                    } else {
                        w.qType = Math.random() < 0.5 ? 1 : 2; // 기존 뜻/객관식 빈칸
                    }
                }
                delete w._keepQType;
            });
        }

        if (!wordList && window.QuizExposure?.select) {
            quizWords = selectVocabularyPractice(quizWords, isReviewMode ? quizWords.length : QUIZ_COUNT);
            quizSessionData.total = quizWords.length;
            quizSessionData.reviewRequired = quizWords.some(w => w.exposure?.reviewRequired);
        }

        startQuizIntegrity(Boolean(wordList));
        showQuestion();
    } catch (e) {
        console.error('[startQuiz Error]', e);
        reportCriticalError('퀴즈 초기화 중 오류가 발생했습니다: ' + e.message);
    }
}

// Build from authoritative word content before choosing a question. A change of
// choice order or input widget does not create a new meaning/application item.
function vocabularyQuestionVariants(word) {
    const rows = [], plain = html => String(html).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const add = (qType, question, correctAnswer, extra = {}) => {
        const candidate = { ...word, qType, question, correctAnswer, ...extra };
        if (window.QuizExposure?.fingerprint) candidate.exposureAliases = [QuizExposure.fingerprint({ question: word.word, correctAnswer })];
        rows.push(candidate);
    };
    add(1, `이 단어의 뜻은? ${word.word}`, word.meaning);
    if (isVerb(word) && word.forms && word.tenseExs?.length === 3 && word.tenseExs.every((sentence, index) => blankVerbSentence(sentence, word.forms, index))) {
        word.tenseExs.forEach((sentence, index) => {
            const blank = blankVerbSentence(sentence, word.forms, index);
            if (blank) add(2, `빈칸: ${plain(blank.html)}`, blank.matchedWord, { _tenseIdx: index });
        });
    } else if (!isVerb(word) && word.ex) {
        const blank = blankNonVerbSentence(word.ex, word.word);
        if (blank) add(2, `빈칸: ${plain(blank.html)}`, blank.matchedWord);
    }
    if (currentQuizBand.name === 'foundation') return rows;
    if (word.phrasalVerbs?.length) word.phrasalVerbs.forEach((pv, index) => {
        const [verb, ...parts] = pv.phrase.split(' '), particle = parts.join(' '), extra = { _phrasalIndex: index };
        add(3, `구동사 '${pv.phrase}'의 뜻은?`, pv.meaning, extra);
        add(4, `아래 뜻과 전치사에 어울리는 동사는? ( ___ ) ${particle} 뜻: ${pv.meaning}`, verb, extra);
        add(5, `아래 뜻과 동사에 어울리는 전치사는? ${verb} ( ___ ) 뜻: ${pv.meaning}`, particle, extra);
        add(6, `뜻 '${pv.meaning}'에 알맞은 구동사는?`, pv.phrase, extra);
    });
    if (isVerb(word) && word.forms?.length === 3) add(7, `동사의 과거형과 과거분사형을 입력하세요: ${word.forms[0]}`, `${word.forms[1]} - ${word.forms[2]}`);
    if (word.ex) {
        const blank = isVerb(word) ? word.forms && blankVerbSentence(word.ex, word.forms) : blankNonVerbSentence(word.ex, word.word);
        if (blank) add(8, `빈칸: ${plain(blank.html)}`, blank.matchedWord);
        if (word.exKo) add(9, `문장 배열: ${word.exKo}`, word.ex);
    }
    if (POS_LABEL[word.pos]) add(10, `다음 예문에서 '${word.word}'의 품사는 무엇인가요? ${word.ex || ''}`, POS_LABEL[word.pos].label.replace(/^\S+\s*/, ''));
    if (word.comp && word.sup) add(11, `"${word.word}"의 비교급과 최상급을 입력하세요`, `${word.comp} / ${word.sup}`);
    return rows;
}
function selectVocabularyPractice(words, count) {
    const user = window.UserSession?.getActiveUser?.() || window.SmartStudy?.LocalRepository?.getActiveUser?.() || '';
    const candidates = words.flatMap(word => Utils.shuffle(vocabularyQuestionVariants(word)));
    const focus = diagnosticWordFocus();
    if (!focus) return QuizExposure.select(user, 'english', candidates, count, { review: isReviewMode, key: item => item.word }).items;
    const ranked = QuizExposure.select(user, 'english', candidates, candidates.length, { review: isReviewMode }).items;
    const chosen = [], seen = new Set();
    const add = item => { if (item && !seen.has(item.word) && chosen.length < count) { chosen.push(item); seen.add(item.word); } };
    if (focus) add(ranked.find(item => item.word.toLowerCase() === focus));
    ranked.forEach(add); return chosen;
}

// 틀린 문제 재도전은 같은 성적 기록을 갱신하므로 이탈 기록도 이어서 센다.
function startQuizIntegrity(retry) {
    quizIntegrity = window.QuizIntegrity?.start({ subject: 'english', kind: 'translator', continueFrom: retry ? quizSessionData.integrity : null }) || null;
}
function stopQuizIntegrity() {
    if (quizIntegrity) quizSessionData.integrity = quizIntegrity.stop();
    quizIntegrity = null;
    return quizSessionData.integrity || null;
}

function updateHeader() {
    quizProgressBar.style.width = `${(quizIndex / quizWords.length) * 100}%`;
    quizQNumEl.textContent = `문제 ${quizIndex + 1} / ${quizWords.length}${quizSessionData.reviewRequired ? ' · 반복 복습' : ''}`;
    quizScoreEl.textContent = `${quizScore}점`;
}

function showQuestion() {
    try {
        if (quizIndex >= quizWords.length) { showResult(); return; }
        const cur = quizWords[quizIndex];
        quizPhase = cur.qType;
        updateHeader();
        hideAllPhases();

        // 도전 문항 배지 처리
        const challengeBadge = $('challengeBadge') || createChallengeBadge();
        challengeBadge.style.display = cur.isChallenge ? 'flex' : 'none';

        if (quizPhase === 8 && !(isVerb(cur)
            ? blankVerbSentence(cur.ex || '', cur.forms)
            : blankNonVerbSentence(cur.ex || '', cur.word))) quizPhase = 1;
        if (quizPhase === 2 && isVerb(cur) && (!cur.tenseExs || !cur.forms ||
            cur.tenseExs.length !== 3 || cur.tenseExs.some((sentence, index) => !blankVerbSentence(sentence, cur.forms, index)))) quizPhase = 1;
        if (quizPhase === 2 && !isVerb(cur) && !blankNonVerbSentence(cur.ex || '', cur.word)) quizPhase = 1;

        if (quizPhase === 1) {
            // 1. 뜻 맞추기 형태
            phaseBadgeEl.textContent = '뜻 맞추기'; phaseBadgeEl.className = 'phase-badge';
            quizQuestionLabel.textContent = '이 단어의 뜻은?';
            phase1Area.style.display = '';
            quizChoicesParent.style.display = 'grid';

            quizWordEl.textContent = cur.word;
            const dataList = vocabularyPool();
            const seenMeanings = new Set([cur.meaning]);
            const wrong = Utils.shuffle(dataList.filter(w => !interchangeable(w, cur))).filter(w => {
                if (seenMeanings.has(w.meaning)) return false;
                seenMeanings.add(w.meaning); return true;
            }).slice(0, 3);
            const choices = Utils.shuffle([cur, ...wrong]);

            questionResults[quizIndex] = {
                word: cur.word, meaning: cur.meaning, qType: 1,
                correctValue: cur.word, displayCorrect: cur.meaning
            };

            quizChoices.forEach((btn, i) => {
                btn.textContent = choices[i].meaning;
                btn.dataset.answer = choices[i].word;
                btn.className = 'choice-btn'; btn.disabled = false; btn.style.display = '';
            });
        } else if (quizPhase === 2) {
            // 2. 빈칸 맞추기 형태
            phaseBadgeEl.textContent = '빈칸 맞추기'; phaseBadgeEl.className = 'phase-badge phase2';
            phase2Area.style.display = '';
            quizChoicesParent.style.display = 'grid';

            let choices, correctAnswer;
            if (isVerb(cur)) {
                currentTenseIdx = Number.isInteger(cur._tenseIdx) ? cur._tenseIdx : Math.floor(Math.random() * 3);
                const tenseName = TENSE_NAMES[currentTenseIdx];
                tenseBadgeEl.textContent = `⏱ 시제: ${tenseName}`;
                const rawSentence = cur.tenseExs ? cur.tenseExs[currentTenseIdx] : cur.ex;

                const blankRes = blankVerbSentence(rawSentence, cur.forms, currentTenseIdx);
                const koHint = currentLevel === 'level1' ? `<div class="quiz-ko-hint">뜻: ${cur.meaning}</div>` : '';
                phase2ContextEl.innerHTML = `${koHint}${blankRes.html}`;
                correctAnswer = blankRes.matchedWord;

                quizQuestionLabel.textContent = `'${cur.word}'의 알맞은 동사 형태를 고르세요`;
                choices = getVerbChoices(cur, currentTenseIdx, correctAnswer);
            } else {
                tenseBadgeEl.textContent = '📖 영문 뜻 & 예문';
                quizQuestionLabel.textContent = '빈칸에 들어갈 알맞은 단어를 고르세요';
                const blankRes = blankNonVerbSentence(cur.ex, cur.word);
                const koHint = currentLevel === 'level1' ? `<div class="quiz-ko-hint">뜻: ${cur.meaning}</div>` : '';
                phase2ContextEl.innerHTML = `${koHint}<span class="quiz-def-hint">${cur.def}</span>${blankRes.html}`;
                const wordChoices = getWordChoices(cur);
                choices = wordChoices.map(w => w.word === cur.word ? blankRes.matchedWord : w.word);
                correctAnswer = blankRes.matchedWord;
            }

            questionResults[quizIndex] = {
                word: cur.word, meaning: cur.meaning, qType: 2,
                correctValue: correctAnswer, displayCorrect: correctAnswer
            };

            quizChoices.forEach((btn, i) => {
                btn.textContent = choices[i] || '';
                btn.dataset.answer = choices[i] || '';
                btn.className = 'choice-btn'; btn.disabled = false; btn.style.display = choices[i] ? '' : 'none';
            });
        } else if (quizPhase >= 3 && quizPhase <= 6) {
            // 구동사 퀴즈 (기존 로직 복구 및 hideAllPhases 적용)
            phase2Area.style.display = '';
            quizChoicesParent.style.display = 'grid';
            const pv = Number.isInteger(cur._phrasalIndex) ? cur.phrasalVerbs[cur._phrasalIndex] : Utils.shuffle(cur.phrasalVerbs)[0];
            const vPart = pv.phrase.split(' ')[0];
            const pPart = pv.phrase.split(' ').slice(1).join(' ');
            tenseBadgeEl.textContent = '🔥 구동사 퀴즈';

            let correctAnswer, choices, qText, contextHtml;
            const dataList = vocabularyPool();
            const others = Utils.shuffle(dataList.filter(w => w !== cur)).slice(0, 3);

            if (quizPhase === 3) {
                phaseBadgeEl.textContent = '구동사 뜻'; phaseBadgeEl.className = 'phase-badge phase3';
                qText = `구동사 '${pv.phrase}'의 뜻은?`;
                contextHtml = `<div class="phrasal-quiz-context">${pv.phrase}</div>`;
                correctAnswer = pv.meaning;
                choices = Utils.shuffle([pv.meaning, ...others.map(o => o.meaning)]);
            } else if (quizPhase === 4) {
                phaseBadgeEl.textContent = '구동사 동사 찾기'; phaseBadgeEl.className = 'phase-badge phase3';
                qText = `아래 뜻과 전치사에 어울리는 동사는?`;
                contextHtml = `<div class="phrasal-quiz-context">( ___ ) <span class="particle-highlight">${pPart}</span></div><div class="quiz-ko-hint">뜻: ${pv.meaning}</div>`;
                correctAnswer = vPart;
                choices = Utils.shuffle([vPart, ...others.map(o => o.word)]);
            } else if (quizPhase === 5) {
                phaseBadgeEl.textContent = '구동사 전치사 찾기'; phaseBadgeEl.className = 'phase-badge phase3';
                qText = `아래 뜻과 동사에 어울리는 전치사는?`;
                contextHtml = `<div class="phrasal-quiz-context">${vPart} ( ___ )</div><div class="quiz-ko-hint">뜻: ${pv.meaning}</div>`;
                correctAnswer = pPart;
                const pPool = Utils.shuffle(['up', 'down', 'in', 'out', 'off', 'on', 'away', 'back', 'along']).filter(p => p !== pPart).slice(0, 3);
                choices = Utils.shuffle([pPart, ...pPool]);
            } else {
                phaseBadgeEl.textContent = '구동사 완성'; phaseBadgeEl.className = 'phase-badge phase3';
                qText = `뜻 '${pv.meaning}'에 알맞은 구동사는?`;
                contextHtml = `<div class="quiz-ko-hint" style="font-size:1.5rem">뜻: ${pv.meaning}</div>`;
                correctAnswer = pv.phrase;
                const pvPool = Utils.shuffle(dataList.filter(w => w.phrasalVerbs && w !== cur).map(w => w.phrasalVerbs[0].phrase)).slice(0, 3);
                choices = Utils.shuffle([pv.phrase, ...pvPool]);
            }

            quizQuestionLabel.textContent = qText;
            phase2ContextEl.innerHTML = contextHtml;
            questionResults[quizIndex] = { word: cur.word, meaning: cur.meaning, qType: quizPhase, correctValue: correctAnswer, displayCorrect: correctAnswer };
            quizChoices.forEach((btn, i) => {
                btn.textContent = choices[i] || '';
                btn.dataset.answer = choices[i] || '';
                btn.className = 'choice-btn'; btn.disabled = false; btn.style.display = choices[i] ? '' : 'none';
            });
        } else if (quizPhase === 7) {
            // 7. 동사 3단 변화
            phaseBadgeEl.textContent = '3단 변화'; phaseBadgeEl.className = 'phase-badge phase2';
            phaseVerbFormsArea.style.display = 'block';
            quizChoicesParent.style.display = 'none';
            quizSubmitArea.style.display = 'block';

            vQuizBaseEl.textContent = cur.forms[0];
            vQuizPastEl.value = ''; vQuizPPEl.value = '';
            vQuizPastEl.focus();

            quizQuestionLabel.textContent = '동사의 과거형과 과거분사형을 입력하세요';
            questionResults[quizIndex] = {
                word: cur.word, meaning: cur.meaning, qType: 7,
                correctValue: cur.forms.slice(1).join('|'),
                displayCorrect: `${cur.forms[1]} - ${cur.forms[2]}`
            };
        } else if (quizPhase === 8) {
            // 8. 주관식 빈칸
            phaseBadgeEl.textContent = '주관식 빈칸'; phaseBadgeEl.className = 'phase-badge phase3';
            phaseSubjectiveArea.style.display = 'block';
            quizChoicesParent.style.display = 'none';
            quizSubmitArea.style.display = 'block';

            const blankRes = isVerb(cur)
                ? blankVerbSentence(cur.ex || '', cur.forms)
                : blankNonVerbSentence(cur.ex || '', cur.word);

            subjectiveContextEl.innerHTML = blankRes.html;
            subjectiveInputEl.value = '';
            subjectiveInputEl.focus();

            quizQuestionLabel.textContent = `‘${cur.word}’의 알맞은 형태를 쓰세요. 뜻: ${cur.meaning}`;
            questionResults[quizIndex] = {
                word: cur.word, meaning: cur.meaning, qType: 8,
                correctValue: blankRes.matchedWord,
                displayCorrect: blankRes.matchedWord
            };
        } else if (quizPhase === 9) {
            // 9. 문장 배열
            phaseBadgeEl.textContent = '문장 완성'; phaseBadgeEl.className = 'phase-badge';
            phaseUnscrambleArea.style.display = 'block';
            quizChoicesParent.style.display = 'none';

            const sentence = cur.ex;
            const words = sentence.replace(/[.?!,]/g, '').split(/\s+/);
            const shuffled = Utils.shuffle([...words]);

            unscrambleTargetEl.innerHTML = '';
            unscrambleChipsEl.innerHTML = shuffled.map(w => `<span class="unscramble-word" onclick="handleUnscrambleClick(this)">${w}</span>`).join('');

            quizQuestionLabel.textContent = `뜻: ${cur.exKo}`;
            questionResults[quizIndex] = {
                word: cur.word, meaning: cur.meaning, qType: 9,
                correctValue: words.join(' '),
                displayCorrect: sentence
            };
        } else if (quizPhase === 10) {
            // 10. 품사 맞히기
            phaseBadgeEl.textContent = '품사 맞히기'; phaseBadgeEl.className = 'phase-badge phase2';
            phase1Area.style.display = '';
            quizChoicesParent.style.display = 'grid';
            quizWordEl.textContent = cur.word;
            quizQuestionLabel.textContent = `다음 예문에서 ‘${cur.word}’의 품사는 무엇인가요? ${cur.ex}`;

            const posOptions = [
                { id: 'n.', label: '명사' },
                { id: 'v.t.', label: '타동사' },
                { id: 'v.i.', label: '자동사' },
                { id: 'adj.', label: '형용사' },
                { id: 'adv.', label: '부사' },
                { id: 'prep.', label: '전치사' },
                { id: 'conj.', label: '접속사' }
            ];

            const correctPos = posOptions.find(p => p.id === cur.pos) || { id: cur.pos, label: cur.pos };
            const otherPos = posOptions.filter(p => p.id !== cur.pos);
            const choices = Utils.shuffle([correctPos, ...Utils.shuffle(otherPos).slice(0, 3)]);

            questionResults[quizIndex] = {
                word: cur.word, meaning: cur.meaning, qType: 10,
                correctValue: cur.pos,
                displayCorrect: correctPos.label
            };

            quizChoices.forEach((btn, i) => {
                btn.textContent = choices[i].label;
                btn.dataset.answer = choices[i].id;
                btn.className = 'choice-btn'; btn.disabled = false; btn.style.display = '';
            });
        } else if (quizPhase === 11) {
            // 11. 비교급/최상급
            phaseBadgeEl.textContent = '비교급/최상급'; phaseBadgeEl.className = 'phase-badge phase2';
            phaseVerbFormsArea.style.display = 'block';
            quizChoicesParent.style.display = 'none';
            quizSubmitArea.style.display = 'block';

            // 라벨을 비교급/최상급용으로 변경
            const lBase = document.getElementById('vLabelBase');
            const l1 = document.getElementById('vLabel1');
            const l2 = document.getElementById('vLabel2');
            if (lBase) lBase.textContent = '원급';
            if (l1) l1.textContent = '비교급';
            if (l2) l2.textContent = '최상급';

            vQuizBaseEl.textContent = cur.word;
            vQuizPastEl.value = ''; vQuizPastEl.placeholder = '비교급 (예: harder)';
            vQuizPPEl.value = '';   vQuizPPEl.placeholder = '최상급 (예: hardest)';
            vQuizPastEl.focus();

            quizQuestionLabel.textContent = `"${cur.word}"의 비교급과 최상급을 입력하세요`;
            questionResults[quizIndex] = {
                word: cur.word, meaning: cur.meaning, qType: 11,
                correctValue: `${cur.comp}|${cur.sup}`,
                displayCorrect: `${cur.comp} / ${cur.sup}`
            };
        }

        if (questionResults[quizIndex]) {
            questionResults[quizIndex].question = cur.question || `${quizQuestionLabel.textContent} ${cur.word}`;
            questionResults[quizIndex].exposure = cur.exposure || null;
        }

        // 동사 3단 변화 이후 라벨 원상복구 (qType 7에서 변경됐을 수 있으므로)
        if (quizPhase === 7) {
            const lBase = document.getElementById('vLabelBase');
            const l1 = document.getElementById('vLabel1');
            const l2 = document.getElementById('vLabel2');
            if (lBase) lBase.textContent = 'Base';
            if (l1) l1.textContent = 'Past';
            if (l2) l2.textContent = 'PP';
            vQuizPastEl.placeholder = '과거형';
            vQuizPPEl.placeholder = '과거분사';
        }

        // 💡 3회 이상 오답 시 힌트 추가
        const oldHint = document.getElementById('engHintWrap');
        if (oldHint) oldHint.remove();

        if (quizWrongWordCounts[cur.word] >= 3) {
            const wrap = document.createElement('div');
            wrap.id = 'engHintWrap';
            wrap.style.marginTop = '16px';
            wrap.innerHTML = `<button class="hint-btn">💡 너무 어렵나요? 힌트 (뜻/예문) 보기</button>`;
            const popup = document.createElement('div');
            popup.className = 'result-explanation-box';
            let pTxt = `뜻: ${cur.meaning}`;
            if (cur.ex) pTxt += `<br>예문: ${cur.ex}<br>(${cur.exKo || ''})`;
            if (cur.phrasalVerbs) {
                cur.phrasalVerbs.forEach(pv => pTxt += `<br>🔥 ${pv.phrase}: ${pv.meaning}`);
            }
            popup.innerHTML = pTxt;
            wrap.querySelector('.hint-btn').onclick = () => { questionResults[quizIndex].hintUsed = true; popup.classList.toggle('show'); };
            wrap.appendChild(popup);

            // 주관식/배열 퀴즈에서는 quizSubmitArea 뒤에, 아니면 quizChoices 뒤에 삽입
            const hintAnchor = (quizSubmitArea && quizSubmitArea.style.display !== 'none')
                ? quizSubmitArea
                : document.getElementById('quizChoices');
            hintAnchor.after(wrap);
        }
    } catch (e) {
        console.error('[showQuestion Error]', e);
        reportCriticalError('문제 렌더링 중 오류가 발생했습니다: ' + e.message);
    }
}

function handleAnswer(btn) {
    const res = questionResults[quizIndex];
    const normalizeAnswer = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    const ok = normalizeAnswer(btn.dataset.answer) === normalizeAnswer(res.correctValue);

    // 비주얼 피드백 (선택한 버튼 표시)
    quizChoices.forEach(b => { b.disabled = true; });
    btn.classList.add(ok ? 'correct' : 'wrong');

    finishQuestion(ok, btn.textContent);
}

// ============================================================
// NEW QUIZ HANDLERS
// ============================================================
function handleUnscrambleClick(chip) {
    if (chip.classList.contains('used')) return;

    // 타겟 영역으로 이동
    const clone = chip.cloneNode(true);
    clone.onclick = () => {
        chip.classList.remove('used');
        clone.remove();
    };
    unscrambleTargetEl.appendChild(clone);
    chip.classList.add('used');

    // 모든 단어가 배치되었는지 확인
    const allChips = unscrambleChipsEl.querySelectorAll('.unscramble-word');
    const usedChips = Array.from(allChips).filter(c => c.classList.contains('used'));

    if (allChips.length > 0 && usedChips.length === allChips.length) {
        const userSentence = Array.from(unscrambleTargetEl.querySelectorAll('.unscramble-word'))
            .map(c => c.textContent).join(' ');
        const res = questionResults[quizIndex];
        const ok = userSentence === res.correctValue;

        finishQuestion(ok, userSentence);
    }
}

function matchesVerbForm(input, expected, word, formIndex) {
    const alternatives = {
        learned: ['learnt'], burned: ['burnt'], canceled: ['cancelled'],
        traveled: ['travelled'], practiced: ['practised'], analyzed: ['analysed'],
        realized: ['realised'], recognized: ['recognised']
    };
    const accepted = [expected.toLowerCase(), ...(alternatives[expected.toLowerCase()] || [])];
    if (word === 'get' && formIndex === 2) accepted.push('got');
    if (word === 'show' && formIndex === 2) accepted.push('showed');
    if (word === 'shine' && expected === 'shone') accepted.push('shined');
    return accepted.includes(input.trim().toLowerCase());
}

function handleQuizSubmit() {
    const res = questionResults[quizIndex];
    let ok = false;
    let userVal = '';

    if (res.qType === 11) {
        // 비교급/최상급 체크
        const compVal = vQuizPastEl.value.trim().toLowerCase();
        const supVal  = vQuizPPEl.value.trim().toLowerCase();
        const [correctComp, correctSup] = res.correctValue.split('|');
        ok = (compVal === correctComp.toLowerCase() && supVal === correctSup.toLowerCase());
        userVal = `${compVal} / ${supVal}`;
    } else if (res.qType === 7) {
        // 동사 3단 변화 체크
        const pVal = vQuizPastEl.value.trim().toLowerCase();
        const ppVal = vQuizPPEl.value.trim().toLowerCase();
        const [correctP, correctPP] = res.correctValue.split('|');
        ok = matchesVerbForm(pVal, correctP, res.word, 1) && matchesVerbForm(ppVal, correctPP, res.word, 2);
        userVal = `${pVal} - ${ppVal}`;
    } else if (res.qType === 8) {
        // 주관식 빈칸 체크
        userVal = subjectiveInputEl.value.trim().toLowerCase();
        const correct = res.correctValue.toLowerCase();
        ok = matchesVerbForm(userVal, correct, res.word, null);
    }

    finishQuestion(ok, userVal);
}

function finishQuestion(ok, userVal) {
    const res = questionResults[quizIndex];
    if (res.answered) return;
    res.answered = true;
    res.isOk = ok;
    res.selectedAnswer = userVal;
    res.correctAnswer = res.displayCorrect || res.correctValue || '';

    const status = ok ? 'correct' : 'wrong';
    const wData = Object.values(vocabData).flat().find(w => w.word === res.word);

    if (ok) {
        quizScore++;
        phaseFeedback.textContent = '정답입니다! ✨';
        phaseFeedback.className = 'phase-feedback correct-fb';
    } else {
        quizWrongWordCounts[res.word] = (quizWrongWordCounts[res.word] || 0) + 1;
        phaseFeedback.textContent = `오답입니다. 정답: ${res.displayCorrect}`;
        phaseFeedback.className = 'phase-feedback wrong-fb';

        // 주관식일 때 흔들기 효과
        if (res.qType === 7 || res.qType === 8) {
            const area = res.qType === 7 ? phaseVerbFormsArea : phaseSubjectiveArea;
            area.classList.add('shake');
            setTimeout(() => area.classList.remove('shake'), 500);
        }
    }

    phaseFeedback.style.display = 'block';

    if (wData) {
        const explanation = `뜻: ${wData.meaning}<br>예문: ${wData.ex || ''}<br>해석: ${wData.exKo || ''}`;
        WrongNote.save('english', { 
            selectedAnswer: res.selectedAnswer,
            correctAnswer: res.correctAnswer,
            hintUsed: res.hintUsed,
            word: wData.word, 
            meaning: wData.meaning, 
            level: Object.keys(vocabData).find(key => vocabData[key].some(w => w.word === res.word)) || currentLevel,
            question: document.getElementById('quizWord')?.textContent || phase2ContextEl?.textContent || res.correctValue,
            explanation: explanation
        }, status, quizSessionData.id, quizSessionData.roundCount);
    }

    setTimeout(() => {
        quizIndex++;
        showQuestion();
    }, ok ? 800 : 1800); // 오답일 때는 정답을 볼 수 있게 더 오래 대기
}

// ============================================================
// HELPERS
// ============================================================
function hideAllPhases() {
    [phase1Area, phase2Area, phaseVerbFormsArea, phaseSubjectiveArea, phaseUnscrambleArea, quizChoicesParent, quizSubmitArea, phaseFeedback].forEach(el => {
        if (el) el.style.display = 'none';
    });
}

// ============================================================
// RESULT
// ============================================================
function showResult() {
    // 1. 점수 누적 처리 (백분율 계산 전 수행)
    if (quizSessionData.initialScore === null) {
        quizSessionData.initialScore = quizScore;
        quizSessionData.currentScore = quizScore;
    } else {
        quizSessionData.currentScore = Math.min(quizSessionData.total, quizSessionData.currentScore + quizScore);
    }

    const total = quizSessionData.total;
    const pct = Math.round((quizSessionData.currentScore / total) * 100);
    quizProgressBar.style.width = '100%';

    const isPerfect = pct === 100;
    const emoji    = isPerfect ? '🏆' : pct >= 80 ? '🎉' : pct >= 60 ? '👍' : '📚';
    const title    = isPerfect ? '완벽 완료!' : '성적표';
    const msg      = isPerfect
        ? '모든 문제를 맞혔습니다! 대단해요! 🎊'
        : `틀린 문제를 다시 풀어서 100점을 완성해보세요!`;

    resultEmoji.textContent = emoji;
    resultTitle.textContent = title;
    resultScore.textContent = `${quizSessionData.currentScore} / ${total}문제 정답 (${pct}%)`;
    resultMessage.textContent = msg + (quizSessionData.reviewRequired ? ' 최근 7일에 두 번 푼 문항은 복습으로 기록했어요.' : '');

    scoreCard.innerHTML = '';
    retryWrongList = [];
    questionResults.forEach((r, i) => {
        const ok = r.isOk;
        const row = document.createElement('div');
        row.className = `sc-row ${ok ? 'sc-all-correct' : 'sc-all-wrong'}`;
        const types = ['뜻 맞추기', '빈칸 맞추기', '구동사 뜻', '동사 찾기', '전치사 찾기', '구동사 완성', '3단 변화', '주관식 빈칸', '문장 완성', '품사 맞히기'];
        const badgeType = types[r.qType - 1] || '퀴즈';
        const badge = `<span class="sc-badge ${ok ? 'ok' : 'ng'}">${ok ? '✓' : '✗'} ${badgeType}</span>`;

        const wData = vocabData[currentLevel].find(w => w.word === r.word);

        let expHtml = '';
        let expBoxHtml = '';
        if (ok && wData) {
            expHtml = `<button class="explanation-btn" onclick="document.getElementById('exp_${i}').classList.toggle('show');">💡 해설 보기</button>`;
            let exText = wData.ex ? `<br>예문: ${wData.ex}` : '';
            if (wData.exKo) exText += `<br>(${wData.exKo})`;
            if (wData.phrasalVerbs) wData.phrasalVerbs.forEach(pv => exText += `<br>🔥 ${pv.phrase}: ${pv.meaning}`);
            expBoxHtml = `<div id="exp_${i}" class="result-explanation-box" style="margin-top:10px;">뜻: ${wData.meaning}${exText}</div>`;
        } else {
            expHtml = !ok ? `<span style="font-size:0.8rem; color:#eb0000; margin-left:auto;">다시 풀기</span>` : '';
        }

        row.innerHTML = `
            <div style="display:flex; flex-direction:column; width:100%;">
                <div class="sc-top" style="display:flex; align-items:center; flex-wrap:wrap; width:100%; gap:10px;">
                    <span class="sc-num">Q${i+1}</span>
                    <span class="sc-word">${r.word}</span>
                    <span class="sc-meaning">${r.meaning}</span>
                    ${expHtml}
                </div>
                <div class="sc-badges" style="margin-top:8px;">${badge}</div>
                ${expBoxHtml}
            </div>
        `;
        scoreCard.appendChild(row);
        if (!ok) retryWrongList.push({ word: r.word, qType: r.qType }); // qType 보존
    });

    const isCompleted = (retryWrongList.length === 0);
    const timeSpent = quizActiveTimer?.getSeconds() || 0;
    const integrity = stopQuizIntegrity();

    if (typeof saveQuizResult === 'function') {
        const lvName = document.querySelector('.level-btn.active').textContent;
        saveQuizResult(quizSessionData.id, 'english', lvName, quizSessionData.total, quizSessionData.currentScore, quizSessionData.initialScore, timeSpent, isCompleted, {
            category: 'english',
            review: isReviewMode || quizSessionData.reviewRequired,
            familiarAttempt: Boolean(quizSessionData.reviewRequired),
            exposurePolicy: window.QuizExposure?.policyVersion || null,
            unitId: currentLevel,
            unitTitle: lvName,
            adaptiveBandSnapshot: currentQuizBand.name,
            ...(integrity ? { integrity } : {}),
            attempts: questionResults.map(r => ({
                question: r.question || r.word,
                exposure: r.exposure || null,
                word: r.word,
                conceptId: `word:${r.word}`,
                learningTarget: { kind: 'word', conceptId: `word:${r.word}`, word: r.word, context: { unitId: currentLevel } },
                hintUsed: Boolean(r.hintUsed),
                questionType: r.qType,
                selectedAnswer: r.selectedAnswer,
                correctAnswer: r.correctAnswer,
                correct: !!r.isOk,
                explanation: r.meaning || ''
            }))
        });
        if (!isReviewMode && !quizSessionData.reviewRequired && typeof StudyTimer !== 'undefined' && quizSessionData.initialScore !== null) {
            StudyTimer.recordResult('english', currentLevel, quizSessionData.initialScore, quizSessionData.total, quizSessionData.id);
            if (_studyTimerCtrl) _studyTimerCtrl.refresh();
        }

        // [New] 경험치 지급 및 레벨업 확인
        const result = UserSession.addEXP(quizScore);
        if (result && result.levelUp) {
            if (window.SmartStudyCelebrate) SmartStudyCelebrate(`레벨 ${result.user.level} 달성!`, '꾸준히 쌓은 경험치로 한 단계 올라갔어요.', `Lv.${result.user.level}`); else alert(`🎊 축하합니다! 레벨 ${(result.user.level)}로 레벨업하셨습니다!`);
        }
    }

    // 틀린 문제가 있으면 재도전 버튼만 표시 (완료 불가)
    if (retryWrongList.length > 0) {
        retryWrongBtn.style.display = '';
        retryWrongBtn.textContent = `🔄 틀린 ${retryWrongList.length}문제 다시 풀기`;
        retryBtn.style.display = 'none'; // 전체 다시풀기 숨김
    } else {
        retryWrongBtn.style.display = 'none';
        retryBtn.style.display = '';
    }

    // 카카오톡 보고 버튼 노출 (항상 노출하도록 설정)
    if (kakaoReportBtn) kakaoReportBtn.style.display = 'block';

    resultModal.classList.remove('hidden');
}

// ============================================================
// MODE
// ============================================================
let _studyTimerCtrl = null;

function setMode(mode) {
    try {
        if (mode === 'study') {
            studyModeBtn.classList.add('active');
            quizModeBtn.classList.remove('active');
            studyView.classList.add('view-active');
            studyControls.classList.add('view-active');
            quizView.classList.remove('view-active');
            currentMode = 'study';
            stopQuizIntegrity();
            updateCard();
            if (_studyTimerCtrl) _studyTimerCtrl.startTimer();
        } else {
            if (!isReviewMode && quizModeBtn.classList.contains('stb-locked')) return;
            quizModeBtn.classList.add('active');
            studyModeBtn.classList.remove('active');
            studyView.classList.remove('view-active');
            studyControls.classList.remove('view-active');
            quizView.classList.add('view-active');
            currentMode = 'quiz';
            if (_studyTimerCtrl) _studyTimerCtrl.stopTimer();
            startQuiz();
        }
    } catch (e) {
        console.error('[setMode Error]', e);
        reportCriticalError('모드 전환 실패: ' + e.message);
    }
}

// [Diagnostic] 내부 에러를 화면에 직접 출력하는 유틸
function reportCriticalError(msg) {
    console.error('[CRITICAL]', msg);
    const target = (currentMode === 'study') ? englishWordEl : quizWordEl;
    if (target && typeof target.innerHTML !== 'undefined') {
        target.innerHTML = `<div style="color:#eb0000; font-size:1.0rem; background:rgba(255,61,61,0.1); padding:10px; border-radius:8px; border:1px solid rgba(255,61,61,0.39); line-height:1.4;">⚠️ ${msg}</div>`;
    } else {
        // UI가 로드되지 않은 상태면 alert 시도
        setTimeout(() => alert('English App Error: ' + msg), 100);
    }
}

// ============================================================
// EVENTS
// ============================================================
function getCurrentStudyWord() {
    const realIdx = shuffledStudyIndices[currentIndex];
    return (window.vocabData || {})[currentLevel][realIdx];
}

// ============================================================
// APP ENTRY POINT (EXPLICIT INIT)
// ============================================================
window.AppEngine = {
    initDOM: function() {
        wordIndexEl = $('wordIndex'); englishWordEl = $('englishWord'); pronunciationEl = $('wordPronunciation');
        posBadgeEl = $('posBadge'); koreanMeaningEl = $('koreanMeaning');
        verbFormsSec = $('verbFormsSection'); vPresentEl = $('vPresent'); vPastEl = $('vPast'); vPPEl = $('vPP');
        englishDefEl = $('englishDef'); defKoEl = $('englishDefKorean'); toggleDefKoBtn = $('toggleDefKoBtn'); exSentEl = $('exampleSentence'); exKoEl = $('exampleKorean');
        toggleKoBtn = $('toggleKoBtn');
        phrasalSec = $('phrasalVerbsSection'); phrasalList = $('phrasalList'); togglePhrasalBtn = $('togglePhrasalBtn');
        speakWordBtn = $('speakWordBtn'); speakWordUkBtn = $('speakWordUkBtn'); speakDefBtn = $('speakDefBtn'); speakDefUkBtn = $('speakDefUkBtn'); speakExBtn = $('speakExBtn'); speakExUkBtn = $('speakExUkBtn');
        prevBtn = $('prevBtn'); nextBtn = $('nextBtn');
        levelBtns = document.querySelectorAll('.level-btn');
        const requestedLevel = new URLSearchParams(window.location.search).get('level');
        if (requestedLevel && window.vocabData?.[requestedLevel]) {
            currentLevel = requestedLevel;
            levelBtns.forEach(button => button.classList.toggle('active', button.dataset.level === currentLevel));
        }
        studyModeBtn = $('studyModeBtn'); quizModeBtn = $('quizModeBtn');
        studyView = $('studyView'); studyControls = $('studyControls'); quizView = $('quizView');
        quizQNumEl = $('quizQNum'); phaseBadgeEl = $('phaseBadge'); quizScoreEl = $('quizScoreEl');
        quizProgressBar = $('quizProgressBar'); quizQuestionLabel = $('quizQuestionLabel');
        phase1Area = $('phase1Area'); phase2Area = $('phase2Area');
        quizWordEl = $('quizWord'); quizSpeakBtn = $('quizSpeakBtn'); quizSpeakUkBtn = $('quizSpeakUkBtn');
        tenseBadgeEl = $('tenseBadge'); phase2ContextEl = $('phase2Context');
        phaseFeedback = $('phaseFeedback');
        quizChoices = document.querySelectorAll('.choice-btn');
        resultModal = $('resultModal'); resultEmoji = $('resultEmoji');
        resultTitle = $('resultTitle'); resultScore = $('resultScore'); resultMessage = $('resultMessage');
        scoreCard = $('scoreCard');
        retryWrongBtn = $('retryWrongBtn'); retryBtn = $('retryBtn'); studyAgainBtn = $('studyAgainBtn');
        kakaoReportBtn = $('kakaoReportBtn');

        phaseVerbFormsArea = $('phaseVerbFormsArea');
        vQuizBaseEl = $('vQuizBase'); vQuizPastEl = $('vQuizPast'); vQuizPPEl = $('vQuizPP'); // HTML id는 'vQuizPP'
        phaseSubjectiveArea = $('phaseSubjectiveArea');
        subjectiveContextEl = $('subjectiveContext'); subjectiveInputEl = $('subjectiveInput');
        phaseUnscrambleArea = $('phaseUnscrambleArea');
        unscrambleTargetEl = $('unscrambleTarget'); unscrambleChipsEl = $('unscrambleChips');
        resetUnscrambleBtn = $('resetUnscrambleBtn');
        quizSubmitArea = $('quizSubmitArea'); quizSubmitBtn = $('quizSubmitBtn');
        quizChoicesParent = $('quizChoices'); // 기존 quizChoices는 NodeList이므로 부모 div 참조용
    },

    init: function(retryCount = 0) {
        console.log(`[AppEngine] Initializing... (Attempt ${retryCount + 1}/5)`);

        // 1. 데이터 로드 대기 확인 (최대 5회 재시도)
        if (!window.vocabData || Object.keys(window.vocabData).length === 0) {
            if (retryCount < 5) {
                console.warn('[AppEngine] Data not ready, retrying in 200ms...');
                setTimeout(() => this.init(retryCount + 1), 200);
                return;
            }
            const errorMsg = 'VocabEng.js 데이터 로딩 실패! (파일이 없거나 대기 시간이 초과되었습니다.)';
            console.error('[Critical Error]', errorMsg);
            if (window.onerror) window.onerror(errorMsg, 'main.js', 0, 0, new Error(errorMsg));
            return false;
        }

        // 2. DOM 초기화 (이제 안전함)
        try {
            this.initDOM();
            this.setupListeners();
        } catch (e) {
            console.error('[DOM Init Error]', e);
            if (window.onerror) window.onerror('화면 요소 초기화 실패: ' + e.message, 'main.js', 0, 0, e);
            return false;
        }

        // 학습 타이머 초기화
        if (typeof StudyTimer !== 'undefined') {
            _studyTimerCtrl = StudyTimer.initBar('english', quizModeBtn, {
                getContext: () => currentLevel,
                getAliases: () => [currentLevel.replace('level', '레벨 '), document.querySelector('.level-btn.active')?.textContent],
                getLabel: () => document.querySelector('.level-btn.active')?.textContent || currentLevel,
                isLearningActive: () => currentMode === 'study',
                isLockBypassed: () => isReviewMode
            });
        }

        const mode = isReviewMode ? 'quiz' : 'study';
        const requestedWord = new URLSearchParams(window.location.search).get('word')?.trim().toLowerCase();
        if (requestedWord && !isReviewMode) {
            const match = Object.entries(window.vocabData).map(([level, words]) => ({ level, index: words.findIndex(entry => entry.word.toLowerCase() === requestedWord) })).find(entry => entry.index >= 0);
            if (match) {
                currentLevel = match.level;
                levelBtns.forEach(button => button.classList.toggle('active', button.dataset.level === currentLevel));
                refreshStudyOrder();
                shuffledStudyIndices = [match.index, ...shuffledStudyIndices.filter(index => index !== match.index)];
                currentIndex = 0;
            }
        }

        console.log(`[AppEngine] Starting in ${mode} mode`);
        setMode(mode);
        return true;
    },

    setupListeners: function() {
        console.log('[AppEngine] Setting up listeners...');

        const showMeaningBtn = $('showMeaningBtn');
        const metaContent = $('metaContent');
        if (showMeaningBtn && metaContent) {
            showMeaningBtn.addEventListener('click', () => {
                showMeaningBtn.style.display = 'none';
                metaContent.style.display = 'flex';
            });
        }

        if (prevBtn) prevBtn.addEventListener('click', handlePrev);
        if (nextBtn) nextBtn.addEventListener('click', handleNext);
        if (togglePhrasalBtn) togglePhrasalBtn.addEventListener('click', () => {
            phrasalList.classList.toggle('phrasal-collapsed');
            togglePhrasalBtn.textContent = phrasalList.classList.contains('phrasal-collapsed') ? '➕ 펼치기' : '➖ 접기';
        });
        if (speakWordBtn) speakWordBtn.addEventListener('click', () => {
            const dataList = (window.vocabData || {})[currentLevel];
            if (dataList) speak(dataList[shuffledStudyIndices[currentIndex]].word, 'us');
        });
        if (speakWordUkBtn) speakWordUkBtn.addEventListener('click', () => {
            const dataList = (window.vocabData || {})[currentLevel];
            if (dataList) speak(dataList[shuffledStudyIndices[currentIndex]].word, 'uk');
        });
        if (speakDefBtn) speakDefBtn.addEventListener('click', () => {
            const dataList = (window.vocabData || {})[currentLevel];
            if (dataList) speak(dataList[shuffledStudyIndices[currentIndex]].def, 'us');
        });
        if (speakDefUkBtn) speakDefUkBtn.addEventListener('click', () => {
            const dataList = (window.vocabData || {})[currentLevel];
            if (dataList) speak(dataList[shuffledStudyIndices[currentIndex]].def, 'uk');
        });
        if (speakExBtn) speakExBtn.addEventListener('click', () => {
            const dataList = (window.vocabData || {})[currentLevel];
            if (dataList) speak(dataList[shuffledStudyIndices[currentIndex]].ex, 'us');
        });
        if (speakExUkBtn) speakExUkBtn.addEventListener('click', () => {
            const dataList = (window.vocabData || {})[currentLevel];
            if (dataList) speak(dataList[shuffledStudyIndices[currentIndex]].ex, 'uk');
        });
        if (quizSpeakBtn) quizSpeakBtn.addEventListener('click', () => {
            if (quizWords[quizIndex]) speak(quizWords[quizIndex].word, 'us');
        });
        if (quizSpeakUkBtn) quizSpeakUkBtn.addEventListener('click', () => {
            if (quizWords[quizIndex]) speak(quizWords[quizIndex].word, 'uk');
        });
        if (levelBtns) levelBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                levelBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentLevel = btn.dataset.level;
                currentIndex = 0;
                if (_studyTimerCtrl) _studyTimerCtrl.refresh();

                if (currentMode === 'study') {
                    refreshStudyOrder();
                    updateCard();
                } else {
                    startQuiz();
                }
            });
        });

        if (studyModeBtn) studyModeBtn.addEventListener('click', () => setMode('study'));
        if (quizModeBtn) quizModeBtn.addEventListener('click', () => setMode('quiz'));

        if (toggleDefKoBtn) toggleDefKoBtn.addEventListener('click', () => { showKoDef = !showKoDef; applyDefKo(); });

        if (toggleKoBtn) toggleKoBtn.addEventListener('click', () => {
            showKoEx = !showKoEx;
            if (showKoEx) {
                exKoEl.classList.remove('hidden-text');
                toggleKoBtn.textContent = '👁️ 한글 숨기기';
            } else {
                exKoEl.classList.add('hidden-text');
                toggleKoBtn.textContent = '🙈 한글 보기';
            }
        });

        if (quizChoices) quizChoices.forEach(btn => btn.addEventListener('click', () => handleAnswer(btn)));

        if (retryBtn) retryBtn.addEventListener('click', () => { resultModal.classList.add('hidden'); startQuiz(); });
        if (retryWrongBtn) retryWrongBtn.addEventListener('click', () => {
            resultModal.classList.add('hidden');
            const wrongEntries = retryWrongList; 
            const wrongWords = quizWords.filter(w => wrongEntries.some(e => e.word === w.word));
            wrongWords.forEach(w => {
                const entry = wrongEntries.find(e => e.word === w.word);
                if (entry) { w.qType = entry.qType; w._keepQType = true; }
            });
            startQuiz(wrongWords.length > 0 ? wrongWords : undefined);
        });
        if (studyAgainBtn) studyAgainBtn.addEventListener('click', () => { resultModal.classList.add('hidden'); setMode('study'); });
        if (kakaoReportBtn) kakaoReportBtn.addEventListener('click', () => {
            const pct = Math.round((quizSessionData.currentScore / quizSessionData.total) * 100);
            const levelInfo = currentLevel.replace('level', '레벨 ');
            KakaoShare.sendReport('english', quizSessionData.currentScore, quizSessionData.total, pct, quizSessionData.initialScore, quizSessionData.roundCount, {
                sessionId: quizSessionData.id,
                levelInfo: levelInfo,
                startTime: quizSessionData.startTime,
                endTime: Date.now(),
                timeSpentSeconds: quizActiveTimer?.getSeconds() || 0
            });
        });

        if (quizSubmitBtn) quizSubmitBtn.addEventListener('click', handleQuizSubmit);
        if (resetUnscrambleBtn) resetUnscrambleBtn.addEventListener('click', () => {
            const chips = unscrambleChipsEl.querySelectorAll('.unscramble-word');
            chips.forEach(c => c.classList.remove('used'));
            unscrambleTargetEl.innerHTML = '';
        });

        // 엔터키 지원 (주관식)
        [vQuizPastEl, vQuizPPEl, subjectiveInputEl].forEach(el => {
            if (el) el.addEventListener('keypress', e => {
                if (e.key === 'Enter') handleQuizSubmit();
            });
        });

        document.addEventListener('keydown', e => {
            if (currentMode === 'study') {
                if (e.key === 'ArrowRight') handleNext();
                if (e.key === 'ArrowLeft') handlePrev();
                if (e.key === 'p' || e.key === 'P') {
                    const dataList = (window.vocabData || {})[currentLevel];
                    const word = dataList ? dataList[shuffledStudyIndices[currentIndex]].word : null;
                    if (word) speak(word);
                }
            }
        });
    }
};
