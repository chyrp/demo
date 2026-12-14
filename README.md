# Chyrp Demo

A complete Chyrp site that runs inside the visitor's browser tab: PHP (WebAssembly, from WordPress Playground's `@php-wasm` packages), SQLite and Chyrp's own sample content. Nothing runs on a server and nothing is stored, so every visitor gets a private copy that is gone when the tab closes.

## How it works

- `tools/build-chyrp.sh` clones a Chyrp release, installs it on SQLite with the local PHP, runs Chyrp's `tools/seed.php` for sample content and packs the result as `public/chyrp.zip` (about 1 MB).
- `index.html` and `src/main.js` are the page around the demo: a bar with Site, Admin and Start over, and a frame for the site.
- `src/php-worker.js` starts PHP in a web worker, unpacks the archive, points the site at its address in this tab and logs in as `admin`.
- `public/sw.js` is a service worker that hands every request under `/site/<tab id>/` to the tab that owns it, so two tabs are two separate demos.

## Building

Needs Node, git, zip, curl and PHP 8.3+ with `pdo_sqlite` and `gd`.

    npm ci --ignore-scripts
    npm run chyrp        # public/chyrp.zip from the version in chyrp-version
    npm run build        # dist/, ready for any static host
    npm run preview      # http://127.0.0.1:4318/
    npm test             # boots dist/ in Chromium, Firefox and WebKit (npx playwright install first)

`CHYRP_REPO=/path/to/chyrp npm run chyrp` builds from a local clone instead of GitHub.
## Keeping up with Chyrp

`.github/workflows/demo.yml` does it without anyone: when Chyrp publishes a release (its `tools/publish.sh` sends a `chyrp-release` dispatch to this repository; a daily run is the fallback), the workflow builds the demo with that release, tests it in the three browser engines, publishes it and commits the new `chyrp-version`. If the tests fail, nothing is published and the run stays red. A push to `main` publishes the same way.

By hand: change `chyrp-version`, build, test, `npm run deploy`.

One thing the tests cannot see: Safari evaluates a worker's entry module twice when another module imports it. `src/php-worker.js` therefore only forwards messages to `src/php-runtime.js`, and the build fails if a chunk imports the entry.

## Hosting

The demo is a static-only Cloudflare Worker named `chyrp-demo`, served at `demo.chyrp.net` (`cloudflare.config.ts`); `npm run deploy` uploads `dist/` with the `cf` CLI.

`dist/` is static files; the largest is the PHP runtime at 21 MB (8 MB compressed). The host has to serve `sw.js` from the site root and `.wasm` as `application/wasm`. Only PHP 8.5 is included; the build drops the other PHP versions and the 31 MB ICU data, which Chyrp does not need.

## Limits

- PHP cannot reach the network from the browser: update checks, pingbacks, trackbacks and XML-RPC are switched off in the demo's settings, and mail is not sent.
- A demo lives in its tab. Links opened in a new tab after the first tab is closed show a note with a link to start again.

## License

MIT, like Chyrp; see `LICENSE`. The PHP runtime the build downloads, `@php-wasm` from WordPress Playground, is GPL-2.0-or-later.
