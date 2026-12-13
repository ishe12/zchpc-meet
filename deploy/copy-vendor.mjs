import { copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const gsap = dirname(require.resolve('gsap/package.json'));
const output = new URL('../site/landing/assets/zmeet-v2/', import.meta.url);
for (const filename of ['gsap.min.js', 'ScrollTrigger.min.js']) {
    copyFileSync(join(gsap, 'dist', filename), new URL(filename, output));
}
