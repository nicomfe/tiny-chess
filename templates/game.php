<?php

use Chess\Game\Color;
use Chess\Game\GameMatch;
use Chess\Game\MatchStatus;
use Chess\Game\Role;

/** @var GameMatch $match */
/** @var Role $role */
/** @var string $playUrl */

$isWaiting = $match->status === MatchStatus::Waiting;
$isAbandoned = $match->status === MatchStatus::Abandoned;
$isFinished = $match->status === MatchStatus::Finished;
$minutes = $match->timeControl->minutes();

// A spectator has no color, which is both the fixed white-at-the-bottom view
// and what tells the board to accept no input at all.
$ownColor = $match->colorFor($role);
$orientation = $ownColor ?? Color::White;
$clock = static function (Color $color) use ($ownColor, $match): void {
    $label = "";
    if ($ownColor !== null) {
        $label = ($color === $ownColor ? 'You' : 'Friend');
    }
    $remaining = $color === Color::White ? $match->whiteRemainingMs : $match->blackRemainingMs;
    $seconds = $remaining === null ? $match->timeControl->value : (int) ceil($remaining / 1000);
    ?>
    <div class="game__clock" data-clock="<?= $color->value ?>">
        <span><?= e($label) ?></span>
        <span data-clock-time><?= sprintf('%02d:%02d', intdiv($seconds, 60), $seconds % 60) ?></span>
    </div>
    <?php
};
?>
<div class="game"
     data-match-id="<?= e($match->id) ?>"
     data-status="<?= e($match->status->value) ?>"
     data-role="<?= e($role->value) ?>"
     data-fen="<?= e($match->fen) ?>"
     data-orientation="<?= e($orientation->value) ?>"
     data-color="<?= e($ownColor?->value ?? '') ?>">
    <?php require __DIR__ . '/board-header.php'; ?>
    <?php if ($isAbandoned): ?>
        <h1>Challenge expired</h1>
        <p>Nobody joined in time. Start a new game or ask for a new link.</p>
    <?php else: ?>
    <div class="game__shell">
        <?php $clock($orientation->opposite()); ?>
        <section class="play" aria-label="Chessboard">
            <div class="board" data-board></div>
            <div class="ceremony" data-ceremony hidden>
                <div class="ceremony__splash" data-ceremony-start>
                    <div class="splash__you">
                        <span class="disc" data-ceremony-disc="you"></span>
                        <strong data-ceremony-label="you"></strong>
                    </div>
                    <div class="splash__vs">
                        <span class="splash__flash" aria-hidden="true"></span>
                        vs
                    </div>
                    <div class="splash__friend">
                        <span class="disc" data-ceremony-disc="friend"></span>
                        <strong data-ceremony-label="friend"></strong>
                    </div>
                    <p class="splash__luck">Good luck</p>
                </div>
                <div class="ceremony__finale" data-ceremony-end>
                    <div class="result-card" data-ceremony-card>
                        <p class="result-card__title" data-ceremony-title></p>
                        <p class="result-card__reason" data-ceremony-reason></p>
                    </div>
                </div>
                <div class="confetti" data-ceremony-confetti aria-hidden="true"></div>
            </div>
            <?php if ($ownColor !== null && $match->allowsMoves()): ?>
                <div class="resign-confirm" data-resign-confirm hidden>
                    <button type="button" class="resign-confirm__backdrop" data-resign-confirm-dismiss
                            aria-label="Cancel resignation"></button>
                    <div class="resign-confirm__panel" role="dialog" aria-modal="true" aria-labelledby="resign-confirm-title">
                        <h2 id="resign-confirm-title" class="resign-confirm__title">Resign this game?</h2>
                        <p class="resign-confirm__lead">Your opponent will win. This cannot be undone.</p>
                        <div class="resign-confirm__actions">
                            <button type="button" class="resign-confirm__yes actions__resign" data-resign-yes>Yes, resign</button>
                            <button type="button" class="resign-confirm__cancel" data-resign-no>No, keep playing</button>
                        </div>
                    </div>
                </div>
            <?php endif; ?>
        </section>
        <?php $clock($orientation); ?>
        <aside class="game__panel<?= $isWaiting ? ' panel-notice' : '' ?>" aria-label="Game actions">
            <?php if ($isWaiting): ?>
                <h1>Waiting for friend</h1>
            <?php else: ?>
                <header>
                    <h1>TinyChess</h1>
                    <span><?= $isFinished ? 'Game over' : 'In progress' ?></span>
                </header>
            <?php endif; ?>
            <?php if ($ownColor !== null && !$isFinished): ?>
                <div class="invite">
                    <button type="button" data-copy>
                        <?= $icon('link') ?>
                        <span data-copy-label aria-live="polite">Copy link</span>
                        <?php if (!$isWaiting): ?>
                            <span class="invite__url"><?= e(preg_replace('#^https?://#', '', $playUrl)) ?></span>
                        <?php endif; ?>
                    </button>
                    <input readonly hidden value="<?= e($playUrl) ?>" aria-label="Link to share with your friend">
                </div>
            <?php endif; ?>
            <?php if ($isFinished): ?>
                <p class="result" role="status" data-result><?= e($match->resultHeadline()) ?></p>
            <?php elseif (!$isWaiting): ?>
                <p data-turn role="status" hidden></p>
            <?php endif; ?>
            <?php if ($role === Role::Spectator && !$isWaiting): ?>
                <p>You are watching this challenge. Both seats are taken.</p>
            <?php endif; ?>
            <?php if (!$isWaiting): ?>
                <p class="move-error" data-move-error role="alert" hidden></p>
                <ol class="moves" data-move-list></ol>
            <?php endif; ?>
            <?php if ($ownColor !== null && $match->allowsMoves()): ?>
                <div class="actions" data-actions>
                    <div class="panel-notice panel-cover" data-draw-pending hidden role="status">
                        <p>Draw offered to your friend.</p>
                        <p class="panel-notice__hint">Waiting reply</p>
                    </div>
                    <div class="panel-notice panel-cover" data-draw-incoming hidden role="region" aria-label="Draw offer">
                        <p>Draw offered</p>
                        <div class="draw-offer__choices">
                            <button type="button" data-accept-draw><?= $icon('check') ?> Accept</button>
                            <button type="button" data-decline-draw><?= $icon('x') ?> Decline</button>
                        </div>
                    </div>
                    <button type="button" data-offer-draw><?= $icon('draw') ?> Propose draw</button>
                    <button type="button" class="actions__resign" data-resign><?= $icon('flag') ?> Resign</button>
                    <button type="button" data-mute aria-pressed="false">
                        <?= $icon('sound') . $icon('muted') ?>
                        <span>Mute</span>
                        <span>Unmute</span>
                    </button>
                </div>
            <?php endif; ?>
        </aside>
    </div>
    <?php endif; ?>
</div>
