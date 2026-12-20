(function (root) {
    'use strict';

    function summarize(values) {
        const sorted = [...values].sort((a, b) => a - b);
        const median = list => {
            const middle = Math.floor(list.length / 2);
            return list.length % 2 ? list[middle] : (list[middle - 1] + list[middle]) / 2;
        };
        const middle = Math.floor(sorted.length / 2);
        return [sorted[0], median(sorted.slice(0, middle)), median(sorted),
            median(sorted.slice(Math.ceil(sorted.length / 2))), sorted.at(-1)];
    }

    function mount(host) {
        host.innerHTML = `
            <h3>두 자료를 상자그림으로 비교하기</h3>
            <p>자료를 쉼표로 구분해 입력하세요. 한 집단에 정수 5~30개를 입력할 수 있어요.</p>
            <form>
                <p><label>A 자료 <input name="groupA" value="0, 3, 4, 5, 6, 7, 10" required></label></p>
                <p><label>B 자료 <input name="groupB" value="0, 1, 2, 5, 8, 9, 10" required></label></p>
                <button class="global-btn" type="submit">상자그림 그리기</button>
            </form>
            <canvas width="640" height="235" style="width:100%;height:auto" aria-hidden="true"></canvas>
            <p class="boxplot-summary" role="status"></p>
            <form class="boxplot-check">
                <p><label>가운데 절반의 범위가 더 좁은 쪽은?
                    <select name="comparison" required>
                        <option value="">고르기</option>
                        <option value="A">A</option>
                        <option value="B">B</option>
                        <option value="same">두 집단이 같아요</option>
                    </select>
                </label></p>
                <button class="global-btn" type="submit">답 확인</button>
                <p class="boxplot-feedback" role="status"></p>
            </form>
            <p>자료를 크기순으로 정리해 중앙값을 구한 뒤, 자료 개수가 홀수면 중앙값을 빼고 양쪽 절반의 중앙값을 구해요.</p>
        `;
        const form = host.querySelector('form');
        const canvas = host.querySelector('canvas');
        const summary = host.querySelector('.boxplot-summary');
        const chart = canvas.getContext('2d');
        const check = host.querySelector('.boxplot-check');
        const feedback = host.querySelector('.boxplot-feedback');
        let widths = [];
        const parse = value => {
            const parts = value.split(',').map(part => part.trim());
            if (parts.length < 5 || parts.length > 30 || parts.some(part => !/^-?\d{1,4}$/.test(part))) return null;
            return parts.map(Number);
        };
        const format = ([min, q1, mid, q3, max], name) =>
            `${name} 최솟값 ${min}, 제1사분위수 ${q1}, 중앙값 ${mid}, 제3사분위수 ${q3}, 최댓값 ${max}, 상자 폭 ${q3-q1}.`;

        function draw() {
            const a = parse(form.elements.groupA.value);
            const b = parse(form.elements.groupB.value);
            canvas.hidden = check.hidden = !a || !b;
            check.reset();
            feedback.textContent = '';
            if (!a || !b) {
                summary.textContent = '두 집단에 쉼표로 구분한 정수 5~30개를 입력해 주세요.';
                return;
            }
            const first = summarize(a);
            const second = summarize(b);
            const low = Math.min(first[0], second[0]);
            const high = Math.max(first[4], second[4]);
            const x = value => low === high ? 320 : 72 + 496 * (value - low) / (high - low);
            chart.fillStyle = '#fff';
            chart.fillRect(0, 0, 640, 235);
            chart.font = 'bold 23px sans-serif';
            chart.lineWidth = 4;
            function segment(x1, y1, x2, y2) {
                chart.beginPath();
                chart.moveTo(x1, y1);
                chart.lineTo(x2, y2);
                chart.stroke();
            }
            for (const [stats, y, label, color] of [[first,60,'A','#075985'],[second,130,'B','#16734d']]) {
                const [min, q1, median, q3, max] = stats.map(x);
                chart.fillStyle = color;
                chart.strokeStyle = color;
                chart.fillText(label, 22, y+8);
                segment(min,y,q1,y);
                segment(q3,y,max,y);
                segment(min,y-12,min,y+12);
                segment(max,y-12,max,y+12);
                chart.strokeRect(q1,y-18,q3-q1,36);
                segment(median,y-18,median,y+18);
            }
            chart.strokeStyle = '#334155';
            chart.fillStyle = '#334155';
            segment(72,185,568,185);
            chart.textAlign = 'center';
            for (const value of new Set([low, high])) {
                segment(x(value),180,x(value),190);
                chart.fillText(String(value),x(value),220);
            }
            chart.textAlign = 'start';
            widths = [first[3] - first[1], second[3] - second[1]];
            summary.textContent = [format(first,'A'),format(second,'B')].join(' ');
        }
        form.addEventListener('submit', event => { event.preventDefault(); draw(); });
        check.addEventListener('submit', event => {
            event.preventDefault();
            const [widthA, widthB] = widths;
            const answer = widthA === widthB ? 'same' : widthA < widthB ? 'A' : 'B';
            const explanation = answer === 'same' ? '두 상자의 폭이 같아요.' :
                `${answer}의 상자가 더 좁아 가운데 절반의 범위가 더 좁아요.`;
            feedback.textContent = (check.elements.comparison.value === answer ? '맞았어요. ' : '상자의 양쪽 끝을 비교해 보세요. ') + explanation;
        });
        draw();
    }

    root.MathBoxplot = { mount, summarize };
})(typeof window !== 'undefined' ? window : globalThis);
