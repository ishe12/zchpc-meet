import { record } from './recording.js';

import { capture, summary } from './minutes.js';

(() => {
    'use strict';

    function node(tag, name, value) {
        const item = document.createElement(tag);
        if (name) item.className = name;
        if (value) item.textContent = value;
        return item;
    }

    function button(label) {
        const item = node('button', '', label);
        item.type = 'button';
        return item;
    }

    function elapsedLabel(start, at) {
        const seconds = Math.max(0, Math.floor((at - start) / 1000));
        const minutes = Math.floor(seconds / 60);
        return String(minutes).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    }

    function formatTimestamp(value) {
        if (typeof value === 'number' && Number.isFinite(value)) return value < 1e11 ? value * 1000 : value;
        return typeof value === 'string' ? Date.parse(value) : NaN;
    }

    let active;
    let subscribedStore;
    let scheduled = false;

    function mountPanel(side, session) {
        session.voice?.();
        const header = side.querySelector('.chat-header');
        const chat = side.querySelector('#chat-tab-panel');
        // Do not style a lobby, a polls-only drawer, or a route that has changed upstream.
        if (!header || !chat || header.parentElement !== side || chat.parentElement !== side) return;

        const controls = node('div', 'zmeet-call-tabs');
        controls.setAttribute('role', 'group');
        controls.setAttribute('aria-label', 'Meeting collaboration');
        const chatButton = button('Chat Room');
        const minutesButton = button('Meeting Minutes');
        chatButton.setAttribute('aria-controls', chat.id);

        const minutes = node('section', 'zmeet-minutes');
        minutes.id = 'zmeet-meeting-minutes';
        minutes.hidden = true;
        minutesButton.setAttribute('aria-controls', minutes.id);
        minutes.setAttribute('aria-label', 'Meeting Minutes');

        const tools = node('div', 'zmeet-minutes-tools');
        const label = node('label', '', 'Find words in this transcript');
        label.htmlFor = 'zmeet-minutes-query';
        const query = node('input');
        query.id = label.htmlFor;
        query.type = 'search';
        query.maxLength = 200;
        const save = button('Download minutes');
        const toggle = button('Start minutes');
        const highlights = node('details');
        const points = node('div', 'zmeet-summary');
        highlights.append(node('summary', '', 'Key remarks'), points);
        const language = node('select');
        language.setAttribute('aria-label', 'Spoken language');
        language.add(new Option('English', 'en'));
        language.add(new Option('Shona / ChiShona (beta)', 'sn'));
        language.value = session.language || 'en';
        language.onchange = () => { session.language = language.value; };
        const speech = node('details');
        const phrase = node('textarea');
        phrase.maxLength = 260;
        phrase.placeholder = 'Nyora mashoko pano';
        phrase.setAttribute('aria-label', 'Text to read in Shona');
        const speak = button('Read aloud');
        const voiceStatus = node('span');
        voiceStatus.setAttribute('role', 'status');
        speech.append(node('summary', '', 'Shona read-aloud'), phrase, speak, voiceStatus);
        speak.onclick = async () => {
            if (session.voice) return session.voice();
            const text = phrase.value.trim() || points.textContent.slice(0, 260);
            if (!text) {
                voiceStatus.textContent = 'Enter Shona text or transcribe some remarks first.';
                return;
            }
            const controller = new AbortController();
            const audio = new Audio();
            const stop = () => {
                controller.abort();
                audio.pause();
                if (audio.src) URL.revokeObjectURL(audio.src);
                session.voice = null;
                speak.textContent = 'Read aloud';
                voiceStatus.textContent = '';
            };
            session.voice = stop;
            speak.textContent = 'Cancel playback';
            voiceStatus.textContent = 'Preparing audio on ZCHPC…';
            try {
                const response = await fetch('/zmeet-sn/tts', { method: 'POST', body: text, signal: controller.signal });
                if (!response.ok) throw new Error();
                const blob = await response.blob();
                if (controller.signal.aborted) return;
                audio.src = URL.createObjectURL(blob);
                audio.onended = stop;
                voiceStatus.textContent = 'Playing on this device';
                await audio.play();
            } catch {
                if (controller.signal.aborted) return;
                stop();
                voiceStatus.textContent = 'Cannot read this text. Check your connection and try again.';
            }
        };
        const video = button('Record video');
        video.title = 'Local video, up to nine feeds and 96 MB per file';
        const videoStatus = node('div');
        videoStatus.setAttribute('role', 'status');
        video.onclick = () => {
            if (session.endVideo) return session.endVideo();
            if (active !== session || !session.conference.isModerator()) return;
            if (!confirm('Has everyone agreed? Record meeting audio and up to nine video feeds on this device. Keep this tab open. Recording stops at 96 MB or when someone joins.')) return;
            try {
                session.endVideo = record(session.conference, window.JitsiMeetJS.events.conference, (message, link) => {
                    session.endVideo = null;
                    session.videoMessage = message;
                    if (session.download) URL.revokeObjectURL(session.download.href);
                    session.download = link;
                    if (active !== session && link) setTimeout(() => URL.revokeObjectURL(link.href), 60000);
                    schedule();
                });
                session.videoMessage = 'Recording to this device. Stop before leaving.';
            } catch {
                session.videoMessage = 'Recording unavailable. Try a recent Chrome or Edge browser.';
            }
            schedule();
        };
        toggle.onclick = () => {
            if (session.stop) return session.stop();
            if (!session.conference.isModerator() || session.isActive || active !== session) return;
            if (!confirm('Has everyone agreed to transcription? ZCHPC will process unmuted meeting audio in ' + language.selectedOptions[0].text + '. Download your notes before leaving. Capture stops if someone joins.')) return;
            session.notice = 'Connecting to speech service';
            try {
                let id = crypto.randomUUID();
                session.stop = capture(session.conference, window.JitsiMeetJS.events.conference,
                    (text, interim) => {
                        accept(session, { type: 'transcription-result', message_id: id, is_interim: interim,
                            timestamp: Date.now(), participant: { name: 'Meeting audio' }, transcript: [{ text }] });
                        if (!interim) id = crypto.randomUUID();
                    },
                    (notice, done) => {
                        session.notice = language.value === 'sn' ? notice + ' | Check Shona wording before sharing.' : notice;
                        if (done) {
                            session.stop = null;
                            if (session.remarks.delete(id)) session.version++;
                        }
                        schedule();
                    }, language.value);
            } catch {
                session.notice = 'Speech capture unavailable. Use a modern HTTPS browser.';
            }
            schedule();
        };
        save.disabled = true;
        const message = node('p', 'zmeet-minutes-status');
        message.setAttribute('role', 'status');
        const log = node('ol', 'zmeet-minutes-log');
        log.setAttribute('aria-label', 'Timestamped remarks');

        const actions = node('div', 'zmeet-actions');
        actions.append(toggle, video);
        tools.append(language, actions, videoStatus, speech, highlights, label, query, save);
        minutes.append(message, tools, log);
        controls.append(chatButton, minutesButton, node('zmeet-theme'));
        header.after(controls);
        side.append(minutes);
        side.setAttribute('data-zmeet-collaboration', '');

        function selectMinutes(show) {
            session.showMinutes = show;
            side.toggleAttribute('data-zmeet-minutes-open', show);
            minutes.hidden = !show;
            chatButton.setAttribute('aria-pressed', String(!show));
            minutesButton.setAttribute('aria-pressed', String(show));
            render(session);
        }

        chatButton.addEventListener('click', () => selectMinutes(false));
        minutesButton.addEventListener('click', () => selectMinutes(true));
        query.addEventListener('input', () => render(session, true));
        save.addEventListener('click', () => {
            const rows = [...session.remarks.values()].filter(row => !row.interim)
                .sort((a, b) => a.timestamp - b.timestamp);
            if (!rows.length) return;
            const transcript = 'Key remarks\n' + summary(rows) + '\n\nTranscript\n' + rows.map(row =>
                '[' + elapsedLabel(session.started, row.timestamp) + '] ' + row.speaker + ': ' + row.text
            ).join('\n') + '\n';
            const href = URL.createObjectURL(new Blob([transcript], { type: 'text/plain;charset=utf-8' }));
            const link = node('a');
            link.href = href;
            link.download = 'zmeet-meeting-minutes.txt';
            document.body.append(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(href), 1000);
        });

        session.panel = { side, chat, log, save, toggle, video, videoStatus, language, points, highlights, query, message, version: -1 };
        selectMinutes(session.showMinutes);
    }

    function render(session, force = false) {
        if (!session.panel || !session.showMinutes) return;
        const { panel } = session;
        panel.language.disabled = Boolean(session.stop);
        panel.video.hidden = !session.endVideo && !session.conference.isModerator?.();
        const videoTitle = session.endVideo ? 'Stop recording' : 'Record video';
        if (panel.video.textContent !== videoTitle) panel.video.textContent = videoTitle;
        if (panel.lastMessage !== session.videoMessage || panel.download !== session.download) {
            panel.lastMessage = session.videoMessage;
            panel.download = session.download;
            panel.videoStatus.textContent = session.videoMessage || '';
            if (session.download && !session.endVideo) panel.videoStatus.append(' ', session.download);
        }
        panel.toggle.hidden = !session.stop && (!session.conference.isModerator?.() || session.isActive);
        const title = session.stop ? 'Stop minutes' : 'Start minutes';
        if (panel.toggle.textContent !== title) panel.toggle.textContent = title;
        const status = session.notice || (session.isActive ? (session.remarks.size ? 'Minutes active.' : 'Minutes active. Waiting for speech.')
            : session.available ? (session.remarks.size ? 'Minutes stopped.' : 'Minutes are off.')
                : 'A moderator can start minutes with everyone’s consent.');
        if (panel.message.textContent !== status) panel.message.textContent = status;
        panel.save.disabled = !session.finalCount;
        panel.query.disabled = !session.remarks.size;
        if (!force && panel.version === session.version) return;
        panel.version = session.version;
        const term = panel.query.value.trim().toLocaleLowerCase();
        const elements = document.createDocumentFragment();
        const follow = panel.log.scrollHeight - panel.log.scrollTop - panel.log.clientHeight < 72;
        const rows = [...session.remarks.values()].sort((a, b) => a.timestamp - b.timestamp);
        panel.highlights.hidden = !session.finalCount;
        panel.points.textContent = summary(rows.filter(r => !r.interim));
        // Limit mounted DOM nodes in long calls. Search and downloads still cover all remarks.
        const matches = term ? rows.filter(row => (row.text + ' ' + row.speaker + ' '
            + elapsedLabel(session.started, row.timestamp)).toLocaleLowerCase().includes(term)) : rows;
        if (matches.length > 200) elements.append(node('li', '', 'Showing the latest 200. Download for the full transcript.'));
        for (const row of matches.slice(-200)) {
            const timeLabel = elapsedLabel(session.started, row.timestamp);
            const item = node('li', row.interim ? 'zmeet-minutes-interim' : '');
            const time = node('time', '', timeLabel);
            time.dateTime = new Date(row.timestamp).toISOString();
            const words = node('div');
            words.append(node('strong', '', row.speaker),
                row.interim ? node('small', '', ' (draft)') : document.createTextNode(''),
                node('p', '', row.text));
            item.append(time, words);
            elements.append(item);
        }
        if (term && !elements.childNodes.length) elements.append(node('li', '', 'No matching remarks.'));
        panel.log.replaceChildren(elements);
        if (follow && !term) panel.log.scrollTop = panel.log.scrollHeight;
    }

    function accept(session, data) {
        if (active !== session || data?.type !== 'transcription-result') return;
        const id = data.message_id;
        const text = data.transcript?.[0]?.text;
        const timestamp = formatTimestamp(data.timestamp);
        if (typeof id !== 'string' || !id || id.length > 160 || typeof text !== 'string'
            || !text.trim() || text.length > 15000 || !Number.isFinite(timestamp)
            || Math.abs(Date.now() - timestamp) > 86400000) return;
        const before = session.remarks.get(id);
        if (before && !before.interim) return;
        const origin = data.participant;
        const name = typeof origin?.name === 'string' && origin.name.trim() ? origin.name.trim().slice(0, 180)
            : typeof origin?.id === 'string' ? session.conference.getParticipantById?.(origin.id)?.getDisplayName?.()
                : null;
        const interim = data.is_interim === true;
        session.remarks.set(id, { speaker: name || 'Unknown speaker', text, timestamp, interim });
        if (!interim) session.finalCount++;
        session.version++;
        schedule();
    }

    function openSession(conference, startedAt) {
        const events = window.JitsiMeetJS.events.conference;
        const session = {
            conference,
            started: formatTimestamp(startedAt) || Date.now(),
            available: false,
            isActive: false,
            remarks: new Map(),
            finalCount: 0,
            version: 0,
            showMinutes: false,
            opened: false
        };

        const endpoint = (participant, payload) => {
            if (participant?.isHidden?.()) accept(session, payload);
        };
        const nonParticipant = (id, payload) => {
            if (id === 'transcriber') accept(session, payload);
        };
        conference.on(events.ENDPOINT_MESSAGE_RECEIVED, endpoint);
        conference.on(events.NON_PARTICIPANT_MESSAGE_RECEIVED, nonParticipant);
        session.detach = () => {
            session.stop?.();
            session.voice?.();
            session.endVideo?.();
            if (session.download) URL.revokeObjectURL(session.download.href);
            conference.off(events.ENDPOINT_MESSAGE_RECEIVED, endpoint);
            conference.off(events.NON_PARTICIPANT_MESSAGE_RECEIVED, nonParticipant);
        };

        return session;
    }

    function sync() {
        scheduled = false;
        const layout = document.getElementById('layout_wrapper');
        const stage = document.getElementById('videoconference_page');

        const store = window.APP?.store;
        if (store && subscribedStore !== store) {
            subscribedStore = store;
            let previous = [];
            store.subscribe(() => {
                const state = store.getState();
                const next = [state['features/base/conference']?.conference, state['features/transcribing']?.isTranscribing,
                    state['features/chat']?.isOpen, state['features/base/participants']?.local?.role];
                if (next.some((value, i) => value !== previous[i])) schedule();
                previous = next;
            });
        }
        const state = store?.getState();
        const conferenceState = state?.['features/base/conference'];
        const room = conferenceState?.conference;
        const toolbar = stage?.querySelector(':scope > #new-toolbox');
        if (!room || !layout || !stage || stage.querySelector('.premeeting-screen')
            || !window.JitsiMeetJS?.events?.conference) {
            if (active) {
                active.detach();
                active = undefined;
            }
            layout?.removeAttribute('data-zmeet-call');
            stage?.removeAttribute('data-zmeet-call-stage');
            return;
        }
        if (active?.conference !== room) {
            active?.detach();
            active = openSession(room, conferenceState.conferenceTimestamp);
        }
        const session = active;
        const config = state['features/base/config'];
        session.available = config?.transcription?.enabled === true || config?.transcribingEnabled === true;
        session.isActive = Boolean(state['features/transcribing']?.isTranscribing);
        layout.setAttribute('data-zmeet-call', '');
        stage.setAttribute('data-zmeet-call-stage', '');

        const info = stage.querySelector('.details-container');
        if (info) {
            let badge = info.querySelector('.zmeet-minutes-badge');
            if (!badge) {
                badge = node('span', 'zmeet-minutes-badge', 'Minutes active');
                badge.setAttribute('role', 'status');
                badge.hidden = true;
                info.append(badge);
            }
            const badgeTitle = session.endVideo ? 'Recording video' : 'Minutes active';
            if (badge.textContent !== badgeTitle) badge.textContent = badgeTitle;
            badge.hidden = !session.isActive && !session.stop && !session.endVideo;
        }

        // The native toolbar button manages chat state, available devices, and responsive behavior.
        if (toolbar && !session.opened) {
            const open = toolbar.querySelector('.toolbox-button[aria-label="Open chat"]');
            if (open && window.matchMedia('(min-width: 1000px)').matches && !state['features/chat']?.isOpen) {
                session.opened = true;
                open.click();
            } else if (state['features/chat']?.isOpen) {
                session.opened = true;
            }
        }
        const side = layout.querySelector(':scope > #sideToolbarContainer');
        const chat = side?.querySelector('#chat-tab-panel');
        // Jitsi remounts the native Chat tab if the drawer is closed or another Jitsi tab is selected.
        if (side && chat && (session.panel?.side !== side || session.panel.chat !== chat)) {
            side.querySelector('.zmeet-call-tabs')?.remove();
            side.querySelector('.zmeet-minutes')?.remove();
            mountPanel(side, session);
        }
        if (!session.panel || session.panel.side.isConnected) render(session);
    }

    function schedule() {
        if (!scheduled) {
            scheduled = true;
            requestAnimationFrame(sync);
        }
    }

    const root = document.getElementById('react') ?? document.body;
    new MutationObserver(records => {
        if (records.some(record => !record.target.closest?.('.zmeet-minutes'))) schedule();
    }).observe(root, { childList: true, subtree: true });
    schedule();
})();
