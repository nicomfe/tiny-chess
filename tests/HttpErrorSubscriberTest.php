<?php

declare(strict_types=1);

namespace App\Tests;

use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class HttpErrorSubscriberTest extends WebTestCase
{
    public function testHtmlServerErrorRendersTheErrorPageWhenDebugIsOff(): void
    {
        $client = self::createClient(['debug' => false]);
        $client->request('GET', '/_test/boom');

        self::assertResponseStatusCodeSame(500);
        self::assertSelectorTextContains('h1', 'Nothing here');
    }

    public function testJsonServerErrorKeepsTheJsonErrorPayload(): void
    {
        $client = self::createClient(['debug' => false]);
        $client->request('GET', '/_test/boom', server: ['HTTP_ACCEPT' => 'application/json']);

        self::assertResponseStatusCodeSame(500);
        $payload = json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('server_error', $payload['error'] ?? null);
    }
}
