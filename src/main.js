const statusLine = document.getElementById('status');
const errorBox = document.getElementById('error');
const frame = document.getElementById('site');
const buttons = ['home', 'admin', 'reset'].map((id) => document.getElementById(id));

const id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(16).padStart(2, '0')).join('');
const prefix = '/site/' + id;
const base = location.origin + prefix;

let worker;
let ready = false;

function fail(text) {
    document.body.classList.add('failed');
    statusLine.textContent = 'The demo could not start.';
    errorBox.textContent = text;
}

function go(path) {
    frame.src = base + path;
}

function start(path) {
    ready = false;
    document.body.classList.remove('ready', 'failed');
    errorBox.textContent = '';
    buttons.forEach((button) => { button.disabled = true; });
    if (worker) worker.terminate();

    worker = new Worker(new URL('./php-worker.js', import.meta.url), { type: 'module' });
    worker.onerror = (event) => fail(event.message || 'The PHP worker stopped.');
    worker.onmessage = (event) => {
        const message = event.data;
        if (message.type === 'status') statusLine.textContent = message.text;
        if (message.type === 'error') fail(message.text);
        if (message.type === 'ready') {
            ready = true;
            document.body.classList.add('ready');
            buttons.forEach((button) => { button.disabled = false; });
            go(path);
        }
    };
    worker.postMessage({ type: 'boot', base });
}

navigator.serviceWorker?.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || message.type !== 'php-request') return;
    if (message.id !== id) event.ports[0].postMessage({ skip: true });
    else if (!ready) event.ports[0].postMessage({ error: 'The demo is starting. Try again in a moment.' });
    else worker.postMessage({ type: 'request', request: message.request }, [event.ports[0]]);
});

frame.addEventListener('load', () => {
    try {
        const { pathname, search } = frame.contentWindow.location;
        if (pathname.startsWith(prefix)) history.replaceState(null, '', '#' + (pathname.slice(prefix.length) || '/') + search);
    } catch (error) {}
});

document.getElementById('home').addEventListener('click', () => go('/'));
document.getElementById('admin').addEventListener('click', () => go('/admin/'));
document.getElementById('reset').addEventListener('click', () => start('/'));

fetch('/chyrp-version.txt').then((response) => response.ok ? response.text() : '').then((version) => {
    if (/^[\d.]+\s*$/.test(version)) document.getElementById('version').textContent = version.trim();
}).catch(() => {});

if (!('serviceWorker' in navigator) || typeof WebAssembly !== 'object') {
    fail('This browser cannot run the demo: it needs service workers and WebAssembly, which private windows in some browsers switch off.');
} else {
    try {
        await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller)
            await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));

        const wanted = location.hash.slice(1);
        start(wanted.startsWith('/') && !wanted.startsWith('//') ? wanted : '/');
    } catch (error) {
        fail(String(error && error.message || error));
    }
}
