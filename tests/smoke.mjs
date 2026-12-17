/*
 * Boots the built demo in each browser engine and checks that Chyrp answers:
 * the admin opens logged in, the site shows posts, and the version in the
 * admin footer is the one in chyrp-version.
 *
 *   npm run build && npm test             (starts its own preview server)
 *   DEMO_URL=https://demo.chyrp.net npm test
 */

import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium, firefox, webkit } from 'playwright';

const root = new URL('..', import.meta.url);
const version = readFileSync(new URL('chyrp-version', root), 'utf8').trim();
const port = 4319;
const url = (process.env.DEMO_URL || `http://127.0.0.1:${port}`).replace(/\/$/, '');

let server;
if (!process.env.DEMO_URL) {
    server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
                   { cwd: root, stdio: 'ignore' });
    let up = false;
    for (let attempt = 0; attempt < 50 && !up; attempt++) {
        up = await fetch(url).then((response) => response.ok, () => false);
        if (!up) await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (!up) {
        server.kill();
        console.log(`FAIL The preview server did not start on port ${port}. Is another "vite preview" of this project running?`);
        process.exit(1);
    }
}

let failed = false;

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    const browser = await engine.launch();
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(String(error)));

        await page.goto(url + '/#/admin/');
        await page.waitForFunction(() => document.body.classList.contains('ready') || document.body.classList.contains('failed'),
                                   null, { timeout: 90000 });
        const problem = await page.evaluate(() => document.body.classList.contains('failed') ? document.getElementById('error').textContent : '');
        if (problem) throw new Error('The demo did not start: ' + problem);

        const frame = page.frameLocator('#site');
        await frame.locator('text=Log Out').first().waitFor({ timeout: 30000 });
        const admin = await frame.locator('body').innerText();
        if (!admin.includes('v' + version)) throw new Error(`The admin does not report Chyrp ${version}.`);

        await page.click('#home');
        await frame.locator('.post').first().waitFor({ timeout: 30000 });
        const posts = await frame.locator('.post').count();
        if (posts < 3) throw new Error(`Only ${posts} posts on the front page.`);
        if (await frame.locator('#debug').count()) throw new Error('The front page shows the debug panel.');

        if (errors.length) throw new Error('Script errors: ' + errors.join('; '));
        console.log(`ok   ${name}: Chyrp ${version}, ${posts} posts on the front page`);
    } catch (error) {
        failed = true;
        console.log(`FAIL ${name}: ${error.message}`);
    } finally {
        await browser.close();
    }
}

if (server) server.kill();
process.exit(failed ? 1 : 0);
