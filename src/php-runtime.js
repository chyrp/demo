import { PHP, PHPRequestHandler, setPhpIniEntries } from '@php-wasm/universal';
import { loadWebRuntime } from '@php-wasm/web';

const PHP_VERSION = '8.5';

const PREPEND = '<?php if (!empty($_SERVER["SCRIPT_FILENAME"])) chdir(dirname($_SERVER["SCRIPT_FILENAME"]));';

const UNPACK = `<?php
$zip = new ZipArchive;
if ($zip->open('/tmp/chyrp.zip') !== true or !$zip->extractTo('/'))
    exit('Could not unpack the archive.');
$zip->close();
unlink('/tmp/chyrp.zip');

$from = file_get_contents('/data/build-url.txt');
$to = file_get_contents('/tmp/demo-url.txt');

$config = '/www/includes/config.yaml.php';
file_put_contents($config, str_replace($from, $to, file_get_contents($config)));

$db = new PDO('sqlite:/data/demo.db');
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$tables = $db->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")->fetchAll(PDO::FETCH_COLUMN);
foreach ($tables as $table)
    foreach ($db->query('PRAGMA table_info("'.$table.'")')->fetchAll(PDO::FETCH_ASSOC) as $column)
        if (preg_match('/char|text|clob/i', $column['type'])) {
            $name = '"'.$column['name'].'"';
            $db->prepare('UPDATE "'.$table.'" SET '.$name.' = REPLACE('.$name.', ?, ?) WHERE '.$name.' LIKE ?')
               ->execute(array($from, $to, '%'.$from.'%'));
        }

echo 'unpacked';`;

let handler;
let queue = Promise.resolve();

const status = (text) => self.postMessage({ type: 'status', text });

async function boot(base) {
    const started = performance.now();

    status('Downloading PHP…');
    const [runtime, archive] = await Promise.all([
        loadWebRuntime(PHP_VERSION),
        fetch('/chyrp.zip').then((response) => {
            if (!response.ok) throw new Error('Could not download Chyrp (HTTP ' + response.status + ').');
            return response.arrayBuffer();
        }),
    ]);

    status('Starting PHP…');
    const php = new PHP(runtime);
    php.writeFile('/internal/shared/chdir.php', PREPEND);
    await setPhpIniEntries(php, {
        auto_prepend_file: '/internal/shared/chdir.php',
        display_errors: '0',
        upload_max_filesize: '32M',
        post_max_size: '48M',
        memory_limit: '256M',
    });

    status('Unpacking Chyrp…');
    php.writeFile('/tmp/chyrp.zip', new Uint8Array(archive));
    php.writeFile('/tmp/demo-url.txt', base);
    const unpack = await php.run({ code: UNPACK });
    if (unpack.text !== 'unpacked') throw new Error('Could not set up Chyrp: ' + unpack.text + unpack.errors);

    handler = new PHPRequestHandler({
        php,
        documentRoot: '/www',
        absoluteUrl: base,
        getFileNotFoundAction: () => ({ type: 'internal-redirect', uri: '/index.php' }),
    });

    status('Logging you in…');
    const login = await handler.request({
        url: base + '/?action=login', method: 'POST', headers: { origin: new URL(base).origin },
        body: { login: 'admin', password: 'admin' },
    });
    if (login.httpStatusCode >= 400) throw new Error('Could not log in to the demo (HTTP ' + login.httpStatusCode + ').');

    self.postMessage({ type: 'ready', seconds: ((performance.now() - started) / 1000).toFixed(1) });
}

async function respond(request, port) {
    try {
        const response = await handler.request(request);
        const body = response.bytes;
        port.postMessage({ status: response.httpStatusCode, headers: response.headers, body }, [body.buffer]);
    } catch (error) {
        port.postMessage({ error: String(error && error.stack || error) });
    }
}

export function handle(event) {
    const message = event.data;
    if (message.type === 'boot')
        queue = queue.then(() => boot(message.base))
                     .catch((error) => self.postMessage({ type: 'error', text: String(error && error.stack || error) }));
    else if (message.type === 'request')
        queue = queue.then(() => handler ? respond(message.request, event.ports[0])
                                         : event.ports[0].postMessage({ error: 'The demo has not started.' }));
}
