<?php

declare(strict_types=1);

namespace App\Tests;

use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class DoctrineDatabaseUrlTest extends KernelTestCase
{
    public function testDoctrineConnectsFromDatabaseUrlWhenDbNameDiffers(): void
    {
        $databaseUrl = $_SERVER['DATABASE_URL'] ?? $_ENV['DATABASE_URL'] ?? getenv('DATABASE_URL');
        self::assertIsString($databaseUrl);
        self::assertNotSame('', $databaseUrl);

        $originalDbName = $_SERVER['DB_NAME'] ?? $_ENV['DB_NAME'] ?? getenv('DB_NAME');

        $_SERVER['DB_NAME'] = 'definitely_not_the_chess_database';
        $_ENV['DB_NAME'] = 'definitely_not_the_chess_database';
        putenv('DB_NAME=definitely_not_the_chess_database');

        try {
            self::bootKernel();

            $connection = self::getContainer()->get(EntityManagerInterface::class)->getConnection();
            self::assertTrue($connection->createSchemaManager()->tablesExist(['matches', 'moves', 'draw_events']));
        } finally {
            if (is_string($originalDbName)) {
                $_SERVER['DB_NAME'] = $originalDbName;
                $_ENV['DB_NAME'] = $originalDbName;
                putenv('DB_NAME=' . $originalDbName);
            }
        }
    }
}
