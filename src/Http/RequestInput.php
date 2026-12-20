<?php

declare(strict_types=1);

namespace App\Http;

use Symfony\Component\HttpFoundation\Request;

final class RequestInput
{
    public static function bodyParam(Request $request, string $name): ?string
    {
        $body = self::body($request);
        $value = $body[$name] ?? null;

        if (is_bool($value)) {
            return $value ? 'true' : 'false';
        }

        if (is_int($value) || is_float($value)) {
            return (string) $value;
        }

        return is_string($value) && $value !== '' ? $value : null;
    }

    public static function queryParam(Request $request, string $name): ?string
    {
        $value = $request->query->get($name, '');

        return is_string($value) && $value !== '' ? $value : null;
    }

    public static function cookie(Request $request, string $name): ?string
    {
        $value = $request->cookies->get($name, '');

        return is_string($value) && $value !== '' ? $value : null;
    }

    public static function wantsJson(Request $request): bool
    {
        if (str_starts_with($request->getPathInfo(), '/api/')) {
            return true;
        }

        return str_contains((string) $request->headers->get('Accept', ''), 'application/json');
    }

    /** @return array<string, mixed> */
    public static function body(Request $request): array
    {
        $contentType = (string) $request->headers->get('Content-Type', '');

        if (str_contains($contentType, 'application/json')) {
            $decoded = json_decode($request->getContent(), true);

            return is_array($decoded) ? $decoded : [];
        }

        return $request->request->all();
    }
}
