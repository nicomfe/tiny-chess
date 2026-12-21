<?php

declare(strict_types=1);

/**
 * One-shot HostPapa extractor. CI copies this file, fills the placeholders,
 * invokes it, then deletes it. Do not leave it on the server.
 */

const EXPECTED_TOKEN = '__TOKEN__';
const ZIP_NAME = '__ZIP_NAME__';
const EXPECTED_HASH = '__HASH__';

function fail(string $message, int $status = 500): never
{
    if (PHP_SAPI !== 'cli') {
        http_response_code($status);
        header('Content-Type: text/plain; charset=UTF-8');
    } else {
        fwrite(STDERR, $message . "\n");
    }
    echo $message . "\n";
    exit(1);
}

function requestToken(): string
{
    if (PHP_SAPI === 'cli') {
        return $GLOBALS['argv'][1] ?? '';
    }

    return (string) ($_GET['token'] ?? $_POST['token'] ?? '');
}

function serverRoot(): string
{
    if (is_file(__DIR__ . '/composer.json') || is_file(__DIR__ . '/composer.lock') || is_dir(__DIR__ . '/vendor') || is_file(__DIR__ . '/' . ZIP_NAME)) {
        return __DIR__;
    }

    $parent = dirname(__DIR__);
    if (is_file($parent . '/composer.json') || is_file($parent . '/composer.lock') || is_dir($parent . '/vendor') || is_file($parent . '/' . ZIP_NAME)) {
        return $parent;
    }

    fail('Unable to locate the application root.', 500);
}

function rrmdir(string $dir): void
{
    if (!is_dir($dir)) {
        return;
    }

    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );

    foreach ($iterator as $file) {
        $path = $file->getPathname();
        if ($file->isDir()) {
            rmdir($path);
        } else {
            unlink($path);
        }
    }

    rmdir($dir);
}

function assertSafeZip(ZipArchive $zip, string $root): void
{
    $rootReal = realpath($root);
    if ($rootReal === false) {
        fail('Application root is not readable.');
    }

    for ($i = 0; $i < $zip->numFiles; $i++) {
        $name = $zip->getNameIndex($i);
        if ($name === false) {
            fail('Unable to read archive entry.');
        }
        if ($name === '' || str_contains($name, "\0") || str_starts_with($name, '/') || str_contains($name, '..')) {
            fail('Archive contains an unsafe path.', 400);
        }
        if (!str_starts_with($name, 'vendor/') && $name !== 'vendor') {
            fail('Archive contains a path outside vendor/.', 400);
        }
    }
}

set_time_limit(300);

$token = requestToken();
if ($token === '' || !hash_equals(EXPECTED_TOKEN, $token)) {
    fail('Forbidden.', 403);
}

if (!class_exists(ZipArchive::class)) {
    fail('PHP zip extension is required.');
}

$root = serverRoot();
$zipPath = $root . '/' . ZIP_NAME;
if (!is_file($zipPath)) {
    fail('Vendor archive is missing.', 404);
}

$zip = new ZipArchive();
if ($zip->open($zipPath) !== true) {
    fail('Unable to open vendor archive.');
}

assertSafeZip($zip, $root);

$vendorDir = $root . '/vendor';
rrmdir($vendorDir);

if (!$zip->extractTo($root)) {
    $zip->close();
    fail('Unable to extract vendor archive.');
}
$zip->close();

if (!is_file($vendorDir . '/autoload.php')) {
    fail('Extracted vendor is missing autoload.php.');
}

if (file_put_contents($root . '/.vendor-sha256', EXPECTED_HASH . "\n") === false) {
    fail('Unable to write vendor hash.');
}

unlink($zipPath);

if (PHP_SAPI !== 'cli') {
    header('Content-Type: text/plain; charset=UTF-8');
}
echo 'OK ' . EXPECTED_HASH . "\n";
