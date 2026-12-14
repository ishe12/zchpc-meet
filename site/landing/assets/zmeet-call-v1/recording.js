// Only the mixed output tracks belong to the recorder. Jitsi owns the inputs.
export function record(room, events, update) {
    const mimeType = ['video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm']
        .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('No video encoder');
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d', { alpha: false });
    const audio = new AudioContext();
    const mix = audio.createMediaStreamDestination();
    const output = canvas.captureStream(8);
    output.addTrack(mix.stream.getAudioTracks()[0]);
    const inputs = new Map();
    const owned = new WeakSet();
    const listeners = [];
    const chunks = [];
    let recorder, timer, bytes = 0, stopped = false, announced = false;
    let reason = '';

    function listen(event, handler) {
        if (!event) return;
        room.on(event, handler);
        listeners.push(() => room.off(event, handler));
    }
    function release(source) {
        if (source instanceof HTMLVideoElement) {
            if (!owned.has(source)) return;
            source.pause();
            source.srcObject = null;
        } else source.disconnect();
    }
    function sync() {
        if (stopped) return;
        if (!room.isModerator()) return stop('Moderator changed.');
        const tracks = [...room.getLocalTracks(), ...room.getParticipants().flatMap(p => p.getTracks())]
            .filter(t => !t.isMuted() && t.getTrack()?.readyState === 'live')
            .sort((a, b) => Number(b.getVideoType?.() === 'desktop') - Number(a.getVideoType?.() === 'desktop'));
        let videos = 0;
        const live = new Set(tracks.filter(t => t.isAudioTrack() || ++videos <= 9).map(t => t.getTrack()));
        for (const [track, source] of inputs) {
            if (!live.has(track)) {
                release(source);
                inputs.delete(track);
            }
        }
        for (const track of live) {
            if (inputs.has(track)) continue;
            const stream = new MediaStream([track]);
            if (track.kind === 'audio') {
                const source = audio.createMediaStreamSource(stream);
                source.connect(mix);
                inputs.set(track, source);
            } else {
                // Reuse already-playing Jitsi elements when the exact live track matches.
                const playing = [...document.querySelectorAll('video')].find(v =>
                    v.isConnected && !v.paused && v.videoWidth && v.srcObject?.getVideoTracks?.()[0] === track);
                if (playing) {
                    inputs.set(track, playing);
                    continue;
                }
                const video = document.createElement('video');
                owned.add(video);
                video.muted = video.playsInline = true;
                video.srcObject = stream;
                inputs.set(track, video);
                video.play().catch(() => {
                    if (inputs.has(track)) stop('Video playback failed.');
                });
            }
        }
    }
    function draw() {
        const tiles = [];
        for (const [track, video] of inputs) {
            if (track.kind !== 'video') continue;
            if (!owned.has(video) && (!video.isConnected || video.paused ||
                    video.srcObject?.getVideoTracks?.()[0] !== track)) {
                inputs.delete(track);
                sync();
                return;
            }
            if (video.videoWidth) tiles.push(video);
        }
        ctx.fillStyle = '#0a101a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (!tiles.length) {
            ctx.fillStyle = 'white';
            ctx.font = '24px sans-serif';
            ctx.fillText('ZMeet | Audio only', 32, 60);
        }
        const cols = Math.ceil(Math.sqrt(tiles.length));
        const w = canvas.width / cols, h = canvas.height / Math.ceil(tiles.length / cols);
        tiles.forEach((v, i) => {
            const scale = Math.min(w / v.videoWidth, h / v.videoHeight);
            const width = scale * v.videoWidth, height = scale * v.videoHeight;
            ctx.drawImage(v, (i % cols) * w + (w - width) / 2,
                Math.floor(i / cols) * h + (h - height) / 2, width, height);
        });
    }
    function stop(message = '') {
        if (stopped) return;
        stopped = true;
        reason = message;
        clearInterval(timer);
        listeners.forEach(remove => remove());
        if (recorder?.state === 'recording') recorder.stop();
        inputs.forEach(release);
        inputs.clear();
        output.getTracks().forEach(track => track.stop());
        audio.close();
        if (announced && room.isJoined?.()) {
            try { room.sendTextMessage('Local video recording stopped.'); } catch { /* disconnected */ }
        }
    }
    try {
        recorder = new MediaRecorder(output, { mimeType, videoBitsPerSecond: 550000, audioBitsPerSecond: 64000 });
        recorder.ondataavailable = ({ data }) => {
            if (!data.size) return;
            chunks.push(data);
            bytes += data.size;
            if (bytes >= 96 * 1024 * 1024) stop('Device buffer limit reached. Start a new recording to continue.');
        };
        recorder.onerror = () => stop('Encoding interrupted. Check the file.');
        recorder.onstop = () => {
            stop();
            if (!bytes) return update('Recording empty. Please retry.', null);
            const file = new Blob(chunks, { type: mimeType });
            chunks.length = 0;
            const url = URL.createObjectURL(file);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'ZMeet-' + Date.now() + (mimeType.includes('webm') ? '.webm' : '.mp4');
            link.textContent = 'Save video again';
            link.click();
            update((reason + ' Check your downloads.').trim(), link);
        };
        listen(events.USER_JOINED, () => stop('Someone joined. Confirm consent again.'));
        for (const key of ['TRACK_ADDED', 'TRACK_REMOVED', 'TRACK_MUTE_CHANGED', 'USER_LEFT', 'USER_ROLE_CHANGED']) {
            listen(events[key], sync);
        }
        sync();
        draw();
        timer = setInterval(draw, 125);
        room.sendTextMessage('Local video recording started with consent.');
        announced = true;
        recorder.start(1000);
        audio.resume().catch(() => stop('Audio unavailable.'));
        return stop;
    } catch (error) {
        stop();
        throw error;
    }
}
