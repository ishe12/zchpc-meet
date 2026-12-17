
(() => {
    const account = document.getElementById('zmeet-account');
    const form = document.getElementById('zmeet-account-form');
    const email = document.getElementById('zmeet-account-email');
    const password = document.getElementById('zmeet-account-password');
    const feedback = document.getElementById('zmeet-account-feedback');
    const send = document.getElementById('zmeet-account-submit');
    const switchMode = document.getElementById('zmeet-account-switch');
    const roomDialog = document.getElementById('zmeet-modal');
    const roomForm = document.getElementById('zmeet-modal-form');
    const leaveAccount = document.getElementById('zmeet-account-signout');
    let mode = 'register';
    let opener;
    let focusTarget;
    let checking = false;
    let replaying = false;
    let signedInRoom = false;

    async function post(action, data = {}) {
        const response = await fetch('/landing/account-api/' + action, {
            method: 'POST',
            credentials: 'same-origin',
            referrerPolicy: 'strict-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const result = await response.json();
        if (!response.ok) {
            const error = new Error(result.message ?? 'VoxMeet accounts are temporarily unavailable.');
            error.status = response.status;
            throw error;
        }
        return result;
    }

    function message(text = '', isError = false) {
        feedback.textContent = text;
        feedback.hidden = !text;
        feedback.toggleAttribute('data-error', isError);
    }

    function setMode(next) {
        mode = next;
        const register = mode === 'register';
        document.getElementById('zmeet-account-title').textContent = register
            ? 'Create your VoxMeet account' : 'Sign in to VoxMeet';
        document.getElementById('zmeet-account-description').textContent = register
            ? 'Create an account to start your meeting.' : 'Sign in to start your meeting.';
        document.getElementById('zmeet-account-switch-description').textContent = register
            ? 'Already have an account?' : 'New to VoxMeet?';
        switchMode.textContent = register ? 'Sign in' : 'Create account';
        send.textContent = register ? 'Create account' : 'Sign in';
        password.autocomplete = register ? 'new-password' : 'current-password';
        password.minLength = register ? 15 : 1;
        password.value = '';
        password.placeholder = register ? 'At least 15 characters' : 'Your password';
        message();
    }

    function openCard(next = 'register') {
        setMode(next);
        if (!account.open) account.showModal();
        email.focus();
    }

    function continueToRoom() {
        if (!opener) return;
        if (account.open) account.close();
        replaying = true;
        try {
            opener.click();
        } finally {
            replaying = false;
        }
    }

    // Continue through VoxMeet's existing dialog after the account check.
    document.addEventListener('click', async event => {
        const trigger = event.target.closest?.('[data-open-modal]');
        if (!trigger) return;
        if (replaying) {
            signedInRoom = true;
            leaveAccount.hidden = false;
            return;
        }
        const signIn = trigger.dataset.openModal === 'account-signin';
        if (trigger.dataset.openModal !== 'start' && !signIn) {
            signedInRoom = false;
            leaveAccount.hidden = true;
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        if (checking) return;

        opener = trigger;
        const menuToggle = document.getElementById('mobile-menu-btn');
        focusTarget = trigger.closest('#mobile-menu-panel') ? menuToggle : trigger;
        if (focusTarget === menuToggle && menuToggle.getAttribute('aria-expanded') === 'true') menuToggle.click();

        checking = true;
        trigger.setAttribute('aria-busy', 'true');
        try {
            const session = await post('session');
            if (session.signedIn) continueToRoom();
            else openCard(signIn ? 'login' : 'register');
        } catch {
            openCard(signIn ? 'login' : 'register');
            message('VoxMeet accounts are temporarily unavailable. Try again shortly.', true);
        } finally {
            checking = false;
            trigger.removeAttribute('aria-busy');
        }
    }, true);

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (send.disabled) return;
        const action = mode;
        send.disabled = switchMode.disabled = true;
        send.textContent = action === 'register' ? 'Creating account…' : 'Signing in…';
        form.setAttribute('aria-busy', 'true');
        message();
        try {
            const result = await post(action, { email: email.value.trim(), password: password.value });
            if (!result.signedIn) throw new Error('VoxMeet could not sign you in.');
            password.value = '';
            if (account.open) continueToRoom();
        } catch (error) {
            if (account.open) {
                message(error.status ? error.message : 'VoxMeet accounts are temporarily unavailable. Try again shortly.', true);
            }
        } finally {
            form.removeAttribute('aria-busy');
            send.disabled = switchMode.disabled = false;
            send.textContent = mode === 'register' ? 'Create account' : 'Sign in';
        }
    });

    roomForm.addEventListener('submit', async event => {
        if (!signedInRoom) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const submit = document.getElementById('modal-submit-btn');
        const field = document.getElementById('modal-room');
        const roomFeedback = document.getElementById('modal-feedback');
        if (submit.disabled) return;
        submit.disabled = true;
        submit.setAttribute('aria-busy', 'true');
        roomFeedback.hidden = true;
        try {
            const result = await post('start', { room: field.value });
            if (!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(result.room ?? '')) throw new Error('Invalid room response.');
            window.location.assign('/' + encodeURIComponent(result.room));
        } catch (error) {
            if (error.status === 401) {
                roomDialog.close();
                openCard('login');
                message('Your session expired. Sign in to continue.', true);
            } else {
                roomFeedback.textContent = error.status ? error.message : 'Unable to start the meeting. Try again shortly.';
                roomFeedback.hidden = false;
            }
        } finally {
            submit.disabled = false;
            submit.removeAttribute('aria-busy');
        }
    }, true);

    switchMode.addEventListener('click', () => {
        setMode(mode === 'register' ? 'login' : 'register');
        email.focus();
    });

    document.getElementById('zmeet-account-close').addEventListener('click', () => account.close());
    account.addEventListener('close', () => {
        password.value = '';
        if (!roomDialog.open) focusTarget?.focus();
    });

    leaveAccount.addEventListener('click', async () => {
        leaveAccount.disabled = true;
        try {
            await post('logout');
            signedInRoom = false;
            roomDialog.close();
            openCard('login');
            message('Signed out of VoxMeet.');
        } catch {
            const roomFeedback = document.getElementById('modal-feedback');
            roomFeedback.textContent = 'Unable to sign out. Try again shortly.';
            roomFeedback.hidden = false;
        } finally {
            leaveAccount.disabled = false;
        }
    });
})();
