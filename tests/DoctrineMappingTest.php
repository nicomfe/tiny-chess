<?php

declare(strict_types=1);

namespace App\Tests;

use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

final class DoctrineMappingTest extends KernelTestCase
{
    public function testExistingMatchSchemaIsMappedAndReachable(): void
    {
        self::bootKernel();

        $entityManager = self::getContainer()->get(EntityManagerInterface::class);
        $connection = $entityManager->getConnection();

        self::assertTrue($connection->createSchemaManager()->tablesExist(['matches', 'moves', 'draw_events']));
        self::assertNotNull($entityManager->getClassMetadata(\App\Entity\ChessMatch::class));
        self::assertSame('matches', $entityManager->getClassMetadata(\App\Entity\ChessMatch::class)->getTableName());
        self::assertSame('moves', $entityManager->getClassMetadata(\App\Entity\MatchMove::class)->getTableName());
        self::assertSame('draw_events', $entityManager->getClassMetadata(\App\Entity\DrawEvent::class)->getTableName());
    }
}
