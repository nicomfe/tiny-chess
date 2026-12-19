import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';

// Load the browser modules, including the shipped Chessground, as ESM.
const hooks = registerHooks({
    load: (url, context, next) => {
        const loaded = next(url, { ...context, format: 'module' });
        if (!String(url).endsWith('/public/assets/board.js')) {
            return loaded;
        }

        return {
            ...loaded,
            source: String(loaded.source).replace(
                'const ground = Chessground(',
                'const ground = globalThis.__matchBoardGround = Chessground(',
            ),
        };
    },
});
const { startBoard } = await import('../public/assets/board.js');
const { startTrain } = await import('../public/assets/train.js');
hooks.deregister();

const fen = '4k3/8/8/8/8/8/3PP3/4K3 w - - 0 1';
const dests = { e2: ['e3', 'e4'], d2: ['d3', 'd4'] };
const invalid = '/assets/sounds/invalid.ogg';
const heard = [];

class AudioContext {
    state = 'running';
    decodeAudioData(bytes) { return new TextDecoder().decode(bytes); }
    createBufferSource() {
        return { connect() {}, start() { heard.push(this.buffer); this.onended(); } };
    }
}

// Only layout, event delivery and audio output are simulated. Chessground
// handles selection, movement, and validation on an 800px board.
class Element {
    classList = { add() {}, toggle() {}, remove() {} };
    style = {};
    listeners = new Map();
    constructor(tag) { this.tagName = tag.toUpperCase(); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 800 }; }
    setAttribute() {}
    insertBefore(child, first) {
        child.parent = this;
        child.nextSibling = first;
        this.firstChild = child;
    }
    appendChild(child) {
        child.parent = this;
        if (this.lastChild) this.lastChild.nextSibling = child;
        this.firstChild ??= child;
        this.lastChild = child;
    }
    addEventListener(type, fn, options) {
        const capture = options === true || options?.capture === true;
        const key = `${type}:${capture}`;
        this.listeners.set(key, [...this.listeners.get(key) ?? [], fn]);
    }
    fire(type, props = {}) {
        const event = { type, target: this, isTrusted: true, preventDefault() {}, ...props };
        const path = [];
        for (let node = this; node; node = node.parent) path.push(node);
        for (const capture of [true, false]) {
            for (const node of path.reverse()) {
                for (const fn of node.listeners.get(`${type}:${capture}`) ?? []) fn(event);
            }
        }
    }
}

function point(square) {
    return { clientX: 'abcdefgh'.indexOf(square[0]) * 100 + 50, clientY: 850 - square[1] * 100 };
}

async function openBoard(t, start, post, dataset = {}) {
    heard.length = 0;
    t.mock.timers.enable({ apis: ['setTimeout'] });
    globalThis.window = Object.assign(new Element('window'), {
        AudioContext, location: { search: '' }, devicePixelRatio: 1, ResizeObserver: class { observe() {} },
    });
    globalThis.ResizeObserver = window.ResizeObserver;
    globalThis.requestAnimationFrame = () => {};
    globalThis.document = Object.assign(new Element('document'), {
        createElement: tag => new Element(tag),
        createElementNS: (_, tag) => new Element(tag),
    });
    const board = new Element('div');
    document.appendChild(board);
    const controls = {
        '[data-board]': board,
        '[data-turn]': new Element('p'),
        '[data-move-error]': new Element('p'),
        '[data-train-state]': { textContent: JSON.stringify({ fen, sideToMove: 'white', legalDestinations: dests }) },
        '[data-mute]': new Element('button'),
        '[data-reset]': new Element('button'),
        '[data-actions]': new Element('div'),
        '[data-resign]': new Element('button'),
        '[data-offer-draw]': new Element('button'),
    };
    const position = {
        fen,
        turn: 'white',
        dests,
        check: false,
        status: 'active',
        moveCount: 0,
        moves: [],
        you: { color: 'white', canMove: true },
        clocks: { white: 300_000, black: 300_000, running: 'white' },
    };
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        if (url.startsWith('/assets/')) return new Response(url);
        if (options.method === 'POST') return post(url);
        return Response.json(position);
    });
    start({ dataset: { fen, orientation: 'white', color: 'white', ...dataset }, querySelector: key => controls[key] ?? null });
    await setImmediate();
    const surface = board.firstChild.firstChild;
    return {
        position,
        click: key => controls[`[data-${key}]`].fire('click'),
        offerButton: controls['[data-offer-draw]'],
        move(from, to = from) {
            surface.fire('mousedown', { ...point(from), buttons: 1 });
            surface.fire('mouseup', point(to));
            t.mock.timers.tick(10);
        },
        touch(from, to = from) {
            const touches = [point(from)];
            surface.fire('touchstart', { targetTouches: touches, touches, cancelable: true });
            surface.fire('touchmove', { targetTouches: [point(to)] });
            surface.fire('touchend');
            t.mock.timers.tick(10);
        },
    };
}

for (const start of [startBoard, startTrain]) {
    test(`${start.name}: an illegal click or drag sounds once per attempt`, async t => {
        const board = await openBoard(t, start);
        board.move('e2');
        board.move('e5');
        await setImmediate();
        assert.deepEqual(heard, [invalid]);
        board.move('e2', 'e5');
        await setImmediate();
        assert.deepEqual(heard, [invalid, invalid]);
        board.touch('e2', 'e5');
        await setImmediate();
        assert.deepEqual(heard, [invalid, invalid, invalid]);
    });

    test(`${start.name}: selection, switching pieces, cancellation and server failure stay silent`, async t => {
        const board = await openBoard(t, start, () => Response.json({ error: 'unavailable' }, { status: 503 }));
        board.move('e2');
        board.move('d2');
        board.move('d2');
        board.move('d2', 'd0'); // off board
        board.move('e2', 'e4');
        await setImmediate();
        assert.deepEqual(heard, []);
    });

    test(`${start.name}: an accepted move still plays only the move cue`, async t => {
        const next = { fen: '4k3/8/8/8/4P3/8/3P4/4K3 b - - 0 1', check: false };
        const board = await openBoard(t, start, () => Response.json(start === startTrain
            ? { ...next, sideToMove: 'black', san: 'e4' }
            : { ...next, turn: 'black', status: 'active', moveCount: 1, you: { canMove: false },
                moves: [{ number: 1, uci: 'e2e4', san: 'e4' }] }));
        board.move('e2');
        board.move('e4');
        await setImmediate();
        assert.deepEqual(heard, ['/assets/sounds/move.ogg']);
    });

    test(`${start.name}: a move refused by the server sounds once`, async t => {
        const board = await openBoard(t, start, () => Response.json({ error: 'illegal_move' }, { status: 422 }));
        board.move('e2', 'e4');
        await setImmediate();
        assert.deepEqual(heard, [invalid]);
    });
}

test('multiplayer mute silences local and pending rejections', async t => {
    const board = await openBoard(t, startBoard, () => Response.json({ error: 'illegal_move' }, { status: 422 }));
    board.click('mute');
    board.move('e2', 'e5');
    board.move('e2', 'e4');
    await setImmediate();
    assert.deepEqual(heard, []);
});

test('training mute and reset silence local and pending rejections', async t => {
    const board = await openBoard(t, startTrain, () => Response.json({ error: 'illegal_move' }, { status: 422 }));
    board.click('mute');
    board.move('e2', 'e5');
    board.move('e2', 'e4');
    await setImmediate();
    board.click('mute');
    board.move('e2', 'e4');
    board.click('reset');
    await setImmediate();
    assert.deepEqual(heard, []);
});

test('propose draw stays disabled while an offer is unanswered', async t => {
    const board = await openBoard(t, startBoard);
    assert.equal(board.offerButton.disabled, false);

    board.position.drawOffer = { by: 'white' };
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.equal(board.offerButton.disabled, true);
    assert.equal(board.offerButton.hidden, true);

    board.position.drawOffer = { by: 'black' };
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.equal(board.offerButton.disabled, true);
    assert.equal(board.offerButton.hidden, false);

    board.position.drawOffer = null;
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.equal(board.offerButton.disabled, false);
});

test('propose draw stays disabled after your offer on this turn is answered', async t => {
    const board = await openBoard(t, startBoard);
    board.position.drawOffer = null;
    board.position.drawEventCount = 1;
    board.position.drawEvents = [{ number: 1, kind: 'offer', by: 'white', afterMove: 0 }];
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.equal(board.offerButton.disabled, true);

    board.position.moveCount = 1;
    board.position.drawEvents = [];
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.equal(board.offerButton.disabled, false);
});

test('the other player can still offer once on the same turn', async t => {
    const board = await openBoard(t, startBoard);
    board.position.drawOffer = null;
    board.position.drawEventCount = 1;
    board.position.drawEvents = [{ number: 1, kind: 'offer', by: 'black', afterMove: 0 }];
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.equal(board.offerButton.disabled, false);
});

test('a draw rejection sounds once, but network failures are silent', async t => {
    let offline = false;
    const board = await openBoard(t, startBoard, () => {
        if (offline) throw new Error('offline');
        return Response.json({ error: 'draw_already_offered' }, { status: 409 });
    });
    board.click('offer-draw');
    await setImmediate();
    assert.deepEqual(heard, [invalid]);
    offline = true;
    board.click('offer-draw');
    await setImmediate();
    assert.deepEqual(heard, [invalid]);
});

test('startBoard: a clock-only poll does not undo a move waiting on the server', async t => {
    const pending = Promise.withResolvers();
    const board = await openBoard(t, startBoard, () => pending.promise);
    board.move('e2', 'e4');
    await setImmediate();
    assert.ok(globalThis.__matchBoardGround.state.pieces.has('e4'));

    board.position.clocks.white -= 1000;
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.ok(
        globalThis.__matchBoardGround.state.pieces.has('e4'),
        'clock poll must not redraw the pre-move FEN over the optimistic drop',
    );

    pending.resolve(Response.json({
        ...board.position,
        fen: '4k3/8/8/8/4P3/8/3P4/4K3 b - - 0 1',
        turn: 'black',
        moveCount: 1,
        moves: [{ number: 1, uci: 'e2e4', san: 'e4' }],
        you: { color: 'white', canMove: false },
        dests: null,
        clocks: { ...board.position.clocks, running: 'black' },
    }));
    await setImmediate();
    assert.ok(globalThis.__matchBoardGround.state.pieces.has('e4'));
});

test('startBoard: a draw-offer poll does not undo a move waiting on the server', async t => {
    const pending = Promise.withResolvers();
    const board = await openBoard(t, startBoard, () => pending.promise);
    board.move('e2', 'e4');
    await setImmediate();
    assert.ok(globalThis.__matchBoardGround.state.pieces.has('e4'));

    board.position.drawOffer = { by: 'black' };
    t.mock.timers.tick(1000);
    await setImmediate();
    assert.ok(globalThis.__matchBoardGround.state.pieces.has('e4'));

    pending.resolve(Response.json({
        ...board.position,
        fen: '4k3/8/8/8/4P3/8/3P4/4K3 b - - 0 1',
        turn: 'black',
        moveCount: 1,
        moves: [{ number: 1, uci: 'e2e4', san: 'e4' }],
        you: { color: 'white', canMove: false },
        dests: null,
    }));
    await setImmediate();
    assert.ok(globalThis.__matchBoardGround.state.pieces.has('e4'));
});

test('a draw rejection after a newer poll stays silent', async t => {
    const pending = Promise.withResolvers();
    const board = await openBoard(t, startBoard, () => pending.promise);
    board.click('offer-draw');
    board.position.drawEventCount = 1;
    t.mock.timers.tick(1000);
    await setImmediate();
    pending.resolve(Response.json({ error: 'draw_already_offered' }, { status: 409 }));
    await setImmediate();
    assert.deepEqual(heard, []);
});

test('read-only boards do not signal invalid moves', async t => {
    const board = await openBoard(t, startBoard, undefined, { status: 'finished' });
    board.move('e2', 'e5');
    await setImmediate();
    assert.deepEqual(heard, []);
});
