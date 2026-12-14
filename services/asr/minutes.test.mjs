import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { summary } from '../../site/landing/assets/zmeet-call-v1/minutes.js';

test('key remarks deduplicate speech and keep late decisions', () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ text: 'remark ' + i }));
    rows.push({ text: 'Approved Friday' }, { text: '  approved friday ' });
    const lines = summary(rows).split('\n');
    assert.equal(lines.length, 6);
    assert.equal(lines.at(-1), '- Approved Friday');
    assert.equal(summary([]), '');
});

test('worklet clips PCM, batches 100 ms and flushes the partial frame', () => {
    let Processor;
    const messages = [];
    runInNewContext(readFileSync(new URL('../../site/landing/assets/zmeet-call-v1/pcm.js', import.meta.url), 'utf8'), {
        AudioWorkletProcessor: class { port = { postMessage: data => messages.push(data && [...data]) }; },
        registerProcessor: (_, cls) => Processor = cls
    });
    const processor = new Processor();
    processor.process([[new Float32Array(1600).fill(1.5)]]);
    processor.process([[[-1.5, 0, .5]]]);
    processor.port.onmessage();
    assert.equal(messages[0].length, 1600);
    assert.equal(messages[0][0], 32767);
    assert.deepEqual(messages.slice(1), [[-32768, 0, 16384], null]);
});
