<?php

declare(strict_types=1);

namespace App\Http;

use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;

final class JoinerCookies
{
    private const NAME_PREFIX = 'joiner_';
    private const LIFETIME_SECONDS = 7 * 24 * 60 * 60;

    public static function read(Request $request, string $matchId): ?string
    {
        return RequestInput::cookie($request, self::NAME_PREFIX . $matchId);
    }

    public static function attach(Response $response, Request $request, string $matchId, ?string $rawToken): Response
    {
        if ($rawToken === null) {
            return $response;
        }

        $response->headers->setCookie(Cookie::create(
            self::NAME_PREFIX . $matchId,
            $rawToken,
            time() + self::LIFETIME_SECONDS,
            '/',
            null,
            $request->isSecure(),
            true,
            false,
            Cookie::SAMESITE_LAX,
        ));

        return $response;
    }
}
