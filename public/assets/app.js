import { startBackdropBoard, startBoard } from './board.js';
import { STOP, followState } from './poll.js';
import { startTrain } from './train.js';

async function copyPlayUrlFromContext(button) {
    const root = button.closest('[data-share-cta]') ?? button.parentElement;
    const input = root?.querySelector('input');
    if (!input) {
        return false;
    }

    try {
        await navigator.clipboard.writeText(input.value);
    } catch {
        input.select();
        document.execCommand('copy');
    }

    return true;
}

function flashCopyLabel(button, doneLabel = 'Copied') {
    const original = button.textContent;
    button.textContent = doneLabel;
    setTimeout(() => {
        button.textContent = original;
    }, 1500);
}

/**
 * Link previews (iMessage, Slack, etc.) GET the play URL without running JS.
 * Claim the joiner seat here so the real opponent keeps the open seat.
 */
const pendingJoinGame = document.querySelector(
    '.game[data-status="waiting"][data-role="spectator"]:not(.game--share-waiting)',
);
if (pendingJoinGame && !window.location.search.includes('token=')) {
    const matchId = pendingJoinGame.dataset.matchId;
    try {
        const response = await fetch(`/api/matches/${matchId}/join`, {
            method: 'POST',
            credentials: 'same-origin',
        });
        if (response.ok) {
            const payload = await response.json();
            if (payload.role === 'joiner') {
                window.location.reload();
            }
        }
    } catch {
        // A dropped join attempt can be retried with a refresh.
    }
}

document.addEventListener('click', async (event) => {
    const shareButton = event.target.closest('[data-share-play-url]');
    if (shareButton) {
        const root = shareButton.closest('[data-share-cta]');
        const input = root?.querySelector('input');
        const url = input?.value;
        if (!url) {
            return;
        }

        if (typeof navigator.share === 'function') {
            try {
                await navigator.share({ title: 'Chess challenge', url });
                return;
            } catch (error) {
                if (error?.name === 'AbortError') {
                    return;
                }
            }
        }

        if (await copyPlayUrlFromContext(shareButton)) {
            flashCopyLabel(shareButton, 'Link copied');
        }
        return;
    }

    const button = event.target.closest('[data-copy]');
    if (!button) {
        return;
    }

    if (!(await copyPlayUrlFromContext(button))) {
        return;
    }

    flashCopyLabel(button);
});

/**
 * Someone waiting for their opponent has nothing to click, so watch the match
 * from here and let the server re-render once the status moves on. Keeping the
 * query string means a creator's poll still carries their token.
 */
const waitingGame = document.querySelector('.game[data-status="waiting"]');
if (waitingGame) {
    const url = `/api/matches/${waitingGame.dataset.matchId}${window.location.search}`;

    followState(() => url, (state) => {
        if (state.status !== waitingGame.dataset.status) {
            window.location.reload();

            return STOP;
        }
    });
}

const shareWaitGame = document.querySelector('.game--share-waiting');
if (shareWaitGame) {
    startBackdropBoard(shareWaitGame);
}

const playableGame = document.querySelector('.game:not(.game--share-waiting) [data-board]')?.closest('.game');
if (playableGame) {
    startBoard(playableGame);
}

const trainRoot = document.querySelector('[data-train]');
if (trainRoot) {
    startTrain(trainRoot);
}

const gameShell = document.querySelector('[data-game-shell]');
const gameRoot = gameShell?.closest('.game');
if (gameShell && gameRoot) {
    const panel = gameShell.querySelector('[data-game-panel]');
    const toggle = gameRoot.querySelector('[data-game-panel-toggle]');
    if (panel && toggle) {
        const close = () => {
            gameShell.classList.remove('is-panel-open');
            toggle.setAttribute('aria-expanded', 'false');
        };

        toggle.addEventListener('click', () => {
            const open = gameShell.classList.toggle('is-panel-open');
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        });

        gameShell.addEventListener('click', (event) => {
            if (event.target === gameShell && gameShell.classList.contains('is-panel-open')) {
                close();
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && gameShell.classList.contains('is-panel-open')) {
                close();
            }
        });
    }
}
