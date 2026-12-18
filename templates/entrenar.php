<?php

/** @var array{
 *     fen: string,
 *     sideToMove: string,
 *     legalDestinations: array<string, list<string>>,
 *     check: bool,
 *     termination: array{winner: string|null, reason: string}|null
 * } $board
 */

$minutes = null;
$state = json_encode(
    $board,
    JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT,
);
?>
<div class="train" data-train data-orientation="white">
    <?php require __DIR__ . '/board-header.php'; ?>
    <div class="game__shell">
        <section class="play" aria-label="Chessboard">
            <div class="board" data-board></div>
        </section>
        <aside class="game__panel" aria-label="Game actions">
            <header>
                <h1>Actions</h1>
                <span>No timer</span>
            </header>
            <p class="move-error" data-move-error role="alert" hidden></p>
            <p class="result" role="status" data-result hidden></p>
            <div class="actions">
                <button type="button" data-reset><?= $icon('reset') ?> Reset</button>
                <button type="button" data-flip><?= $icon('flip') ?> Flip</button>
                <button type="button" data-mute aria-pressed="false">
                    <?= $icon('sound') . $icon('muted') ?>
                    <span>Mute</span>
                    <span>Unmute</span>
                </button>
            </div>
        </aside>
    </div>
    <script type="application/json" data-train-state><?= $state ?></script>
</div>
