import * as THREE from "three/webgpu";
import { color, mix, screenUV, smoothstep, uniform, vec2, vec3 } from "three/tsl";
import { flat } from "./noise.js";
import { night, time } from "./theme.js";

export const halo = uniform(new THREE.Vector2(0.38, 0.36));
const smoke = flat(screenUV.mul(vec2(0.42, 0.26)).add(vec2(time.mul(0.004), time.mul(-0.002)))).x
  .add(flat(screenUV.mul(vec2(0.3, 0.2)).sub(time.mul(0.003))).x).mul(0.6);
const behind = smoothstep(0.72, 0, screenUV.sub(halo).mul(vec2(1, 0.8)).length());
const dusk = mix(color(0x030405), color(0x3f484f), behind.mul(behind).mul(smoke.mul(0.8).add(0.62)).clamp(0, 1));
const dawn = mix(vec3(0.4, 0.385, 0.365), vec3(0.98, 0.95, 0.91), behind.mul(smoke.mul(0.4).add(0.85)).clamp(0, 1));
export const sky = mix(dawn, dusk, night);
