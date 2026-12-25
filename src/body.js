// Where the character is on the screen: walking, being carried, falling. Pure, so it can be tested without a window.
export function createBody({ width, height, x, y }) {
  const b = { x, y, vx: 0, vy: 0, walk: 0, held: false, flips: 0, dir: 0, flipAt: 0 };
  const GRAVITY = 2600, WALK = 70;
  return {
    get x() { return Math.round(b.x); }, get y() { return Math.round(b.y); }, get held() { return b.held; },
    get moving() { return b.held || b.walk !== 0 || b.vy !== 0 || b.vx !== 0; },
    walk(dir) { b.walk = Math.sign(dir) || 0; },
    grab() { Object.assign(b, { held: true, walk: 0, vx: 0, vy: 0, flips: 0 }); },
    release() { if (b.held) { b.held = false; b.vy = b.vy || 1; } },
    // Grows and shrinks from the feet, so the character stays where it stands.
    resize(w, h, area) { b.x = clamp(b.x + (width - w) / 2, area.x, Math.max(area.x, area.x + area.width - w)); b.y += height - h; width = w; height = h; },
    drop() { if (!b.held) b.vy = b.vy || 1; },
    // area: the work area (screen minus taskbar). cursor and grip are used only while held. Returns events.
    step(dt, area, now, cursor, grip) {
      const events = [], floor = area.y + area.height - height, left = area.x, right = area.x + area.width - width;
      if (b.held) {
        const nx = cursor.x - grip.x, ny = cursor.y - grip.y;
        const dir = Math.abs(nx - b.x) > 12 ? Math.sign(nx - b.x) : 0;
        if (now - b.flipAt > 500) b.flips = 0;
        if (dir && dir !== b.dir) { b.dir = dir; b.flips++; b.flipAt = now; }
        if (b.flips >= 6) { b.flips = 0; events.push('shaken'); }
        b.vx = clamp((nx - b.x) / dt, -1500, 1500); b.vy = clamp((ny - b.y) / dt, -1500, 1500);
        b.x = nx; b.y = ny;
        return events;
      }
      if (b.vy !== 0 || b.y < floor - 1) {
        b.vy += GRAVITY * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y >= floor) { b.y = floor; b.vy = 0; b.vx = 0; events.push('landed'); }
      } else {
        b.y = floor; b.vx = 0; b.x += b.walk * WALK * dt;
      }
      const cx = clamp(b.x, left, right);
      if (cx !== b.x) { b.x = cx; b.vx = 0; if (b.walk) { b.walk = 0; events.push('edge'); } }
      return events;
    },
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
