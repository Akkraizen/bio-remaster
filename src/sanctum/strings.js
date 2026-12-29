import { $, calm } from "./dom.js";
import { audible, tone } from "./sound.js";


const canvas = $('strings'), g = canvas.getContext('2d'), room = $('music');
const scale = [0, 3, 5, 7, 10];
let strings = [], w = 0, h = 0, px = null, live = false, last = 0;
const lid = x => {
  const tall = w < h, hi = tall ? .40 : .20, lo = tall ? .66 : .64, t = Math.max(0, Math.min(1, (x - .26) / .56));
  return h * (hi + (lo - hi) * t * t * (3 - 2 * t));
};
function draw(now) {
  g.clearRect(0, 0, w, h);
  g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 80; i++) g.lineTo(i / 80 * w, lid(i / 80)); g.lineTo(w, h); g.closePath();
  g.fillStyle = '#0c0716'; g.fill();
  strings.forEach((s, i) => {
    const top = lid(s.x / w), sway = s.amp * Math.sin(now * s.speed), n = 24;
    g.beginPath();
    for (let k = 0; k <= n; k++) { const t = k / n; g.lineTo(s.x + sway * (Math.sin(Math.PI * t) + .35 * Math.sin(Math.PI * 3 * t)), top + (h - top) * t) }
    g.lineWidth = 3.4 - 2.2 * i / strings.length; g.strokeStyle = s.amp > .4 ? '#fff' : '#b79cf0'; g.stroke();
    g.beginPath(); g.arc(s.x, top, 5, 0, 7); g.fillStyle = '#fff'; g.fill();
  });
}
function loop(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  strings.forEach(s => s.amp = s.amp < .15 ? 0 : s.amp * Math.exp(-dt * 2.4));
  draw(now); live = !room.hidden && strings.some(s => s.amp);
  if (live) requestAnimationFrame(loop);
}
function pluck(i, force = 1) {
  const s = strings[i]; if (!s) return;
  s.amp = calm.matches ? .5 : Math.min(15, 7 + 8 * force);
  if (audible()) { tone(s.note, s.note, 1.9, .11, 'triangle'); tone(s.note * 2, s.note * 2, .8, .035); tone(s.note * 3.01, s.note * 3, .25, .02) }
  if (!live) { live = true; last = performance.now(); requestAnimationFrame(loop) }
}
new ResizeObserver(() => {
  if (!canvas.clientWidth) return;
  const r = Math.min(devicePixelRatio || 1, 2); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * r; canvas.height = h * r; g.setTransform(r, 0, 0, r, 0, 0);
  const n = w < 700 ? 9 : 15;
  strings = Array.from({ length: n }, (_, i) => ({ x: (i + .75) / (n + .5) * w, amp: 0, speed: .045 + i * .004, note: 110 * 2 ** ((scale[i % 5] + 12 * Math.floor(i / 5)) / 12) }));
  draw(0);
}).observe(canvas);
const sweep = e => {
  const x = e.clientX, y = e.clientY;
  if (px !== null) strings.forEach((s, i) => { if ((s.x - px) * (s.x - x) <= 0 && x !== px && y > lid(s.x / w)) pluck(i, Math.min(1, Math.abs(x - px) / 40)) });
  px = x;
};
canvas.addEventListener('pointermove', sweep);
canvas.addEventListener('pointerdown', e => {
  px = e.clientX; if (!strings.length) return;
  const i = strings.reduce((b, s, k) => Math.abs(s.x - px) < Math.abs(strings[b].x - px) ? k : b, 0);
  if (e.clientY > lid(strings[i].x / w)) pluck(i);
});
for (const t of ['pointerleave', 'pointerup', 'pointercancel']) canvas.addEventListener(t, e => { if (t !== 'pointerup' || e.pointerType !== 'mouse') px = null });
addEventListener('keydown', e => { if (!room.hidden && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.key >= '1' && e.key <= '9') pluck(e.key - 1) });
$('listen').onclick = () => $('sound').click();
new MutationObserver(() => $('listen').textContent = audible() ? 'Выключить звук' : 'Включить звук').observe($('sound'), { attributes: true });
