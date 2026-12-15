import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function setup(blocked = false) {
    const callbacks = {}, saved = new Map();
    const device = { matches: false, addEventListener: (_, fn) => callbacks.change = fn };
    const root = { dataset: {}, classList: { toggle() {} } };
    const document = { documentElement: root, createElement: () => ({ setAttribute() {} }) };
    const localStorage = {
        getItem: k => saved.get(k),
        setItem(k, v) {
            if (blocked) throw Error('Storage disabled');
            saved.set(k, v);
        },
        removeItem: k => saved.delete(k)
    };
    let Theme;
    runInNewContext(readFileSync(new URL('../site/landing/assets/theme.js', import.meta.url), 'utf8'), {
        matchMedia: () => device, document, localStorage,
        window: { addEventListener: (key, fn) => callbacks[key] = fn },
        HTMLElement: class { setAttribute() {} replaceChildren() {} },
        customElements: { define: (_, cls) => Theme = cls }
    });
    const theme = new Theme();
    theme.connectedCallback();
    return { theme, device, callbacks, saved, mode: () => root.dataset.zmeetTheme };
}

test('follows changes, preserves explicit choice and resets to system', () => {
    const { theme, device, callbacks, saved, mode } = setup();
    assert.equal(mode(), 'light');
    device.matches = true;
    callbacks.change();
    assert.equal(mode(), 'dark');
    theme.toggle.onclick();
    callbacks.change();
    assert.equal(mode(), 'light');
    assert.equal(saved.get('zmeet.appearance'), 'light');
    theme.system.onclick();
    assert.equal(mode(), 'dark');
    assert.equal(saved.size, 0);
    saved.set('zmeet.appearance', 'light');
    callbacks.storage({ key: 'zmeet.appearance' });
    assert.equal(mode(), 'light');
});
test('works with storage writes blocked', () => {
    const { theme, mode } = setup(true);
    theme.toggle.onclick();
    assert.equal(mode(), 'dark');
});
