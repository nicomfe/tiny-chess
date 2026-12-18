<?php
/** @var string|null $error */
/** @var string|null $minutes */
/** @var string|null $white */

$error ??= null;
$minutes ??= '5';
$white ??= 'creator';
?>
<div class="create-home">
    <header class="create-home__header">
        <img src="/assets/chess-doodle.jpg" width="192" height="144" alt="Hand-drawn illustration of a person playing chess">
        <h1>Tiny Chess</h1>
        <p>Play with a friend or practice solo.</p>
    </header>

    <div class="create-home__modes" role="radiogroup" aria-label="Game mode">
        <label>
            <input type="radio" name="mode" value="friend" aria-controls="friend-panel" checked>
            <span>With a friend</span>
        </label>
        <label>
            <input type="radio" name="mode" value="solo" aria-controls="solo-panel">
            <span>Solo</span>
        </label>
    </div>

    <section id="friend-panel" class="create-home__panel" aria-label="Play with a friend">
        <form method="post" action="/challenges" id="create-game">
            <fieldset>
                <legend>Who plays White?</legend>
                <div class="create-home__chips">
                    <label>
                        <input type="radio" name="white" value="creator" <?= $white === 'creator' ? 'checked' : '' ?>>
                        <span>Me</span>
                    </label>
                    <label>
                        <input type="radio" name="white" value="opponent" <?= $white === 'opponent' ? 'checked' : '' ?>>
                        <span>Friend</span>
                    </label>
                    <label id="random-color" hidden>
                        <input type="radio" name="white" value="random">
                        <span>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                                <path d="M3 6h3l4 4m4 4 4 4h3m-4-4 4 4-4 4M3 18h3L18 6h3m-4-4 4 4-4 4"/>
                            </svg>
                            Random
                        </span>
                    </label>
                </div>
            </fieldset>

            <fieldset>
                <legend>Time control</legend>
                <div class="create-home__chips">
                    <?php foreach (['5', '10'] as $duration): ?>
                        <label>
                            <input type="radio" name="minutes" value="<?= $duration ?>" <?= $minutes === $duration ? 'checked' : '' ?>>
                            <span><?= $duration ?> min</span>
                        </label>
                    <?php endforeach; ?>
                </div>
            </fieldset>

            <button type="submit" class="create-home__primary">Create game</button>
        </form>
        <p id="create-error" role="alert"><?= e($error ?? '') ?></p>
    </section>

    <section id="solo-panel" class="create-home__panel" aria-label="Play solo">
        <div>
            <h2>Free board · No timer</h2>
            <p>Move both sides freely. Reset the position or flip the board anytime.</p>
        </div>
        <a class="create-home__primary" href="/entrenar">Open solo board</a>
    </section>
</div>
<script type="module" src="/assets/create.js"></script>
