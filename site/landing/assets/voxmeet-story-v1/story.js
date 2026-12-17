const story = (() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const track = document.getElementById('scroll-track');
  const stage = track.firstElementChild;
  const compactStage = matchMedia('(max-width: 1023px), (max-height: 750px)');
  const hero = document.getElementById('hero-layer');
  const dive = document.getElementById('dive-line');
  const connection = document.getElementById('section-b');
  const voices = document.getElementById('section-c');
  const finale = document.getElementById('finale-stage');
  const dashboard = document.getElementById('dashboard-shell');
  const contact = document.getElementById('contact-finale-panel');
  const modal = document.getElementById('modal-backdrop');
  const title = document.getElementById('m-title');
  const body = document.getElementById('m-body');
  const toast = document.getElementById('toast');
  const toastText = document.getElementById('toast-msg');
  const cityStart = document.getElementById('city-start-flow');
  const state = { reducedMotion: motion.matches, mouseX: 0, mouseY: 0 };
  let trackHeight = 1;
  let visualGlobeAvailable = true;
  let lastFocus;
  let toastTimer;
  let contactRequested = false;
  let contactFrame = 0;

  function recalculateScroll() {
    trackHeight = Math.max(1, track.offsetHeight - innerHeight);
  }

  function syncMotion() {
    state.reducedMotion = motion.matches;
    document.documentElement.classList.toggle('reduce-motion', state.reducedMotion);
    const normalFlow = state.reducedMotion || !visualGlobeAvailable;
    document.documentElement.classList.toggle('story-flow', normalFlow);
    if (normalFlow) {
      for (const section of [hero, connection, voices, finale]) section.inert = false;
    }
    syncStage();
  }

  function syncStage() {
    const stacked = compactStage.matches;
    document.documentElement.classList.toggle('story-stacked', stacked);
    if (stacked && finale.parentElement === stage) track.after(finale);
    if (!stacked && finale.parentElement !== stage) stage.append(finale);
    if (stacked) {
      finale.inert = false;
      finale.style.removeProperty('opacity');
      finale.style.removeProperty('pointer-events');
      contact.classList.remove('hidden');
      dashboard.classList.remove('dashboard-contact-open');
    }
    recalculateScroll();
  }

  function update(progress) {
    if (state.reducedMotion || !visualGlobeAvailable) return;
    const inFinale = progress >= 0.72;
    for (const [section, visible] of [
      [hero, progress < 0.18],
      [connection, progress >= 0.30 && progress < 0.50],
      [voices, progress >= 0.52 && progress < 0.72],
      [finale, compactStage.matches || inFinale]
    ]) {
      const value = visible ? '1' : '0';
      if (section.style.opacity !== value) {
        section.style.opacity = value;
        section.style.pointerEvents = visible ? 'auto' : 'none';
      }
      if (section.inert === visible) section.inert = !visible;
    }
    dive.classList.toggle('is-visible', progress >= 0.18 && progress < 0.28);
    if (compactStage.matches) return;
    const showingContact = progress >= 0.88;
    contact.classList.toggle('hidden', !showingContact);
    dashboard.classList.toggle('dashboard-contact-open', showingContact);
    if (showingContact && contactRequested) {
      contactRequested = false;
      cancelAnimationFrame(contactFrame);
      contactFrame = requestAnimationFrame(() => {
        if (innerWidth < 1024) finale.scrollTop = contact.offsetTop - 80;
        contact.querySelector('h2').focus({ preventScroll: true });
      });
    }
  }

  function goTo(section, progress) {
    if (state.reducedMotion || !visualGlobeAvailable || (section === contact && compactStage.matches)) {
      section.scrollIntoView();
      return;
    }
    contactRequested = section === contact;
    const effectiveProgress = compactStage.matches ? progress / 0.74 : progress;
    window.scrollTo({ top: effectiveProgress * trackHeight, behavior: 'smooth' });
  }

  function showToast(message) {
    toastText.textContent = message;
    toast.classList.remove('hidden');
    toast.classList.add('flex');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
      toast.classList.remove('flex');
    }, 2400);
  }

  function showModal(heading, content, startButton = false) {
    lastFocus = document.activeElement;
    title.textContent = heading;
    body.replaceChildren();
    const paragraph = document.createElement('p');
    paragraph.textContent = content;
    body.append(paragraph);
    if (startButton) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn-ui mt-4 w-full rounded-xl bg-[#79e0ff] py-2.5 text-xs font-bold text-[#08090d]';
      button.textContent = 'Start a meeting';
      button.addEventListener('click', () => {
        modal.close();
        cityStart.click();
      });
      body.append(button);
    }
    modal.showModal();
  }

  document.getElementById('m-close').addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
  modal.addEventListener('close', () => lastFocus?.focus({ preventScroll: true }));
  document.getElementById('nav-logo-btn').addEventListener('click', () => window.scrollTo({ top: 0 }));
  document.getElementById('nav-contact').addEventListener('click', () => goTo(contact, 0.96));
  document.getElementById('ft-platform').addEventListener('click', () => goTo(connection, 0.40));
  document.getElementById('ft-how').addEventListener('click', () => goTo(voices, 0.62));
  function showFeatures() {
    showModal('VoxMeet features', 'Start or join meetings in your browser. Share your screen, use chat, and manage your camera and microphone during a meeting.');
  }
  for (const id of ['nav-features', 'f-feat']) document.getElementById(id).addEventListener('click', showFeatures);
  document.getElementById('nav-security').addEventListener('click', () => {
    showModal('Meeting controls', 'You choose whether to grant the browser access to your camera and microphone. Hosts can manage participants using the controls inside the live meeting.');
  });
  document.querySelectorAll('[data-story-more]').forEach(button => button.addEventListener('click', () => {
    const messages = button.dataset.storyMore === 'b'
      ? ['The Connection Layer', 'Open the meeting link in a supported browser. Check your camera and microphone in the meeting preview, then choose Join meeting.']
      : ['Built for Everyone', 'Use the pre-join controls to choose your audio and video devices. You can join with either device off.'];
    showModal(...messages);
  }));

  const tracks = new Map();
  const pending = new Set();
  const deviceStatus = document.getElementById('dash-av-chip');
  function refreshDevices() {
    for (const [key, label] of [['audio', 'Mic'], ['video', 'Cam']]) {
      const button = document.getElementById(key === 'audio' ? 'dash-mic-btn' : 'dash-cam-btn');
      const on = tracks.has(key);
      button.setAttribute('aria-pressed', String(on));
      button.textContent = `${label}: ${on ? 'On' : 'Off'}`;
    }
    deviceStatus.textContent = `Mic ${tracks.has('audio') ? 'On' : 'Off'} · Cam ${tracks.has('video') ? 'On' : 'Off'}`;
  }
  function stopDevice(kind) {
    tracks.get(kind)?.stop();
    tracks.delete(kind);
    refreshDevices();
  }
  for (const [kind, id, label] of [['audio', 'dash-mic-btn', 'microphone'], ['video', 'dash-cam-btn', 'camera']]) {
    const button = document.getElementById(id);
    button.addEventListener('click', async () => {
      if (tracks.has(kind)) {
        stopDevice(kind);
        return;
      }
      if (pending.has(kind)) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        showToast(`This browser cannot access the ${label}.`);
        return;
      }
      pending.add(kind);
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ [kind]: true });
        const [track] = stream.getTracks();
        if (document.hidden || finale.inert) {
          stream.getTracks().forEach(item => item.stop());
          return;
        }
        if (!track) throw new Error('No device');
        tracks.set(kind, track);
        track.addEventListener('ended', () => {
          if (tracks.get(kind) === track) stopDevice(kind);
        }, { once: true });
        showToast(`Your ${label} is on for this device check.`);
      } catch (error) {
        showToast(error.name === 'NotAllowedError' ? `Allow ${label} access in your browser to test it.` : `The ${label} is unavailable.`);
      } finally {
        pending.delete(kind);
        button.disabled = false;
        button.removeAttribute('aria-busy');
        refreshDevices();
      }
    });
  }
  refreshDevices();
  const releaseDevices = () => { for (const kind of tracks.keys()) stopDevice(kind); };
  window.addEventListener('pagehide', releaseDevices);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseDevices(); });
  new MutationObserver(() => { if (finale.inert) releaseDevices(); }).observe(finale, { attributeFilter: ['inert'] });

  const form = document.getElementById('finale-contact-form');
  const errorMessage = document.getElementById('fc-err');
  const success = document.getElementById('fc-success');
  const submit = document.getElementById('fc-submit');
  const fields = [
    ['name', document.getElementById('fc-name')],
    ['email', document.getElementById('fc-email')],
    ['company', document.getElementById('fc-company')],
    ['teamSize', document.getElementById('fc-size')],
    ['message', document.getElementById('fc-msg')]
  ];
  let requestId;
  function contactError(message = '') {
    errorMessage.textContent = message;
    errorMessage.hidden = !message;
  }
  form.addEventListener('input', event => {
    requestId = undefined;
    event.target.removeAttribute('aria-invalid');
    contactError();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    contactError();
    const invalid = fields.find(([, input]) => !input.value.trim() || !input.validity.valid);
    if (invalid) {
      const [key, input] = invalid;
      input.setAttribute('aria-invalid', 'true');
      contactError(key === 'email' ? 'Enter a valid email address.' : 'Complete all fields within the character limits.');
      input.focus();
      return;
    }
    requestId ??= crypto.randomUUID();
    const data = Object.fromEntries(fields.map(([key, input]) => [key, input.value.trim()]));
    submit.disabled = true;
    submit.textContent = 'Sending…';
    form.setAttribute('aria-busy', 'true');
    for (const [, input] of fields) input.disabled = true;
    try {
      const response = await fetch('/landing/account-api/contact', {
        method: 'POST',
        credentials: 'same-origin',
        referrerPolicy: 'strict-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: requestId, ...data }),
        signal: AbortSignal.timeout(12000)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.received) {
        if (response.status === 409) requestId = undefined;
        contactError(result.message || 'Your message could not be sent. Please try again.');
        return;
      }
      form.classList.add('hidden');
      success.classList.remove('hidden');
      success.focus({ preventScroll: true });
    } catch {
      contactError('Your message could not be sent. Please try again.');
    } finally {
      for (const [, input] of fields) input.disabled = false;
      submit.disabled = false;
      submit.textContent = 'Send message';
      form.removeAttribute('aria-busy');
    }
  });
  document.getElementById('fc-reset').addEventListener('click', () => {
    form.reset();
    requestId = undefined;
    success.classList.add('hidden');
    form.classList.remove('hidden');
    fields[0][1].focus();
  });

  contact.querySelector('h2').tabIndex = -1;
  motion.addEventListener('change', syncMotion);
  compactStage.addEventListener('change', syncStage);
  new ResizeObserver(recalculateScroll).observe(track);
  window.addEventListener('resize', recalculateScroll);
  syncMotion();
  update(Math.min(1, Math.max(0, scrollY / trackHeight)));

  return {
    motion, state, update,
    progress: () => Math.min(1, Math.max(0, scrollY / trackHeight)) * (compactStage.matches ? 0.74 : 1),
    useFallback() { visualGlobeAvailable = false; syncMotion(); },
    showCity(city) {
      const time = new Intl.DateTimeFormat('en', { timeZone: city.tz, hour: '2-digit', minute: '2-digit' }).format(new Date());
      showModal(city.name, `Local time ${time}. Illustrative latency ${city.latMs}.`, true);
    }
  };
})();
