import test from 'node:test';
import assert from 'node:assert/strict';
import { record } from '../../site/landing/assets/zmeet-call-v1/recording.js';
import { summary } from '../../site/landing/assets/zmeet-call-v1/minutes.js';

test('Shona decisions take priority', () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ text: 'Nyaya ' + i }));
    rows.push({ text: 'Takabvumirana kutanga mangwana' });
    assert.match(summary(rows), /Takabvumirana/);
});

test('joining stops recording and releases mixed tracks only', async () => {
    const handlers = new Map();
    const messages = [];
    let released = 0;
    let saved = false;
    const track = { kind: 'audio', readyState: 'live', stop: () => assert.fail('Jitsi owns this track') };
    const output = { addTrack() {}, getTracks: () => [{ stop: () => released++ }] };
    const room = {
        isModerator: () => true, isJoined: () => true,
        getLocalTracks: () => [{ getTrack: () => track, isMuted: () => false, isAudioTrack: () => true }],
        getParticipants: () => [], sendTextMessage: msg => messages.push(msg),
        on: (name, cb) => handlers.set(name, cb), off: name => handlers.delete(name)
    };
    globalThis.document = { createElement: tag => tag === 'a' ? { click: () => saved = true } : {
        captureStream: () => output, getContext: () => ({ fillRect() {}, fillText() {} })
    } };
    globalThis.HTMLVideoElement = class {};
    globalThis.MediaStream = class {};
    globalThis.AudioContext = class {
        createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{}] } }; }
        createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
        close() {}
        async resume() {}
    };
    globalThis.MediaRecorder = class {
        static isTypeSupported() { return true; }
        start() { this.state = 'recording'; }
        stop() {
            this.state = 'inactive';
            this.ondataavailable({ data: new Blob(['test']) });
            queueMicrotask(() => this.onstop());
        }
    };
    let notice;
    const stop = record(room, { USER_JOINED: 'join' }, (msg, link) => {
        notice = msg;
        URL.revokeObjectURL(link.href);
    });
    handlers.get('join')();
    stop();
    await Promise.resolve();
    assert.equal(handlers.size, 0);
    assert.equal(released, 1);
    assert.equal(messages.length, 2);
    assert.match(notice, /joined/);
    assert.equal(saved, true);
});
