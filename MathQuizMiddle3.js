/** 중3 상자그림 단원 퀴즈. */
(() => {
    if (typeof Utils === 'undefined' || typeof MathQuizData === 'undefined') return;
    const random = (min, max) => Utils.randomInt(min, max);
    function make(question, answer, explanation, kind, operands) {
        const correct = String(answer);
        const choices = Utils.shuffle([correct, String(answer-1), String(answer+1), String(answer+2)]);
        return {
            question, choices, answer:choices.indexOf(correct), explanation,
            verification:{kind,operands,renderedQuestion:question}
        };
    }
    Utils.registerMathQuizGenerator('m3_boxplot_iqr', () => {
        const minimum = random(1, 8), first = minimum + random(2, 6);
        const median = first + random(1, 8), third = median + random(2, 8);
        const maximum = third + random(1, 9);
        return make(`최솟값 ${minimum}, 제1사분위수 ${first}, 중앙값 ${median}, 제3사분위수 ${third}, 최댓값 ${maximum}인 자료의 사분위범위는?`,
            third-first, `제3사분위수에서 제1사분위수를 빼면 ${third} − ${first} = ${third-first}입니다.`, 'subtract', [third,first]);
    });
    Utils.registerMathQuizGenerator('m3_boxplot_upper', () => {
        const start = random(1, 15), gap = random(1, 6), extra = random(1, 5);
        const values = [start,start+gap,start+2*gap,start+3*gap,start+3*gap+2*extra];
        const shuffled = Utils.shuffle([...values]);
        const third = values[3] + extra;
        return make(`자료 ${shuffled.join(', ')}를 정렬한 뒤 한가운데 값 하나를 빼고 두 절반으로 나눕니다. 제3사분위수는?`,
            third, `정렬한 자료의 위 절반은 ${values[3]}, ${values[4]}입니다. 두 값의 평균은 ${third}입니다.`, 'upperQuartile', shuffled);
    });
    Utils.registerMathQuizGenerator('m3_boxplot_difference', () => {
        const median = random(13, 29);
        const aFirst = median-random(2,5), aThird = median+random(2,5);
        const bFirst = aFirst-random(1,4), bThird = aThird+random(1,4);
        const low = bFirst-random(2,5), high = bThird+random(2,6);
        const a = aThird-aFirst, b = bThird-bFirst;
        return make(`두 자료의 최솟값은 ${low}, 중앙값은 ${median}, 최댓값은 ${high}로 같습니다. A의 상자는 ${aFirst}부터 ${aThird}까지이고 B의 상자는 ${bFirst}부터 ${bThird}까지입니다. B의 사분위범위는 A보다 얼마나 큰가요?`,
            b-a, `A의 사분위범위는 ${a}, B는 ${b}입니다. B의 상자가 ${b-a}만큼 더 깁니다.`,
            'iqrDifference', [aFirst,aThird,bFirst,bThird]);
    });
    MathQuizData['m3-2-u1'] = {
        basic:['m3_boxplot_iqr','m3_boxplot_upper','m3_boxplot_difference'].map(generator=>({
            type:'dynamic', generator, difficulty:'medium'
        }))
    };
    const practice = {
        'm3-1-u1': [
            () => {
                const n=random(3,28);
                return make(`√${n*n}의 값은?`,n,`${n}의 제곱이 ${n*n}이므로 양의 제곱근은 ${n}입니다.`,'squareRoot',[n*n]);
            },
            () => {
                const n=random(3,24), base=Utils.pick([2,3,5,7]);
                return make(`√${n*n*base}를 a√${base}로 나타낼 때 양수 a는?`,n,`${n*n*base}=${n*n}×${base}이므로 a=${n}입니다.`,'radicalCoefficient',[n*n*base,base]);
            }
        ],
        'm3-1-u2': [
            () => {
                const a=random(2,14), b=random(2,16);
                return make(`(x+${a})(x−${b})를 전개할 때 상수항은?`,-a*b,`두 상수항을 곱한 ${-a*b}입니다.`,'product',[a,-b]);
            },
            () => {
                const a=random(3,15), b=random(2,17);
                return make(`x² + ${a+b}x + ${a*b} = (x+${a})(x+k)일 때 k는?`,b,
                    `두 상수항의 곱이 ${a*b}이므로 k=${a*b}÷${a}=${b}입니다.`,'division',[a*b,a]);
            }
        ],
        'm3-1-u3': [
            () => {
                const a=random(2,18), b=random(2,18);
                return make(`(x−${a})(x+${b})=0의 양의 해는?`,a,`x−${a}=0일 때 양의 해 ${a}를 얻습니다.`,'subtract',[a,0]);
            },
            () => {
                const n=random(3,17), m=random(2,12), area=n*(n+m);
                return make(`가로가 세로보다 ${m}cm 긴 직사각형의 넓이는 ${area}cm²입니다. 세로는 몇 cm인가요?`,n,
                    `세로를 x라 하면 x(x+${m})=${area}이고, 양의 해는 ${n}입니다.`,'positiveLength',[m,area]);
            }
        ],
        'm3-1-u4': [
            () => {
                const a=random(2,8), p=random(2,13), q=random(1,16);
                return make(`y = −${a}(x−${p})² + ${q}의 최댓값은?`,q,`제곱항이 0인 x=${p}에서 최댓값 ${q}를 갖습니다.`,'sum',[q,0]);
            },
            () => {
                const p=random(2,15), q=random(2,13);
                return make(`y = x² − ${2*p}x + ${p*p+q}의 대칭축이 x=k일 때 k는?`,p,`완전제곱식으로 정리하면 y=(x−${p})²+${q}입니다.`,'division',[2*p,2]);
            }
        ],
        'm3-2-u2': [
            () => {
                const gap=random(2,18), mid=random(19,45);
                return make(`자료 ${mid-gap}, ${mid-gap}, ${mid+gap}, ${mid+gap}의 표준편차는?`,gap,
                    `평균 ${mid}에서 두 쪽 값이 각각 ${gap}만큼 떨어졌으므로 표준편차는 ${gap}입니다.`,'populationDeviation',[mid-gap,mid-gap,mid+gap,mid+gap]);
            },
            () => {
                const gap=random(2,15), mid=random(16,35);
                return make(`자료 ${mid-gap}, ${mid-gap}, ${mid+gap}, ${mid+gap}의 분산은?`,gap*gap,
                    `모든 편차 제곱이 ${gap*gap}이므로 그 평균은 ${gap*gap}입니다.`,'populationVariance',[mid-gap,mid-gap,mid+gap,mid+gap]);
            }
        ],
        'm3-2-u3': [
            () => {
                const factor=random(2,20);
                return make(`직각삼각형에서 빗변은 ${5*factor}cm이고 한 예각의 sin 값이 3/5입니다. 그 각의 맞은편 변은 몇 cm인가요?`,
                    3*factor,`빗변에 sin 값을 곱하면 ${5*factor}×3/5=${3*factor}cm입니다.`,'scaledLength',[5,3,5*factor]);
            },
            () => {
                const factor=random(2,18);
                return make(`직각삼각형의 한 예각의 tan 값은 5/12이고 이웃한 직각변은 ${12*factor}cm입니다. 맞은편 변은 몇 cm인가요?`,
                    5*factor,`이웃한 직각변에 tan 값을 곱하면 ${5*factor}cm입니다.`,'scaledLength',[12,5,12*factor]);
            }
        ],
        'm3-2-u4': [
            () => {
                const angle=random(24,85);
                return make(`중심각이 ${2*angle}°인 호에 대한 원주각은 몇 도인가요?`,angle,
                    `같은 호에 대한 원주각은 중심각의 절반이므로 ${angle}°입니다.`,'division',[2*angle,2]);
            },
            () => {
                const factor=random(2,15);
                return make(`반지름이 ${5*factor}cm인 원의 중심에서 현까지의 수직 거리가 ${3*factor}cm입니다. 현은 몇 cm인가요?`,
                    8*factor,`현의 절반은 피타고라스 정리로 ${4*factor}cm입니다. 현의 길이는 두 배인 ${8*factor}cm입니다.`,
                    'chordLength',[5*factor,3*factor]);
            }
        ]
    };
    for (const [unit, generators] of Object.entries(practice)) {
        MathQuizData[unit] = {basic:generators.map((generate,index) => {
            const generator=unit.replaceAll('-','_')+'_'+index;
            Utils.registerMathQuizGenerator(generator,generate);
            return {type:'dynamic',generator,difficulty:'medium'};
        })};
    }
})();
