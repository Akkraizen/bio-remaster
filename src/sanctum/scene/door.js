import * as THREE from "three/webgpu";
import { Fn, abs, attribute, bumpMap, cameraPosition, color, float, fract, mix, normalGeometry, normalLocal, normalView, positionGeometry, positionLocal, positionViewDirection, positionWorld, pow, rotate, sin, smoothstep, sqrt, step, uniform, uv, vec2, vec3, vec4 } from "three/tsl";
import { stoneMaterial } from "./stone.js";
import { flat, solid } from "./noise.js";
import { time } from "./theme.js";
import { outline } from "../halls.js";
import { buildShards } from "./shards.js";

const LONG = 3.6;
const ring = (hall, a, b) => {
  const shape = new THREE.Shape(outline(hall, ...a).map((p) => new THREE.Vector2(...p)));
  shape.holes.push(new THREE.Path(outline(hall, ...b).map((p) => new THREE.Vector2(...p))));
  return shape;
};

const metal = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, color: 0x4b4f55, clearcoat: 0.3, clearcoatRoughness: 0.3 });
const brush = flat(vec2(positionLocal.x.mul(0.05).add(positionLocal.z), positionLocal.y.mul(3))).x.mul(0.5).add(solid(positionLocal, 0.6).x.mul(0.5));
metal.roughnessNode = float(0.33).add(brush.mul(0.14));
metal.normalNode = bumpMap(brush.mul(0.0035));
const BACK = -0.1;
const roof = {
  gym: (x, hall) => float(hall.tall),
  chess: (x) => pow(abs(x).oneMinus().max(0), 0.62).mul(1.85).add(2.25),
  core: (x, hall) => float(hall.tall).sub(abs(x).mul(hall.half).sub(hall.half - hall.cut).max(0)),
  artists: (x) => sqrt(x.mul(x).oneMinus().max(0)).mul(0.85).add(2.95),
  music: (x) => float(4).sub(smoothstep(-0.62, 0.68, x).mul(1.45))
};
const stone = stoneMaterial({ tone: 0x15171a, rough: 0.5, scale: 1.6 });

export function buildDoor(hall, index, lite, calm) {
  const door = new THREE.Group(), power = uniform(0.35), open = uniform(0), hue = color(hall.glow), inverse = uniform(new THREE.Matrix4()), through = uniform(0);
  const seen = Fn(() => {
    const eye = inverse.mul(vec4(cameraPosition, 1)).xyz.toVar(), here = inverse.mul(vec4(positionWorld, 1)).xyz.toVar();
    const cross = mix(eye, here, eye.z.sub(BACK).div(eye.z.sub(here.z).max(0.0001))).toVar(), slack = 0.02;
    const inside = eye.z.greaterThan(BACK).and(abs(cross.x).lessThan(hall.half + slack)).and(cross.y.greaterThan(0.06 - slack)).and(cross.y.lessThan(roof[hall.id](cross.x.div(hall.half), hall).add(slack)));
    return through.greaterThan(0.5).or(inside);
  })();
  const wall = stone.clone(), rib = metal.clone();
  wall.maskNode = rib.maskNode = seen;
  const add = (geometry, material, z = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.z = z; door.add(mesh); return mesh };

  const frame = add(new THREE.ExtrudeGeometry(ring(hall, [0.31, 0.36], [0, 0, 0.06]), { depth: 0.36, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4 }), metal, -0.1);
  frame.castShadow = frame.receiveShadow = true;

  const led = new THREE.MeshBasicNodeMaterial();
  led.colorNode = hue.mul(power.mul(2.2));
  add(new THREE.ExtrudeGeometry(ring(hall, [0.15, 0.2], [0.1275, 0.178, 0.02]), { depth: 0.02, bevelEnabled: false }), led, 0.3);

  add(new THREE.ExtrudeGeometry(ring(hall, [0.25, 0.28], [0.01, 0, 0.05]), { depth: LONG, bevelEnabled: false }), wall, -LONG - 0.1);

  const ribGeometry = new THREE.ExtrudeGeometry(ring(hall, [0.02, 0.01, 0.04], [-0.1, -0.11, 0.15]), { depth: 0.16, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  const lampGeometry = new THREE.ShapeGeometry(ring(hall, [-0.085, -0.095, 0.135], [-0.105, -0.115, 0.155]));
  const lamp = new THREE.MeshBasicNodeMaterial();
  lamp.maskNode = seen;
  lamp.colorNode = mix(hue, vec3(1), 0.22).mul(power.mul(3));
  for (let i = 0; i < 5; i++) { add(ribGeometry, rib, -0.6 - i * 0.62); add(lampGeometry, lamp, -0.41 - i * 0.62) }

  const far = new THREE.MeshBasicNodeMaterial(), centre = positionGeometry.xy.div(vec2(hall.half * 2, hall.tall)).sub(vec2(0, 0.42)).mul(vec2(1, 1.5)).length();
  far.maskNode = seen;
  far.colorNode = mix(mix(hue, vec3(1), 0.7).mul(2.6), hue.mul(0.36), smoothstep(0, 0.62, centre)).mul(power);
  add(new THREE.ShapeGeometry(new THREE.Shape(outline(hall, 0.02).map((p) => new THREE.Vector2(...p)))), far, -LONG);

  const home = attribute("home", "vec4"), go = attribute("go", "vec4"), spin = attribute("spin", "vec4"), phase = attribute("phase", "vec2"), tone = attribute("tone", "vec4");
  const float2 = calm ? float(0) : float(hall.id === "music" ? 0.11 : 0.035);
  const place = Fn(() => {
    const local = open.mul(1.35).sub(go.w.mul(0.35)).clamp(0, 1).toVar();
    const a = local.mul(local).mul(local.mul(-2).add(3)).toVar();
    const px = smoothstep(0, 1, local.sub(phase.x).div(spin.w)), py = smoothstep(0, 1, local.sub(phase.y).div(spin.w));
    const bob = sin(time.mul(hall.id === "music" ? 2.1 : 0.7).add(hall.id === "music" ? home.x.mul(6) : home.w.mul(6.28))).mul(float2).mul(a);
    const turn = spin.xyz.mul(a);
    normalLocal.assign(rotate(normalGeometry, turn));
    return rotate(positionGeometry, turn).add(vec3(home.x.add(go.x.mul(px)), home.y.add(go.y.mul(py)).add(bob), home.z.add(go.z.mul(a))));
  })();

  const spotAt = vec3(positionGeometry.xy.add(home.xy.mul(3)), home.w.mul(9)), facet = normalGeometry.z;
  const rime = smoothstep(0.15, 0.3, facet).mul(smoothstep(0.985, 0.95, facet)), front = step(0.97, facet);
  const vein = smoothstep(0.035, 0, abs(solid(spotAt, 0.16).x)).mul(smoothstep(-0.1, 0.35, solid(spotAt, 0.09).w)).mul(front);
  const cloud = smoothstep(-0.15, 0.5, solid(spotAt, 0.12).x);
  const ice = vec3(0.3, 0.62, 1).mul(rime.mul(cloud.mul(1.1).add(0.08)).add(vein.mul(0.4))).mul(power.mul(0.9).add(0.25));

  const { glass, chip } = buildShards(hall, index + 1), shards = [];
  if (glass) {
    const material = new THREE.MeshPhysicalNodeMaterial({
      color: 0xffffff, metalness: 0, transmission: 1, ior: 1.52, thickness: 0.28, attenuationDistance: 0.6, specularIntensity: 1, envMapIntensity: 1.5,
      iridescence: 0.55, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, dispersion: lite ? 0 : 5
    });
    material.positionNode = place;
    material.roughnessNode = tone.w;
    material.attenuationColorNode = tone.xyz;
    const lit = solid(vec3(home.xy.mul(0.9), home.w), 0.4).w.mul(0.5).add(0.55), sheen = smoothstep(0, 1, positionGeometry.y.mul(1.4).add(0.5));
    material.emissiveNode = tone.xyz.mul(lit).mul(sheen.mul(0.7).add(0.3)).mul(power).mul(hall.id === "core" ? 0.12 : 0.34);
    if (hall.id === "artists") { material.iridescence = 0; material.envMapIntensity = 0.7; material.attenuationDistance = 0.22 }
    if (hall.id === "artists") material.emissiveNode = tone.xyz.mul(cloud.mul(0.95).add(0.05)).mul(power).mul(0.6).add(ice);
    material.normalNode = bumpMap(solid(positionWorld, 0.5).w.mul(0.014));
    shards.push(add(glass, material));
  }
  if (chip) {
    const material = new THREE.MeshPhysicalNodeMaterial(hall.id === "gym"
      ? { color: 0x3a3634, metalness: 1, roughness: 0.38 }
      : { color: 0x0b0d0e, metalness: 0.2, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 });
    material.positionNode = place;
    if (hall.id === "core") {
      const cell = positionGeometry.xy.mul(11), lane = abs(fract(cell).sub(0.5)), gate = step(0.15, flat(cell.floor().mul(0.0713)).x);
      const trace = smoothstep(0.07, 0.03, mix(lane.x, lane.y, step(0, flat(cell.floor().mul(0.0371)).x))).mul(gate).mul(step(0.9, normalGeometry.z));
      material.emissiveNode = hue.mul(trace).mul(sin(time.mul(1.6).add(positionWorld.y.mul(4)).add(positionWorld.x.mul(3))).mul(0.35).add(0.65)).mul(power).mul(1.6);
    }
    if (hall.id === "artists") material.emissiveNode = ice;
    shards.push(add(chip, material));
  }
  shards.forEach((mesh) => { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false });

  const beam = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const along = uv().y, drift = solid(positionWorld.add(vec3(0, time.mul(-0.1), time.mul(0.15))), 0.12).x.mul(0.5).add(0.6);
  beam.colorNode = hue.mul(along.mul(along)).mul(drift).mul(smoothstep(0, 0.7, abs(normalView.dot(positionViewDirection)))).mul(power.sub(0.3).max(0)).mul(lite ? 0.012 : 0.05);
  const cones = Array.from({ length: lite ? 2 : 4 }, (_, i) => {
    const geometry = new THREE.CylinderGeometry(0.72, 1.5 * (1 + i * 0.22), 5.5, 4, 1, true).rotateY(Math.PI / 4).rotateX(-Math.PI / 2), cone = add(geometry, beam);
    cone.scale.set(0.95 * hall.half, 0.4 * hall.tall, 1);
    cone.position.set(0, hall.tall * 0.47, 2.8);
    cone.renderOrder = 5;
    return cone;
  });

  const hit = add(new THREE.BoxGeometry(hall.half * 2 + 0.6, hall.tall + 0.4, 0.5), new THREE.MeshBasicMaterial(), 0.1);
  hit.position.y = hall.tall / 2;
  hit.visible = false;
  hit.userData.index = index;
  return { hall, door, power, open, cones, hit, inverse, through, long: LONG };
}
