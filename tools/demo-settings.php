<?php
/*
 * Adjusts the freshly installed site for the demo: the database path it has in
 * the browser, clean URLs, nothing that needs the network, no debug panel (every
 * visitor is an administrator here), and an Admin group holding every permission
 * the enabled modules added.
 *
 *   php tools/demo-settings.php <www dir> <database file used for the install>
 */

list(, $www, $database) = $argv;

$file = $www.'/includes/config.yaml.php';
$config = file_get_contents($file);

if (strpos($config, $database) === false)
    exit("demo-settings: the database path is not in the config.\n");

$config = str_replace($database, '/data/demo.db', $config);

$settings = array('check_updates' => 'false',
                  'enable_trackbacking' => 'false',
                  'send_pingbacks' => 'false',
                  'enable_xmlrpc' => 'false',
                  'cookies_notification' => 'false',
                  'clean_urls' => 'true');

foreach ($settings as $name => $value) {
    $config = preg_replace('/^'.$name.': .*$/m', $name.': '.$value, $config, 1, $count);

    if ($count !== 1)
        exit("demo-settings: no $name setting in the config.\n");
}

file_put_contents($file, $config);

$file = $www.'/includes/common.php';
$common = str_replace("define('DEBUG', true);", "define('DEBUG', false);", file_get_contents($file), $count);

if ($count !== 1)
    exit("demo-settings: DEBUG is not set to true in common.php.\n");

file_put_contents($file, $common);

$db = new PDO('sqlite:'.$database);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->exec('INSERT INTO permissions (id, name, group_id)
           SELECT id, name, 1 FROM permissions
           WHERE group_id = 0
             AND id NOT IN (SELECT id FROM permissions WHERE group_id = 1)');
