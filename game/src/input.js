// Ember Ridge GP — keyboard and mouse input. Keys are tracked as a held set so
// the game reads them every frame; clicks are delivered as canvas points the
// menus test against their buttons.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.clicks = [];
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);
      this.lastKey = e.code;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.clicks.push({
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      });
    });
  }

  held(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  // A key pressed since the last frame (edge-triggered).
  pressed(code) {
    if (this.lastKey === code) {
      this.lastKey = null;
      return true;
    }
    return false;
  }

  consumeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }

  // Driving input in the shape car.step expects.
  drive() {
    const throttle = this.held('ArrowUp', 'KeyW') ? 1 : 0;
    const brake = this.held('ArrowDown', 'KeyS') ? 1 : 0;
    const left = this.held('ArrowLeft', 'KeyA') ? 1 : 0;
    const right = this.held('ArrowRight', 'KeyD') ? 1 : 0;
    return {
      throttle,
      brake,
      steer: right - left,
      handbrake: this.held('Space'),
    };
  }
}
