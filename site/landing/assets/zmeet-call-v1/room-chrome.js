(() => {
    'use strict';

    let current;
    let frame = 0;
    let store;
    let previous = [];

    function node(tag, name, value) {
        const item = document.createElement(tag);
        if (name) item.className = name;
        if (value) item.textContent = value;
        return item;
    }

    function mountHeader(stage) {
        const header = node('header', 'vox-room-header');
        const name = node('h1', 'vox-room-title');
        const participantCount = node('span', 'vox-room-count');
        const actions = node('div', 'vox-room-actions');
        const copy = node('button', 'vox-room-copy', 'Copy link');
        const leave = node('button', 'vox-room-leave', 'Leave');
        const feedback = node('output', 'vox-room-feedback');
        feedback.setAttribute('role', 'status');
        copy.type = leave.type = 'button';
        copy.addEventListener('click', async () => {
            const url = new URL(location.pathname, location.origin).href;
            try {
                await navigator.clipboard.writeText(url);
                feedback.textContent = 'Meeting link copied.';
            } catch {
                const field = node('input', 'vox-room-link');
                field.value = url;
                field.readOnly = true;
                field.setAttribute('aria-label', 'Meeting link');
                feedback.replaceChildren(field);
                field.focus();
                field.select();
            }
        });
        leave.addEventListener('click', () => {
            // Use the native hang-up control so the moderator menu and leave flow stay intact.
            const native = stage.querySelector('#new-toolbox [aria-label="Leave the meeting"], #new-toolbox #hangup-button');
            if (native) native.click();
            else window.APP?.conference?.hangup(true);
        });
        actions.append(copy, leave, feedback);
        header.append(name, participantCount, actions);
        stage.prepend(header);
        return { header, name, participantCount };
    }

    function render() {
        frame = 0;
        const stage = document.getElementById('videoconference_page');
        const nextStore = window.APP?.store;
        if (nextStore && store !== nextStore) {
            store = nextStore;
            store.subscribe(() => {
                const state = store.getState();
                const conference = state['features/base/conference'];
                const next = [conference?.conference, conference?.subject,
                    state['features/base/participants']?.remote?.size];
                if (next.some((value, index) => value !== previous[index])) schedule();
                previous = next;
            });
        }
        const state = store?.getState();
        const conferenceState = state?.['features/base/conference'];
        const room = conferenceState?.conference;
        if (!room || !stage || stage.querySelector('.premeeting-screen')) {
            current?.header.remove();
            current = undefined;
            return;
        }
        const chrome = current?.header.parentElement === stage ? current : mountHeader(stage);
        current = chrome;
        const caption = conferenceState.subject || room.getName?.() || 'VoxMeet meeting';
        const count = (state['features/base/participants']?.remote?.size ?? 0) + 1;
        const countLabel = count === 1 ? '1 participant' : `${count} participants`;
        if (chrome.name.textContent !== caption) chrome.name.textContent = caption;
        if (chrome.participantCount.textContent !== countLabel) chrome.participantCount.textContent = countLabel;
    }

    function schedule() {
        if (!frame) frame = requestAnimationFrame(render);
    }

    new MutationObserver(schedule).observe(document.getElementById('react') ?? document.body, {
        childList: true, subtree: true
    });
    schedule();
})();
