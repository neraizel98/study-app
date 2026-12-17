const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
require('./math-boxplot.js');

test('boxplot summaries handle odd and even datasets, ties, negatives and constants', () => {
    const { summarize } = globalThis.MathBoxplot;
    assert.deepEqual(summarize([10,7,0,3,5,4,6]), [0,3,5,7,10]);
    assert.deepEqual(summarize([0,1,2,5,8,9,10]), [0,1,5,9,10]);
    assert.deepEqual(summarize([-11,-3,-3,1,2,10]), [-11,-3,-1,2,10]);
    assert.deepEqual(summarize([1,2,3,4,5,6,7,8]), [1,2.5,4.5,6.5,8]);
    assert.deepEqual(summarize([6,6,6,6,6]), [6,6,6,6,6]);
});
test('the normal math lesson includes the cached digital comparison tool', () => {
    const html=fs.readFileSync('math_viewer.html','utf8');
    const cache=fs.readFileSync('service-worker.js','utf8');
    const url=html.match(/src="(math-boxplot\.js[^"]+)"/)[1];
    assert.ok(cache.includes("'./"+url+"'"));
    assert.match(html,/chapter.id === 'm3-2-u1-c1'/);
});
