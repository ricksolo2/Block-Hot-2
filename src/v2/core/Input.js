const BINDINGS = Object.freeze({
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  down: ["ArrowDown", "KeyS"],
  jump: ["Space", "KeyZ"],
  shoot: ["KeyX", "KeyK"],
  dash: ["KeyC", "ShiftLeft", "ShiftRight"],
  reload: ["KeyR"],
  pause: ["KeyP"],
  confirm: ["Enter"],
  cancel: ["Escape"],
});

const CODE_TO_ACTION = new Map();
for (const [action, codes] of Object.entries(BINDINGS)) {
  for (const code of codes) CODE_TO_ACTION.set(code, action);
}

export class Input {
  constructor(target = window) {
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();

    target.addEventListener("keydown", (event) => {
      const action = CODE_TO_ACTION.get(event.code);
      if (!action) return;
      event.preventDefault();
      if (!this.down.has(action)) this.pressed.add(action);
      this.down.add(action);
    });

    target.addEventListener("keyup", (event) => {
      const action = CODE_TO_ACTION.get(event.code);
      if (!action) return;
      event.preventDefault();
      this.down.delete(action);
      this.released.add(action);
    });

    target.addEventListener("blur", () => this.reset());
  }

  held(action) {
    return this.down.has(action);
  }

  consume(action) {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }

  consumeRelease(action) {
    if (!this.released.has(action)) return false;
    this.released.delete(action);
    return true;
  }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
  }

  reset() {
    this.down.clear();
    this.pressed.clear();
    this.released.clear();
  }
}
