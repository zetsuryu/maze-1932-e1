// Keyboard and mouse input, translated into game intents.
// Movement keys are polled every frame (smooth diagonals); discrete
// actions (pause, chalk, hint, restart) fire once per press. Mouse
// clicks are reported in canvas coordinates so the game can turn a
// clicked corridor into a click-to-walk route.

const MOVE_KEYS = {
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
};

const ACTION_KEYS = {
  Space: "chalk",
  KeyH: "hint",
  KeyP: "pause",
  Escape: "pause",
  KeyR: "restart",
  KeyM: "mute",
  Enter: "confirm",
  NumpadEnter: "confirm",
};

export class InputTracker {
  constructor(canvas, view, handlers) {
    this.canvas = canvas;
    this.view = view;
    this.handlers = handlers;
    this.held = new Set();
    this.sprintHeld = false;
    this.pointer = { x: -100, y: -100, down: false };
    this.attach();
  }

  attach() {
    window.addEventListener("keydown", (event) => {
      const move = MOVE_KEYS[event.code];
      if (move) {
        this.held.add(move);
        event.preventDefault();
        this.handlers.onAnyGesture();
        return;
      }
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
        this.sprintHeld = true;
        return;
      }
      const action = ACTION_KEYS[event.code];
      if (action && !event.repeat) {
        if (event.code === "Space") event.preventDefault();
        this.handlers.onAction(action);
      }
      if (event.key === "?") this.handlers.onAction("help");
    });

    window.addEventListener("keyup", (event) => {
      const move = MOVE_KEYS[event.code];
      if (move) this.held.delete(move);
      if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
        this.sprintHeld = false;
      }
    });

    window.addEventListener("blur", () => {
      this.held.clear();
      this.sprintHeld = false;
      this.handlers.onBlur();
    });

    const toCanvas = (event) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * this.view.width,
        y: ((event.clientY - rect.top) / rect.height) * this.view.height,
      };
    };

    this.canvas.addEventListener("pointermove", (event) => {
      const pos = toCanvas(event);
      this.pointer.x = pos.x;
      this.pointer.y = pos.y;
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      const pos = toCanvas(event);
      this.pointer = { x: pos.x, y: pos.y, down: true };
      this.handlers.onAnyGesture();
      this.handlers.onPointerDown(pos.x, pos.y, event.button);
    });
    window.addEventListener("pointerup", () => {
      this.pointer.down = false;
    });
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  // Current movement vector, normalised so diagonals are not faster.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held.has("left")) x -= 1;
    if (this.held.has("right")) x += 1;
    if (this.held.has("up")) y -= 1;
    if (this.held.has("down")) y += 1;
    const len = Math.hypot(x, y);
    if (len === 0) return { x: 0, y: 0, active: false };
    return { x: x / len, y: y / len, active: true };
  }

  clearHeld() {
    this.held.clear();
    this.sprintHeld = false;
  }
}
