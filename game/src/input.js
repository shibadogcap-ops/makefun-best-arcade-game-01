// Keyboard and pointer input. Held keys live in `keys`; `pressed` holds the edge-triggered
// codes (pressed this frame, cleared by endFrame()); `mouse` is in virtual 960x720 space,
// mapped through the toVirtual callback main.js provides. Space and the arrow keys are
// default-prevented so the page never scrolls.

const PREVENT = new Set(['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export function createInput(canvas, toVirtual) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 480, y: 360, down: false, rdown: false };

  window.addEventListener('keydown', (event) => {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (!event.repeat && !keys.has(event.code)) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
    mouse.rdown = false;
  });

  const move = (event) => {
    const p = toVirtual(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', (event) => {
    move(event);
    if (event.button === 0) {
      mouse.down = true;
      pressed.add('MouseLeft');
    } else if (event.button === 2) {
      mouse.rdown = true;
      pressed.add('MouseRight');
    }
    event.preventDefault();
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) mouse.down = false;
    else if (event.button === 2) mouse.rdown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    keys,
    pressed,
    mouse,
    /** Call once per frame after the world has read input. */
    endFrame() {
      pressed.clear();
      mouse.rdown = false;
    },
  };
}
