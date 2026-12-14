const PREFIX = '/site/';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin || !url.pathname.startsWith(PREFIX)) return;
    event.respondWith(handle(event.request, url));
});

function ask(client, message) {
    return new Promise((resolve) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => resolve({ skip: true }), 120000);
        channel.port1.onmessage = (event) => { clearTimeout(timer); resolve(event.data); };
        client.postMessage(message, [channel.port2]);
    });
}

function gone() {
    return new Response('<!doctype html><meta charset="utf-8"><title>Chyrp Demo</title>' +
                        '<p style="font: 16px system-ui; margin: 3em auto; max-width: 30em">This demo lived in a tab that has been closed. ' +
                        '<a href="/" target="_top">Start a new demo</a>.</p>',
                        { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

async function handle(request, url) {
    const id = url.pathname.slice(PREFIX.length).split('/')[0];
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const shells = windows.filter((client) => !new URL(client.url).pathname.startsWith(PREFIX));
    if (!id || !shells.length) return gone();

    const headers = {};
    request.headers.forEach((value, name) => { headers[name] = value; });
    const hasBody = !['GET', 'HEAD'].includes(request.method);
    if (hasBody) headers.origin = self.location.origin;
    const body = hasBody ? new Uint8Array(await request.arrayBuffer()) : undefined;
    const message = { type: 'php-request', id, request: { url: request.url, method: request.method, headers, body } };

    const reply = await new Promise((resolve) => {
        let waiting = shells.length;
        for (const shell of shells)
            ask(shell, message).then((answer) => {
                if (!answer.skip) resolve(answer);
                else if (--waiting === 0) resolve(null);
            });
    });

    if (!reply) return gone();
    if (reply.error)
        return new Response(reply.error, { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });

    const responseHeaders = new Headers();
    for (const [name, values] of Object.entries(reply.headers))
        for (const value of values)
            if (name.toLowerCase() !== 'set-cookie') responseHeaders.append(name, value);

    const empty = [204, 205, 304].includes(reply.status) || request.method === 'HEAD';
    return new Response(empty ? null : reply.body, { status: reply.status, headers: responseHeaders });
}
