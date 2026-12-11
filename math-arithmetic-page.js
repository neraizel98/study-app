(async function () {
    'use strict';
    const repo = window.SmartStudy.LocalRepository;
    const arithmetic = window.MathArithmetic;
    const get = id => document.getElementById(id);
    const progress = get('progress'), form = get('practice'), feedback = get('feedback');
    await repo.ready;
    const planDay = new URLSearchParams(window.location.search).get('planDay');
    const currentPlanDay = () => window.StudyPeriods?.daily?.() || arithmetic.today();
    const fromPlan = Boolean(planDay && planDay === currentPlanDay());
    const sessionDay = () => fromPlan ? currentPlanDay() : arithmetic.today();
    const user = repo.getActiveUser(), day = sessionDay();
    if (!user || user === 'guest') {
        progress.textContent = '학생을 선택한 뒤 오늘의 연산을 시작해 주세요.';
        return;
    }
    if (typeof AppUI !== 'undefined') AppUI.init({
        title: '오늘의 연산',
        subtitle: '정수·소수·분수의 곱셈과 나눗셈을 20문제 풀어요. 중간 계산부터 적어 보세요.'
    });
    const key = `SmartStudy_DailyArithmetic_${encodeURIComponent(user)}_${day}`;
    const tasks = arithmetic.makeSet(day, user);
    function readSaved() {
        const saved = repo.getPreference(key, null);
        return saved?.version === 1 && Array.isArray(saved.firstChecks)
            && Number.isInteger(saved.index) && saved.index >= 0 && saved.index <= tasks.length ? saved : null;
    }
    let state = readSaved() || { version: 1, index: 0, firstChecks: [] };
    let inputs = [];
    let timer = null, counting = false;
    const startPanel = get('startPanel'), startButton = get('startPractice'), countdown = get('countdown');
    const clock = get('elapsed'), resultStats = get('resultStats');
    const format = { integer: '정수로 입력', decimal: '소수로 입력', fraction: '예: 3/4' };

    function duration(ms) {
        if (ms === null) return '기록 없음';
        const seconds = Math.floor(ms / 1000);
        return seconds < 60 ? `${seconds}초` : `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
    }
    function updateClock() {
        clock.textContent = '경과 ' + duration(arithmetic.elapsed(state.startedAt, Date.now()));
    }
    function stopClock() {
        clearInterval(timer);
        timer = null;
        clock.hidden = true;
    }
    function render(focusHeading = false) {
        get('practiceMeter').hidden = false;
        get('practiceFill').style.width = `${state.index / tasks.length * 100}%`;
        const task = tasks[state.index];
        if (!task) {
            stopClock();
            startPanel.hidden = true;
            form.hidden = true;
            const summary = state.result || arithmetic.results(state, state.finishedAt);
            const corrected = tasks.filter((_, i) => state.firstChecks[i] === false).map(task => task.title);
            progress.textContent = `오늘 연산 ${tasks.length}문제 완료` +
                (corrected.length ? ` · 다시 확인한 유형 ${corrected.join(', ')}` : '');
            get('firstAccuracy').textContent = `${summary.firstAccuracy}% (${summary.firstCorrect}/${summary.total}문제)`;
            get('resultTimeLabel').textContent = summary.partialTiming ? '이어서 푼 시간' : '총 소요 시간';
            get('resultTime').textContent = duration(summary.elapsedMs);
            resultStats.hidden = false;
            get('returnToday').hidden = false;
            return;
        }
        progress.textContent = `${state.index + 1} / ${tasks.length}문제 · ${day}`;
        if (!state.startedAt) {
            form.hidden = true;
            startPanel.hidden = false;
            return;
        }
        startPanel.hidden = true;
        clock.hidden = false;
        updateClock();
        if (timer === null) timer = setInterval(updateClock, 1000);
        form.hidden = false;
        get('type').textContent = task.title;
        get('equation').textContent = task.prompt;
        feedback.textContent = '';
        const labels = task.steps.map(({ label, format: kind, expression }, i) => {
            const wrapper = document.createElement('label');
            const heading = document.createElement('span'), number = document.createElement('span');
            heading.className = 'arithmetic-step-label';
            number.className = 'arithmetic-step-number';
            number.textContent = '①②③④⑤'[i];
            heading.append(number, label);
            const input = document.createElement('input'), note = document.createElement('small');
            input.type = 'text';
            input.inputMode = kind === 'fraction' || task.prompt.startsWith('(-') ? 'text' : kind === 'integer' ? 'numeric' : 'decimal';
            input.autocomplete = 'off';
            input.maxLength = 32;
            input.placeholder = format[kind];
            input.value = state.draft?.[i] || '';
            note.id = 'step-note-' + i;
            input.setAttribute('aria-describedby', note.id);
            const entry = document.createElement('span');
            entry.className = 'arithmetic-step-entry';
            if (expression) {
                const equation = document.createElement('span');
                equation.className = 'arithmetic-step-expression';
                equation.textContent = expression;
                entry.append(equation);
            }
            entry.append(input);
            wrapper.append(heading, entry, note);
            return wrapper;
        });
        get('steps').replaceChildren(...labels);
        inputs = labels.map(label => label.querySelector('input'));
        if (focusHeading) get('type').focus();
    }
    function canEdit() {
        if (repo.getActiveUser() !== user || sessionDay() !== day) {
            stopClock();
            startPanel.hidden = true;
            form.hidden = true;
            progress.textContent = '학생이나 날짜가 바뀌었어요. 새로고침해 주세요.';
            return false;
        }
        const latest = readSaved();
        if (latest?.index > state.index) {
            state = latest;
            render(true);
            return false;
        }
        if (latest?.startedAt) {
            state.startedAt = latest.startedAt;
            state.partialTiming = latest.partialTiming;
        }
        latest?.firstChecks.forEach((value, i) => { if (typeof value === 'boolean') state.firstChecks[i] = value; });
        return true;
    }
    function editCurrent(index, edit) {
        const run = () => { if (state.index === index && canEdit()) edit(); };
        return navigator.locks?.request ? navigator.locks.request(key, run) : run();
    }
    startButton.addEventListener('click', async () => {
        if (counting || !canEdit()) return;
        if (state.startedAt) { render(true); return; }
        const index = state.index;
        counting = true;
        startButton.disabled = true;
        countdown.hidden = false;
        for (const text of ['3', '2', '1', 'Start']) {
            countdown.textContent = text;
            await new Promise(resolve => setTimeout(resolve, text === 'Start' ? 500 : 1000));
        }
        countdown.hidden = true;
        counting = false;
        startButton.disabled = false;
        await editCurrent(index, () => {
            if (!state.startedAt) {
                state.partialTiming = state.index > 0 || state.firstChecks.some(value => typeof value === 'boolean')
                    || Boolean(state.draft?.some(value => String(value).trim()));
                state.startedAt = Date.now();
                repo.setPreference(key, state);
            }
            render(true);
        });
    });
    form.addEventListener('input', () => {
        const values = inputs.map(input => input.value);
        editCurrent(state.index, () => {
            state.draft = values;
            repo.setPreference(key, state);
        });
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        const values = inputs.map(input => input.value);
        editCurrent(state.index, () => submit(values));
    });
    function submit(values) {
        const blank = values.findIndex(value => !value.trim());
        if (blank >= 0) {
            feedback.textContent = '중간 계산과 답을 모두 입력해 주세요.';
            inputs[blank].focus();
            return;
        }
        const checks = arithmetic.check(tasks[state.index].steps, values);
        const wrong = checks.indexOf(false);
        state.firstChecks[state.index] ??= wrong < 0;
        if (wrong < 0) {
            state.index++;
            state.draft = [];
            if (state.index === tasks.length) {
                state.finishedAt = Date.now();
                state.result = arithmetic.results(state, state.finishedAt);
            }
            repo.setPreference(key, state);
            render(true);
        } else {
            repo.setPreference(key, state);
            inputs.forEach((input, i) => {
                input.setAttribute('aria-invalid', String(!checks[i]));
                get('step-note-' + i).textContent = checks[i] ? '' : '이 단계의 계산을 다시 확인해 보세요.';
            });
            feedback.textContent = '표시된 계산을 고친 뒤 다시 확인해 보세요.';
            inputs[wrong].focus();
        }
    }
    window.addEventListener('storage', event => {
        if (counting || event.key !== key || repo.getActiveUser() !== user || sessionDay() !== day) return;
        const latest = readSaved();
        if (latest && (latest.index > state.index || (!state.startedAt && latest.startedAt))) {
            state = latest;
            render();
        }
    });
    render();
})();
