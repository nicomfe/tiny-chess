const SOURCES = {
    end: '/assets/sounds/end.ogg',
    move: '/assets/sounds/move.ogg',
    capture: '/assets/sounds/capture.ogg',
    castle: '/assets/sounds/castle.ogg',
    check: '/assets/sounds/check.ogg',
    invalid: '/assets/sounds/invalid.ogg',
};

// The finished page reloads. Waiting longer than this would trap a player
// whose browser never starts the clip.
const PLAYBACK_CAP_MS = 2000;

let context = null;
const encoded = new Map();
const decoded = new Map();
const unlockListeners = new Set();

function notifyUnlockListeners() {
    const ready = soundPlaybackReady();

    for (const listener of unlockListeners) {
        listener(ready);
    }
}

/** True when the browser will start a clip on the next cue. */
export function soundPlaybackReady() {
    try {
        return audioContext().state === 'running';
    } catch {
        return false;
    }
}

/** Subscribe to unlock changes. The listener runs once with the current state. */
export function onSoundUnlockChange(listener) {
    unlockListeners.add(listener);
    listener(soundPlaybackReady());

    return () => {
        unlockListeners.delete(listener);
    };
}

function tryUnlockSounds() {
    let ctx;

    try {
        ctx = audioContext();
    } catch {
        return Promise.resolve();
    }

    if (ctx.state !== 'suspended') {
        notifyUnlockListeners();
        return Promise.resolve();
    }

    return ctx.resume().then(() => {
        notifyUnlockListeners();
    }).catch(() => undefined);
}

/**
 * Clips for one state change.
 *
 * The first payload is the position already on screen, so a null previous
 * plays nothing. A capture plays the capture cue instead of the move tap.
 * Castling plays the castle cue instead of the move tap. A check plays
 * only the check cue, including when that move also took a piece or
 * castled. Ending the game is its own cue, including when the last move
 * is mate.
 */
export function soundsForTransition(previous, next) {
    if (previous === null) {
        return [];
    }

    const names = [];
    const moved = next.moveCount > previous.moveCount;
    const san = latestNewMove(previous, next)?.san ?? '';
    const tookPiece = moved && san.includes('x');
    const castled = moved && isCastle(san);

    if (moved && next.check) {
        names.push('check');
    } else if (tookPiece) {
        names.push('capture');
    } else if (castled) {
        names.push('castle');
    } else if (moved) {
        names.push('move');
    }

    if (previous.status !== 'finished' && next.status === 'finished') {
        names.push('end');
    }

    return names;
}

// The post response repeats the whole game, so only a ply past the position
// already on screen can be the one that just happened. Standard SAN marks a
// capture with an x, and castling as O-O or O-O-O.
function isCastle(san) {
    return /^O-O(?:-O)?[+#]?$/.test(san);
}

function latestNewMove(previous, next) {
    let latest = null;

    for (const move of next.moves ?? []) {
        if (move.number <= previous.moveCount) {
            continue;
        }

        if (latest === null || move.number > latest.number) {
            latest = move;
        }
    }

    return latest;
}

function audioContext() {
    if (context === null) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        context = new Ctx();
    }

    return context;
}

export function armSounds() {
    const arm = () => {
        tryUnlockSounds();
    };

    window.addEventListener('pointerdown', arm, { passive: true });
    window.addEventListener('touchstart', arm, { passive: true });
    window.addEventListener('keydown', arm);

    notifyUnlockListeners();
}

export { tryUnlockSounds };

function loadEncoded(name) {
    let pending = encoded.get(name);

    if (pending === undefined) {
        pending = fetch(SOURCES[name]).then((response) => {
            if (!response.ok) {
                throw new Error(`Missing sound: ${name}`);
            }

            return response.arrayBuffer();
        });
        pending.catch(() => {
            encoded.delete(name);
        });
        encoded.set(name, pending);
    }

    return pending;
}

function loadDecoded(name) {
    let pending = decoded.get(name);

    if (pending === undefined) {
        pending = loadEncoded(name).then((bytes) => audioContext().decodeAudioData(bytes.slice(0)));
        pending.catch(() => {
            decoded.delete(name);
        });
        decoded.set(name, pending);
    }

    return pending;
}

export function preloadSounds() {
    for (const name of Object.keys(SOURCES)) {
        loadEncoded(name).catch(() => {
            // A missing clip stays silent. The board still works.
        });
    }
}

export function playSound(name) {
    let ctx;

    try {
        ctx = audioContext();
    } catch {
        return Promise.resolve();
    }

    if (ctx.state !== 'running') {
        return Promise.resolve();
    }

    return loadDecoded(name).then((buffer) => new Promise((resolve) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => resolve();
        source.start();
    })).catch(() => undefined);
}

export function playSounds(names) {
    if (names.length === 0) {
        return Promise.resolve();
    }

    const heard = Promise.all(names.map((name) => playSound(name)));
    const cap = new Promise((resolve) => {
        setTimeout(resolve, PLAYBACK_CAP_MS);
    });

    return Promise.race([heard, cap]);
}
