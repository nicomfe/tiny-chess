<?php

declare(strict_types=1);

namespace App;

use Chess\Game\MatchLinkFactory;

final class MatchLinkFactoryFactory
{
    public static function fromBaseUrl(?string $baseUrl): MatchLinkFactory
    {
        $trimmed = $baseUrl === null ? '' : rtrim($baseUrl, '/');

        return new MatchLinkFactory($trimmed === '' ? null : $trimmed);
    }
}
