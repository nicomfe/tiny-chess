<?php

declare(strict_types=1);

use Chess\Game\Color;
use Chess\Game\GameMatch;
use Chess\Game\MatchStatus;
use Chess\Game\Position;
use Chess\Game\Role;
use Chess\Game\TimeControl;
use Twig\Environment;
use Twig\Loader\FilesystemLoader;

require dirname(__DIR__) . '/vendor/autoload.php';

$twig = new Environment(new FilesystemLoader(dirname(__DIR__) . '/templates'), [
    'strict_variables' => true,
]);

$playUrl = 'https://example.test/game/123';
$match = new GameMatch(
    '123', MatchStatus::Waiting, Position::STARTING_FEN, TimeControl::FiveMinutes,
    Color::White, 'hash', new DateTimeImmutable(),
);

function check(bool $ok, string $label): void
{
    if (!$ok) {
        throw new RuntimeException($label);
    }
    echo "ok — $label\n";
}

$waiting = $twig->render('game.html.twig', [
    'title' => 'Chess challenge',
    'bodyClass' => 'game-page',
    'match' => $match,
    'role' => Role::Creator,
    'playUrl' => $playUrl,
    'creatorUrl' => $playUrl . '?token=private',
]);
check(
    str_contains($waiting, 'Friend · 5m') && str_contains($waiting, 'href="/entrenar"')
        && str_contains($waiting, 'Friend') && str_contains($waiting, 'You')
        && str_contains($waiting, 'data-board') && substr_count($waiting, '05:00') === 2,
    'The creator sees the initial board, players and idle clocks before a friend joins',
);
preg_match('/<aside\b[^>]*>(.*?)<\/aside>/s', $waiting, $panel);
check(
    preg_replace('/\s+/', ' ', trim(strip_tags($panel[1]))) === 'Waiting for friend Copy link'
        && substr_count($panel[1], '<button') === 1 && str_contains($panel[1], 'data-copy')
        && str_contains($panel[1], 'value="' . $playUrl . '"') && !str_contains($waiting, 'token=')
        && !str_contains($panel[1], 'data-move-list'),
    'The waiting panel shows only the friend status above a button to copy the public link',
);

$ready = $twig->render('game.html.twig', [
    'title' => 'Chess challenge',
    'bodyClass' => 'game-page',
    'match' => $match->withJoiner('joiner-hash'),
    'role' => Role::Creator,
    'playUrl' => $playUrl,
]);
check(
    !str_contains($ready, 'Waiting for friend') && str_contains($ready, 'In progress')
        && str_contains($ready, 'data-move-list') && str_contains($ready, 'data-offer-draw')
        && str_contains($ready, 'data-resign') && str_contains($ready, 'data-mute') && str_contains($ready, 'Copy link')
        && preg_match('/<div class="draw-offer__choices">\s*<button type="button" data-accept-draw><svg[^>]*>.*<\/svg> Accept<\/button>\s*<button type="button" data-decline-draw><svg[^>]*>.*<\/svg> Decline<\/button>/s', $ready) === 1,
    'The creator sees the regular game panel once a friend joins',
);
preg_match('/<section class="play"[^>]*>(.*?)<\/section>/s', $ready, $play);
check(
    isset($play[1]) && str_contains($play[1], 'data-board')
        && str_contains($play[1], 'data-ceremony')
        && str_contains($play[1], 'data-ceremony-start')
        && str_contains($play[1], 'data-ceremony-end')
        && str_contains($play[1], 'data-ceremony-confetti'),
    'The ready board keeps the ceremony hooks inside the board',
);
