import * as THREE from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { outline } from "../halls.js";
import { PATTERN, area, random, within } from "../cracks.js";

function solidOf(item) {
  if (item.box) {
    const [w, h, x, y] = item.box;
    const geometry = new RoundedBoxGeometry(w - 0.014, h - 0.014, item.deep, 4, 0.022);
    return { geometry: geometry.index ? geometry.toNonIndexed() : geometry, x, y };
  }
  const poly = item.poly.filter((p, i, all) => { const q = all[(i + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.004 });
  if (poly.length < 3 || Math.abs(area(poly)) < 0.004) return null;
  const small = within(poly, poly, 0.024).filter((p, i, all) => { const q = all[(i + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.004 });
  if (small.length < 3 || Math.abs(area(small)) < 0.0015) return null;
  const x = small.reduce((s, p) => s + p[0], 0) / small.length, y = small.reduce((s, p) => s + p[1], 0) / small.length;
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(small.map((p) => new THREE.Vector2(p[0] - x, p[1] - y))), { depth: item.deep - 0.036, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 });
  geometry.translate(0, 0, -(item.deep - 0.036) / 2);
  return { geometry, x, y };
}

export function buildShards(hall, seed) {
  const rnd = random(hall.id === "core" ? 77 : seed * 991 + 77), groups = { glass: [], chip: [] }, tone = new THREE.Color();
  PATTERN[hall.id](hall, outline(hall, 0, 0, 0.06), rnd).forEach((item) => {
    const made = solidOf(item);
    if (!made) return;
    const { geometry, x, y } = made, { go, spin, phase = [0, 0, 1] } = item.move(x, y), count = geometry.attributes.position.count, z = 0.08;
    tone.set(item.tint ?? (item.dense ? hall.deep : hall.pale));
    if (!item.tint && !item.dense && hall.id !== "core") tone.lerp(new THREE.Color(hall.deep), rnd() * 0.85);
    geometry.deleteAttribute("uv");
    const fill = (name, values) => { const data = new Float32Array(count * values.length); for (let i = 0; i < count; i++) data.set(values, i * values.length); geometry.setAttribute(name, new THREE.BufferAttribute(data, values.length)) };
    fill("home", [x, y, z, rnd()]);
    fill("go", [...go, item.late]);
    fill("spin", [...spin, phase[2]]);
    fill("phase", [phase[0], phase[1]]);
    fill("tone", [tone.r, tone.g, tone.b, item.rough]);
    groups[item.chip ? "chip" : "glass"].push(geometry);
  });
  return Object.fromEntries(Object.entries(groups).map(([name, list]) => [name, list.length ? mergeGeometries(list) : null]));
}
