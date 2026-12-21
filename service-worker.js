/**
 * Service Worker - 스마트 학습 앱 오프라인 캐시
 * ============================================================
 */

const CACHE_NAME = 'smart-study-20261221-high1';

try {
    importScripts('./firebase-config.js');
    importScripts(self.SmartStudy.FirebaseConfig.sdk.app);
    importScripts(self.SmartStudy.FirebaseConfig.sdk.messaging);
    firebase.initializeApp(self.SmartStudy.FirebaseConfig.app);
    firebase.messaging().onBackgroundMessage(payload => {
        const data = payload.data || {};
        self.registration.showNotification(data.title || 'Smart Study', {
            body: data.body || '',
            icon: './icons/icon-192.png',
            badge: './icons/icon-96.png',
            tag: payload.data?.eventId || undefined,
            data: { url: payload.data?.url || './index.html' }
        });
    });
} catch (error) {
    console.warn('[SW] Firebase Messaging unavailable:', error.message);
}

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const target = new URL(event.notification.data?.url || './index.html', self.location.href).href;
    event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
        const existing = windows.find(client => client.url === target);
        return existing ? existing.focus() : clients.openWindow(target);
    }));
});

self.addEventListener('activate', event => {
    event.waitUntil(clients.claim());
    // 구버전 캐시 삭제
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        console.log('[SW] Deleting old cache:', cacheName);
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
});

// 캐시할 파일 목록 (앱 핵심 파일)
const STATIC_ASSETS = [
    './mock-exam-bank.js?v=20261116-mock25', './mock-exam.js?v=20261116-mock25', './mock-exam-ui.js?v=20261116-mock25', './mock-paper.js?v=20261116-mock25', './mock-paper-admin.js?v=20261116-mock25', './mock-paper-omr.js?v=20261116-mock25', './mock-admin.js?v=20261211-weekly-lowest', './firestore-repository.js?v=20261116-mock25',
    './science-extension-models.js?v=20261217-middle2', './science-cosmos-model.js?v=20261114-science-level1-complete', './ScienceLifeEarthExpansion.js?v=20261114-science-level1-complete', './SciencePhysicalExpansion.js?v=20261114-science-level1-complete', './ScienceMockLifeEarthExpansion.js?v=20261114-science-level1-complete', './ScienceMockPhysicalExpansion.js?v=20261114-science-level1-complete', './ScienceMock25Expansion.js?v=20261116-mock25',
    './MathDataMiddle1Semester2.js?v=20261216-middle1', './MathQuizMiddle1Semester2.js?v=20261216-middle1', './KoreanReadingMiddle.js?v=20261216-middle1', './EnglishReadingSecondary.js?v=20261216-middle1',
    './SciencePractice30A.js?v=20261214-science-practice30', './SciencePractice30B.js?v=20261214-science-practice30',
    './science-orbit-three.js?v=20261114-science-level1-complete', './science-moon-three.js?v=20261116-visual-stage2', './vendor/three/three.module.js', './vendor/three/three.core.js',
    './MathDataMiddle2.js?v=20261217-middle2', './MathQuizMiddle2.js?v=20261217-middle2', './KoreanReadingMiddle.js?v=20261217-middle2', './EnglishReadingSecondary.js?v=20261217-middle2', './learning-plan.js?v=20261217-middle2',
    './math-boxplot.js?v=20261218-middle3', './MathDataMiddle3.js?v=20261218-middle3', './MathQuizMiddle3.js?v=20261218-middle3', './learning-plan.js?v=20261218-middle3', './KoreanReadingMiddle.js?v=20261218-middle3', './EnglishReadingSecondary.js?v=20261218-middle3',
    './MathDataHigh1.js?v=20261221-high1', './MathQuizHigh1.js?v=20261221-high1', './learning-plan.js?v=20261221-high1', './KoreanReadingHigh.js?v=20261221-high1', './EnglishReadingSecondary.js?v=20261221-high1',
    './science.html', './science-explanations.js?v=20261215-science-copy', './science-explanations-extended.js?v=20261215-science-copy', './science.css?v=20261216-middle1', './ScienceMiddle1.js?v=20261216-middle1', './ScienceMiddle2.js?v=20261217-middle2', './ScienceMiddle3.js?v=20261218-middle3', './ScienceHigh1.js?v=20261221-high1', './science-app.js?v=20261221-high1', './science-models.js?v=20261215-science-copy', './ScienceData.js?v=20261216-middle1', './ScienceData.js?v=20261217-middle2', './ScienceData.js?v=20261218-middle3', './ScienceData.js?v=20261221-high1', './ScienceData.js?v=20261114-science-level1-complete', './ScienceMockPhysical.js?v=20261114-science-level1-complete', './ScienceMockData.js?v=20261114-science-level1-complete', './science-policy.js?v=20261221-high1', './science-policy.js',
    './assets/science/camel-desert.webp', './assets/science/duck-pond.webp', './assets/science/penguin-polar.webp',
    './assets/science/bean-germination.webp', './assets/science/butterfly-lifecycle.webp', './assets/science/flower-cross-section.webp', './assets/science/frog-lifecycle.webp', './assets/science/fruit-seed-cross-section.webp', './assets/science/human-circulatory-system.webp', './assets/science/human-digestive-system.webp', './assets/science/human-respiratory-system.webp', './assets/science/strata-index-fossils.webp', './assets/science/volcano-cross-section.webp',
    './',
    './index.html',
    './theme.css',
    './icons.js',
    './app-shell.js',
    './celebrate.js',
    './scratchpad.js',
    './images/login-hero.svg',
    './subjects.html',
    './goals.html',
    './goals.css',
    './goals-ui.js',
    './math.html',
    './math_viewer.html',
    './math-mobile.css',
    './math_quiz.html',
    './math_arithmetic.html',
    './math-arithmetic.js?v=arithmetic-inline-blanks-v1', './math-arithmetic-page.js?v=arithmetic-inline-blanks-v1',
    './math-arithmetic.js',
    './math-arithmetic.js?v=arithmetic-steps-v1',
    './math-arithmetic.js?v=arithmetic-timer-v1',
    './math-arithmetic-page.js', './math-arithmetic-page.js?v=daily-plan-arithmetic-v1',
    './math-arithmetic-page.js?v=arithmetic-ui-v1',
    './math-arithmetic-page.js?v=arithmetic-steps-v1',
    './math-arithmetic-page.js?v=arithmetic-timer-v1',
    './styles.css?v=20261014-redesign',
    './theme.css?v=20261104-mock-integrity',
    './today-flow.css?v=20261014-redesign',
    './durable-store.js?v=20261021-stabilization',
    './local-repository.js?v=20261021-stabilization',
    './report.js?v=20261020-korean-vocab',
    './ui-core.js?v=20261014-redesign',
    './english.html',
    './english_reading.html',
    './GrammarVisualLessons.js?v=20261102-grammar-style',
    './grammar-visual.css?v=20261102-grammar-style',
    './ReadingSentenceNotesPrimary.js?v=20261102-english-guides',
    './ReadingSentenceNotesSecondary.js?v=20261102-english-guides',
    './reading-sentence-guide.js?v=20261102-reading-style',
    './reading-sentence-guide.css?v=20261102-reading-style',
    './korean_vocab.html',
    './KoreanVocabData.js',
    './KoreanVocabLevel1a.js',
    './KoreanVocabLevel1b.js',
    './KoreanVocabLevel2a.js',
    './KoreanVocabLevel2b.js',
    './KoreanVocabQuiz.js',
    './KoreanVocabApp.js',
    './english_course.html',
    './EnglishCourse.js',
    './english-course-ui.js',
    './english-warmup.js',
    './english-warmup-ui.js',
    './EnglishReadingData.js',
    './EnglishReadingMore1.js',
    './EnglishReadingMore2.js',
    './english-curriculum.js',
    './EnglishReadingSecondary.js',
    './EnglishReadingExpansion.js?v=20261104-mock-learning',
    './EnglishReadingMiddleExpansion.js?v=20261104-mock-learning',
    './EnglishReadingHighExpansion.js?v=20261104-mock-learning',
    './EnglishGrammarExpanded.js',
    './EnglishGrammarAdvancedQuiz.js',
    './EnglishReadingPolicy.js',
    './EnglishReadingPolicy.js?v=20261110-reading-writing',
    './EnglishReadingApp.js',
    './EnglishReadingApp.js?v=20261110-reading-writing',
    './EnglishReadingWriting.js?v=20261110-reading-writing',
    './reading-question-expansion.js',
    './hanja-quiz.js',
    './hanja.html',
    './wrong_note.html',
    './report.html',
    './report-subject-summary.js',
    './shared-report-loader.js',
    './styles.css',
    './main.js',
    './vocabulary-visual.js?v=20261102-vocab-expand',
    './vocabulary-visual.css?v=20261102-vocab-expand',
    './assets/vocabulary/plant-v1.webp',
    './assets/vocabulary/body-v1.webp',
    './assets/vocabulary/face-v1.webp',
    './assets/vocabulary/house-v1.webp',
    './assets/vocabulary/bicycle-v1.webp',
    './assets/vocabulary/weather-v1.webp',
    './assets/vocabulary/watercycle-v1.webp',
    './assets/vocabulary/space-v1.webp',
    './assets/vocabulary/landscape-v1.webp',
    './assets/vocabulary/fruit-v1.webp',
    './assets/vocabulary/kitchen-v1.webp',
    './VocabularyRelations.js?v=20261102-vocab-expand',
    './vocabulary-connections.js?v=20261102-vocab-expand',
    './weekly-schedule.js',
    './weekly-dashboard.js',
    './weekly-dashboard.css',
    './weekly-review.html',
    './weekly-review.js',
    './weekly-review-policy.js',
    './learning-budget-policy.js',
    './answer-validation.js',
    './quiz-exposure.js',
    './quiz-exposure.js?v=20261110-reading-writing',
    './learning-games.html',
    './game-menu.html',
    './game-menu.css',
    './game-config.js',
    './game-rankings.html',
    './game-rankings.js',
    './assets/game-companions/54.png',
    './assets/game-companions/133.png',
    './word-chain.html',
    './word-chain.css',
    './word-chain.js',
    './word-chain-dictionary.js',
    './functions/word-chain-core.js',
    './assets/game-companions/7.png',
    './learning-games.css',
    './learning-games.js',
    './functions/crossword-core.js',
    './functions/game-words.json',
    './functions/game-level-words.json',
    './game-levels.js',
    './game-setup.js',
    './arcade.css',
    './assets/game-companions/1.png',
    './assets/game-companions/4.png',
    './assets/game-companions/25.png',
    './reading-question-variants.js',
    './mock-exam.html',
    './mock-exam.js',
    './mock-exam.js?v=20261111-writing-ready',
    './mock-exam-ui.js',
    './mock-exam-results.js',
    './mock-wrong-note.js',
    './mock-exam.css',
    './mock-print.html',
    './mock-paper.js',
    './mock-paper.css',
    './omr-layout.js',
    './omr-reader.js',
    './assessment-results.css',
    './assessment-summary.js',
    './learning-translation-guard.js',
    './learning-translation-guard.css',
    './quiz-integrity.js',
    './mock-publication.js',
    './mock-admin.js',
    './quiz-integrity-admin.js',
    './mock-paper-admin.js',
    './mock-paper-omr.js',
    './MockRetakeReading.js',
    './MockRetakeEnglish.js',
    './mock-retake-grammar.js',
    './MockKoreanTransfer.js',
    './MockEnglishTransfer.js',
    './MockKoreanReadingG7More.js', './MockKoreanReading25More.js?v=20261116-mock25',
    './MockEnglishReadingMiddle1More.js',
    './MockGrammarTransfer.js',
    './mock-math-transfer.js',
    './mock-hanja-transfer.js',
    './mock-exam-quality.js',
    './MockEnglishWriting.js?v=20261111-writing-ready',
    './mock-exam-bank.js',
    './mock-exam-bank.js?v=20261111-writing-ready',
    './mock-reading-content.js',
    './english-speech.js',
    './english-vocabulary-progress.js',
    './utils.js',
    './ui-core.js',
    './storage-keys.js',
    './storage-events.js',
    './schema-migrations.js',
    './durable-store.js',
    './partition-repository.js',
    './local-repository.js',
    './app-bootstrap.js',
    './firebase-client.js',
    './firebase-config.js',
    './firestore-repository.js',
    './quiz-registry.js',
    './report.js',
    './report.js?v=20261110-reading-writing',
    './concept-mastery.js',
    './concept-mastery.js?v=20261110-reading-writing',
    './firebase-sync.js',
    './notification-client.js',
    './parent-scope-guard.js',
    './in-app-study-request.js',
    './study-timer.js',
    './study-timer.js?v=20261110-reading-writing',
    './kakao-share.js',
    './VocabEng.js',
    './VocabEngM1.js',
    './VocabEngM2.js',
    './VocabEngM3.js',
    './VocabEngH1a.js',
    './VocabEngH1b.js',
    './VocabEngH2a.js',
    './VocabEngH2b.js',
    './VocabEngH3a.js',
    './VocabEngH3b.js',
    './VocabEngDefKo.js',
    './VocabHanja.js',
    './MathData.js',
    './MathQuizData.js',
    './MathDataMiddle1.js',
    './MathQuizMiddle1.js',
    './MathDataMiddle1Semester2.js',
    './MathQuizMiddle1Semester2.js',
    './english_grammar.html',
    './EnglishGrammarData.js',
    './EnglishGrammarQuiz.js',
    './EnglishGrammarApp.js',
    './reading.html',
    './ReadingData.js',
    './KoreanReadingMiddle.js',
    './KoreanReadingHigh.js',
    './KoreanReadingCurriculum.js',
    './answer-math-renderer.js',
    './math-session-questions.js',
    './subject-progression.js',
    './subject-progression.js?v=20261110-reading-writing',
    './ReadingPassages.js',
    './ReadingPassagesMore1.js',
    './ReadingPassagesMore2.js',
    './ReadingPassagesMore3.js',
    './ReadingVocabulary.js',
    './ReadingApp.js',
    './math_formula.html',
    './MathFormulaData.js',
    './MathFormulaDataExtra.js',
    './MathFormulaDataVolume2.js',
    './MathFormulaDataVolume3.js',
    './MathFormulaDataVolume4.js',
    './MathFormulaQuiz.js',
    './MathFormulaQuizExtra.js',
    './MathFormulaQuizVolume2.js',
    './MathFormulaQuizVolume3.js',
    './MathFormulaQuizVolume4.js',
    './MathFormulaApp.js',
    './MathFormulaReview.js',
    './MathFormulaVisuals.js',
    './math-formula-visuals.css',
    './MathFormulaTime.js',
    './learning-plan.js',
    './unified-learning.js', './unified-learning.js?v=daily-plan-arithmetic-v1',
    './unified-learning.js?v=20261110-reading-writing',
    './today-flow.js', './today-flow.js?v=20261119-ui-polish', './today-flow.js?v=daily-arithmetic-v1',
    './today-journey.js', './today-journey.js?v=daily-plan-arithmetic-v1',
    './today-flow.css', './today-flow.css?v=20261119-ui-polish',
    './study-focus.css',
    './learning-session.js',
    './weekly-assessment.js',
    './weekly-assessment-expanded.js',
    './exam-training.js',
    './today.html',
    './weekly_assessment.html',
    './assessment-ui.css',
    './MathDataExtra.js',
    './manifest.json',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './images/spatial.png',
    './images/circle_area.png',
    './images/solids.png'
];

// 설치 이벤트: 정적 자산 캐싱
self.addEventListener('install', event => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            console.log('[SW] Caching static assets');
            return cache.addAll(STATIC_ASSETS);
        })
    );
});

// 페치 이벤트: 네트워크 우선 전략 (데이터 파일의 경우) 또는 캐시 우선
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);
    
    // JS 데이터 파일이나 HTML은 항상 최신 버전 사용 (CDN 캐시 우회)
    if (url.pathname.endsWith('.js') || url.pathname.endsWith('.html')) {
        event.respondWith(
            fetch(new Request(event.request, { cache: 'no-cache' }))
                .then(response => {
                    const clonedResponse = response.clone();
                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, clonedResponse);
                    });
                    return response;
                })
                .catch(() => {
                    return caches.match(event.request).then(cached => {
                        if (cached) return cached;
                        const sciencePage = new URL('./science.html', self.location.href);
                        if (url.origin === sciencePage.origin && url.pathname === sciencePage.pathname) {
                            return caches.match(sciencePage.href);
                        }
                    });
                })
        );
    } else {
        // 이미지나 폰트 등은 캐시 우선 (Cache First)
        event.respondWith(
            caches.match(event.request).then(response => {
                return response || fetch(event.request).then(fetchRes => {
                    return caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, fetchRes.clone());
                        return fetchRes;
                    });
                });
            })
        );
    }
});
