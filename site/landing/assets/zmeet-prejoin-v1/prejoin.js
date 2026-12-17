
(() => {
    'use strict';

    const screenSelector = '.premeeting-screen';
    const joinSelector = '[data-testid="prejoin.screen"]';

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function buildHeader(roomName) {
        const header = element('header', 'zmeet-prep-header');
        const heading = element('div', 'vox-lobby-heading');
        const brand = element('a', 'zmeet-prep-brand');
        brand.href = '/';
        brand.setAttribute('aria-label', 'VoxMeet home');
        const mark = element('img');
        mark.src = '/landing/favicon.png';
        mark.alt = '';
        mark.width = mark.height = 36;
        brand.append(mark, document.createTextNode('VoxMeet'));
        heading.append(brand, element('span', 'vox-lobby-room', roomName));
        const actions = buildInvite();
        const leave = element('a', 'vox-lobby-leave', 'Leave');
        leave.href = '/';
        actions.querySelector('.zmeet-prep-actions').append(leave);
        header.append(heading, element('zmeet-theme'), actions);
        return header;
    }

    function buildInvite() {
        const roomUrl = new URL(location.origin);
        roomUrl.pathname = location.pathname;
        const link = roomUrl.href;
        const card = element('section', 'zmeet-prep-invite');
        const label = element('label', 'zmeet-prep-link-label', 'Meeting link');
        const field = element('input');
        field.id = 'zmeet-prep-link';
        label.htmlFor = field.id;
        field.readOnly = true;
        field.value = link;

        const actions = element('div', 'zmeet-prep-actions');
        const copy = element('button', '', 'Copy invite');
        copy.type = 'button';
        const status = element('p', 'zmeet-prep-feedback');
        status.setAttribute('role', 'status');

        copy.addEventListener('click', async () => {
            copy.disabled = true;
            try {
                await navigator.clipboard.writeText(link);
                status.textContent = 'Meeting link copied.';
            } catch {
                card.classList.add('vox-show-invite');
                field.focus();
                field.select();
                status.textContent = 'Copy the selected meeting link.';
            } finally {
                copy.disabled = false;
            }
        });
        actions.append(copy);

        if (typeof navigator.share === 'function') {
            const share = element('button', '', 'Share invite');
            share.type = 'button';
            share.addEventListener('click', async () => {
                share.disabled = true;
                try {
                    await navigator.share({ title: 'Join my VoxMeet meeting', url: link });
                    status.textContent = 'Invite shared.';
                } catch (error) {
                    if (error.name !== 'AbortError') status.textContent = 'Sharing is unavailable. Use Copy invite.';
                } finally {
                    share.disabled = false;
                }
            });
            actions.append(share);
        }
        card.append(label, field, actions, status);
        return card;
    }

    function buildSpeakerCheck() {
        const row = element('div', 'vox-lobby-speaker');
        const button = element('button', '', 'Test speaker');
        const feedback = element('span', '', '');
        feedback.setAttribute('role', 'status');
        button.type = 'button';
        button.addEventListener('click', async () => {
            button.disabled = true;
            let audio;
            try {
                const Audio = window.AudioContext || window.webkitAudioContext;
                if (!Audio) throw new Error('Audio playback is unavailable');
                audio = new Audio();
                await audio.resume();
                const device = window.JitsiMeetJS?.mediaDevices?.getAudioOutputDevice?.();
                if (device && device !== 'default' && typeof audio.setSinkId === 'function') {
                    await audio.setSinkId(device);
                }
                const tone = audio.createOscillator();
                const gain = audio.createGain();
                tone.frequency.value = 660;
                const now = audio.currentTime;
                gain.gain.setValueAtTime(.001, now);
                gain.gain.linearRampToValueAtTime(.14, now + .045);
                gain.gain.exponentialRampToValueAtTime(.001, now + .35);
                tone.connect(gain).connect(audio.destination);
                await new Promise(resolve => {
                    tone.addEventListener('ended', resolve, { once: true });
                    feedback.textContent = device && device !== 'default' && typeof audio.setSinkId !== 'function'
                        ? 'Playing through the browser default speaker.'
                        : 'Playing test tone.';
                    tone.start();
                    tone.stop(now + .36);
                });
                feedback.textContent = 'Speaker test complete.';
            } catch {
                feedback.textContent = 'Speaker test unavailable. Check your audio output settings.';
            } finally {
                if (audio && audio.state !== 'closed') await audio.close().catch(() => {});
                button.disabled = false;
            }
        });
        row.append(button, feedback);
        return row;
    }

    function decorate() {
        const screen = document.querySelector(screenSelector);
        if (!screen || screen.hasAttribute('data-zmeet-prep')) return;

        const form = screen.querySelector(joinSelector);
        const preview = screen.querySelector('#preview');
        const toolbar = screen.querySelector('#new-toolbox');
        const setup = form?.parentElement;
        const controls = setup?.parentElement;
        const content = controls?.parentElement;
        const wrapper = content?.parentElement;
        // Preserve the stock layout if an upstream release changes its structure.
        if (!preview || !toolbar || !setup || !controls || !content || !wrapper
            || preview.parentElement !== screen || toolbar.parentElement !== controls
            || wrapper.parentElement !== screen) return;

        for (const node of [controls, content, wrapper]) node.setAttribute('data-prep-layout', '');
        setup.setAttribute('data-prep-setup', '');
        toolbar.setAttribute('data-prep-toolbar', '');
        const status = toolbar.nextElementSibling;
        if (status) status.setAttribute('data-prep-status', '');
        const title = setup.querySelector('h1');
        const room = title?.nextElementSibling;
        if (room?.tagName === 'SPAN') room.setAttribute('data-prep-room-name', '');

        const name = form.querySelector('#premeeting-name-input');
        if (name) {
            const nameLabel = element('label', 'zmeet-prep-name-label', name.getAttribute('aria-label') || 'Your display name');
            nameLabel.htmlFor = name.id;
            form.prepend(nameLabel);
        }

        preview.append(element('span', 'zmeet-prep-preview-label', 'You'));
        setup.insertBefore(buildSpeakerCheck(), form);
        const join = form.querySelector('[data-testid="prejoin.joinMeeting"]');
        if (join && typeof window.APP?.conference?.muteVideo === 'function') {
            const withoutCamera = element('button', 'vox-join-without-camera', 'Join without camera');
            withoutCamera.type = 'button';
            withoutCamera.addEventListener('click', () => {
                const currentJoin = form.querySelector('[data-testid="prejoin.joinMeeting"]');
                if (!currentJoin || currentJoin.getAttribute('aria-disabled') === 'true') {
                    name?.focus();
                    return;
                }
                window.APP.conference.muteVideo(true);
                currentJoin.click();
            });
            form.append(withoutCamera);
        }
        if (title) title.hidden = true;
        setup.prepend(element('h1', 'vox-lobby-title', 'Ready to join?'));
        screen.prepend(buildHeader(room?.textContent?.trim() || 'Meeting lobby'));
        screen.setAttribute('data-zmeet-prep', '');
    }

    const app = document.getElementById('react') ?? document.body;
    const observer = new MutationObserver(decorate);
    observer.observe(app, { childList: true, subtree: true });
    decorate();
})();
