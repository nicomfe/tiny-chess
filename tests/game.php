<?php

declare(strict_types=1);

require dirname(__DIR__) . '/vendor/autoload.php';

use Chess\Game\Color;
use Chess\Game\GameMatch;
use Chess\Game\MatchStatus;
use Chess\Game\Position;
use Chess\Game\Role;
use Chess\Game\TimeControl;
use Chess\View\View;

$view = new View(dirname(__DIR__) . '/templates');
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

$waiting = $view->render('game', [
    'bodyClass' => 'game-page',
    'match' => $match,
    'role' => Role::Creator,
    'playUrl' => $playUrl,
    'creatorUrl' => $playUrl . '?token=private',
]);
check(
    str_contains($waiting, 'Friend · 5m') && str_contains($waiting, 'href="/entrenar"')
        && str_contains($waiting, 'Friend (Black)') && str_contains($waiting, 'You (White)')
        && str_contains($waiting, 'data-board') && substr_count($waiting, '05:00') === 2,
    'The creator sees the initial board, players and idle clocks before a friend joins',
);
check(
    str_contains($waiting, 'Copy link') && str_contains($waiting, $playUrl)
        && !str_contains($waiting, 'token=') && substr_count($waiting, 'disabled') === 2,
    'Only the public link is shareable while draw and resignation are unavailable',
);
