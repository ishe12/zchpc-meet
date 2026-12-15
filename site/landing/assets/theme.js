(() => {
    const root = document.documentElement;
    const device = matchMedia('(prefers-color-scheme: dark)');
    const key = 'zmeet.appearance';
    const controls = new Set();
    let preference;
    function restore() {
        try { preference = localStorage.getItem(key); } catch { /* session only */ }
        apply();
    }
    function apply() {
        const auto = preference !== 'light' && preference !== 'dark';
        const dark = auto ? device.matches : preference === 'dark';
        root.dataset.zmeetTheme = dark ? 'dark' : 'light';
        root.classList.toggle('dark', dark);
        for (const control of controls) control.render(dark, auto);
    }
    function choose(value) {
        preference = value;
        try {
            if (value) localStorage.setItem(key, value);
            else localStorage.removeItem(key);
        } catch { /* Private browsing may block storage. */ }
        apply();
    }
    restore();
    device.addEventListener('change', apply);
    window.addEventListener('pageshow', restore);
    window.addEventListener('storage', e => {
        if (e.key === key || e.key === null) restore();
    });
    customElements.define('zmeet-theme', class extends HTMLElement {
        connectedCallback() {
            this.setAttribute('role', 'group');
            this.setAttribute('aria-label', 'Appearance');
            this.toggle = document.createElement('button');
            this.system = document.createElement('button');
            this.toggle.type = this.system.type = 'button';
            this.toggle.onclick = () => choose(root.dataset.zmeetTheme === 'dark' ? 'light' : 'dark');
            this.system.onclick = () => choose(null);
            this.system.title = 'Follow device theme';
            this.system.setAttribute('aria-label', 'Follow device theme');
            this.system.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/></svg>';
            this.replaceChildren(this.toggle, this.system);
            controls.add(this);
            apply();
        }
        disconnectedCallback() { controls.delete(this); }
        render(dark, auto) {
            const icon = dark
                ? '<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>'
                : '<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>';
            this.toggle.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + icon + '</svg>' + (dark ? 'Light mode' : 'Dark mode');
            this.system.setAttribute('aria-pressed', String(auto));
        }
    });
})();
