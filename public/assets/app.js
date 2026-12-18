import { startWaitingBoard, startBoard } from './board.js';
import { STOP, followState } from './poll.js';
import { startTrain } from './train.js';

const copy = document.querySelector('[data-copy]');
let resetCopyLabel;
copy?.addEventListener('click', async () => {
    const input = copy.nextElementSibling;
    const label = copy.querySelector('[data-copy-label]');
    clearTimeout(resetCopyLabel);
    try {
        await navigator.clipboard.writeText(input.value);
        label.textContent = 'Copied!';
        input.hidden = true;
    } catch {
        label.textContent = 'Copy manually';
        input.hidden = false;
        input.focus();
        input.select();
    }
    resetCopyLabel = setTimeout(() => { label.textContent = 'Copy link'; }, 1600);
});

/**
 * Link previews (iMessage, Slack, etc.) GET the play URL without running JS.
 * Claim the joiner seat here so the real opponent keeps the open seat.
 */
const pendingJoinGame = document.querySelector(
    '.game[data-status="waiting"][data-role="spectator"]',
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

const game = document.querySelector('.game');
if (game?.dataset.status === 'waiting') {
    startWaitingBoard(game);
    // Keep the creator's token on polls until the live board takes over.
    const url = `/api/matches/${game.dataset.matchId}${window.location.search}`;

    followState(() => url, (state) => {
        if (state.status !== game.dataset.status) {
            window.location.reload();

            return STOP;
        }
    });
} else if (game?.querySelector('[data-board]')) {
    startBoard(game);
}

const trainRoot = document.querySelector('[data-train]');
if (trainRoot) {
    startTrain(trainRoot);
}
