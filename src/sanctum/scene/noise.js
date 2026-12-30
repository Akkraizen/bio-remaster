import * as THREE from "three/webgpu";
import { texture, vec2 } from "three/tsl";

const SIZE = 512;

function lattice(seed) {
  let s = seed;
  const table = new Float32Array(65536);
  for (let i = 0; i < table.length; i++) table[i] = (s = (s * 48271) % 2147483647) / 1073741823.5 - 1;
  return (x, y, period) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (a, b) => table[((((a % period) + period) % period) * 251 + (((b % period) + period) % period) * 7919 + period * 13) & 65535];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fractal(noise, x, y, from, octaves) {
  let sum = 0, gain = 0.5, total = 0;
  for (let o = 0, f = from; o < octaves; o++, f *= 2, gain *= 0.5) { sum += noise(x * f, y * f, f) * gain; total += gain }
  return sum / total;
}

const data = new Uint8Array(SIZE * SIZE * 4), one = lattice(11), two = lattice(907), three = lattice(5003);
const byte = (v) => Math.max(0, Math.min(255, Math.round((v * 0.5 + 0.5) * 255)));
for (let j = 0; j < SIZE; j++)
  for (let i = 0; i < SIZE; i++) {
    const x = i / SIZE, y = j / SIZE, k = (j * SIZE + i) * 4;
    data[k] = byte(fractal(one, x, y, 4, 6) * 1.7);
    data[k + 1] = byte(fractal(two, x, y, 32, 3) * 1.4);
    data[k + 2] = byte(1 - Math.min(1, Math.abs(fractal(three, x, y, 4, 5)) * 9) * 2);
    data[k + 3] = byte(fractal(two, x, y, 4, 2) * 1.5);
  }

const map = new THREE.DataTexture(data, SIZE, SIZE);
map.wrapS = map.wrapT = THREE.RepeatWrapping;
map.magFilter = THREE.LinearFilter;
map.minFilter = THREE.LinearMipmapLinearFilter;
map.generateMipmaps = true;
map.anisotropy = 4;
map.needsUpdate = true;

export const flat = (at) => texture(map, at).mul(2).sub(1);
export const solid = (p, scale = 1) => flat(p.xy.add(vec2(p.z.mul(0.71), p.z.mul(0.43))).mul(scale));
