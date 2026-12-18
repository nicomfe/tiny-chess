// Chessground only reports accepted moves. In capture phase the selection
// (on press) and active drag (on release) are still available.
export function watchInvalidMoves(board, ground, onInvalid) {
    const state = ground.state;

    function check(from, position, dragging) {
        const { color, dests } = state.movable;
        if (!from || state.viewOnly || !dests || color !== state.turnColor || state.pieces.get(from)?.color !== color) {
            return;
        }

        const to = ground.getKeyAtDomPos(position);
        if (!to || to === from || dests.get(from)?.includes(to)) {
            return;
        }
        // Clicking another friendly piece changes selection; dropping on it does not.
        if (dragging || state.pieces.get(to)?.color !== color) {
            onInvalid();
        }
    }

    function press(event) {
        if (state.draggable.current || state.drawable.current || event.shiftKey || event.buttons > 1
            || event.touches?.length > 1 || (event.touches && !event.cancelable)) {
            return;
        }
        const point = event.targetTouches?.[0] ?? event;
        check(state.selected, [point.clientX, point.clientY], false);
    }

    function release(event) {
        const drag = state.draggable.current;
        if (!drag?.started || (event.type === 'touchend' && drag.originTarget !== event.target)) {
            return;
        }
        // On touchend Chessground uses the last tracked drag position.
        check(drag.orig, event.type === 'touchend' ? drag.pos : [event.clientX, event.clientY], true);
    }

    board.addEventListener('mousedown', press, true);
    board.addEventListener('touchstart', press, true);
    board.addEventListener('mouseup', release, true);
    board.addEventListener('touchend', release, true);
}
