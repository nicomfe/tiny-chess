<?php
/** @var string $title */
/** @var string $content */
/** @var string $bodyClass */
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title><?= e($title) ?></title>
    <?php if ($bodyClass === 'create-home-page' || $bodyClass === 'game-page'): ?>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&amp;family=Geist+Mono:wght@500;600&amp;family=Outfit:wght@700&amp;display=swap">
    <?php endif; ?>
    <link rel="stylesheet" href="/assets/vendor/chessground.css">
    <link rel="stylesheet" href="/assets/app.css">
</head>
<body<?= $bodyClass !== '' ? ' class="' . e($bodyClass) . '"' : '' ?>>
    <main>
        <a class="brand" href="/">Tiny Chess</a>
        <?= $content ?>
    </main>
    <footer class="site-footer">
        Built by <a href="https://nicofetter.com">@nicofetter</a>
    </footer>
    <script src="/assets/app.js" type="module"></script>
</body>
</html>
