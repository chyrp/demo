import { readFileSync, readdirSync, rmSync, statSync } from 'node:fs';

const assets = new URL('../dist/assets/', import.meta.url);
let removed = 0;
let kept = 0;

for (const name of readdirSync(assets)) {
    const size = statSync(new URL(name, assets)).size;
    if (/^(icu|intl)-/.test(name)) {
        rmSync(new URL(name, assets));
        removed += size;
    } else {
        kept += size;
        if (size > 25 * 1024 * 1024) throw new Error(`${name} is over 25 MiB, too large for static hosting.`);
    }
}

const megabytes = (bytes) => (bytes / 1024 / 1024).toFixed(1) + ' MB';
console.log(`Removed ${megabytes(removed)} of unused internationalisation data; dist/assets is ${megabytes(kept)}.`);

const entry = readdirSync(assets).find((name) => /^php-worker-.*\.js$/.test(name));
for (const name of readdirSync(assets).filter((name) => name.endsWith('.js') && name !== entry))
    if (/from\s*["']\.\/php-worker-|import\(\s*["']\.\/php-worker-/.test(readFileSync(new URL(name, assets), 'utf8')))
        throw new Error(`${name} imports the worker entry ${entry}; Safari would run the entry twice. Keep src/php-worker.js free of shared code.`);
