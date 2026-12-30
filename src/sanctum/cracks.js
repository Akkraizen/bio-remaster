export const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
export const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0) / 2;

function clip(poly, nx, ny, c) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
  });
  return out;
}

export function within(poly, mask, inset = 0) {
  const s = area(mask) > 0 ? 1 : -1;
  return mask.reduce((out, a, i) => {
    const b = mask[(i + 1) % mask.length], nx = (b[1] - a[1]) * s, ny = (a[0] - b[0]) * s, len = Math.hypot(nx, ny);
    return len < 1e-5 || !out.length ? out : clip(out, nx / len, ny / len, (nx * a[0] + ny * a[1]) / len - inset);
  }, poly);
}

const square = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export const PATTERN = {
  gym(hall, rim, rnd) {
    const hit = [hall.half * 0.14, hall.tall * 0.55], rays = 11, list = [];
    const angle = Array.from({ length: rays }, (_, i) => ((i + 0.2 + rnd() * 0.55) / rays) * Math.PI * 2);
    const ring = [0.24, 0.62, 1.12].map((r) => angle.map(() => r * (0.8 + rnd() * 0.4)));
    ring.push(angle.map(() => 5));
    const at = (r, i) => [hit[0] + Math.cos(angle[i]) * r, hit[1] + Math.sin(angle[i]) * r];
    for (let i = 0; i < rays; i++) {
      const j = (i + 1) % rays;
      ring.forEach((r, q) => {
        const poly = within(q ? [at(ring[q - 1][i], i), at(r[i], i), at(r[j], j), at(ring[q - 1][j], j)] : [hit, at(r[i], i), at(r[j], j)], rim);
        list.push({ poly, late: q / 4, move(x, y) {
          const ox = x - hit[0], oy = y - hit[1], l = Math.hypot(ox, oy) || 0.01, far = 1.25 - 0.22 * l + rnd() * 0.35;
          return { go: [(ox / l) * far, Math.max((oy / l) * far - 0.12, -y + 0.25), 0.35 + rnd() * 1.5], spin: [(rnd() - 0.5) * 2, (rnd() - 0.5) * 2, (rnd() - 0.5) * 1.2] };
        }, deep: 0.13 + rnd() * 0.16, chip: q > 0 && rnd() < 0.2, rough: rnd() < 0.3 ? 0.36 : 0.05 });
      });
    }
    return list;
  },
  chess(hall, rim, rnd) {
    const cols = 6, size = (hall.half * 2) / cols, list = [], cy = hall.tall * 0.46;
    for (let a = 0; a < cols; a++) for (let b = 0; b < Math.ceil(hall.tall / size); b++) {
      const x0 = -hall.half + a * size, y0 = b * size, dark = (a + b) % 2 === 0;
      list.push({ poly: within(square(x0, y0, size, size), rim), late: Math.min(1, Math.hypot(x0 + size / 2, y0 + size / 2 - cy) / 2.2), move(x, y) {
        const sx = x < 0 ? -1 : 1, sy = y < cy ? -0.5 : 1, up = rnd() < 0.5;
        return { go: [sx * size * (up ? 1 : 2) * 1.25, Math.max(sy * size * (up ? 2 : 1) * 1.1, -y + 0.25), 0.3 + rnd() * 1.1], spin: [0, sx * (0.5 + rnd() * 0.5), 0], phase: up ? [0.45, 0, 0.55] : [0, 0.45, 0.55] };
      }, deep: dark ? 0.2 : 0.13, chip: dark, rough: 0.05 + rnd() * 0.3 });
    }
    return list;
  },
  core(hall, rim, rnd) {
    const list = [];
    const split = (x, y, w, h, depth) => {
      const big = Math.max(w, h);
      if (depth > 6 || big < 0.34 || (big < 0.75 && rnd() < 0.24)) return list.push([x, y, w, h]);
      const t = 0.32 + rnd() * 0.36;
      if (w > h * (0.75 + rnd() * 0.5)) { split(x, y, w * t, h, depth + 1); split(x + w * t, y, w * (1 - t), h, depth + 1) }
      else { split(x, y, w, h * t, depth + 1); split(x, y + h * t, w, h * (1 - t), depth + 1) }
    };
    split(-hall.half, 0.06, hall.half * 2, hall.tall - 0.06, 0);
    return list.map(([x, y, w, h]) => {
      const pick = rnd(), deep = 0.09 + rnd() * 0.16, cx = x + w / 2, cy = y + h / 2, fx = cx / hall.half, fy = (cy - hall.tall * 0.45) / (hall.tall / 2), away = Math.hypot(fx, fy) || 0.01;
      const go = [(fx / away) * (0.55 + rnd() * 0.55), (fy / away) * (0.4 + rnd() * 0.6), 0.42 + rnd() * 1.35], spin = [(rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.9, (rnd() - 0.5) * 0.7];
      return { box: [w, h, cx, cy], late: Math.min(1, away / 1.3), move: () => ({ go, spin }), deep, chip: pick < 0.18, rough: pick < 0.36 ? 0.42 : pick < 0.6 ? 0.12 : 0.035, dense: pick >= 0.36 && pick < 0.6 };
    });
  },
  artists(hall, rim, rnd) {
    const c = Math.cos(0.62), s = Math.sin(0.62), cy = hall.tall * 0.46, sites = [];
    const into = ([x, y]) => [(x * c + y * s) * 0.42, -x * s + y * c], out = ([x, y]) => [(x / 0.42) * c - y * s, (x / 0.42) * s + y * c], flat = rim.map(into);
    for (let q = 0; q < 1400 && sites.length < 44; q++) { const p = into([(rnd() * 2 - 1) * hall.half, rnd() * hall.tall]); if (sites.every((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) > 0.17)) sites.push(p) }
    const paint = ["#1450f0", "#1450f0", "#0f3fb8", "#0f3fb8", "#0c3a78", "#0c3a78", "#051548", "#051548", "#020818", "#3f8cff"];
    return sites.map((a) => ({
      poly: sites.reduce((poly, b) => (a === b ? poly : clip(poly, b[0] - a[0], b[1] - a[1], (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2)), flat).map(out),
      late: rnd() * 0.8, tint: paint[Math.floor(rnd() * paint.length)], chip: rnd() < 0.2, deep: 0.1 + rnd() * 0.16, rough: rnd() < 0.35 ? 0.4 : 0.06,
      move(x, y) {
        const oy = y - cy, l = Math.hypot(x, oy) || 0.05, w = 1.25 - 0.35 * l, r = l + 1.25 - 0.4 * l + 0.4 * rnd(), nx = ((x * Math.cos(w) - oy * Math.sin(w)) / l) * r, ny = ((x * Math.sin(w) + oy * Math.cos(w)) / l) * r;
        return { go: [nx - x, Math.max(ny - oy, -y + 0.25), 0.25 + rnd() * 1.3], spin: [(rnd() - 0.5) * 1.1, (rnd() - 0.5) * 1.1, w] };
      }
    }));
  },
  music(hall, rim, rnd) {
    const count = 15, w = hall.half, list = [], line = Array.from({ length: count + 1 }, (_, i) => (i === 0 ? -w - 0.2 : i === count ? w + 0.2 : -w + ((i + (rnd() - 0.5) * 0.3) * 2 * w) / count));
    for (let i = 0; i < count; i++) {
      const strip = within(square(line[i], -0.1, line[i + 1] - line[i], 5), rim), high = Math.max(...strip.map((p) => p[1])), y = high * (0.3 + rnd() * 0.42), middle = 1 - Math.abs(((i + 0.5) / count) * 2 - 1);
      const black = [1, 3, 6, 8, 10, 13].includes(i);
      [clip(strip, 0, 1, y), clip(strip, 0, -1, -y)].forEach((poly, part) => list.push({
        poly, late: 1 - middle, deep: black ? 0.2 : 0.12 + middle * 0.08, chip: black && part === 1, rough: 0.04 + rnd() * 0.22,
        move(x) { const s = x < 0 ? -1 : 1; return { go: [s * (w + 0.14 + middle * 0.8) - x, (rnd() - 0.5) * 0.3 + 0.12, 0.15 + middle * 1.1], spin: [0, s * (0.5 + rnd() * 0.5), 0] } }
      }));
    }
    return list;
  }
};
