import type { createPovCamera } from '../presentation/povCamera';
import type { createCampLauncher } from './campLauncher';

const AIM_KEYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-.028, 0], KeyA: [-.028, 0], ArrowRight: [.028, 0], KeyD: [.028, 0],
  ArrowUp: [0, -.06], KeyW: [0, -.06], ArrowDown: [0, .06], KeyS: [0, .06],
};

export function bindLauncherInput(canvas: HTMLCanvasElement, launcher: Awaited<ReturnType<typeof createCampLauncher>>,
  camera: ReturnType<typeof createPovCamera>, shortcuts: { select(index: number): void; reset(): void; keyboardAim(): void;
    touchPull(anchor?: { x: number; y: number; pull: number }): void }) {
  let pointer: number | null = null;
  let x = 0, y = 0, orbitX = 0, dragging = false, flightTap = false;
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    flightTap = launcher.phase === 'flying';
    pointer = event.pointerId;
    x = orbitX = event.clientX;
    y = event.clientY;
    dragging = false;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(pointer);
    if (event.pointerType === 'touch' && launcher.phase !== 'flying') shortcuts.touchPull({ x, y, pull: 0 });
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointer !== event.pointerId) return;
    if (launcher.phase === 'flying') {
      if (Math.hypot(event.clientX - x, event.clientY - y) >= 5) flightTap = false;
      camera.orbit((orbitX - event.clientX) * 0.014);
      orbitX = event.clientX;
      return;
    }
    const dx = event.clientX - x, dy = event.clientY - y;
    if (!dragging && Math.hypot(dx, dy) >= 5) {
      dragging = true;
      launcher.begin();
    }
    if (dragging) {
      const pull = launcher.drag(dx, dy);
      if (event.pointerType === 'touch' && pull !== undefined) shortcuts.touchPull({ x, y, pull });
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    shortcuts.touchPull();
    if (dragging) launcher.release();
    else if (flightTap && launcher.phase === 'flying') launcher.action();
  });
  function cancel() {
    pointer = null;
    shortcuts.touchPull();
    launcher.cancel();
  }
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', () => { if (pointer !== null) cancel(); });
  window.addEventListener('blur', cancel);
  // Track interaction modality ourselves: Chrome applies :focus-visible retroactively
  // once any key is pressed, so it can't tell a mouse-clicked button from tab navigation.
  let keyboardNav = false;
  window.addEventListener('pointerdown', () => { keyboardNav = false; }, { capture: true, passive: true });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Tab') { keyboardNav = true; return; }
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
      (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input, textarea, select')))) return;
    if (/^Digit[1-3]$/.test(event.code) || /^Numpad[1-3]$/.test(event.code)) {
      if (!event.repeat && launcher.phase === 'ready') shortcuts.select(Number(event.code.at(-1)) - 1);
      return;
    }
    if (event.code === 'KeyR') {
      if (!event.repeat) shortcuts.reset();
      return;
    }
    if (event.code === 'Space') {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement) {
        if (focused.matches('input, select, textarea')) return;
        // Keyboard navigation keeps its controls: a tab-focused button activates
        // normally. A button that merely kept focus after a mouse click must not
        // swallow Space — it belongs to the slingshot.
        if (focused.matches('button, [role="button"]')) {
          if (keyboardNav) return;
          focused.blur();
        }
      }
      event.preventDefault();
      if (!event.repeat && pointer === null) launcher.action();
      return;
    }
    const direction = AIM_KEYS[event.code];
    if (!direction || pointer !== null || launcher.phase === 'flying') return;
    event.preventDefault();
    launcher.nudge(...direction);
    shortcuts.keyboardAim();
  });
}
