// Keyboard: arrows/WASD to drive, Enter to start, P/Esc to pause, R to restart.
// The driving state is polled each step; the action keys fire a callback.
export function createInput() {
  const down = new Set();
  let onAction = null;

  const DRIVE = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  function isDown(...codes) {
    return codes.some((c) => down.has(c));
  }

  function read() {
    return {
      throttle: isDown('ArrowUp', 'KeyW') ? 1 : 0,
      brake: isDown('ArrowDown', 'KeyS') ? 1 : 0,
      steer: (isDown('ArrowLeft', 'KeyA') ? -1 : 0) + (isDown('ArrowRight', 'KeyD') ? 1 : 0),
    };
  }

  function onKeyDown(e) {
    if (DRIVE[e.code] || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    if (onAction) onAction(e.code);
  }

  function onKeyUp(e) {
    down.delete(e.code);
  }

  function onBlur() {
    down.clear();
  }

  return {
    read,
    isDown,
    set onAction(fn) {
      onAction = fn;
    },
    attach() {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
    },
  };
}
