/** 중2 단원별 퀴즈. 각 식의 수는 같은 유형 안에서 바뀝니다. */
(() => {
    if (typeof Utils === 'undefined' || typeof MathQuizData === 'undefined') return;
    const random = (min,max)=>Utils.randomInt(min,max);
    function question(prompt, answer, explanation, kind, operands) {
        const correct = String(answer);
        const choices = Utils.shuffle([correct, String(answer-1), String(answer+1), String(answer+2)]);
        return {question:prompt, choices, answer:choices.indexOf(correct), explanation,
            verification:{kind,operands,renderedQuestion:prompt}};
    }
    const exercises = {
        'm2-1-u1':()=>{
            const powerOfTwo=random(1,5), powerOfFive=random(1,5);
            const denominator=2**powerOfTwo*5**powerOfFive;
            const answer=Math.max(powerOfTwo,powerOfFive);
            return question(`1/${denominator}을 유한소수로 나타낼 때 마지막 숫자는 소수점 아래 몇 번째 자리인가요?`,answer,
                `분모는 2의 ${powerOfTwo}제곱과 5의 ${powerOfFive}제곱의 곱입니다. 분모를 10의 거듭제곱으로 바꾸려면 두 지수 중 큰 값인 ${answer}가 필요합니다.`,
                'finiteDecimalPlaces',[denominator]);
        },
        'm2-1-u2':()=>{
            const outer=random(2,9), squared=random(2,9), extra=random(1,9);
            const answer=outer*squared+extra;
            return question(`${outer}x(${squared}x + 3) + ${extra}x²을 정리할 때 x²의 계수는?`,answer,
                `${outer}x를 괄호 안의 모든 항에 곱하면 x²의 계수는 ${outer} × ${squared}입니다. 동류항의 계수를 합하면 ${answer}입니다.`,
                'linearValue',[outer,squared,extra]);
        },
        'm2-1-u3':()=>{
            const slope=random(2,12), offset=random(3,19), answer=random(2,15);
            const limit=offset-slope*answer;
            return question(`−${slope}x + ${offset} ≥ ${limit}을 만족하는 가장 큰 정수 x는?`,answer,
                `양변에서 ${offset}을 빼고 −${slope}로 나누면 부등호가 바뀌어 x ≤ ${answer}입니다.`,
                'linearEquation',[-slope,offset,0,limit]);
        },
        'm2-1-u4':()=>{
            const x=random(2,12), y=random(4,14), a=random(2,8), b=random(2,8);
            const sum=x+y, total=a*x-b*y;
            return question(`x + y = ${sum}, ${a}x − ${b}y = ${total}의 공통 해에서 x의 값은?`,x,
                `첫 식을 ${b}배 해 두 번째 식과 더하면 (${a} + ${b})x = ${total+b*sum}이므로 x = ${x}입니다.`,
                'systemSumDifference',[sum,a,b,total]);
        },
        'm2-1-u5':()=>{
            const slope=random(2,7), opposite=random(2,7), x=random(2,12), offset=random(1,9);
            const secondOffset=(slope+opposite)*x+offset;
            return question(`직선 y = ${slope}x + ${offset}와 y = −${opposite}x + ${secondOffset}가 만나는 점의 x좌표는?`,x,
                `두 y값을 같게 놓으면 ${slope+opposite}x = ${secondOffset-offset}이므로 x = ${x}입니다.`,
                'linearEquation',[slope,offset,-opposite,secondOffset]);
        },
        'm2-2-u1':()=>{
            const apex=2*random(15,60), answer=(180-apex)/2;
            return question(`꼭지각이 ${apex}°인 이등변삼각형의 한 밑각은 몇 도인가요?`,answer,
                `두 밑각이 같으므로 (180 − ${apex}) ÷ 2 = ${answer}도입니다.`,
                'isoscelesBaseAngle',[apex]);
        },
        'm2-2-u2':()=>{
            const factor=random(2,9), base=random(2,8), larger=base+random(1,5);
            return question(`작은 삼각형과 큰 삼각형의 닮음비가 ${base}:${larger}이고, 작은 삼각형의 한 변이 ${base*factor}cm입니다. 큰 삼각형의 대응변은 몇 cm인가요?`,
                larger*factor,`${base*factor} × ${larger} ÷ ${base} = ${larger*factor}cm입니다.`,
                'scaledLength',[base,larger,base*factor]);
        },
        'm2-2-u3':()=>{
            const tops=random(2,12), bottoms=random(3,11), shoes=random(2,9);
            const count=tops*bottoms*shoes;
            return question(`상의 ${tops}개, 하의 ${bottoms}개, 신발 ${shoes}켤레 중에서 하나씩 고르는 경우는 몇 가지인가요?`,count,
                `각 물건을 독립적으로 고르므로 ${tops} × ${bottoms} × ${shoes} = ${count}가지입니다.`,
                'multiplyChoices',[tops,bottoms,shoes]);
        }
    };
    const extensions = {
        'm2-1-u1':[
            ()=>{
                const digit=random(2,8), whole=random(1,12);
                const answer=9*whole+digit;
                return question(`${whole}.${digit}${digit}${digit}…를 분모가 9인 분수로 나타낼 때 분자는?`,answer,
                    `10배한 수에서 원래 수를 빼면 반복 부분이 사라져 9x = ${answer}입니다.`,'linearValue',[9,whole,digit]);
            },
            ()=>{
                const whole=random(1,12), block=random(11,98);
                const answer=99*whole+block;
                return question(`${whole}.${block}${block}${block}…를 분모가 99인 분수로 나타낼 때 분자는?`,answer,
                    `100배한 수에서 원래 수를 빼면 반복 부분이 사라져 99x = ${answer}입니다.`,'linearValue',[99,whole,block]);
            }
        ],
        'm2-1-u2':[
            ()=>{
                const first=random(2,9), second=random(2,10);
                return question(`x의 ${first}제곱과 x의 ${second}제곱을 곱했을 때 x의 지수는?`,first+second,
                    `밑이 같은 거듭제곱의 곱이므로 지수를 더해 ${first+second}입니다.`,'sum',[first,second]);
            },
            ()=>{
                const first=random(2,9), second=random(2,10);
                return question(`x의 ${first}제곱을 다시 ${second}제곱했을 때 x의 지수는?`,first*second,
                    `거듭제곱의 거듭제곱을 구할 때는 지수를 곱해 ${first*second}입니다.`,'product',[first,second]);
            }
        ],
        'm2-1-u3':[
            ()=>{
                const price=random(12,32), answer=random(3,15), delivery=random(7,26);
                const limit=delivery+price*answer+random(1,price-1);
                return question(`스티커는 한 장에 ${price}원, 고정 배송비는 ${delivery}원입니다. ${limit}원 이내에서 최대 몇 장을 살 수 있나요?`,answer,
                    `전체 예산에서 배송비를 빼고 한 장 값으로 나눈 몫이 ${answer}입니다.`,
                    'purchaseLimit',[limit,delivery,price]);
            },
            ()=>{
                const rate=random(3,12), start=random(7,30), days=random(2,15);
                const target=start+rate*days-random(1,rate-1);
                return question(`이미 책 ${start}쪽을 읽었습니다. 매일 ${rate}쪽씩 더 읽어서 적어도 ${target}쪽까지 읽으려면 최소 며칠이 필요한가요?`,days,
                    `남은 쪽수를 하루에 읽는 쪽수로 나눈 뒤 부족하지 않게 올림하면 ${days}일입니다.`,
                    'daysNeeded',[target,start,rate]);
            }
        ],
        'm2-1-u4':[
            ()=>{
                const x=random(2,14), a=random(2,7), b=random(1,7), factor=random(3,8);
                const total=x+factor*(a*x+b);
                return question(`y = ${a}x + ${b}, x + ${factor}y = ${total}을 동시에 만족할 때 x의 값은?`,x,
                    `첫 번째 식을 두 번째 식에 대입하면 ${1+factor*a}x = ${total-factor*b}이므로 x = ${x}입니다.`,
                    'systemSubstitution',[a,b,factor,total]);
            },
            ()=>{
                const a=random(2,6)*100, b=a+random(1,4)*100, x=random(3,13), y=random(3,13);
                const total=a*x+b*y;
                return question(`${a}원짜리와 ${b}원짜리 물건을 합해 ${x+y}개 샀더니 모두 ${total}원이었습니다. ${b}원짜리는 몇 개인가요?`,y,
                    `모두 싼 물건으로 계산한 금액 ${a*(x+y)}원과 실제 금액의 차를 가격 차 ${b-a}원으로 나누면 ${y}개입니다.`,
                    'systemCost',[a,b,x+y,total]);
            }
        ],
        'm2-1-u5':[
            ()=>{
                const x=random(2,10), gap=random(1,5), slope=random(2,9), y=random(1,8);
                return question(`직선이 (${x}, ${y})와 (${x+gap}, ${y+slope*gap})를 지날 때 기울기는?`,slope,
                    `y 변화량을 x 변화량으로 나누어 ${slope*gap} ÷ ${gap} = ${slope}입니다.`,
                    'lineSlope',[x,y,x+gap,y+slope*gap]);
            },
            ()=>{
                const start=random(4,12), rate=random(2,6), minutes=random(2,13);
                return question(`물통에 물이 처음 ${start}L 들어 있고 매분 ${rate}L씩 더 채웁니다. ${minutes}분 뒤 물의 양은 몇 L인가요?`,start+rate*minutes,
                    `초기 물의 양에 추가한 양을 더해 ${start} + ${rate} × ${minutes} = ${start+rate*minutes}L입니다.`,
                    'linearValue',[rate,minutes,start]);
            }
        ],
        'm2-2-u1':[
            ()=>{
                const first=2*random(3,16), second=random(5,23);
                return question(`두 대각선의 길이가 각각 ${first}cm와 ${second}cm인 마름모의 넓이는 몇 cm²인가요?`,first*second/2,
                    `두 대각선은 수직으로 만나며 서로를 이등분합니다. 넓이는 두 대각선의 길이의 곱의 절반입니다.`,
                    'rhombusArea',[first,second]);
            },
            ()=>{
                const side=random(5,30), next=random(5,30);
                return question(`서로 이웃한 두 변이 ${side}cm, ${next}cm인 평행사변형의 둘레는 몇 cm인가요?`,2*(side+next),
                    `마주 보는 변의 길이가 같으므로 ${side}와 ${next}를 더한 뒤 두 배 합니다.`,
                    'rectanglePerimeter',[side,next]);
            }
        ],
        'm2-2-u2':[
            ()=>{
                const [a,b,c]=Utils.pick([[3,4,5],[5,12,13],[8,15,17]]);
                const factor=random(1,9);
                return question(`직각을 끼는 두 변이 ${a*factor}cm, ${b*factor}cm인 삼각형의 빗변은 몇 cm인가요?`,c*factor,
                    `빗변의 길이를 제곱하면 ${(a*factor)**2} + ${(b*factor)**2} = ${(c*factor)**2}가 됩니다.`,
                    'hypotenuse',[a*factor,b*factor]);
            },
            ()=>{
                const a=random(2,6), b=a+random(1,5), areaFactor=random(2,11);
                return question(`닮음비가 ${a}:${b}인 두 삼각형 중 작은 쪽의 넓이가 ${a*a*areaFactor}cm²입니다. 큰 쪽의 넓이는 몇 cm²인가요?`,b*b*areaFactor,
                    `넓이의 비는 닮음비를 제곱한 ${a*a}:${b*b}이므로 넓이도 이 비를 따릅니다.`,
                    'scaledLength',[a*a,b*b,a*a*areaFactor]);
            }
        ],
        'm2-2-u3':[
            ()=>{
                const red=Utils.pick([5,10,15,20]), blue=25-red;
                return question(`빨간 공 ${red}개와 파란 공 ${blue}개 가운데 하나를 무작위로 뽑습니다. 빨간 공이 나올 확률은 몇 %인가요?`,4*red,
                    `빨간 공 수를 전체 25개로 나누고 100을 곱합니다.`,'percentage',[red,25]);
            },
            ()=>{
                const nonBlue=random(2,18);
                return question(`크기와 모양이 같은 공 20개 중 ${nonBlue}개가 노란색이고 나머지가 파란색입니다. 무작위로 한 개를 뽑을 때 파란색일 확률은 몇 %인가요?`,5*(20-nonBlue),
                    `파란 공은 ${20-nonBlue}개입니다. 이 수를 전체 20개로 나누고 100을 곱합니다.`,'percentage',[20-nonBlue,20]);
            }
        ]
    };
    for (const [unit, generator] of Object.entries(exercises)) {
        const prefix=unit.replaceAll('-','_');
        const generatorIds=['core','relation','apply'].map((kind,index)=>{
            const id=prefix+'_'+kind;
            Utils.registerMathQuizGenerator(id,[generator,...extensions[unit]][index]);
            return id;
        });
        MathQuizData[unit]={basic:generatorIds.map(generator=>({type:'dynamic',generator,difficulty:'medium'}))};
    }
})();
