import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The app package is CommonJS, so Node will not load this browser module as
// ESM. Import the source itself; the browser loads the same file as a module.
const source = readFileSync(new URL('../public/assets/sounds.js', import.meta.url), 'utf8');
const { preloadSounds, soundsForTransition } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

test('the preloaded invalid action cue lasts at most one second', (t) => {
    const requests = t.mock.method(globalThis, 'fetch', async () => new Response());
    preloadSounds();
    const path = '/assets/sounds/invalid.ogg';
    assert.ok(requests.mock.calls.some(({ arguments: [url] }) => url === path));

    const clip = readFileSync(new URL(`../public${path}`, import.meta.url));
    assert.equal(clip.toString('ascii', 0, 4), 'OggS');
    // Opus timestamps count 48 kHz samples, including the encoder's pre-skip.
    const head = clip.indexOf('OpusHead');
    assert.ok(head > 0);
    const end = clip.readBigUInt64LE(clip.lastIndexOf('OggS') + 6);
    const samples = Number(end) - clip.readUInt16LE(head + 10);
    assert.ok(samples > 0 && samples <= 48000);
});

test('the opening move plays only the move cue', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'ready', moveCount: 0, check: false },
            { status: 'active', moveCount: 1, check: false },
        ),
        ['move'],
    );
});

test('a later piece move plays only the move cue', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 4, check: false },
            { status: 'active', moveCount: 5, check: false },
        ),
        ['move'],
    );
});

test('a capture plays the capture cue instead of the move cue', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 4, check: false },
            {
                status: 'active',
                moveCount: 5,
                check: false,
                moves: [{ number: 5, san: 'Nxf3' }],
            },
        ),
        ['capture'],
    );
});

test('an earlier capture in the history does not replace the move cue', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 4, check: false },
            {
                status: 'active',
                moveCount: 5,
                check: false,
                moves: [
                    { number: 3, san: 'Nxf3' },
                    { number: 5, san: 'e4' },
                ],
            },
        ),
        ['move'],
    );
});

test('a capturing check plays only the check cue', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 8, check: false },
            {
                status: 'active',
                moveCount: 9,
                check: true,
                moves: [{ number: 9, san: 'Qxf7+' }],
            },
        ),
        ['check'],
    );
});

test('castling plays the castle cue instead of the move cue', () => {
    for (const san of ['O-O', 'O-O-O']) {
        assert.deepEqual(
            soundsForTransition(
                { status: 'active', moveCount: 6, check: false },
                {
                    status: 'active',
                    moveCount: 7,
                    check: false,
                    moves: [{ number: 7, san }],
                },
            ),
            ['castle'],
            san,
        );
    }
});

test('castling into check plays only the check cue', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 10, check: false },
            {
                status: 'active',
                moveCount: 11,
                check: true,
                moves: [{ number: 11, san: 'O-O+' }],
            },
        ),
        ['check'],
    );
});

test('a checking move plays the check cue instead of the move cue', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 8, check: false },
            { status: 'active', moveCount: 9, check: true },
        ),
        ['check'],
    );
});

test('check still plays when that move also ends the game', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 20, check: false },
            { status: 'finished', moveCount: 21, check: true },
        ),
        ['check', 'end'],
    );
});

test('the game end cue plays when the match finishes without a new move', () => {
    assert.deepEqual(
        soundsForTransition(
            { status: 'active', moveCount: 12, check: false },
            { status: 'finished', moveCount: 12, check: false },
        ),
        ['end'],
    );
});

test('the position already on screen does not replay its cues', () => {
    assert.deepEqual(
        soundsForTransition(null, { status: 'active', moveCount: 6, check: true }),
        [],
    );
});
