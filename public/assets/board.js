import { Chessground } from './vendor/chessground.min.js';
import { playEndCeremony, playStartCeremony } from './ceremony.js';
import { watchInvalidMoves } from './invalid-action.js';
import { STOP, followState } from './poll.js';
import {
    armSounds,
    onSoundUnlockChange,
    playSound,
    playSounds,
    preloadSounds,
    soundsForTransition,
    tryUnlockSounds,
} from './sounds.js';

const PROMOTION_CHOICES = [
    { piece: 'q', label: 'Queen' },
    { piece: 'r', label: 'Rook' },
    { piece: 'b', label: 'Bishop' },
    { piece: 'n', label: 'Knight' },
];

/**
 * Drives the live board: draws whatever the server last said the position is,
 * offers only the moves the server listed as legal, and sends attempts for it
 * to accept or refuse. Nothing here decides whether a move is legal.
 */
export function startBoard(game) {
    const matchId = game.dataset.matchId;
    const ownColor = game.dataset.color || null;
    const turnLine = game.querySelector('[data-turn]');
    const resultLine = game.querySelector('[data-result]');
    const errorLine = game.querySelector('[data-move-error]');
    const replay = game.dataset.status === 'finished';
    const moveList = game.querySelector('[data-move-list]');
    const clockSides = {
        white: game.querySelector('[data-clock="white"]'),
        black: game.querySelector('[data-clock="black"]'),
    };

    // The query string carries the creator's token, so polls and submissions
    // have to keep it to stay the creator.
    const credentials = window.location.search;
    const plies = new Map();
    const drawEvents = new Map();
    let state = null;
    let pliesDrawn = -1;
    let drawEventsDrawn = 0;
    let leaving = false;
    let muted = false;

    const muteButton = game.querySelector('[data-mute]');

    if (!replay) {
        armSounds();
        preloadSounds();

        const enableSound = game.querySelector('[data-sound-enable]');

        if (enableSound !== null) {
            onSoundUnlockChange((ready) => {
                enableSound.hidden = ready;
            });
            enableSound.querySelector('[data-enable-sound]')?.addEventListener('click', () => {
                tryUnlockSounds();
            });
        }
    }

    const board = game.querySelector('[data-board]');
    const ground = Chessground(board, {
        fen: game.dataset.fen,
        orientation: game.dataset.orientation,
        viewOnly: replay || ownColor === null,
        coordinates: true,
        highlight: { lastMove: true, check: true },
        draggable: { showGhost: true },
        movable: {
            free: false,
            color: undefined,
            dests: new Map(),
            showDests: true,
            events: { after: onPieceDropped },
        },
    });
    watchInvalidMoves(board, ground, () => {
        if (!muted) {
            playSound('invalid');
        }
    });

    muteButton?.addEventListener('click', () => {
        muted = !muted;
        muteButton.setAttribute('aria-pressed', muted ? 'true' : 'false');
    });

    function onPieceDropped(from, to) {
        if (!needsPromotion(to)) {
            submit(from + to);
            return;
        }

        // The piece is part of the move, so nothing is sent until it is chosen.
        askPromotion(from, to);
    }

    function needsPromotion(to) {
        const piece = ground.state.pieces.get(to);

        return piece?.role === 'pawn' && (to[1] === '8' || to[1] === '1');
    }

    function askPromotion(from, to) {
        const picker = document.createElement('div');
        picker.className = 'promotion';
        picker.innerHTML = '<p>Promote to</p>';

        for (const { piece, label } of PROMOTION_CHOICES) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.addEventListener('click', () => {
                picker.remove();
                submit(from + to + piece);
            });
            picker.append(button);
        }

        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'promotion__cancel';
        cancel.textContent = 'Cancel';
        cancel.addEventListener('click', () => {
            picker.remove();
            draw(state);
        });
        picker.append(cancel);

        game.querySelector('.play').prepend(picker);
    }

    function signalRejection(response, sent) {
        // An unchanged poll replaces the state object too. Compare the actual
        // position and draw history before sounding a delayed rejection.
        if (!ground.state.viewOnly && sent?.moveCount === state?.moveCount
            && sent?.drawEventCount === state?.drawEventCount
            && [403, 409, 422].includes(response.status)) {
            if (!muted) {
                playSound('invalid');
            }
        }
    }

    async function submit(uci) {
        const sent = state;
        try {
            const response = await fetch(`/api/matches/${matchId}/moves${credentials}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ uci }),
            });
            const payload = await response.json();

            if (!response.ok) {
                signalRejection(response, sent);
                showError(payload.message ?? 'That move was not accepted.');
                // The board is already showing the move it let the player make,
                // so put the server's position back.
                draw(state);
                return;
            }

            apply(payload);
        } catch {
            showError('The move could not be sent. Check your connection.');
            draw(state);
        }
    }

    function apply(payload) {
        // A poll and a submission can be in flight together, so the older
        // response may arrive last; drawing it would put a played move back on
        // the board.
        if (payload.moveCount < pliesDrawn) {
            return;
        }

        for (const ply of payload.moves) {
            plies.set(ply.number, ply);
        }

        for (const event of payload.drawEvents ?? []) {
            drawEvents.set(event.number, event);
        }

        // Polls arrive every second whether or not anything happened, and
        // touching the board is not free while a player has a piece in hand.
        const previous = state;
        const positionChanged = previous === null
            || previous.fen !== payload.fen
            || previous.moveCount !== payload.moveCount
            || previous.status !== payload.status
            || previous.you.canMove !== payload.you.canMove
            || previous.check !== payload.check
            || previous.turn !== payload.turn;
        const moveListChanged = previous === null
            || previous.moveCount !== payload.moveCount
            || (previous.drawEventCount ?? 0) !== (payload.drawEventCount ?? 0);

        state = payload;
        pliesDrawn = payload.moveCount;
        drawEventsDrawn = payload.drawEventCount ?? drawEventsDrawn;
        drawTurn(payload);
        drawClocks(payload);
        drawActions(payload);

        if (payload.status === 'finished') {
            drawResult(payload);
            ground.set({ viewOnly: true, movable: { color: undefined, dests: new Map() } });
        }

        // Clock ticks and draw-offer metadata must not call ground.set with the
        // server's FEN while Chessground is still showing the player's drop.
        if (positionChanged) {
            // Whatever the last attempt got wrong, the position has moved on.
            showError('');
            draw(payload);
            drawMoveList();
        } else if (moveListChanged) {
            drawMoveList();
        }

        const heard = replay || muted
            ? Promise.resolve()
            : playSounds(soundsForTransition(previous, payload));
        const ceremony = payload.status === 'finished'
            ? playEndCeremony(game, payload)
            : Promise.resolve();

        if (payload.status === 'finished' && !replay && !leaving) {
            // The reload paints the finished page. Wait for the end cue and
            // the board ceremony together so neither is cut off.
            leaving = true;
            Promise.all([heard, ceremony]).finally(() => {
                window.location.reload();
            });
        }
    }

    function draw(current) {
        if (current === null) {
            return;
        }

        ground.set({
            fen: current.fen,
            turnColor: current.turn,
            check: current.check,
            lastMove: lastMoveSquares(),
            movable: {
                color: current.you.canMove ? current.you.color : undefined,
                dests: new Map(Object.entries(current.dests ?? {})),
            },
        });
    }

    function lastMoveSquares() {
        const newest = plies.get(plies.size);

        return newest ? [newest.uci.slice(0, 2), newest.uci.slice(2, 4)] : undefined;
    }

    function drawMoveList() {
        if (moveList === null) {
            return;
        }

        const sortedMoves = [...plies.keys()].sort((a, b) => a - b);
        const sortedEventNumbers = [...drawEvents.keys()].sort((a, b) => a - b);
        const items = [];
        let moveIndex = 0;
        let eventIndex = 0;

        const appendDrawEventsAfter = (afterMove) => {
            while (eventIndex < sortedEventNumbers.length) {
                const event = drawEvents.get(sortedEventNumbers[eventIndex]);
                if (event.afterMove !== afterMove) {
                    break;
                }

                eventIndex += 1;

                if (event.kind !== 'accept') {
                    continue;
                }

                const item = document.createElement('li');
                item.className = `moves__draw moves__draw--${event.by}`;
                item.textContent = 'Draw accepted';
                items.push(item);
            }
        };

        appendDrawEventsAfter(0);

        while (moveIndex < sortedMoves.length) {
            const number = sortedMoves[moveIndex];
            const moveItem = document.createElement('li');
            moveItem.textContent = plies.get(number).san;
            moveItem.className = number % 2 === 1 ? 'moves__white' : 'moves__black';
            items.push(moveItem);
            moveIndex += 1;
            appendDrawEventsAfter(number);
        }

        moveList.replaceChildren(...items);
    }

    function formatClock(ms) {
        const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;

        return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }

    function drawClocks(current) {
        if (!current?.clocks) {
            return;
        }

        for (const color of ['white', 'black']) {
            const side = clockSides[color];
            if (side === null) {
                continue;
            }

            side.querySelector('[data-clock-time]').textContent = formatClock(current.clocks[color]);
            side.classList.toggle('is-running', current.clocks.running === color);
        }
    }

    function drawResult(current) {
        if (!current?.result) {
            return;
        }

        const { winner, reason } = current.result;
        let headline;
        if (winner === null) {
            headline = reason === 'stalemate'
                ? 'Draw by stalemate'
                : reason === 'insufficient_material'
                    ? 'Draw by insufficient material'
                    : reason === 'agreement'
                        ? 'Draw by agreement'
                        : 'Draw';
        } else {
            const side = winner === 'white' ? 'White' : 'Black';
            headline = reason === 'checkmate'
                ? `${side} wins by checkmate`
                : reason === 'timeout'
                    ? `${side} wins on time`
                    : reason === 'resign'
                        ? `${side} wins by resignation`
                        : `${side} wins`;
        }

        if (resultLine) {
            resultLine.textContent = headline;
        }

        if (turnLine) {
            turnLine.textContent = headline;
        }
    }

    function drawTurn(current) {
        if (current.status === 'finished') {
            drawResult(current);

            return;
        }

        if (current.status === 'ready') {
            turnLine.textContent = ownColor === 'white'
                ? 'Your move — the game and the clocks start when you play it.'
                : 'Waiting for white’s first move.';

            return;
        }

        if (current.you.canMove) {
            turnLine.textContent = current.check ? 'Your move — you are in check.' : '';

            return;
        }

        turnLine.textContent = ownColor === null
            ? `${current.turn === 'white' ? 'White' : 'Black'} to move.`
            : '';
    }

    function drawActions(current) {
        const actions = game.querySelector('[data-actions]');
        if (actions === null) {
            return;
        }

        const offerBy = current.drawOffer?.by ?? null;
        const theyOffered = offerBy !== null && offerBy !== ownColor;
        const inPlay = current.status === 'ready' || current.status === 'active';

        const offerButton = game.querySelector('[data-offer-draw]');
        const pendingNotice = game.querySelector('[data-draw-pending]');
        const incomingNotice = game.querySelector('[data-draw-incoming]');
        const youOffered = offerBy === ownColor;

        actions.hidden = !inPlay;
        game.querySelector('[data-resign]').hidden = !inPlay;
        if (muteButton !== null) {
            muteButton.hidden = !inPlay;
        }

        if (offerButton !== null) {
            offerButton.hidden = !inPlay || theyOffered;
            offerButton.disabled = youOffered;
        }

        if (pendingNotice !== null) {
            pendingNotice.hidden = !youOffered;
        }

        if (incomingNotice !== null) {
            incomingNotice.hidden = !theyOffered;
        }
    }

    async function postAction(path, body) {
        const sent = state;
        try {
            const response = await fetch(`/api/matches/${matchId}${path}${credentials}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(body),
            });
            const payload = await response.json();

            if (!response.ok) {
                signalRejection(response, sent);
                showError(payload.message ?? 'That action was not accepted.');
                return;
            }

            apply(payload);
        } catch {
            showError('That action could not be sent. Check your connection.');
        }
    }

    const resignConfirm = game.querySelector('[data-resign-confirm]');
    const resignNo = game.querySelector('[data-resign-no]');

    function openResignConfirm() {
        if (resignConfirm === null) {
            return;
        }

        resignConfirm.hidden = false;
        resignNo?.focus();
    }

    function closeResignConfirm() {
        if (resignConfirm === null) {
            return;
        }

        resignConfirm.hidden = true;
    }

    game.querySelector('[data-resign]')?.addEventListener('click', openResignConfirm);
    game.querySelector('[data-resign-yes]')?.addEventListener('click', () => {
        closeResignConfirm();
        postAction('/resign', {});
    });
    resignNo?.addEventListener('click', closeResignConfirm);
    game.querySelector('[data-resign-confirm-dismiss]')?.addEventListener('click', closeResignConfirm);

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && resignConfirm !== null && !resignConfirm.hidden) {
            closeResignConfirm();
        }
    });
    game.querySelector('[data-offer-draw]')?.addEventListener('click', () => {
        postAction('/draw', { action: 'offer' });
    });
    game.querySelector('[data-accept-draw]')?.addEventListener('click', () => {
        postAction('/draw', { action: 'accept' });
    });
    game.querySelector('[data-decline-draw]')?.addEventListener('click', () => {
        postAction('/draw', { action: 'decline' });
    });

    function showError(message) {
        errorLine.textContent = message;
        errorLine.hidden = message === '';
    }

    function stateUrl() {
        const params = new URLSearchParams(credentials);
        params.set('since', String(plies.size));
        params.set('sinceDraw', String(drawEventsDrawn));

        return `/api/matches/${matchId}?${params}`;
    }

    playStartCeremony(game);

    // Polling starts straight away, so a player whose turn it is does not have
    // to wait a second before their pieces will move.
    followState(stateUrl, (payload) => {
        apply(payload);

        if (replay || payload.status === 'finished') {
            return STOP;
        }
    });
}

/** Show the starting position without allowing moves until both seats are filled. */
export function startWaitingBoard(game) {
    const board = game.querySelector('[data-board]');
    if (!board) {
        return;
    }

    Chessground(board, {
        fen: game.dataset.fen,
        orientation: game.dataset.orientation,
        viewOnly: true,
        coordinates: true,
        draggable: { enabled: false },
    });
}
