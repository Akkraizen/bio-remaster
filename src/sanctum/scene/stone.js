import * as THREE from "three/webgpu";
import { bumpMap, clamp, color, float, positionLocal, smoothstep } from "three/tsl";
import { solid } from "./noise.js";

export function stoneMaterial({ tone = 0x24262a, rough = 0.55, scale = 1.4, veined = 1 } = {}) {
  const material = new THREE.MeshPhysicalNodeMaterial({ metalness: 0.0, side: THREE.DoubleSide });
  const noise = solid(positionLocal, scale * 0.17), broad = noise.x;
  const fine = solid(positionLocal, scale * 0.6).y;
  const vein = smoothstep(0.35, 1, solid(positionLocal, scale * 0.11).z).mul(veined);
  material.colorNode = color(tone).mul(broad.mul(0.55).add(0.95)).add(vein.mul(0.07));
  material.roughnessNode = clamp(float(rough).add(broad.mul(0.22)).add(fine.mul(0.12)).sub(vein.mul(0.2)), 0.12, 1);
  material.normalNode = bumpMap(broad.mul(0.05).add(fine.mul(0.012)));
  return material;
}
