# Layout

| Path               | What lives there                                                 |
| ------------------ | ---------------------------------------------------------------- |
| `public/`          | Document root: front controller plus static assets               |
| `src/`             | Application code: Symfony `App\` plus the `Chess\` domain        |
| `src/Game/`        | Match domain: ids, time control, creation, seating, moves        |
| `templates/`       | Twig views                                                       |
| `db/migrations/`   | Numbered SQL migrations, applied by `scripts/migrate.php`        |
| `migrations/`      | Unused Doctrine migrations directory from the webapp pack. Schema history stays in `db/migrations/`. |
| `docker/`          | Local nginx and php-fpm images                                   |

Pretty URLs are handled by nginx in development (`try_files $uri /index.php`). The equivalent
Apache `.htaccess` rewrite arrives with the production hosting ticket.

## URLs

| URL                       | Who it is for                                               |
| ------------------------- | ----------------------------------------------------------- |
| `/`                       | Create a challenge                                          |
| `/game/{matchId}`         | The shareable play link — opponent and spectators           |
| `/game/{matchId}?token=…` | The creator's private link; the token proves creator role   |

## Roles

Nobody signs in, so a role is whatever credential the request happens to carry:

| Role        | How it is proved                                                           |
| ----------- | -------------------------------------------------------------------------- |
| `creator`   | The `token` query param on the creator link, checked against a stored hash  |
| `joiner`    | An httpOnly cookie, set when that browser first opened the play link        |
| `spectator` | Anyone else                                                                |

The creator token always wins, which is what lets a saved creator link work on any device and
without cookies. The joiner seat goes to the first browser that opens the play link and completes the join step
(`POST /api/matches/{id}/join` from the page script), and is then locked: the match becomes
`ready`, a second browser only ever watches, and a browser that loses its cookie has no way back
in. Every state response reports the caller's role under `you.role`.

The play page itself only resolves an existing role. Joining is a separate POST so link previews
that fetch the shared URL cannot take the seat; the state API also never hands one out.

## Playing

| Endpoint                            | What it does                                            |
| ----------------------------------- | ------------------------------------------------------- |
| `GET /api/matches/{id}?since={n}`   | Public state; `n` is the newest ply the caller has       |
| `POST /api/matches/{id}/join`       | Claims the open joiner seat for this browser             |
| `POST /api/matches/{id}/moves`      | Submits one move as `{"uci": "e2e4"}`                    |

The client is never authoritative. `src/Game/Position.php` is the only code that knows the rules,
and every submission is checked against the stored FEN under a row lock: both seats filled, game
not over, the mover's turn, and the move legal — including that a promotion piece is named exactly
when the move calls for one. A refused move changes nothing and comes back with a reason the mover
is shown (`not_a_player`, `not_your_turn`, `match_not_started`, `illegal_move`, …).

Plies are stored as UCI with a 1-based move number, keyed `(match_id, move_number)` so two
submissions racing for one turn cannot both land; SAN is stored alongside only so the move list can
be shown without replaying the game. The match row carries the current FEN, and white's first
accepted move is what turns `ready` into `active`.

Boards poll once a second with the newest ply they know, and a response carries only the plies
after it. The board is drawn from the server's FEN rather than from the move list, so it cannot
drift. Players get a `dests` map of legal moves for their own turn and nothing otherwise, which is
also what leaves a spectator's board with nothing to drag.
