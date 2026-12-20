<?php

declare(strict_types=1);

namespace App\Tests;

use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\HttpKernel\KernelInterface;

final class KernelBootTest extends KernelTestCase
{
    public function testAppBootsAsSymfony74OnPhp82(): void
    {
        self::bootKernel();

        $kernel = self::$kernel;
        self::assertInstanceOf(KernelInterface::class, $kernel);
        self::assertTrue(str_starts_with(\Symfony\Component\HttpKernel\Kernel::VERSION, '7.4.'));
        self::assertSame('8.2', PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION);
        self::assertFileExists(dirname(__DIR__) . '/bin/console');
        self::assertFileExists(dirname(__DIR__) . '/public/index.php');
        self::assertDirectoryExists(dirname(__DIR__) . '/config');
        self::assertDirectoryExists(dirname(__DIR__) . '/templates');
        self::assertDirectoryExists(dirname(__DIR__) . '/var');
    }
}
