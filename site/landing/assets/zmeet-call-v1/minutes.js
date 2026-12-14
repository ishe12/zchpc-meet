// Extract original remarks, prioritising decisions and commitments.
export function summary(rows) {
    const seen = new Set();
    const points = [];
    for (const { text } of rows) {
        const line = text.trim().replace(/\s+/g, ' ');
        const key = line.toLowerCase();
        if (seen.has(key) || !key) continue;
        seen.add(key);
        const priority = /\b(agreed|decided|approved|deadline|will|must|assigned|due|next steps?|takabvumirana|takasarudza|tinofanira|zvinofanira|nguva)\b/i.test(key);
        points.push({ line, priority, index: points.length });
    }
    return points.sort((a, b) => b.priority - a.priority).slice(0, 6)
        .sort((a, b) => a.index - b.index).map(p => '- ' + p.line).join('\n');
}

export function capture(room, events, onText, status, language = 'en') {
    if (!window.AudioWorkletNode || !window.isSecureContext) throw new Error('AudioWorklet required');
    const context = new AudioContext({ sampleRate: 16000 });
    const socket = new WebSocket('wss://' + location.host + (language === 'sn' ? '/zmeet-sn/asr' : '/zmeet-asr'));
    const sources = new Map();
    let processor, timer, stopping = false, announced = false;
    const listeners = [];
    function listen(event, fn) {
        if (!event) return;
        room.on(event, fn);
        listeners.push(() => room.off(event, fn));
    }
    function sync() {
        if (!room.isModerator()) return stop();
        if (!processor || stopping) return;
        const tracks = [...room.getLocalTracks(), ...room.getParticipants().flatMap(p => p.getTracks())]
            .filter(t => t.isAudioTrack() && !t.isMuted()).map(t => t.getTrack())
            .filter(t => t && t.readyState === 'live');
        for (const [track, source] of sources) {
            if (!tracks.includes(track)) {
                source.disconnect();
                sources.delete(track);
            }
        }
        for (const track of tracks) {
            if (sources.has(track)) continue;
            const source = context.createMediaStreamSource(new MediaStream([track]));
            source.connect(processor);
            sources.set(track, source);
        }
        const notice = language === 'sn' ? 'Shona text appears after pauses or every 25 seconds' : 'Transcribing meeting audio';
        status(sources.size ? notice : 'Waiting for unmuted audio');
    }
    function stop() {
        if (stopping) return;
        stopping = true;
        clearTimeout(timer);
        listeners.forEach(remove => remove());
        sources.forEach(source => source.disconnect());
        sources.clear();
        if (announced && room.isJoined?.()) {
            try { room.sendTextMessage('Meeting transcription stopped.'); }
            catch { /* The conference may have disconnected. */ }
        }
        if (processor && socket.readyState === WebSocket.OPEN) {
            processor.port.postMessage('flush');
            timer = setTimeout(() => socket.close(), language === 'sn' ? 35000 : 5000);
        } else socket.close();
        status('Finishing minutes');
    }
    listen(events.USER_JOINED, stop);
    for (const name of ['TRACK_ADDED', 'TRACK_REMOVED', 'TRACK_MUTE_CHANGED', 'USER_LEFT', 'USER_ROLE_CHANGED']) {
        listen(events[name], sync);
    }
    timer = setTimeout(stop, 15000);
    socket.onclose = event => {
        stop();
        clearTimeout(timer);
        context.close();
        status(event.wasClean && event.code === 1000 && announced ? 'Minutes stopped' : 'Speech service interrupted. Please retry.', true);
    };
    let draft = '';
    socket.onmessage = event => {
        const result = JSON.parse(event.data);
        if (result.text) {
            draft = '';
            onText(result.text, false);
        } else if (result.partial && result.partial !== draft) {
            draft = result.partial;
            onText(draft, true);
        }
    };
    const ready = Promise.all([context.resume(), context.audioWorklet.addModule(new URL('./pcm.js', import.meta.url)),
        new Promise(resolve => { socket.onopen = resolve; })]);
    ready.then(() => {
        if (stopping || !room.isModerator()) return stop();
        clearTimeout(timer);
        socket.send(JSON.stringify({ config: { sample_rate: context.sampleRate } }));
        processor = new AudioWorkletNode(context, 'zmeet-pcm', { channelCount: 1, channelCountMode: 'explicit' });
        processor.port.onmessage = ({ data }) => {
            if (socket.readyState !== WebSocket.OPEN) return;
            if (socket.bufferedAmount > 64000) return socket.close(4000, 'Slow connection');
            socket.send(data || '{"eof":1}');
        };
        // The processor writes silence to its output. Never replay the meeting.
        processor.connect(context.destination);
        room.sendTextMessage('Meeting transcription started with consent. Audio is processed by ZCHPC.');
        announced = true;
        sync();
    }).catch(error => {
        console.warn('Cannot start meeting audio processing', error.name);
        stop();
    });
    return stop;
}
