
(() => {
  const allowedRoom = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
  const reserved = new Set(['api', '_api', 'landing', 'landing-api', 'http-bind', 'xmpp-websocket',
    'colibri-ws', 'libs', 'css', 'sounds', 'fonts', 'images', 'static', 'lang', 'oauth', 'health']);
  const productionOrigin = 'https://meet.hpc.ac.zw';
  const legacyOrigin = 'https://meet.zchpc.ac.zw';
  const join = document.getElementById('hero-room-form') ?? document.getElementById('hero-join-form');
  const dialog = document.getElementById('zmeet-modal');
  const host = document.getElementById('zmeet-modal-form');
  const joinInput = document.getElementById('hero-room-input');
  const pasteButton = document.getElementById('join-paste-btn');
  const pasteStatus = document.getElementById('join-paste-status');
  const hostInput = document.getElementById('modal-room');
  const joinButton = document.getElementById('join-meeting-btn') ?? document.getElementById('hero-join-submit');
  const hostButton = document.getElementById('modal-submit-btn');
  const joinFeedback = document.getElementById('join-feedback') ?? document.getElementById('hero-join-error');
  const hostFeedback = document.getElementById('modal-feedback');
  let opener;

  function parseRoom(value, allowLink) {
    let room = value.trim();
    if (allowLink && /^(https?:\/\/|\/)/i.test(room)) {
      if (room.startsWith('//')) return null;
      try {
        const url = new URL(room, window.location.origin);
        if (url.origin !== window.location.origin && url.origin !== productionOrigin && url.origin !== legacyOrigin) return null;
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

  function joinRoom(event, input, feedback, button) {
    event.preventDefault();
    const room = parseRoom(input.value, true);
    if (!room) {
      setFeedback(input, feedback, 'Enter a VoxMeet room code or a meeting link from meet.hpc.ac.zw.');
      return;
    }
    navigate(room, button);
  }

  join.addEventListener('submit', event => joinRoom(event, joinInput, joinFeedback, joinButton));
  const proofInput = document.getElementById('proof-code-input');
  const proofButton = document.getElementById('proof-join-btn');
  const proofFeedback = document.getElementById('proof-join-error');
  if (proofInput && proofButton && proofFeedback) {
    proofButton.addEventListener('click', event => joinRoom(event, proofInput, proofFeedback, proofButton));
    proofInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') joinRoom(event, proofInput, proofFeedback, proofButton);
    });
    proofInput.addEventListener('input', () => setFeedback(proofInput, proofFeedback));
  }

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
        : 'Choose a room code or let VoxMeet generate one.';
      dialog.showModal();
      hostInput.focus();
    });
  });

  document.getElementById('modal-close-btn').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => opener?.focus());
  window.addEventListener('pageshow', () => {
    for (const button of [joinButton, hostButton, proofButton].filter(Boolean)) {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
})();
