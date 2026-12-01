// Keyboard and mouse input: WASD/arrows to move, E to gather, Space or click
// to swing the axe, Q to eat, C for the craft menu, F to feed the fire,
// R to restart, M to mute, P/Esc to pause. Edge-triggered actions are
// collected and handed out once per frame.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_SWING = 8;
export const ACTION_EAT = 16;
export const ACTION_CRAFT_MENU = 32;
export const ACTION_FEED = 64;
export const ACTION_RESTART = 128;
export const ACTION_MUTE = 256;

const KEY_ACTIONS = {
  KeyE: ACTION_GATHER,
  Space: ACTION_SWING,
  KeyQ: ACTION_EAT,
  KeyC: ACTION_CRAFT_MENU,
  KeyF: ACTION_FEED,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
};

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  let buildQueued = -1; // edge-triggered: a quick 1/2/3 tap must not be missed
  let mouse = { x: 0, y: 0, clicked: false, down: false };

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) {
      queued |= action;
      event.preventDefault();
    }
    if (event.code === 'Digit1') buildQueued = 0;
    else if (event.code === 'Digit2') buildQueued = 1;
    else if (event.code === 'Digit3') buildQueued = 2;
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }
  function onMouseDown(event) {
    onMouseMove(event);
    mouse.down = true;
    mouse.clicked = true;
    queued |= ACTION_SWING;
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** Movement vector from held keys, normalised by the caller. */
    direction() {
      let dx = 0;
      let dy = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
      return { dx, dy };
    },
    /** Mouse position in canvas pixels (for aiming and menus). */
    mousePos() {
      return { x: mouse.x, y: mouse.y };
    },
    /** True once when the mouse was pressed since the last call. */
    takeClick() {
      const clicked = mouse.clicked;
      mouse.clicked = false;
      return clicked;
    },
    /** Edge-triggered actions since the last call. */
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
    /** Number keys 1..3 select a build in the craft menu (edge-triggered). */
    takeBuildKey() {
      const index = buildQueued;
      buildQueued = -1;
      return index;
    },
  };
}
