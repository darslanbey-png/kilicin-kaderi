// Klavye (WASD/oklar), dokunmatik sanal joystick, dokun/tıkla. Ekran yönünü izometrik dünya yönüne çevirir.
export class Input {
  constructor(canvas, { onTap, onWheel }) {
    this.keys = new Set(); this.joy = null; this.onTap = onTap;
    this.joyEl = document.getElementById('joystick'); this.knob = this.joyEl?.querySelector('.knob');
    window.addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.keys.add(k); e.preventDefault(); }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) onTap(e.clientX, e.clientY, 'mouse'); });
    canvas.addEventListener('mousemove', (e) => { this.mouse = [e.clientX, e.clientY]; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); onWheel?.(e.deltaY); }, { passive: false });

    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const tch = e.changedTouches[0];
      if (!this.joy) this.joy = { id: tch.identifier, sx: tch.clientX, sy: tch.clientY, dx: 0, dy: 0, active: false, t0: performance.now() };
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const tch of e.changedTouches) {
        if (!this.joy || tch.identifier !== this.joy.id) continue;
        let dx = tch.clientX - this.joy.sx, dy = tch.clientY - this.joy.sy;
        const d = Math.hypot(dx, dy);
        if (d > 12) this.joy.active = true;
        const max = 48; if (d > max) { dx = dx / d * max; dy = dy / d * max; }
        this.joy.dx = dx / max; this.joy.dy = dy / max;
        this.showJoy(dx, dy);
      }
    }, { passive: false });
    const end = (e) => {
      for (const tch of e.changedTouches) {
        if (!this.joy || tch.identifier !== this.joy.id) continue;
        if (!this.joy.active && performance.now() - this.joy.t0 < 400) onTap(tch.clientX, tch.clientY, 'touch');
        this.joy = null; this.hideJoy();
      }
    };
    canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
  }
  showJoy(dx, dy) {
    if (!this.joyEl) return;
    this.joyEl.style.display = 'block';
    this.joyEl.style.left = `${this.joy.sx - 60}px`; this.joyEl.style.top = `${this.joy.sy - 60}px`;
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  hideJoy() { if (this.joyEl) this.joyEl.style.display = 'none'; }

  // dünya koordinatında birim (veya sıfır) yön vektörü
  vector() {
    let sx = 0, sy = 0;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) sy -= 1;
    if (k.has('s') || k.has('arrowdown')) sy += 1;
    if (k.has('a') || k.has('arrowleft')) sx -= 1;
    if (k.has('d') || k.has('arrowright')) sx += 1;
    let mag = 1;
    if (this.joy?.active) { sx = this.joy.dx; sy = this.joy.dy; mag = Math.min(1, Math.hypot(sx, sy)); if (mag < 0.25) return [0, 0]; }
    if (!sx && !sy) return [0, 0];
    // ekran (sağ, aşağı) → izometrik dünya. Ekranda yukarı = dünya (-1,-1); sağ = (+1,-1)
    // ekran Y'si izometride yarı ölçekli olduğundan dikey bileşeni 2 ile çarpıyoruz
    let wx = sx + sy * 2, wy = sy * 2 - sx;
    const l = Math.hypot(wx, wy);
    return [wx / l * mag, wy / l * mag];
  }
  get manual() { return this.keys.size > 0 || !!this.joy?.active; }
}

export function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
