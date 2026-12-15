// Injected into the simulated phone by tools/simulator.js: ctrl + wheel becomes the
// two-finger TouchEvents the reader listens for, anchored under the cursor. Nothing under
// src/ knows the simulator exists.
//
// Shift + drag, which is how DevTools' own device mode pinches, is not available here:
// Chrome's touch emulator takes that gesture itself and turns it into a viewport pinch,
// which zooms the window rather than reaching the page as two fingers.

(function () {
    // Where the two fingers start, either side of the anchor. The reader reads the spread
    // only as a factor of its starting value, so the number itself does not matter.
    var SPREAD = 60;
    var IDLE = 200;

    var active = null;
    var anchor = null;
    var idle = 0;

    function finger(target, x, y, id) {
        return new Touch({ identifier: id, target: target, clientX: x, clientY: y, pageX: x, pageY: y });
    }

    function fire(type, factor) {
        var half = (factor * SPREAD) / 2;
        var target = document.elementFromPoint(anchor.x, anchor.y) || document.body;
        var fingers = [
            finger(target, anchor.x - half, anchor.y, 1),
            finger(target, anchor.x + half, anchor.y, 2)
        ];
        var down = type === 'touchend' ? [] : fingers;
        target.dispatchEvent(new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            touches: down,
            targetTouches: down,
            changedTouches: fingers
        }));
    }

    function begin(at) {
        anchor = at;
        active = 1;
        fire('touchstart', 1);
    }

    function to(factor) {
        active = Math.min(20, Math.max(0.05, factor));
        fire('touchmove', active);
    }

    function finish() {
        fire('touchend', active);
        active = null;
    }

    addEventListener('wheel', function (event) {
        if (!event.ctrlKey) return;
        // Chrome zooms the whole window otherwise, which is not what is being tested.
        event.preventDefault();
        if (active === null) begin({ x: event.clientX, y: event.clientY });
        to(active * Math.exp(-event.deltaY / 400));
        clearTimeout(idle);
        idle = setTimeout(finish, IDLE);
    }, { passive: false, capture: true });

    // The same gesture without a pointer, so --shot can take a zoomed page. A frame between
    // the steps, because a gesture arriving all in one task is one the reader never sees
    // and would not re-render between.
    window.simulatePinch = function (factor) {
        var step = 0;
        begin({ x: innerWidth / 2, y: innerHeight / 2 });
        return new Promise(function (done) {
            (function next() {
                if (++step > 8) { finish(); done(); return; }
                to(1 + ((factor - 1) * step) / 8);
                requestAnimationFrame(next);
            })();
        });
    };
})();
