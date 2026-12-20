/** 공통수학 1·2의 단원별 문항 생성기. */
(() => {
    if (typeof Utils === 'undefined' || typeof MathQuizData === 'undefined') return;
    const random=(a,b)=>Utils.randomInt(a,b);
    function make(question, answer, explanation, kind, operands) {
        const correct=String(answer);
        const choices=Utils.shuffle([correct,String(answer-1),String(answer+1),String(answer+2)]);
        return {question,choices,answer:choices.indexOf(correct),explanation,
            verification:{kind,operands,renderedQuestion:question}};
    }
    const families={
        'h1-1-u1':[
            ()=>{
                const x=random(2,8), a=random(2,9), b=random(2,10);
                return make(`x²+${a}x+${b}를 x−${x}로 나눈 나머지는?`,x*x+a*x+b,
                    `x=${x}를 대입해 ${x*x}+${a*x}+${b}를 구합니다.`,'quadraticValue',[1,a,b,x]);
            },
            ()=>{
                const a=random(2,12), b=random(2,13), c=random(2,11);
                return make(`(x+${a})(x+${b})(x+${c})를 전개했을 때 x²의 계수는?`,a+b+c,
                    `두 괄호에서 x를 고르고 나머지에서 상수를 골라 더하므로 ${a}+${b}+${c}입니다.`,'sumThree',[a,b,c]);
            }
        ],
        'h1-1-u2':[
            ()=>{
                const a=random(2,9), b=random(3,15), c=random(2,11);
                return make(`${a}x²+${b}x+${c}=0의 판별식은?`,b*b-4*a*c,
                    `b²−4ac에 대입하면 ${b*b}−${4*a*c}입니다.`,'discriminant',[a,b,c]);
            },
            ()=>{
                const root=random(3,16), lo=root-random(2,9);
                return make(`이차부등식 (x−(${lo}))(x−${root})≤0을 만족하는 가장 큰 정수는?`,root,
                    `두 근 사이와 두 근에서 부등식이 성립합니다. 더 큰 근 ${root}가 가장 큰 정수 해입니다.`,'largerRoot',[lo,root]);
            }
        ],
        'h1-1-u3':[
            ()=>{
                const n=random(4,22), k=random(2,3);
                const count=k===2?n*(n-1)/2:n*(n-1)*(n-2)/6;
                return make(`${n}명 중 역할 구분 없이 ${k}명을 뽑는 경우의 수는?`,count,
                    `서로 다른 사람을 순서대로 뽑는 경우의 수를 ${k}!로 나눕니다.`,'combination',[n,k]);
            },
            ()=>{
                const n=random(4,22), k=random(2,3);
                const count=k===2?n*(n-1):n*(n-1)*(n-2);
                return make(`${n}개 중 서로 다른 ${k}개를 뽑아 순서대로 진열하는 경우의 수는?`,count,
                    `앞에서부터 고를 수 있는 개수가 1씩 줄어들므로 ${n}에서 시작하는 연속 ${k}개 수를 곱합니다.`,'permutation',[n,k]);
            }
        ],
        'h1-1-u4':[
            ()=>{
                const a=random(2,11), b=random(2,11), c=random(2,11), d=random(2,11);
                return make(`1×2 행렬 [${a}, ${b}]에 위부터 ${c}, ${d}인 2×1 행렬을 곱한 성분은?`,a*c+b*d,
                    `행과 열의 대응 성분을 곱한 뒤 ${a}×${c}+${b}×${d}를 구합니다.`,'dotTwo',[a,b,c,d]);
            },
            ()=>{
                const a=random(2,15), b=random(2,13), k=random(2,5);
                return make(`같은 크기의 두 행렬 A, B의 (2행, 1열) 성분은 각각 ${a}, ${b}입니다. ${k}A−B의 해당 성분은?`,k*a-b,
                    `같은 자리끼리 계산해 ${k}×${a}−${b}를 구합니다.`,'linearValue',[k,a,-b]);
            }
        ],
        'h1-2-u1':[
            ()=>{
                const x=random(2,11), y=random(1,15), a=random(2,6);
                return make(`점 (${x}, ${y})를 지나고 기울기가 ${a}인 직선의 y절편은?`,y-a*x,
                    `y=${a}x+b에 점을 대입하고 ${y}−${a*x}를 계산합니다.`,'linearValue',[-a,x,y]);
            },
            ()=>{
                const x=random(1,14), y=random(1,14), r=random(3,12);
                return make(`중심이 (${x}, ${y})이고 점 (${x+r}, ${y})를 지나는 원의 반지름은?`,r,
                    `중심과 원 위 점의 y좌표가 같으므로 x좌표의 차가 반지름입니다.`,'subtract',[x+r,x]);
            }
        ],
        'h1-2-u2':[
            ()=>{
                const a=random(6,20), b=random(6,20), both=random(1,5);
                return make(`집합 A, B의 원소 수는 ${a}, ${b}이고 공통 원소는 ${both}개입니다. 합집합의 원소 수는?`,a+b-both,
                    `두 집합의 원소 수를 더하면 공통 원소를 두 번 세므로 ${both}를 한 번 뺍니다.`,'sumThree',[a,b,-both]);
            },
            ()=>{
                const total=random(16,45), count=random(3,15);
                return make(`전체집합에 ${total}개, 부분집합 A에 ${count}개의 원소가 있습니다. A의 여집합 원소는 몇 개인가요?`,total-count,
                    `전체에서 A에 속하는 ${count}개를 빼면 됩니다.`,'subtract',[total,count]);
            }
        ],
        'h1-2-u3':[
            ()=>{
                const a=random(2,7), b=random(2,9), x=random(2,8);
                return make(`f(x)=${a}x+${b}, g(x)=x²일 때 (f∘g)(${x})는?`,a*x*x+b,
                    `안쪽 함수의 값 g(${x})=${x*x}를 f에 대입합니다.`,'linearValue',[a,x*x,b]);
            },
            ()=>{
                const a=random(2,8), b=random(2,11), x=random(2,13);
                return make(`f(x)=${a}x+${b}의 역함수에 ${a*x+b}를 대입한 값은?`,x,
                    `${a}x+${b}=${a*x+b}인 x의 값을 구하는 문제입니다.`,'inverseAffine',[a,b,a*x+b]);
            }
        ]
    };
    for (const [unit,generators] of Object.entries(families)) {
        MathQuizData[unit]={basic:generators.map((generate,index)=>{
            const generator=unit.replaceAll('-','_')+'_'+index;
            Utils.registerMathQuizGenerator(generator,generate);
            return {type:'dynamic',generator,difficulty:'medium'};
        })};
    }
})();
