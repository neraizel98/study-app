(async function () {
    'use strict';
    const repo = window.SmartStudy.LocalRepository;
    const arithmetic = window.MathArithmetic;
    const get = id => document.getElementById(id);
    const progress = get('progress'), form = get('practice'), feedback = get('feedback');
    await repo.ready;
    const user = repo.getActiveUser(), day = arithmetic.today();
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
    const format = { integer: '정수로 입력', decimal: '소수로 입력', fraction: '예: 3/4' };

    function render(focusHeading = false) {
        get('practiceMeter').hidden = false;
        get('practiceFill').style.width = `${state.index / tasks.length * 100}%`;
        const task = tasks[state.index];
        if (!task) {
            form.hidden = true;
            const first = state.firstChecks.filter(Boolean).length;
            const corrected = tasks.filter((_, i) => state.firstChecks[i] === false).map(task => task.title);
            progress.textContent = `오늘 연산 ${tasks.length}문제 완료 · 첫 입력에서 풀이 과정까지 맞힌 문제 ${first}/${tasks.length}` +
                (corrected.length ? ` · 다시 확인한 유형 ${corrected.join(', ')}` : '');
            return;
        }
        progress.textContent = `${state.index + 1} / ${tasks.length}문제 · ${day}`;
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
        if (repo.getActiveUser() !== user || arithmetic.today() !== day) {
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
        latest?.firstChecks.forEach((value, i) => { if (typeof value === 'boolean') state.firstChecks[i] = value; });
        return true;
    }
    form.addEventListener('input', () => {
        if (!canEdit()) return;
        state.draft = inputs.map(input => input.value);
        repo.setPreference(key, state);
    });
    form.addEventListener('submit', event => {
        event.preventDefault();
        if (!canEdit()) return;
        const values = inputs.map(input => input.value);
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
    });
    render();
})();
