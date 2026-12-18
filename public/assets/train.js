import { Chessground } from './vendor/chessground.min.js';
import { watchInvalidMoves } from './invalid-action.js';
import { armSounds, playSound, playSounds, preloadSounds, soundsForTransition } from './sounds.js';

const PROMOTION_CHOICES = [
    { piece: 'q', label: 'Queen' },
    { piece: 'r', label: 'Rook' },
    { piece: 'b', label: 'Bishop' },
    { piece: 'n', label: 'Knight' },
];

/**
 * Practice board. Both colors are played from this page, with no clock.
 * Legality stays on the server; this module only shows the position it returns.
 */
export function startTrain(root) {
    const stateNode = root.querySelector('[data-train-state]');
    const boardElement = root.querySelector('[data-board]');
    if (!stateNode || !boardElement) {
        return;
    }

    const initialText = stateNode.textContent ?? '';
    let state = JSON.parse(initialText);
    let orientation = root.dataset.orientation === 'black' ? 'black' : 'white';
    let muted = false;
    let moveCount = 0;
    let moves = [];
    let lastMove = [];
    let picker = null;
    let epoch = 0;

    const errorLine = root.querySelector('[data-move-error]');
    const resultLine = root.querySelector('[data-result]');
    const muteButton = root.querySelector('[data-mute]');

    armSounds();
    preloadSounds();

    const ground = Chessground(boardElement, {
        fen: state.fen,
        orientation,
        coordinates: true,
        highlight: { lastMove: true, check: true },
        draggable: { showGhost: true },
        movable: {
            free: false,
            color: state.sideToMove,
            dests: destsOf(state),
            showDests: true,
            events: { after: onPieceDropped },
        },
    });
    watchInvalidMoves(boardElement, ground, signalInvalid);

    function signalInvalid() {
        if (!muted) {
            playSound('invalid');
        }
    }

    draw();
    bindPanel(root);

    root.querySelector('[data-reset]')?.addEventListener('click', resetPosition);
    root.querySelector('[data-flip]')?.addEventListener('click', flipBoard);
    muteButton?.addEventListener('click', toggleMute);

    function onPieceDropped(from, to) {
        if (state.termination) {
            draw();
            return;
        }

        if (needsPromotion(to)) {
            askPromotion(from, to);
            return;
        }

        submit(from + to);
    }

    function needsPromotion(to) {
        const piece = ground.state.pieces.get(to);

        return piece?.role === 'pawn' && (to[1] === '8' || to[1] === '1');
    }

    function askPromotion(from, to) {
        picker?.remove();

        const next = document.createElement('div');
        next.className = 'promotion';
        next.innerHTML = '<p>Promote to</p>';

        for (const { piece, label } of PROMOTION_CHOICES) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.addEventListener('click', () => {
                next.remove();
                picker = null;
                submit(from + to + piece);
            });
            next.append(button);
        }

        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'promotion__cancel';
        cancel.textContent = 'Cancel';
        cancel.addEventListener('click', () => {
            next.remove();
            picker = null;
            draw();
        });
        next.append(cancel);
        picker = next;

        root.querySelector('.play')?.prepend(next);
    }

    async function submit(uci) {
        const previous = soundView(state, moveCount, moves);
        const sentAt = epoch;

        try {
            const response = await fetch('/api/entrenar/moves', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ fen: state.fen, uci }),
            });
            const payload = await response.json();

            if (sentAt !== epoch) {
                return;
            }

            if (!response.ok) {
                if (response.status === 422) {
                    signalInvalid();
                }
                showError(payload.message ?? 'That move was not accepted.');
                draw();
                return;
            }

            commit(previous, payload, uci);
        } catch {
            if (sentAt !== epoch) {
                return;
            }

            showError('The move could not be sent. Check your connection.');
            draw();
        }
    }

    function commit(previous, next, uci) {
        const san = typeof next.san === 'string' ? next.san : '';
        const nextMoves = san === '' ? moves : moves.concat([{ number: moveCount + 1, san }]);
        const nextCount = san === '' ? moveCount : moveCount + 1;
        const upcoming = soundView(next, nextCount, nextMoves);

        state = next;
        moveCount = nextCount;
        moves = nextMoves;
        lastMove = [uci.slice(0, 2), uci.slice(2, 4)];
        showError('');
        // The piece animation and the cue start in this same turn.
        draw();
        if (!muted) {
            playSounds(soundsForTransition(previous, upcoming));
        }
    }

    function resetPosition() {
        epoch += 1;
        picker?.remove();
        picker = null;
        state = JSON.parse(initialText);
        moveCount = 0;
        moves = [];
        lastMove = [];
        showError('');
        draw();
    }

    function flipBoard() {
        picker?.remove();
        picker = null;
        orientation = orientation === 'white' ? 'black' : 'white';
        root.dataset.orientation = orientation;
        draw();
    }

    function toggleMute() {
        muted = !muted;
        if (muteButton) {
            muteButton.textContent = muted ? 'Unmute sounds' : 'Mute sounds';
            muteButton.setAttribute('aria-pressed', muted ? 'true' : 'false');
        }
    }

    function draw() {
        const over = state.termination != null;

        ground.set({
            fen: state.fen,
            orientation,
            turnColor: state.sideToMove,
            check: state.check ? state.sideToMove : false,
            lastMove,
            viewOnly: over,
            movable: {
                color: over ? undefined : state.sideToMove,
                dests: destsOf(state),
            },
        });
        drawResult();
    }

    function drawResult() {
        if (!resultLine) {
            return;
        }

        if (state.termination == null) {
            resultLine.hidden = true;
            resultLine.textContent = '';
            return;
        }

        resultLine.hidden = false;
        resultLine.textContent = resultHeadline(state.termination);
    }

    function showError(message) {
        if (!errorLine) {
            return;
        }

        errorLine.hidden = message === '';
        errorLine.textContent = message;
    }
}

function destsOf(position) {
    const raw = position.legalDestinations;
    if (!raw || Array.isArray(raw)) {
        return new Map();
    }

    return new Map(Object.entries(raw));
}

function soundView(position, count, plyList) {
    return {
        status: position.termination ? 'finished' : 'active',
        moveCount: count,
        moves: plyList,
        check: Boolean(position.check),
    };
}

function resultHeadline(termination) {
    if (termination.winner == null) {
        if (termination.reason === 'stalemate') {
            return 'Draw by stalemate';
        }
        if (termination.reason === 'insufficient_material') {
            return 'Draw by insufficient material';
        }

        return 'Draw';
    }

    const side = termination.winner === 'white' ? 'White' : 'Black';
    if (termination.reason === 'checkmate') {
        return `${side} wins by checkmate`;
    }

    return `${side} wins`;
}

function bindPanel(root) {
    const shell = root.querySelector('[data-game-shell]');
    const toggle = root.querySelector('[data-game-panel-toggle]');
    if (!shell || !toggle) {
        return;
    }

    const close = () => {
        shell.classList.remove('is-panel-open');
        toggle.setAttribute('aria-expanded', 'false');
    };

    toggle.addEventListener('click', () => {
        const open = shell.classList.toggle('is-panel-open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    shell.addEventListener('click', (event) => {
        if (event.target === shell && shell.classList.contains('is-panel-open')) {
            close();
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && shell.classList.contains('is-panel-open')) {
            close();
        }
    });
}
