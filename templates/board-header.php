<?php
/** @var int|null $minutes Null for solo practice. */
$icon = static function (string $name): string {
    $path = match ($name) {
        'back' => 'M20 12H4m7-7-7 7 7 7',
        'link' => 'M10 7H7a5 5 0 0 0 0 10h3m4 0h3a5 5 0 0 0 0-10h-3M8 12h8',
        'draw' => 'M8 17l4 4 9-9a4 4 0 0 0-6-6l-5 5a2 2 0 0 1-3-3l4-4 4 2M8 6a4 4 0 0 0-6 6l6 6m2-3 4 4m-1-6 3 3m0-5 2 2',
        'check' => 'M20 6 9 17l-5-5',
        'x' => 'M18 6 6 18M6 6l12 12',
        'flag' => 'M5 21V4h8l1 2h6v9h-8l-1-2H5',
        'reset' => 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
        'flip' => 'M8 16V3L4 7m4-4 4 4m4 1v13l4-4m-4 4-4-4',
        'sound' => 'M11 4 6 9H2v6h4l5 5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
        'muted' => 'M11 4 6 9H2v6h4l5 5zM16 9l6 6m0-6-6 6',
    };

    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
        . ' stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        . '<path d="' . $path . '"/></svg>';
};
?>
<header class="board-header">
    <a href="/"><?= $icon('back') ?> New game</a>
    <nav aria-label="Board mode">
        <?php if ($minutes === null): ?>
            <a href="/">Friend</a>
            <span aria-current="page">Solo</span>
        <?php else: ?>
            <span aria-current="page">Friend · <?= $minutes ?>m</span>
            <a href="/entrenar">Solo</a>
        <?php endif; ?>
    </nav>
</header>
