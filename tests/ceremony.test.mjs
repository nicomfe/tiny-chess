import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { setImmediate } from 'node:timers/promises';
import { describe, test } from 'node:test';

// The board is shipped as ESM without a package type, same as the other board tests.
const hooks = registerHooks({
    load: (url, context, next) => next(url, { ...context, format: 'module' }),
});
const { startBoard } = await import('../public/assets/board.js');
hooks.deregister();

const fen = '4k3/8/8/8/8/8/3PP3/4K3 w - - 0 1';

class Style {
    setProperty(name, value) {
        this[name] = value;
    }
}

class Element {
    classList = {
        classes: new Set(),
        add(...names) { for (const name of names) this.classes.add(name); },
        remove(...names) { for (const name of names) this.classes.delete(name); },
        toggle(name, force) {
            const on = force ?? !this.classes.has(name);
            if (on) this.classes.add(name);
            else this.classes.delete(name);
            return on;
        },
        contains(name) { return this.classes.has(name); },
    };
    style = new Style();
    listeners = new Map();
    children = [];
    attributes = {};
    dataset = {};
    textContent = '';
    constructor(tag) { this.tagName = tag.toUpperCase(); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 800 }; }
    get hidden() { return Object.hasOwn(this.attributes, 'hidden'); }
    set hidden(value) {
        if (value) this.setAttribute('hidden', '');
        else this.removeAttribute('hidden');
    }
    setAttribute(name, value) {
        this.attributes[name] = String(value);
        if (name.startsWith('data-')) {
            const prop = name.slice(5).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
            this.dataset[prop] = String(value);
        }
    }
    getAttribute(name) { return this.attributes[name] ?? null; }
    hasAttribute(name) { return Object.hasOwn(this.attributes, name); }
    removeAttribute(name) { delete this.attributes[name]; }
    insertBefore(child, first) {
        child.parent = this;
        child.nextSibling = first;
        this.firstChild = child;
        const index = this.children.indexOf(first);
        if (index === -1) this.children.unshift(child);
        else this.children.splice(index, 0, child);
        return child;
    }
    appendChild(child) {
        child.parent = this;
        if (this.lastChild) this.lastChild.nextSibling = child;
        this.firstChild ??= child;
        this.lastChild = child;
        this.children.push(child);
        return child;
    }
    append(...nodes) {
        for (const node of nodes) this.appendChild(node);
    }
    addEventListener(type, fn, options) {
        const capture = options === true || options?.capture === true;
        const key = `${type}:${capture}`;
        this.listeners.set(key, [...this.listeners.get(key) ?? [], fn]);
    }
    removeEventListener(type, fn) {
        for (const [key, list] of this.listeners) {
            this.listeners.set(key, list.filter((item) => item !== fn));
        }
    }
    matches(selector) {
        const attr = /^\[([^\]=]+)(?:="([^"]*)")?\]$/.exec(selector);
        if (attr) {
            if (attr[2] === undefined) return this.hasAttribute(attr[1]);
            return this.getAttribute(attr[1]) === attr[2];
        }
        if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
        return this.tagName === selector.toUpperCase();
    }
    querySelectorAll(selector) {
        const found = [];
        const visit = (node) => {
            for (const child of node.children) {
                if (child.matches(selector)) found.push(child);
                visit(child);
            }
        };
        visit(this);
        return found;
    }
    querySelector(selector) {
        return this.querySelectorAll(selector)[0] ?? null;
    }
}

function storage() {
    const items = new Map();
    return {
        getItem(key) { return items.has(key) ? items.get(key) : null; },
        setItem(key, value) { items.set(key, String(value)); },
    };
}

function install(t, { reduced = false, store = storage(), timers = true } = {}) {
    if (timers) {
        t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    }
    const reloads = [];
    globalThis.window = Object.assign(new Element('window'), {
        AudioContext: class { state = 'running'; },
        location: { search: '', reload() { reloads.push(1); } },
        devicePixelRatio: 1,
        ResizeObserver: class { observe() {} },
        localStorage: store,
        matchMedia(query) {
            return {
                matches: reduced && query.includes('prefers-reduced-motion'),
                addEventListener() {},
                removeEventListener() {},
            };
        },
        setTimeout: (...args) => globalThis.setTimeout(...args),
        clearTimeout: (...args) => globalThis.clearTimeout(...args),
    });
    globalThis.ResizeObserver = window.ResizeObserver;
    globalThis.requestAnimationFrame = () => {};
    globalThis.document = Object.assign(new Element('document'), {
        createElement: (tag) => new Element(tag),
        createElementNS: (_, tag) => new Element(tag),
    });
    return { store, reloads };
}

function pieceOfState(overrides = {}) {
    return {
        fen,
        turn: 'white',
        dests: {},
        check: false,
        status: 'active',
        moveCount: 0,
        moves: [],
        you: { color: 'white', canMove: true },
        ...overrides,
    };
}

function buildGame({ matchId, status, color }) {
    const game = new Element('div');
    game.dataset.matchId = matchId;
    game.dataset.status = status;
    game.dataset.color = color;
    game.dataset.fen = fen;
    game.dataset.orientation = 'white';

    const play = new Element('section');
    play.classList.add('play');
    const board = new Element('div');
    board.setAttribute('data-board', '');
    const ceremony = new Element('div');
    ceremony.setAttribute('data-ceremony', '');
    ceremony.hidden = true;

    const splash = new Element('div');
    splash.setAttribute('data-ceremony-start', '');
    for (const side of ['you', 'friend']) {
        const disc = new Element('span');
        disc.setAttribute('data-ceremony-disc', side);
        const label = new Element('strong');
        label.setAttribute('data-ceremony-label', side);
        splash.append(disc, label);
    }
    const luck = new Element('p');
    luck.textContent = 'Good luck';
    splash.append(luck);

    const card = new Element('div');
    card.setAttribute('data-ceremony-card', '');
    const title = new Element('p');
    title.setAttribute('data-ceremony-title', '');
    const reason = new Element('p');
    reason.setAttribute('data-ceremony-reason', '');
    card.append(title, reason);
    const finale = new Element('div');
    finale.setAttribute('data-ceremony-end', '');
    finale.append(card);
    const confetti = new Element('div');
    confetti.setAttribute('data-ceremony-confetti', '');
    ceremony.append(splash, finale, confetti);
    play.append(board, ceremony);

    const turn = new Element('p');
    turn.setAttribute('data-turn', '');
    const error = new Element('p');
    error.setAttribute('data-move-error', '');
    game.append(play, turn, error);
    document.appendChild(game);

    return { game, ceremony, title, reason, confetti };
}

async function mount(t, { matchId, status, color, reduced, store, position, timers }) {
    const harness = install(t, { reduced, store, timers });
    const ui = buildGame({ matchId, status, color });
    t.mock.method(globalThis, 'fetch', async (url) => {
        if (String(url).startsWith('/assets/')) return new Response(url);
        return Response.json(position ?? pieceOfState({ status }));
    });
    startBoard(ui.game);
    await setImmediate();
    return { ...harness, ...ui };
}

describe('board ceremonies', { concurrency: false }, () => {
    test('an active seated board plays the start splash once per match', async (t) => {
        const store = storage();
        const first = await mount(t, {
            matchId: 'start-once',
            status: 'active',
            color: 'white',
            store,
        });
        assert.equal(first.ceremony.hidden, false);
        assert.equal(first.ceremony.dataset.phase, 'start');
        assert.equal(first.ceremony.querySelector('[data-ceremony-label="you"]').textContent, 'You');
        assert.equal(first.ceremony.querySelector('[data-ceremony-label="friend"]').textContent, 'Friend');
        assert.equal(store.getItem('tiny-chess:ceremony:start-once:start'), '1');

        const second = await mount(t, {
            matchId: 'start-once',
            status: 'active',
            color: 'white',
            store,
            timers: false,
        });
        assert.equal(second.ceremony.hidden, true);
        assert.notEqual(second.ceremony.dataset.phase, 'start');
    });

    test('a finished mount does not play the start splash', async (t) => {
        const board = await mount(t, {
            matchId: 'already-over',
            status: 'finished',
            color: 'white',
            position: pieceOfState({ status: 'active' }),
        });
        assert.equal(board.ceremony.hidden, true);
        assert.notEqual(board.ceremony.dataset.phase, 'start');
        assert.equal(board.store.getItem('tiny-chess:ceremony:already-over:start') ?? null, null);
    });

    test('the first seated win shows the card and confetti once', async (t) => {
        const store = storage();
        const won = pieceOfState({
            status: 'finished',
            moveCount: 1,
            check: true,
            you: { color: 'white', canMove: false },
            result: { winner: 'white', reason: 'checkmate' },
        });
        const first = await mount(t, {
            matchId: 'white-mates',
            status: 'active',
            color: 'white',
            store,
            position: won,
        });
        assert.equal(first.title.textContent, 'You won');
        assert.equal(first.reason.textContent, 'by checkmate');
        assert.equal(first.confetti.querySelectorAll('i').length, 32);
        assert.equal(store.getItem('tiny-chess:ceremony:white-mates:end'), '1');

        const again = await mount(t, {
            matchId: 'white-mates',
            status: 'finished',
            color: 'white',
            store,
            position: won,
            timers: false,
        });
        assert.equal(again.confetti.querySelectorAll('i').length, 0);
        assert.equal(again.ceremony.hidden, true);
    });

    test('a loss or a draw does not create confetti', async (t) => {
        const loss = await mount(t, {
            matchId: 'white-lost',
            status: 'active',
            color: 'white',
            position: pieceOfState({
                status: 'finished',
                you: { color: 'white', canMove: false },
                result: { winner: 'black', reason: 'resign' },
            }),
        });
        assert.equal(loss.title.textContent, 'You lost');
        assert.equal(loss.reason.textContent, 'by resignation');
        assert.equal(loss.confetti.querySelectorAll('i').length, 0);

        const draw = await mount(t, {
            matchId: 'agreed-draw',
            status: 'active',
            color: 'white',
            timers: false,
            position: pieceOfState({
                status: 'finished',
                you: { color: 'white', canMove: false },
                result: { winner: null, reason: 'agreement' },
            }),
        });
        assert.equal(draw.title.textContent, 'Draw');
        assert.equal(draw.reason.textContent, 'by agreement');
        assert.equal(draw.confetti.querySelectorAll('i').length, 0);
    });

    test('prefers-reduced-motion does not run the start splash', async (t) => {
        const board = await mount(t, {
            matchId: 'reduced-start',
            status: 'active',
            color: 'white',
            reduced: true,
        });
        assert.equal(board.ceremony.hidden, true);
        assert.notEqual(board.ceremony.dataset.phase, 'start');
        assert.equal(board.store.getItem('tiny-chess:ceremony:reduced-start:start'), '1');
    });
});
