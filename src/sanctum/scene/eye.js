import * as THREE from "three/webgpu";
import { Fn, abs, atan, clamp, dot, exp, float, floor, fract, fwidth, length, max, min, mix, normalize, pow, smoothstep, step, sin, texture, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import { sky } from "./sky.js";
import { untone } from "./untone.js";
import { night, time } from "./theme.js";

export const REACH = 1.32;

const grit = new THREE.DataTexture(Uint8Array.from({ length: 65536 }, () => Math.random() * 256), 256, 256, THREE.RedFormat);
grit.wrapS = grit.wrapT = THREE.RepeatWrapping;
grit.minFilter = grit.magFilter = THREE.LinearFilter;
grit.needsUpdate = true;

const noise = (q) => {
  const i = floor(q), f = fract(q);
  return texture(grit, i.add(f.mul(f).mul(f.mul(-2).add(3))).add(0.5).div(256)).r;
};
const spectrum = (t) => vec3(
  exp(pow(abs(t.sub(0.14).mul(4.6)), 2).negate()).add(exp(pow(abs(t.sub(0.97).mul(9)), 2).negate()).mul(0.28)),
  exp(pow(abs(t.sub(0.42).mul(4.8)), 2).negate()),
  exp(pow(abs(t.sub(0.76).mul(4.4)), 2).negate())
).clamp(0, 1);
const RAY = [[0, 0, 1, 0.233], [0.202, 0.202, 0.979, 0.423], [0.392, 0.369, 0.93, 0.221], [0.571, 0.482, 0.876, 0.373], [0.735, 0.582, 0.813, 0.183], [0.886, 0.651, 0.759, 0.256]];
const TINTS = ["#ff2408", "#ffb400", "#3cff1e", "#1838ff", "#a81cff"].map((hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] });

const lower = (x) => pow(max(0, x.mul(x).oneMinus()), 0.85).mul(-0.31).mul(x.mul(-0.14).add(1));
const arch = (x) => pow(max(0, pow(abs(x), 2.3).oneMinus()), 0.74).mul(0.31).mul(x.mul(-0.1).add(1));

export function buildEye(exposure) {
  const gaze = uniform(new THREE.Vector2()), lid = uniform(1), pupil = uniform(0.36), glow = uniform(new THREE.Vector3()), lit = TINTS.map(() => uniform(0.25));
  const upper = (x) => mix(lower(x).mul(0.82), arch(x), lid);

  const paint = Fn(() => {
    const e = uv().sub(0.5).mul(2 * REACH).toVar();
    const px = fwidth(e.y).max(0.0005), soft = px.mul(1.6).add(0.004).toVar();
    const x = clamp(e.x, -1, 1).toVar(), U = upper(x).toVar(), L = lower(x).toVar(), body = x.mul(x).oneMinus().toVar();
    const near = step(abs(e.x), 1).toVar();
    const grain = noise(e.mul(vec2(70, 9))).mul(0.6).add(noise(e.mul(vec2(23, 40))).mul(0.4)).toVar();
    const edge = (v) => smoothstep(soft.negate(), soft, v);
    const inside = edge(U.sub(e.y)).mul(edge(e.y.sub(L))).mul(near).toVar();
    const g = e.sub(gaze).sub(vec2(0, -0.05)).toVar(), R = 0.335, rr = length(g).div(R).toVar(), w = soft.div(R), dir = g.div(max(length(g), 1e-4)).toVar();
    const iris = smoothstep(w.mul(2).add(1), w.mul(-2).add(1), rr).toVar();
    const hole = smoothstep(pupil.add(w.mul(2.5)), pupil.sub(w.mul(2.5)), rr.add(noise(dir.mul(7).add(3)).sub(0.5).mul(0.018))).toVar();
    const fib = noise(dir.mul(rr.mul(1.6).add(26)).add(40)).mul(0.5).add(noise(dir.mul(rr.mul(3).add(58)).add(90)).mul(0.32)).add(noise(dir.mul(rr.mul(-1.4).add(13)).add(20)).mul(0.34)).toVar();
    const depth = rr.sub(pupil).div(pupil.oneMinus()).clamp(0, 0.999).toVar();
    const around = atan(dir.y, dir.x).div(Math.PI * 2).add(0.5).toVar();
    const warped = around.add(sin(around.mul(Math.PI * 10)).mul(0.011)).add(sin(around.mul(Math.PI * 26).add(1.7)).mul(0.0052)).add(depth.mul(0.012));
    const turn = fract(warped).mul(46).toVar(), slot = floor(turn).toVar();
    const chance = (k) => fract(sin(slot.mul(12.9898).add(k)).mul(43758.5453));
    const cut = chance(4.1).mul(0.62).add(0.2).add(fract(turn).sub(0.5).mul(chance(9.7).sub(0.5)).mul(0.22)).toVar(), row = step(cut, depth).toVar();
    const across = min(fract(turn), fract(turn).oneMinus()).div(46).mul(Math.PI * 2).mul(rr), along = min(abs(depth.sub(cut)), depth.add(0.03)).mul(pupil.oneMinus());
    const rim0 = min(across, along).toVar(), seam = smoothstep(0.002, w.add(0.008), rim0).toVar();
    const pick = fract(sin(slot.mul(12.9898).add(row.mul(78.233))).mul(43758.5453)).toVar();
    const pane = smoothstep(0.12, 0.95, pick).mul(0.75).add(0.16).mul(smoothstep(0.34, 0.78, fib).mul(0.95).add(0.4)).toVar();
    const bevel = smoothstep(w.add(0.022), 0.008, rim0).mul(pick.mul(0.5).add(0.3));
    const tile = pane.add(bevel).mul(seam).mul(smoothstep(0.93, 1, rr).oneMinus()).mul(depth.mul(-0.3).add(1.05)).toVar();
    const shade = smoothstep(0.3, 0, U.sub(e.y)).mul(0.55).add(smoothstep(0.72, 1, abs(e.x.sub(gaze.x.mul(0.4)))).mul(0.35)).add(smoothstep(1.35, 1, rr).mul(0.16));
    const vein = smoothstep(0.6, 0.72, noise(vec2(e.x.mul(5).add(3), e.y.mul(26).add(noise(e.mul(9)).mul(4))))).mul(smoothstep(0.45, 0.95, abs(e.x))).mul(0.22);
    const ink = inside.mul(mix(shade.oneMinus().mul(0.2).sub(vein.mul(0.35)).add(0.015), tile.mul(0.12).add(0.01), iris)).toVar();
    ink.assign(mix(ink, 0, hole.mul(inside)));
    const print = inside.mul(mix(shade.mul(0.55).add(vein), tile.mul(-0.16).add(0.985), iris)).toVar();
    print.assign(mix(print, 1, hole.mul(inside)));
    const lamp = min(1, dot(glow, vec3(1))).toVar();
    const ring = spectrum(fract(dir.x.mul(0.46).add(0.5)).mul(0.86).add(0.07).add(fib.sub(0.5).mul(0.2)));
    const hue = mix(ring, glow, lamp).mul(tile).mul(iris).mul(hole.oneMinus()).mul(inside).mul(1.4).toVar();
    const halo = mix(ring, glow, lamp), away = rr.sub(1).max(0);
    hue.addAssign(halo.mul(exp(away.mul(-2.6))).mul(iris.oneMinus()).mul(inside).mul(0.2));
    const strip = abs(U.sub(e.y).sub(0.022)).toVar();
    const led = mix(spectrum(x.mul(0.43).add(0.5)), glow, lamp);
    hue.addAssign(led.mul(smoothstep(soft.add(0.003), 0, strip).mul(0.85).add(exp(strip.mul(-26)).mul(0.16))).mul(inside).mul(smoothstep(1, 0.8, abs(x))));
    TINTS.forEach((tint, i) => {
      const k = i - 2, c = g.div(R).sub(vec2(gaze.x.mul(0.25).add(k * 0.125), 0.2 - k * k * 0.012));
      const slit = smoothstep(0.036, 0.026, abs(c.x.div(1 - Math.abs(k) * 0.08))).mul(smoothstep(0.105, 0.09, abs(c.y)));
      const shine = lit[i];
      hue.addAssign(slit.mul(inside).mul(iris).mul(mix(vec3(1), vec3(...tint), 0.55)).mul(shine).mul(smoothstep(-0.1, 0.1, c.y).mul(-0.5).add(1.1)));
    });
    const thick = pow(max(body, 0), 0.6).mul(0.052).mul(x.mul(0.35).add(1)).add(0.012).mul(grain.mul(0.08).add(0.96)), up = e.y.sub(U);
    const line = edge(up.add(0.004)).mul(edge(thick.sub(up))).mul(near);
    const dn = L.sub(e.y), rim = edge(dn.add(0.003)).mul(edge(body.mul(0.016).add(0.006).mul(grain.mul(0.5).add(0.7)).sub(dn))).mul(near);
    const fold = e.y.sub(U.mul(0.94).add(lid.oneMinus().mul(-0.55).add(1).mul(0.085)).add(x.mul(0.03)));
    const crease = smoothstep(0.012, 0.002, abs(fold).sub(body.mul(0.004))).mul(smoothstep(1, 0.55, abs(e.x))).mul(grain.mul(0.5).add(0.45));
    const drawn = max(line, rim).toVar();
    ink.assign(mix(ink, 1, max(drawn, crease)));
    print.assign(mix(print, 1, max(drawn, crease)));
    hue.mulAssign(drawn.oneMinus());
    const side = step(0, e.x).mul(2).sub(1).toVar(), rays = vec2(0).toVar();
    RAY.forEach((y, i) => {
      const beat = sin(time.mul(0.9).add(i * 2.1).add(side)).mul(0.07).add(1).add(i % 2 ? 0 : lamp.mul(0.12));
      for (const top of [1, -1]) {
        const at = side.mul(y[0]);
        const start = top > 0 ? mix(upper(at), arch(at), 0.55).add(0.055 + 0.05 * (1 - y[0] * y[0])) : lower(at).negate().add(0.06);
        const len = beat.mul(top > 0 ? lid.mul(0.45).add(0.55).mul(0.62) : float(0.4)).mul(y[3] * 1.6), wide = (top > 0 ? 0.084 : 0.068) * (1 - 0.22 * y[0]);
        const size = Math.hypot(y[1], y[2]), way = [y[1] / size, y[2] / size];
        const ox = (i === 0 ? e.x : abs(e.x)).sub(y[0]), oy = e.y.mul(top).sub(start);
        const al = ox.mul(way[0]).add(oy.mul(way[1])), cross = ox.mul(way[1]).sub(oy.mul(way[0]));
        const q = clamp(al.div(len), 0, 1), blur = soft.add(0.011).add(q.mul(0.02));
        const ray = smoothstep(blur, blur.negate(), abs(cross).sub(q.oneMinus().mul(wide))).mul(smoothstep(-0.012, 0.03, al)).mul(step(al, len)).mul(smoothstep(0.1, 1, q).oneMinus());
        const thread = noise(vec2(cross.div(q.negate().add(1.08)).mul(130).add(i * 9), al.mul(6).add(i)));
        const value = ray.mul(thread.mul(0.3).add(0.74)).toVar();
        rays.assign(mix(rays, vec2(value, ray), step(rays.y, ray)));
      }
    });
    ink.assign(mix(ink, 1, min(1, rays.x.mul(0.9))));
    print.assign(mix(print, 1, min(1, rays.x.mul(0.9))));

    const dark = mix(vec3(0.045, 0.045, 0.051), vec3(0.774, 0.757, 0.736), ink), pale = mix(vec3(0.8, 0.782, 0.76), vec3(0.022, 0.022, 0.026), mix(1, print, inside));
    const shown = mix(pale, dark, night).add(hue);
    const cover = max(max(inside, mix(print, ink, night)), drawn).clamp(0, 1);
    return vec4(mix(sky, untone(shown, exposure), cover), cover);
  })().toVar();

  const material = new THREE.MeshBasicNodeMaterial({ fog: false });
  material.colorNode = paint.rgb;
  material.maskNode = paint.a.greaterThan(0.05);
  const eye = new THREE.Mesh(new THREE.PlaneGeometry(2 * REACH, 2 * REACH), material);
  return { eye, gaze, lid, pupil, glow, lit };
}

export function createGaze({ gaze, lid, pupil, glow, lit }, calm) {
  const watch = { x: 0, y: 0, tx: 0, ty: 0.3, next: 0, moved: -9, vx: 0, vy: 0, trail: [] }, tints = TINTS.map((t) => new THREE.Vector3(...t)), none = new THREE.Vector3();
  let clock = 0;
  return {
    point(x, y) { watch.px = x; watch.py = y; watch.moved = clock },
    step(dt, seat, focus, state, active) {
      clock += dt;
      const on = state !== "rest";
      glow.value.lerp(on ? tints[active] : none, 1 - Math.exp(-dt * 5));
      lit.forEach((one, i) => { one.value += ((on ? (i === active ? 1.1 : 0.3) : 0.42) - one.value) * (1 - Math.exp(-dt * 3.4)) });
      if (calm.matches) return gaze.value.set(0, 0.03);
      if (on) { watch.tx = focus.x; watch.ty = focus.y; watch.next = clock + 1.2 }
      else if (clock - watch.moved < 3) { watch.tx = watch.px; watch.ty = watch.py; watch.next = clock + 1 }
      else if (clock > watch.next) { watch.tx = (Math.random() - 0.5) * 1.7; watch.ty = Math.random() * 1.3 - 0.5; watch.next = clock + 1.1 + Math.random() * 2.6 }
      watch.trail.push([clock, Math.max(-0.32, Math.min(0.32, (watch.tx - seat.x) * 0.3)), Math.max(-0.07, Math.min(0.12, (watch.ty - seat.y) * 0.09))]);
      while (watch.trail.length > 1 && watch.trail[1][0] <= clock - 0.11) watch.trail.shift();
      const [, ax, ay] = watch.trail[0];
      for (let n = 0; n < 4; n++) {
        const h = dt / 4, dx = ax - watch.x, dy = ay - watch.y, w = 6.5 + 11 * Math.min(1, Math.hypot(dx, dy * 2) / 0.3);
        watch.vx += (dx * w * w - watch.vx * 1.75 * w) * h; watch.vy += (dy * w * w - watch.vy * 1.75 * w) * h;
        watch.x += watch.vx * h; watch.y += watch.vy * h;
      }
      gaze.value.set(watch.x, watch.y);
      lid.value += ((on ? 1.06 : 1) - lid.value) * (1 - Math.exp(-dt * 5));
      const size = state === "enter" ? 0.74 : on ? 0.47 : 0.36 + 0.02 * Math.sin(clock * 0.9) + 0.012 * Math.sin(clock * 2.3);
      pupil.value += (size - pupil.value) * (1 - Math.exp(-dt * 4));
    }
  };
}
