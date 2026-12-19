<?php

declare(strict_types=1);

namespace App\Persistence;

use Doctrine\DBAL\Connection;
use PDO;
use RuntimeException;

/** Hands the match repository the same PDO Doctrine already opened. */
final class DoctrinePdo
{
    public static function fromConnection(Connection $connection): PDO
    {
        $native = $connection->getNativeConnection();

        if ($native instanceof PDO) {
            return $native;
        }

        if (is_object($native) && method_exists($native, 'getNativeConnection')) {
            $inner = $native->getNativeConnection();
            if ($inner instanceof PDO) {
                return $inner;
            }
        }

        throw new RuntimeException('Doctrine is not connected through PDO.');
    }
}
