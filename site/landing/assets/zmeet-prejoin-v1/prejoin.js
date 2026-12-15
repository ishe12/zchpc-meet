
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

    function buildHeader() {
        const header = element('header', 'zmeet-prep-header');
        const brand = element('div', 'zmeet-prep-brand');
        const mark = element('img');
        mark.src = '/landing/favicon.png';
        mark.alt = '';
        mark.width = mark.height = 36;
        brand.append(mark, document.createTextNode('ZMeet'), element('span', '', 'by ZCHPC'));
        header.append(brand, element('zmeet-theme'));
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
        const copy = element('button', '', 'Copy link');
        copy.type = 'button';
        const status = element('p', 'zmeet-prep-feedback');
        status.setAttribute('role', 'status');

        copy.addEventListener('click', async () => {
            copy.disabled = true;
            try {
                await navigator.clipboard.writeText(link);
                status.textContent = 'Meeting link copied.';
            } catch {
                field.focus();
                field.select();
                status.textContent = 'Copy the selected link with your browser or keyboard.';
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
                    await navigator.share({ title: 'Join my ZMeet meeting', url: link });
                    status.textContent = 'Invite shared.';
                } catch (error) {
                    if (error.name !== 'AbortError') status.textContent = 'Sharing is unavailable. Use Copy link.';
                } finally {
                    share.disabled = false;
                }
            });
            actions.append(share);
        }
        card.append(label, field, actions, status);
        return card;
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
        const room = setup.querySelector('h1')?.nextElementSibling;
        if (room?.tagName === 'SPAN') room.setAttribute('data-prep-room-name', '');

        const name = form.querySelector('#premeeting-name-input');
        if (name) {
            const nameLabel = element('label', 'zmeet-prep-name-label', name.getAttribute('aria-label') || 'Your display name');
            nameLabel.htmlFor = name.id;
            form.prepend(nameLabel);
        }

        preview.append(element('span', 'zmeet-prep-preview-label', 'Camera preview'));
        setup.insertBefore(buildInvite(), form);
        screen.prepend(buildHeader());
        screen.setAttribute('data-zmeet-prep', '');
    }

    const app = document.getElementById('react') ?? document.body;
    const observer = new MutationObserver(decorate);
    observer.observe(app, { childList: true, subtree: true });
    decorate();
})();
