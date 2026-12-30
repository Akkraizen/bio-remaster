import * as THREE from "three/webgpu";
import { exp2, float, mat3, pow, sRGBTransferEOTF, texture, vec2, vec3 } from "three/tsl";

const node = (m) => { const e = m.elements; return mat3(vec3(e[0], e[1], e[2]), vec3(e[3], e[4], e[5]), vec3(e[6], e[7], e[8])) };
const columns = (...e) => { const m = new THREE.Matrix3(); m.elements = e; return m };
const inverse = (...e) => node(columns(...e).invert());

const toWide = node(columns(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.088, 0.0433, 0.0113, 0.8956));
const toNarrow = node(columns(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187));
const outset = inverse(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
const inset = inverse(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859);

const curve = (x) => 15.5 * x ** 6 - 40.14 * x ** 5 + 31.96 * x ** 4 - 6.868 * x ** 3 + 0.4298 * x ** 2 + 0.1191 * x - 0.00232;
const SIZE = 1024, table = new Uint16Array(SIZE * 4);
for (let i = 0; i < SIZE; i++) {
  let low = 0, high = 1;
  for (let k = 0; k < 24; k++) { const mid = (low + high) / 2; if (curve(mid) < i / (SIZE - 1)) low = mid; else high = mid }
  table.fill(THREE.DataUtils.toHalfFloat((low + high) / 2), i * 4, i * 4 + 4);
}
const map = new THREE.DataTexture(table, SIZE, 1, THREE.RGBAFormat, THREE.HalfFloatType);
map.minFilter = map.magFilter = THREE.LinearFilter;
map.needsUpdate = true;
const uncurve = (x) => texture(map, vec2(x.clamp(0, 1).mul((SIZE - 1) / SIZE).add(0.5 / SIZE), 0.5)).r;

export function untone(shown, exposure) {
  const wide = pow(toWide.mul(sRGBTransferEOTF(shown.clamp(0, 1))).max(0), vec3(1 / 2.2));
  const bent = outset.mul(wide).toVar();
  const flat = vec3(uncurve(bent.x), uncurve(bent.y), uncurve(bent.z));
  return toNarrow.mul(inset.mul(exp2(flat.mul(16.499999).sub(12.47393)))).max(0).div(float(exposure));
}
