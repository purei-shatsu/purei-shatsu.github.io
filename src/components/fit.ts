// How far a floating box is kept from the edge of the window.
const EDGE = 8

// Where a box put at left/top ends up once it is pulled back inside the window. Its size is only
// known after it has been laid out, so both callers measure first and place on the next frame.
export function fit(box: HTMLElement, left: number, top: number) {
  return {
    left: Math.max(EDGE, Math.min(left, innerWidth - box.offsetWidth - EDGE)),
    top: Math.max(EDGE, Math.min(top, innerHeight - box.offsetHeight - EDGE)),
  }
}
