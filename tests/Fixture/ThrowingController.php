<?php

declare(strict_types=1);

namespace App\Tests\Fixture;

use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class ThrowingController
{
    #[Route('/_test/boom', name: 'test_boom', methods: ['GET'])]
    public function boom(): Response
    {
        throw new RuntimeException('boom');
    }
}
