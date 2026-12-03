// Keyboard and mouse: arrows/WASD to drive, Space to handbrake, P to
// pause, Enter to confirm, M to mute. Mouse clicks hit the on-screen
// buttons (Start, Resume, Restart) by their rectangles.
import { STEP } from './config.js';

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_MUTE = 'mute';

/** Fresh input state, read every frame by the loop. */
export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false,
    /** One-shot actions, consumed by the loop. */
    pressed: [],
    /** Clicks, consumed by the loop, in canvas pixels. */
    clicks: [],
    muted: false,
  };
}

const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'handbrake',
};

const ACTION_KEYS = {
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
};

/** Wire the keyboard and mouse to `input`. Call once, from main.js. */
export function bindInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const field = KEYMAP[event.code];
    if (field) {
      input[field] = true;
      event.preventDefault();
    }
    const action = ACTION_KEYS[event.code];
    if (action) {
      input.pressed.push(action);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    const field = KEYMAP[event.code];
    if (field) input[field] = false;
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.handbrake = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clicks.push({
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    });
  });
}

/** The drive command for this frame: throttle -1..1, steer -1..1. */
export function readDrive(input) {
  return {
    throttle: (input.up ? 1 : 0) + (input.down ? -1 : 0),
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    handbrake: input.handbrake,
  };
}

/** True when the player did nothing this frame. */
export function driveIdle(drive) {
  return drive.throttle === 0 && drive.steer === 0 && !drive.handbrake;
}

/** Step constant, re-exported so the world imports it from one place. */
export { STEP };
