<?php

declare(strict_types=1);

require dirname(__DIR__) . '/vendor/autoload.php';

use App\Kernel;
use Chess\Game\Color;
use Chess\Game\GameResultReason;
use Chess\Game\Position;
use Chess\Game\TrainingBoard;
use Symfony\Component\Dotenv\Dotenv;
use Symfony\Component\HttpFoundation\Request;

$failed = 0;

function check(bool $ok, string $label): void
{
    global $failed;
    echo ($ok ? 'ok' : 'FAIL') . ' — ' . $label . PHP_EOL;
    if (!$ok) {
        $failed++;
    }
}

/** @param array<mixed> $payload */
function payloadHasClockOrTime(array $payload): bool
{
    $stack = [$payload];
    while ($stack !== []) {
        $current = array_pop($stack);
        foreach ($current as $key => $value) {
            if (is_string($key) && preg_match('/clock|time|minute|second/i', $key) === 1) {
                return true;
            }
            if (is_array($value)) {
                $stack[] = $value;
            }
        }
    }

    return false;
}

function classListHasGame(string $html): bool
{
    if (preg_match_all('/class="([^"]*)"/', $html, $matches) !== 1 && $matches[1] === []) {
        return false;
    }

    foreach ($matches[1] as $classList) {
        $parts = preg_split('/\s+/', trim($classList)) ?: [];
        if (in_array('game', $parts, true)) {
            return true;
        }
    }

    return false;
}

$start = TrainingBoard::start();
check($start->sideToMove() === Color::White, 'starting position is white to move');
check(in_array('e4', $start->legalDestinations()['e2'] ?? [], true), 'e2 can reach e4 from the start');

$afterE4 = $start->play('e2e4');
check($afterE4 instanceof TrainingBoard && $afterE4->sideToMove() === Color::Black, 'e2e4 is legal and black is to move');
check($afterE4?->lastSan() === 'e4', 'e2e4 is recorded as e4');

$afterE5 = $afterE4?->play('e7e5');
check($afterE5 instanceof TrainingBoard && $afterE5->sideToMove() === Color::White, 'e7e5 is legal and white is to move again');
check($afterE5?->lastSan() === 'e5', 'e7e5 is recorded as e5');

$fenBeforeIllegal = $start->fen();
$illegal = $start->play('e2e5');
check($illegal === null, 'e2e5 from the start is rejected');
check(
    $start->fen() === $fenBeforeIllegal && $start->fen() === Position::STARTING_FEN,
    'a rejected move leaves the FEN unchanged',
);

check(!payloadHasClockOrTime($start->payload()), 'starting state has no clock or time fields');
check(
    $afterE4 instanceof TrainingBoard && !payloadHasClockOrTime($afterE4->payload()),
    'state after a move has no clock or time fields',
);

$reset = $afterE4?->reset();
check(
    $reset instanceof TrainingBoard
        && $reset->fen() === Position::STARTING_FEN
        && $reset->sideToMove() === Color::White
        && in_array('e4', $reset->legalDestinations()['e2'] ?? [], true)
        && $reset->lastSan() === null,
    'reset to the starting FEN restores the start',
);

// Fool's mate: 1.f3 e5 2.g4 Qh4#. White to move is checkmated.
$mateFen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
$mate = TrainingBoard::fromFen($mateFen);
$termination = $mate->termination();
check(
    $termination !== null
        && $termination->reason === GameResultReason::Checkmate
        && $termination->winner === Color::Black
        && $mate->legalDestinations() === [],
    'checkmate is terminal',
);
$mateFenBefore = $mate->fen();
check(
    $mate->play('e2e4') === null && $mate->fen() === $mateFenBefore,
    'a terminal position accepts no further move',
);

$root = dirname(__DIR__);
(new Dotenv())->bootEnv($root . '/.env');
$kernel = new Kernel($_SERVER['APP_ENV'] ?? 'dev', (bool) ($_SERVER['APP_DEBUG'] ?? true));
$kernel->boot();

$page = $kernel->handle(Request::create('/entrenar', 'GET'));
$html = $page->getContent() ?: '';

check($page->getStatusCode() === 200, 'GET /entrenar responds 200');
check(str_contains($html, 'Entrenar'), 'training HTML contains Entrenar');
check(str_contains($html, 'No timer') && str_contains($html, 'aria-current="page">Solo'), 'Solo is the active untimed board');
check(str_contains($html, 'Reset') && str_contains($html, 'Flip') && str_contains($html, 'Mute'), 'Solo offers Reset, Flip and Mute');
check(str_contains($html, 'data-board'), 'training HTML contains a board element');
check(!str_contains($html, 'data-clock'), 'training HTML does not contain data-clock');
check(str_contains($html, 'game-page'), 'training page uses the game-page body class');
check(!classListHasGame($html), 'training root does not use the game class');
check(!preg_match('/\d+:\d{2}/', $html), 'training HTML has no clock times');
check(!str_contains($html, 'Time control') && !str_contains($html, 'per player'), 'training HTML has no time-control copy');

$illegalResponse = $kernel->handle(Request::create(
    '/api/entrenar/moves',
    'POST',
    server: ['CONTENT_TYPE' => 'application/json'],
    content: json_encode(['fen' => Position::STARTING_FEN, 'uci' => 'e2e5'], JSON_THROW_ON_ERROR),
));
$illegalBody = json_decode($illegalResponse->getContent() ?: '', true);
check($illegalResponse->getStatusCode() === 422, 'POST illegal move is 422');
check(
    is_array($illegalBody) && ($illegalBody['fen'] ?? null) === Position::STARTING_FEN,
    'POST illegal move reports the unchanged FEN',
);
check(is_array($illegalBody) && !payloadHasClockOrTime($illegalBody), '422 payload has no clock or time fields');

$legalResponse = $kernel->handle(Request::create(
    '/api/entrenar/moves',
    'POST',
    server: ['CONTENT_TYPE' => 'application/json'],
    content: json_encode(['fen' => Position::STARTING_FEN, 'uci' => 'e2e4'], JSON_THROW_ON_ERROR),
));
$legalBody = json_decode($legalResponse->getContent() ?: '', true);
check($legalResponse->getStatusCode() === 200, 'POST e2e4 is 200');
check(
    is_array($legalBody)
        && ($legalBody['sideToMove'] ?? null) === 'black'
        && ($legalBody['san'] ?? null) === 'e4'
        && !payloadHasClockOrTime($legalBody),
    'POST e2e4 returns black to move without clocks',
);

$create = $kernel->handle(Request::create('/', 'GET'))->getContent() ?: '';
check(
    str_contains($create, 'With a friend') && str_contains($create, 'Solo'),
    'home offers friend and solo modes',
);
check(
    preg_match('/<a\b[^>]*href="\/entrenar"[^>]*>\s*Open solo board\s*<\/a>/', $create) === 1,
    'Open solo board links to the practice board',
);
check(
    str_contains($create, 'method="post" action="/challenges"')
        && str_contains($create, 'name="white" value="creator" checked')
        && str_contains($create, 'name="minutes" value="5" checked'),
    'friend mode defaults to the creator playing White with five minutes',
);
check(
    str_contains($create, '>Create game</button>') && !str_contains($create, 'id="enter-game"'),
    'Create game submits directly without a second Play step',
);
check(
    str_contains($create, 'name="white" value="opponent"')
        && str_contains($create, 'name="white" value="random"')
        && str_contains($create, 'name="minutes" value="10"'),
    'friend mode also offers Friend, Random and ten minutes',
);
check(
    preg_match(
        '/<footer class="site-footer">\s*Built by <a href="https:\/\/nicofetter\.com">@nicofetter<\/a>\s*<\/footer>/',
        $create,
    ) === 1,
    'pages credit the builder',
);

exit($failed === 0 ? 0 : 1);
