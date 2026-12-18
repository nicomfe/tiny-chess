import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';

const source = readFileSync(new URL('../public/assets/sounds.js', import.meta.url), 'utf8');

async function loadSounds(id) {
    let starts = 0;
    let gestureAllowed = false;
    const resumeGate = Promise.withResolvers();

    globalThis.window = new EventTarget();
    globalThis.window.AudioContext = class {
        state = 'suspended';

        resume() {
            if (gestureAllowed) {
                this.state = 'running';
                resumeGate.resolve();
            }

            return resumeGate.promise;
        }

        decodeAudioData() {
            return {};
        }

        createBufferSource() {
            return {
                connect() {},
                start() {
                    starts += 1;
                    this.onended?.();
                },
            };
        }
    };

    globalThis.fetch = async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(1),
    });

    const mod = await import(`data:text/javascript,${encodeURIComponent(`// harness ${id}\n${source}`)}`);
    const tick = () => setImmediate();

    const states = (counts) => counts.map((moveCount) => ({
        moveCount,
        status: moveCount === 0 ? 'ready' : 'active',
        check: false,
    }));

    return {
        mod,
        get starts() {
            return starts;
        },
        async playTransition(from, to) {
            const series = states([from, to]);
            await mod.playSounds(mod.soundsForTransition(series[0], series[1]));
        },
        async gesture() {
            gestureAllowed = true;
            globalThis.window.dispatchEvent(new Event('pointerdown'));
            await tick();
        },
        tick,
    };
}

test('a blocked remote move is discarded instead of queued for unlock', async () => {
    const harness = await loadSounds('blocked-remote');
    harness.mod.armSounds();

    const pending = harness.playTransition(0, 1);
    await harness.tick();
    assert.equal(harness.starts, 0);

    await harness.gesture();
    assert.equal(harness.starts, 0);

    await harness.playTransition(1, 2);
    assert.equal(harness.starts, 1);

    await pending;
});

test('unlocking after the playback cap does not replay a discarded cue', async () => {
    const harness = await loadSounds('cap-discard');
    harness.mod.armSounds();

    const pending = harness.playTransition(0, 1);
    await harness.tick();

    await new Promise((resolve) => {
        setTimeout(resolve, 2000);
    });

    assert.equal(harness.starts, 0);
    await harness.gesture();
    assert.equal(harness.starts, 0);
    await pending;
});

test('a running audio context plays the opening move immediately', async () => {
    const harness = await loadSounds('running');
    harness.mod.armSounds();
    await harness.gesture();

    await harness.playTransition(0, 1);
    assert.equal(harness.starts, 1);
});