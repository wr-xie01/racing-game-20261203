// Keyboard input: held keys for driving, edge-triggered actions.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm',
  KeyP: 'pause', Escape: 'pause',
  KeyR: 'restart',
};

export function createInput() {
  const held = new Set();
  let actions = 0;
  function onDown(event) {
    const key = KEYMAP[event.code];
    if (!key) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) {
      if (key === 'confirm') actions |= ACTION_CONFIRM;
      if (key === 'pause') actions |= ACTION_PAUSE;
      if (key === 'restart') actions |= ACTION_RESTART;
    }
    held.add(key);
  }
  function onUp(event) {
    const key = KEYMAP[event.code];
    if (key) held.delete(key);
  }
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  return {
    /** Driving input for this frame: throttle/brake 0..1, steer -1..1. */
    drive() {
      return {
        throttle: held.has('up') ? 1 : 0,
        brake: held.has('down') ? 1 : 0,
        steer: (held.has('left') ? -1 : 0) + (held.has('right') ? 1 : 0),
      };
    },
    /** Actions pressed since the last call (edge-triggered). */
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
