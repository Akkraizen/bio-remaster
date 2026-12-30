import { createTimeline } from "animejs";
import { PATTERN, random, within } from "./cracks.js";
import { HALLS } from "./halls.js";
import { veil } from "./dom.js";

const TALL = 4, LENS = 5.5;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) };
const css = (c, light = 1, alpha = 1) => `rgba(${c.map((v) => Math.round(Math.min(1, v * light) * 255)).join()},${alpha})`;

function piecesOf(id, half) {
  const rnd = random(HALLS.findIndex((hall) => hall.id === id) * 991 + 1068), rim = [[-half, 0], [half, 0], [half, TALL], [-half, TALL]];
  return PATTERN[id]({ id, half, tall: TALL }, rim, rnd).flatMap((item) => {
    const poly = item.box ? within([[item.box[2] - item.box[0] / 2, item.box[3] - item.box[1] / 2], [item.box[2] + item.box[0] / 2, item.box[3] - item.box[1] / 2], [item.box[2] + item.box[0] / 2, item.box[3] + item.box[1] / 2], [item.box[2] - item.box[0] / 2, item.box[3] + item.box[1] / 2]], rim) : item.poly;
    if (poly.length < 3) return [];
    const x = poly.reduce((s, p) => s + p[0], 0) / poly.length, y = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    const { go, spin, phase = [0, 0, 1] } = item.move(x, y);
    return [{ x, y, go, spin, phase, late: item.late, deep: item.deep ?? 0.12, chip: item.chip, tone: rnd(), points: poly.map((p) => [p[0] - x, p[1] - y]) }];
  });
}

export function shatter(id, wash, glow) {
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d"), W = innerWidth, H = innerHeight, ratio = Math.min(devicePixelRatio || 1, 1.5), unit = H / TALL;
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  canvas.style.cssText = "inset:0;width:100%;height:100%";
  g.lineJoin = "round";
  const pieces = piecesOf(id, W / unit / 2), state = { value: 0 };

  function trace(points, dx, dy) {
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x + dx, y + dy));
    g.closePath();
  }

  function draw() {
    const t = state.value;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, W, H);
    if (t < 0.002) { g.fillStyle = css(wash); g.fillRect(0, 0, W, H); return }
    const loose = Math.max(0, (t - 0.12) / 0.88), crack = smooth(0, 0.12, t);
    for (const one of pieces) {
      const local = Math.max(0, Math.min(1, loose * 1.35 - one.late * 0.35)), a = local ** 1.5, fade = 1 - smooth(0.55, 1, local);
      if (fade <= 0) continue;
      const px = one.go[0] * 2.3 * a * smooth(one.phase[0], one.phase[0] + one.phase[2], local + 0.25), py = one.go[1] * 2.3 * a * smooth(one.phase[1], one.phase[1] + one.phase[2], local + 0.25), pz = one.go[2] * 1.5 * a;
      const [rx, ry, rz] = one.spin.map((v) => v * a * 1.4), sx = Math.sin(rx), cx = Math.cos(rx), sy = Math.sin(ry), cy = Math.cos(ry), sz = Math.sin(rz), cz = Math.cos(rz);
      const points = one.points.map(([x, y]) => {
        const x1 = x * cz - y * sz, y1 = x * sz + y * cz, y2 = y1 * cx, z2 = y1 * sx, x3 = x1 * cy + z2 * sy, z3 = -x1 * sy + z2 * cy;
        const k = LENS / Math.max(0.6, LENS - pz - z3);
        return [W / 2 + (one.x + px + x3) * unit * k, H / 2 - (one.y - TALL / 2 + py + y2) * unit * k];
      });
      const light = 1 - 0.28 * Math.abs(sy) - 0.2 * Math.abs(sx) - crack * one.tone * 0.12, mixing = a * (0.35 + one.tone * 0.5) + (one.chip ? crack * 0.3 : 0), tint = wash.map((v, i) => v + (glow[i] - v) * Math.min(1, mixing));
      g.globalAlpha = fade;
      if (a > 0.004) { trace(points, sy * one.deep * unit * 0.6, one.deep * unit * 0.45 * Math.min(1, a * 6)); g.fillStyle = css(glow, 0.42); g.fill() }
      trace(points, 0, 0);
      g.fillStyle = css(tint, light);
      g.fill();
      g.lineWidth = local > 0 ? 1.4 : 1.2;
      g.strokeStyle = local > 0 ? css([1, 1, 1], 1, 0.75) : css(glow, 0.6, crack * 0.8);
      if (local <= 0 && crack < 0.02) g.strokeStyle = css(tint, light);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  const run = (from, to, duration, ease) => {
    state.value = from;
    draw();
    return createTimeline({ onUpdate: draw }).add(state, { value: [from, to], duration, ease }).then(draw);
  };
  veil.append(canvas);
  draw();
  return { open: () => run(0, 1, 780, "out(1.6)"), close: () => run(1, 0, 560, "in(1.5)"), remove: () => canvas.remove() };
}
