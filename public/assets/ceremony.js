/**
 * Once-per-match start splash and end card on the friend-game board.
 * Remembered in localStorage. A thrown storage write falls back to memory
 * so the same page cannot loop the animation.
 */

const memoryFlags = new Set();
let storageBroken = false;

const REASONS = {
    checkmate: 'by checkmate',
    timeout: 'on time',
    resign: 'by resignation',
    stalemate: 'by stalemate',
    insufficient_material: 'by insufficient material',
    agreement: 'by agreement',
};

const SPLASH_MS = 1500;
const CARD_MS = 480;

/** Play the board splash when this browser has not seen the start of this match. */
export function playStartCeremony(game) {
    const status = game?.dataset?.status;
    if (status !== 'ready' && status !== 'active') {
        return;
    }

    const key = flagKey(game.dataset.matchId, 'start');
    if (readFlag(key)) {
        return;
    }

    writeFlag(key);
    if (prefersReducedMotion()) {
        return;
    }

    showStart(game);
}

/**
 * Play the end card the first time this browser sees the match finished.
 * Resolves when the card has sprung in, or immediately when there is nothing
 * to wait for (already seen, reduced motion, or no ceremony node).
 */
export function playEndCeremony(game, payload) {
    if (payload?.status !== 'finished' || payload.result == null) {
        return Promise.resolve();
    }

    const key = flagKey(game?.dataset?.matchId, 'end');
    if (readFlag(key)) {
        return Promise.resolve();
    }

    writeFlag(key);

    return showEnd(game, payload);
}

function showStart(game) {
    const root = ceremonyRoot(game);
    if (root === null) {
        return;
    }

    const seats = seatPlates(game.dataset.color || '');
    paintPlate(root, 'you', seats.left);
    paintPlate(root, 'friend', seats.right);
    root.dataset.outcome = '';
    root.dataset.phase = 'start';
    root.hidden = false;

    afterAnimation(root, 'ceremony-splash', SPLASH_MS + 100).then(() => {
        if (root.dataset.phase !== 'start') {
            return;
        }

        root.hidden = true;
        root.dataset.phase = '';
    });
}

function showEnd(game, payload) {
    const root = ceremonyRoot(game);
    if (root === null) {
        return Promise.resolve();
    }

    const copy = endCopy(game.dataset?.color || '', payload.result);
    const title = root.querySelector('[data-ceremony-title]');
    const reason = root.querySelector('[data-ceremony-reason]');
    if (title !== null) {
        title.textContent = copy.title;
    }
    if (reason !== null) {
        reason.textContent = copy.reason;
    }

    root.dataset.outcome = copy.outcome;
    root.dataset.phase = 'end';
    root.hidden = false;

    if (copy.outcome === 'win') {
        burst(root.querySelector('[data-ceremony-confetti]'));
    }

    if (prefersReducedMotion()) {
        return Promise.resolve();
    }

    return afterAnimation(root.querySelector('[data-ceremony-card]'), 'ceremony-card-in', CARD_MS + 220);
}

function ceremonyRoot(game) {
    if (typeof game?.querySelector !== 'function') {
        return null;
    }

    return game.querySelector('[data-ceremony]');
}

function seatPlates(color) {
    if (color === 'white' || color === 'black') {
        const other = color === 'white' ? 'black' : 'white';

        return {
            left: { label: 'You', disc: color },
            right: { label: 'Friend', disc: other },
        };
    }

    return {
        left: { label: 'White', disc: 'white' },
        right: { label: 'Black', disc: 'black' },
    };
}

function paintPlate(root, side, plate) {
    const label = root.querySelector(`[data-ceremony-label="${side}"]`);
    const disc = root.querySelector(`[data-ceremony-disc="${side}"]`);
    if (label !== null) {
        label.textContent = plate.label;
    }
    if (disc !== null) {
        disc.className = `disc disc--${plate.disc}`;
    }
}

function endCopy(color, result) {
    const winner = result?.winner ?? null;
    const reason = REASONS[result?.reason] ?? '';
    const seated = color === 'white' || color === 'black';

    if (!seated) {
        const title = winner === 'white' ? 'White won' : winner === 'black' ? 'Black won' : 'Draw';

        return { title, reason, outcome: winner === null ? 'draw' : 'spectator' };
    }

    if (winner === null) {
        return { title: 'Draw', reason, outcome: 'draw' };
    }

    if (winner === color) {
        return { title: 'You won', reason, outcome: 'win' };
    }

    return { title: 'You lost', reason, outcome: 'loss' };
}

function burst(host) {
    if (host === null || typeof document === 'undefined' || typeof document.createElement !== 'function') {
        return;
    }

    const colors = ['#f7df9c', '#1f7a34', '#1c1b1b', '#ffffff', '#ffdad6'];
    for (let index = 0; index < 32; index += 1) {
        const bit = document.createElement('i');
        bit.style.left = `${Math.random() * 100}%`;
        bit.style.background = colors[index % colors.length];
        bit.style.animationDelay = `${(Math.random() * 0.18).toFixed(3)}s`;
        assignStyle(bit, '--spin', `${Math.random() * 240 - 120}deg`);
        assignStyle(bit, '--drift', `${Math.random() * 90 - 45}px`);
        assignStyle(bit, '--drop', '100%');
        if (typeof host.append === 'function') {
            host.append(bit);
        } else {
            host.appendChild(bit);
        }
    }
}

function assignStyle(element, name, value) {
    if (typeof element.style?.setProperty === 'function') {
        element.style.setProperty(name, value);
        return;
    }

    element.style[name] = value;
}

function afterAnimation(element, name, fallbackMs) {
    if (element === null || prefersReducedMotion()) {
        return Promise.resolve();
    }

    return new Promise((resolve) => {
        const done = () => {
            window.clearTimeout(timer);
            element.removeEventListener('animationend', onEnd);
            resolve();
        };
        const onEnd = (event) => {
            if (event.target === element && event.animationName === name) {
                done();
            }
        };
        const timer = window.setTimeout(done, fallbackMs);
        element.addEventListener('animationend', onEnd);
    });
}

function prefersReducedMotion() {
    try {
        return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
    } catch {
        return false;
    }
}

function flagKey(matchId, which) {
    return `tiny-chess:ceremony:${matchId}:${which}`;
}

function readFlag(key) {
    if (storageBroken) {
        return memoryFlags.has(key);
    }

    try {
        return window.localStorage.getItem(key) === '1';
    } catch {
        storageBroken = true;
        return memoryFlags.has(key);
    }
}

function writeFlag(key) {
    if (storageBroken) {
        memoryFlags.add(key);
        return;
    }

    try {
        window.localStorage.setItem(key, '1');
    } catch {
        storageBroken = true;
        memoryFlags.add(key);
    }
}
