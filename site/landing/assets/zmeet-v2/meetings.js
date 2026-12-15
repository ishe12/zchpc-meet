
(() => {
  const allowedRoom = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
  const reserved = new Set(['api', '_api', 'landing', 'landing-api', 'http-bind', 'xmpp-websocket',
    'colibri-ws', 'libs', 'css', 'sounds', 'fonts', 'images', 'static', 'lang', 'oauth', 'health']);
  const productionOrigin = 'https://meet.zchpc.ac.zw';
  const join = document.getElementById('hero-room-form');
  const dialog = document.getElementById('zmeet-modal');
  const host = document.getElementById('zmeet-modal-form');
  const joinInput = document.getElementById('hero-room-input');
  const pasteButton = document.getElementById('join-paste-btn');
  const pasteStatus = document.getElementById('join-paste-status');
  const hostInput = document.getElementById('modal-room');
  const joinButton = document.getElementById('join-meeting-btn');
  const hostButton = document.getElementById('modal-submit-btn');
  const joinFeedback = document.getElementById('join-feedback');
  const hostFeedback = document.getElementById('modal-feedback');
  let opener;

  function parseRoom(value, allowLink) {
    let room = value.trim();
    if (allowLink && /^(https?:\/\/|\/)/i.test(room)) {
      if (room.startsWith('//')) return null;
      try {
        const url = new URL(room, window.location.origin);
        if (url.origin !== window.location.origin && url.origin !== productionOrigin) return null;
        if (url.username || url.password) return null;
        if (!/^\/[^/]+\/?$/.test(url.pathname)) return null;
        room = decodeURIComponent(url.pathname.replace(/^\/|\/$/g, ''));
      } catch {
        return null;
      }
    }
    return allowedRoom.test(room) && !reserved.has(room.toLowerCase()) ? room.toLowerCase() : null;
  }

  function setFeedback(input, message, text = '') {
    message.textContent = text;
    message.hidden = !text;
    input.setAttribute('aria-invalid', String(Boolean(text)));
    if (text) input.focus();
  }

  function navigate(room, button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    window.location.assign('/' + encodeURIComponent(room));
  }

  pasteButton?.addEventListener('click', async () => {
    const originalValue = joinInput.value;
    pasteStatus.textContent = '';
    pasteButton.disabled = true;
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (joinInput.value !== originalValue || joinButton.disabled) return;
      if (text.length > joinInput.maxLength) {
        pasteStatus.textContent = 'That clipboard text is too long. Copy the room code or meeting link.';
        return;
      }
      if (!text) {
        pasteStatus.textContent = 'Your clipboard is empty.';
        return;
      }
      joinInput.value = text;
      setFeedback(joinInput, joinFeedback);
      pasteStatus.textContent = 'Pasted from clipboard.';
    } catch {
      pasteStatus.textContent = 'Clipboard access is unavailable. Paste directly into the field.';
    } finally {
      pasteButton.disabled = false;
      if (!joinButton.disabled) joinInput.focus();
    }
  });

  if (pasteStatus) joinInput.addEventListener('input', () => { pasteStatus.textContent = ''; });

  join.addEventListener('submit', event => {
    event.preventDefault();
    const room = parseRoom(joinInput.value, true);
    if (!room) {
      setFeedback(joinInput, joinFeedback, 'Enter a ZMeet room code or a meeting link from meet.zchpc.ac.zw.');
      return;
    }
    navigate(room, joinButton);
  });

  host.addEventListener('submit', event => {
    event.preventDefault();
    const room = hostInput.value.trim() ? parseRoom(hostInput.value, false) : 'zmeet-' + crypto.randomUUID();
    if (!room) {
      setFeedback(hostInput, hostFeedback, 'Use up to 80 letters, numbers, hyphens or underscores. Start with a letter or number.');
      return;
    }
    navigate(room, hostButton);
  });

  for (const [input, feedback] of [[joinInput, joinFeedback], [hostInput, hostFeedback]]) {
    input.addEventListener('input', () => setFeedback(input, feedback));
  }

  document.querySelectorAll('[data-open-modal]').forEach(button => {
    button.addEventListener('click', () => {
      const signingIn = button.dataset.openModal === 'signin';
      const menuToggle = document.getElementById('mobile-menu-btn');
      const fromMobileMenu = button.closest('#mobile-menu-panel');
      opener = fromMobileMenu ? menuToggle : button;
      if (fromMobileMenu && menuToggle.getAttribute('aria-expanded') === 'true') menuToggle.click();
      host.reset();
      setFeedback(hostInput, hostFeedback);
      document.getElementById('modal-title').textContent = signingIn ? 'Host sign-in' : 'Start a meeting';
      document.getElementById('modal-subtitle').textContent = signingIn
        ? 'Open your room and choose the host sign-in option when Jitsi prompts you.'
        : 'Choose a room code or let ZMeet generate one.';
      dialog.showModal();
      hostInput.focus();
    });
  });

  document.getElementById('modal-close-btn').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => opener?.focus());
  window.addEventListener('pageshow', () => {
    for (const button of [joinButton, hostButton]) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
})();
