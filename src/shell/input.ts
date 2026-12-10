// Whether the player is on a touch-first device (a phone or tablet), where the board takes taps,
// long presses and two-finger gestures instead of clicks and right-clicks. Copy that teaches the
// controls (the briefing deck and its illustrations) reads this to say it in the device's terms.
export function touchFirst(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}
