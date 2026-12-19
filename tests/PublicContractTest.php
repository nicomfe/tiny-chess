<?php

declare(strict_types=1);

namespace App\Tests;

use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class PublicContractTest extends WebTestCase
{
    public function testHomePageOffersCreateGame(): void
    {
        $client = self::createClient();
        $client->request('GET', '/');

        self::assertResponseIsSuccessful();
        self::assertSelectorTextContains('button', 'Create game');
        self::assertSelectorExists('form[method="post"][action="/challenges"]');
    }

    public function testCreateFormRedirectsToCreatorLink(): void
    {
        $client = self::createClient();
        $client->request('POST', '/challenges', [
            'minutes' => '5',
            'white' => 'creator',
        ]);

        self::assertResponseStatusCodeSame(303);
        $location = $client->getResponse()->headers->get('Location');
        self::assertNotNull($location);
        self::assertMatchesRegularExpression('#/game/[a-f0-9]{32}\?token=#', $location);
    }

    public function testApiCreateJoinMoveAndState(): void
    {
        $client = self::createClient();
        $client->request(
            'POST',
            '/api/challenges',
            server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'],
            content: json_encode(['minutes' => 5, 'white' => 'creator'], JSON_THROW_ON_ERROR),
        );

        self::assertResponseStatusCodeSame(201);
        $created = json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
        self::assertIsArray($created);
        self::assertArrayHasKey('matchId', $created);
        self::assertArrayHasKey('creatorUrl', $created);
        self::assertArrayHasKey('playUrl', $created);

        $matchId = $created['matchId'];
        $creatorToken = parse_url($created['creatorUrl'], PHP_URL_QUERY);
        self::assertIsString($creatorToken);

        $client->request('GET', '/game/' . $matchId . '?' . $creatorToken);
        self::assertResponseIsSuccessful();
        self::assertSelectorExists('[data-board]');

        $client->request('GET', '/game/' . $matchId);
        self::assertResponseIsSuccessful();

        $client->request('POST', '/api/matches/' . $matchId . '/join');
        self::assertResponseIsSuccessful();
        self::assertResponseHasCookie('joiner_' . $matchId);

        $client->request('GET', '/api/matches/' . $matchId);
        self::assertResponseIsSuccessful();
        $state = json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('waiting', $created['status'] ?? 'waiting');
        self::assertIsArray($state);
        self::assertArrayHasKey('fen', $state);

        $client->request(
            'POST',
            '/api/matches/' . $matchId . '/draw?' . $creatorToken,
            server: ['CONTENT_TYPE' => 'application/json'],
            content: json_encode(['action' => 'offer'], JSON_THROW_ON_ERROR),
        );
        self::assertResponseIsSuccessful();

        $client->request(
            'POST',
            '/api/matches/' . $matchId . '/draw',
            server: ['CONTENT_TYPE' => 'application/json'],
            content: json_encode(['action' => 'decline'], JSON_THROW_ON_ERROR),
        );
        self::assertResponseIsSuccessful();

        $client->request(
            'POST',
            '/api/matches/' . $matchId . '/moves?' . $creatorToken,
            server: ['CONTENT_TYPE' => 'application/json'],
            content: json_encode(['uci' => 'e2e4'], JSON_THROW_ON_ERROR),
        );
        self::assertResponseIsSuccessful();

        $client->request('POST', '/api/matches/' . $matchId . '/resign?' . $creatorToken);
        self::assertResponseIsSuccessful();
        $resigned = json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('finished', $resigned['status'] ?? null);
    }

    public function testPracticeBoardRoutes(): void
    {
        $client = self::createClient();
        $client->request('GET', '/entrenar');
        self::assertResponseIsSuccessful();
        self::assertSelectorExists('[data-board]');

        $client->request(
            'POST',
            '/api/entrenar/moves',
            server: ['CONTENT_TYPE' => 'application/json'],
            content: json_encode([
                'fen' => 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
                'uci' => 'e2e4',
            ], JSON_THROW_ON_ERROR),
        );
        self::assertResponseIsSuccessful();
        $payload = json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('black', $payload['sideToMove'] ?? null);
    }

    public function testUnknownApiRouteKeepsJsonError(): void
    {
        $client = self::createClient();
        $client->request('GET', '/api/matches/not-a-real-id');
        self::assertResponseStatusCodeSame(404);
        $payload = json_decode($client->getResponse()->getContent() ?: '', true, 512, JSON_THROW_ON_ERROR);
        self::assertSame('match_not_found', $payload['error'] ?? null);
    }
}
