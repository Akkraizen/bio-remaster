import { veil, wait } from "./dom.js";
import { play } from "./sound.js";

const el = (style, parent = veil) => { const d = document.createElement('div'); d.style.cssText = style; parent.append(d); return d };
const run = (node, frames, opts) => node.animate(frames, { fill: 'both', ...opts }).finished;

export const transitions = {
  async chess({ x, y }) {
    const W = innerWidth, H = innerHeight, s = Math.max(56, Math.ceil(Math.max(W, H) / 13));
    const cx = Math.floor(x / s), cy = Math.floor(y / s), cols = Math.ceil(W / s), rows = Math.ceil(H / s);
    const key = (a, b) => a + ',' + b, dist = new Map([[key(cx, cy), 0]]), queue = [[cx, cy]];
    const jumps = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
    for (const [a, b] of queue) for (const [dx, dy] of jumps) {
      const nx = a + dx, ny = b + dy;
      if (nx < -2 || ny < -2 || nx > cols + 1 || ny > rows + 1 || dist.has(key(nx, ny))) continue;
      dist.set(key(nx, ny), dist.get(key(a, b)) + 1); queue.push([nx, ny]);
    }
    const cells = [];
    for (let b = 0; b < rows; b++) for (let a = 0; a < cols; a++)
      cells.push([el(`left:${a * s}px;top:${b * s}px;width:${s + 1}px;height:${s + 1}px;background:${(a + b) % 2 ? '#b79f7d' : '#efe8d8'};transform:scale(0)`), dist.get(key(a, b)) ?? 6]);
    const max = Math.max(...cells.map(c => c[1]));
    for (let i = 0; i <= max; i++) setTimeout(() => play('chess', .5), i * 150);
    await Promise.all(cells.map(([n, d]) => run(n, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 260, delay: d * 150, easing: 'cubic-bezier(.2,.9,.3,1)' })));
    return () => Promise.all(cells.map(([n, d]) => run(n, [{ transform: 'scale(1)' }, { transform: 'scale(0)' }], { duration: 260, delay: d * 90, easing: 'ease-in' })));
  },
  async gym() {
    const slab = 'top:0;width:50.5%;height:100%;background:linear-gradient(#a3a29d,#6b6a66 92%,#c23a26 92%)';
    const halves = [el(slab + ';left:0'), el(slab + ';right:0')];
    await Promise.all(halves.map(n => run(n, [{ transform: 'translateY(-101%)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.7,0,1,.6)' })));
    play('gym', 1.2);
    await run(veil, [0, 14, -9, 5, -2, 0].map(v => ({ transform: `translateY(${v}px)` })), { duration: 380, fill: 'none' });
    await wait(120);
    return () => Promise.all(halves.map((n, i) => run(n, [{ transform: 'none' }, { transform: `translateX(${i ? 101 : -101}%)` }], { duration: 620, easing: 'cubic-bezier(.7,0,.2,1)' })));
  },
  async artists() {
    const W = innerWidth, H = innerHeight, n = 5, step = H / n;
    let d = `M${-W * .15} ${step * .5}`;
    for (let i = 0; i < n; i++) {
      const right = i % 2 === 0, x = right ? W * 1.15 : -W * .15, y = step * (i + .5);
      d += ` Q${W / 2} ${y + (right ? -1 : 1) * step * .35} ${x} ${y}`;
      if (i < n - 1) d += ` L${x} ${y + step}`;
    }
    veil.innerHTML = `<svg fill="none">${[['#1c2f93', 1.75, 0], ['#2743c9', 1.4, 0], ['#3f5ee6', .5, -step * .3], ['#6f8bff', .1, step * .22]]
      .map(([c, w, o]) => `<path d="${d}" stroke="${c}" stroke-width="${step * w}" transform="translate(0 ${o})"/>`).join('')}</svg>`;
    const paths = [...veil.querySelectorAll('path')], L = paths[0].getTotalLength();
    paths.forEach(p => { p.style.strokeDasharray = `${L} ${L}`; p.style.strokeDashoffset = L });
    for (let i = 0; i < n; i++) setTimeout(() => play('artists', .8), i * 230);
    await Promise.all(paths.map((p, i) => run(p, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 1150, delay: i * 45, easing: 'cubic-bezier(.45,.1,.5,.95)' })));
    return () => Promise.all(paths.map((p, i) => run(p, [{ strokeDashoffset: 0 }, { strokeDashoffset: -L }], { duration: 1000, delay: (3 - i) * 45, easing: 'cubic-bezier(.45,.1,.5,.95)' })));
  },
  async core() {
    const n = 22, colors = ['#050505', '#050505', '#050505', '#c6ff33', '#101410', '#ff00c1', '#00fff9'];
    const strips = Array.from({ length: n }, (_, i) => el(`left:0;top:${i * 100 / n}%;width:100%;height:${100 / n + .3}%;background:${colors[Math.floor(Math.random() * colors.length)]}`));
    play('core', 1);
    await Promise.all(strips.map((s, i) => run(s, [{ transform: `translateX(${i % 2 ? 101 : -101}%)` }, { transform: `translateX(${i % 2 ? 18 : -22}%)`, offset: .6 }, { transform: 'none' }], { duration: 420, delay: Math.random() * 260, easing: 'steps(7)' })));
    strips.forEach(s => s.style.background = '#050505');
    await wait(140);
    return () => Promise.all(strips.map((s, i) => run(s, [{ transform: 'none' }, { transform: `translateX(${i % 2 ? -101 : 101}%)` }], { duration: 320, delay: Math.random() * 260, easing: 'steps(6)' })));
  },
  async music() {
    const n = 24, bars = Array.from({ length: n }, (_, i) => el(`top:0;left:${i * 100 / n}%;width:${100 / n + .1}%;height:100%;background:#0c0716`));
    play('music', 1);
    const move = (a, b) => Promise.all(bars.map((s, i) => run(s, [{ transform: `scaleY(${a})` }, { transform: `scaleY(${b})` }], { duration: 420, delay: 160 + 140 * Math.sin(i * 1.3), easing: 'cubic-bezier(.3,.8,.3,1)' })));
    await move(0, 1);
    return () => move(1, 0);
  },
  async sanctum() {
    const sheet = el('inset:0;background:var(--paper)');
    await run(sheet, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-in' });
    return () => run(sheet, [{ opacity: 1 }, { opacity: 0 }], { duration: 250, easing: 'ease-out' });
  }
};
