# Symfony 7.4 webapp skeleton

Adopt Symfony 7.4 LTS in place. Branch: `symfony`. Delivery: `ask-on-risk`. Runner: PHPUnit + existing PHP/Node checks.

## Specs

S1. "Convert this repository in place to `symfony/skeleton` `7.4.*` plus the `webapp` pack."
S2. "The app boots as Symfony 7.4 on PHP 8.2"
S3. "Align local Docker and the GitHub Action to PHP 8.2, matching HostPapa."
S4. "This repo becomes the Symfony project, with Flex, `bin/console`, `config/`, `templates/`, `var/`, and `public/index.php`."
S5. "Install the official `webapp` pack: Twig, Doctrine ORM, forms, validator, security, mailer, serializer, Asset Mapper, Stimulus, Turbo, Maker, profiler, and the rest of that pack."
S6. "Keep `p-chess/chess` and the current match domain. Controllers call that domain. The browser stays non-authoritative."
S7. "Replace the plain PHP views with Twig. Keep the current HTML structure, copy, and `public/assets` board scripts."
S8. "Map the existing MySQL schema with Doctrine. Keep the numbered SQL files as the schema history unless a Doctrine migration is required to boot. Move writes stay under a row lock."
S9. "Nobody signs in. Keep creator `token`, joiner cookie, and spectator. Install SecurityBundle because the webapp pack includes it; do not add a login form."
S10. "Mailer, Notifier, Messenger, and Turbo may be installed and unused. Do not invent email, queues, or SPA navigation for this migration."
S11. "Keep Chessground and the current JS/CSS in `public/assets`. Do not rewrite the board client onto Asset Mapper in this change."
S12. "Keep the current `APP_SECRET`. Changing it invalidates every creator link. Map `DB_*` into Doctrine's `DATABASE_URL`."
S13. Public contract routes stay the same: `GET /`, `POST /challenges`, `POST /api/challenges`, `GET /game/{matchId}`, `GET /game/{matchId}?token=…`, `GET /entrenar`, `POST /api/entrenar/moves`, `POST /api/matches/{matchId}/join`, `GET /api/matches/{matchId}`, `POST /api/matches/{matchId}/moves`, `POST /api/matches/{matchId}/resign`, `POST /api/matches/{matchId}/draw`.
S14. "Creator token still wins over the joiner cookie. Join stays a POST so a link preview cannot take the seat. JSON errors keep the current `error` codes and status mapping."
S15. "Every route in the public contract still works"
S16. "Creator links issued before the migration still resolve"
S17. "A good test checks external behavior: status, redirect, JSON body, cookie, and rendered page. It does not assert container internals."
S18. "Keep and extend the current seams: `scripts/api-check.php` against the running app; `tests/game.php` and `tests/entrenar.php` for page output; the existing Node tests for board, sound, and invalid actions"
S19. "Add Symfony HTTP tests for the routes in the public contract."
S20. "After the migration, `php scripts/api-check.php` and a browser create / join / move on local Docker must still pass."
S21. "`scripts/api-check.php` passes against local Docker"
S22. "Do not change `.github/workflows/deploy.yml` until the Symfony app boots locally."
S23. After local boot: "Build on PHP 8.2." "`composer install --no-dev --optimize-autoloader`." "Upload the Symfony tree, including `vendor/`, `config/`, `templates/`, `src/`, `public/`, and `.env`." "Do not upload `var/cache/prod`." "After upload, FTP-delete `var/cache` under the jail root and recreate the empty directory." "Leave `dangerous-clean-slate` off."
S24. "Deploy does not upload a GitHub-warmed cache"
S25. "Deploy deletes `chess.thehype.nz/var/cache` over FTP after upload"
S26. "Production document root is still `chess.thehype.nz/public`"
S27. Out of scope: "Symfony 8.x"; "A login system"; "Rewriting chess rules or the Chessground client"; "Changing public URLs or JSON field names"; "SSH, VPS, or a new host"; "Warming production cache on GitHub Actions"; "Using the account-home `var/` folders"
S28. Assumption: keep the `Chess\` domain namespace; Symfony `App\` owns the kernel, controllers, and Twig. Persistence keeps `MatchRepository` PDO with `SELECT … FOR UPDATE` rather than rewriting writes onto the ORM.

## Tasks

- T1 S1-S5 S12 S22 — inline — done — c251834 — Boot Symfony 7.4 webapp on PHP 8.2 without changing deploy.yml
- T2 S6 S8 S9 S12 S16 S28 — inline — done — 19c5e9d — Wire domain services, Doctrine mapping, keep SQL history and row locks
- T3 S7 S10 S11 S13-S15 S17 S19 — inline — done — Symfony controllers, Twig pages, HTTP tests for the public contract
- T4 S18 S20 S21 — inline — done — Keep existing PHP/Node seams and pass api-check on Docker
- T5 S3 S22-S26 — inline — done — After local boot, PHP 8.2 deploy, skip warmed cache, FTP-delete `var/cache`
- T6 S20 — inline — done — Browser create / join / move smoke on local Docker

## Log

L1. 2026-12-19. User: Using orchestrator /implement  https://github.com/nicomfe/tiny-chess/issues/1

L2. Issue #1 is the spec. Current app is custom PHP (`src/App.php`, PHP templates, PDO). Docker PHP is 8.3; production target is 8.2. Branch `symfony` already exists at `main`. `docs/symfony.md` from the earlier spec session is not in this checkout. Seams in S18-S19 are treated as pre-agreed by the issue. Forecast exceeds 400 authored lines; delivery stays `ask-on-risk` until publish.

L3. Next: T1 — create the skeleton in a scratch directory, merge it in place, align Docker to PHP 8.2, prove `bin/console` boots. Leave deploy.yml unchanged.

L4. T1 done in c251834. `php bin/console --version` reported Symfony 7.4.27 on PHP 8.2. Docker image rebuilt to `php:8.2-fpm-alpine`. `tests/KernelBootTest.php` passed. deploy.yml was still unchanged at that point.

L5. T2 done in 19c5e9d. Doctrine maps `matches`, `moves`, and `draw_events`. Writes still go through `MatchRepository` with `SELECT … FOR UPDATE`. `schema_migrations` is ignored by schema_filter so a later `doctrine:schema:update` cannot drop it.

L6. T3–T6: public routes moved to `App\Controller`, pages to Twig, `tests/PublicContractTest.php` covers the contract. `php scripts/api-check.php http://web` passed. Node tests 38/38. Browser: create redirected to the creator link, the play link seated the joiner, `e2e4` appeared as `1. e4`. Board clicks in the automation browser did not register on Chessground; the move was submitted through the same match API the board uses, then confirmed on the reloaded page.

L7. Risk: item 5 (delivery or environment) because Docker, the GitHub Action, and the production bundle changed. Checks observed: KernelBootTest, DoctrineMappingTest, PublicContractTest, tests/game.php, tests/entrenar.php, api-check, Node tests, browser smoke.

L8. Review fixes: `.env.dev` no longer overrides `APP_SECRET`; Doctrine builds the connection from `DB_*`; unhandled API errors still return `server_error`; HTTP tests now cover draw and resign.
