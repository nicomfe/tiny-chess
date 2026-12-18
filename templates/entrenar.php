<?php

/** @var array{
 *     fen: string,
 *     sideToMove: string,
 *     legalDestinations: array<string, list<string>>,
 *     check: bool,
 *     termination: array{winner: string|null, reason: string}|null
 * } $board
 */

$state = json_encode(
    $board,
    JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT,
);
?>
<div class="train" data-train data-orientation="white">
    <div class="game__shell" data-game-shell>
        <div class="game__stage">
            <section class="play play--stacked">
                <div class="game__board-stack">
                    <div class="board-frame">
                        <div class="board" data-board></div>
                    </div>
                </div>
                <p class="move-error" data-move-error role="alert" hidden></p>
            </section>
        </div>

        <aside class="game__panel" id="train-panel" data-game-panel>
            <h1>Entrenar</h1>
            <p class="lead">Move either color. Only legal moves are accepted.</p>
            <p class="result" role="status" data-result hidden></p>
            <div class="actions">
                <div class="actions__buttons">
                    <button type="button" data-reset>Reset position</button>
                    <button type="button" data-flip>Flip board</button>
                    <button type="button" data-mute aria-pressed="false">Mute sounds</button>
                </div>
            </div>
        </aside>
    </div>

    <button type="button"
            class="game__panel-toggle"
            data-game-panel-toggle
            aria-controls="train-panel"
            aria-expanded="false">
        Practice
    </button>
    <script type="application/json" data-train-state><?= $state ?></script>
</div>
