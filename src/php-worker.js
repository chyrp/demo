/*
 * The worker's entry holds no state and no shared code. Safari evaluates a
 * worker's entry module a second time when another module imports it, and the
 * bundler makes shared chunks import the entry if it has anything to share.
 */
const runtime = import('./php-runtime.js');

self.onmessage = (event) => {
    runtime.then((module) => module.handle(event),
                 (error) => self.postMessage({ type: 'error', text: String(error && error.stack || error) }));
};
