import * as THREE from "three/webgpu";
import { bumpMap, clamp, color, exp, float, fog, fract, mix, pass, positionView, positionWorld, rand, reflector, renderOutput, screenUV, smoothstep, uniform, uniformArray, vec2, vec3, vec4 } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { createAnimatable, createTimeline, stagger } from "animejs";
import "animejs/adapters/three";
import { $, calm, isDark, labels, state, store, temple, veil, view as canvas } from "../dom.js";
import { HALLS } from "../halls.js";
import { shatter } from "../shatter.js";
import { play } from "../sound.js";
import { flat, solid } from "./noise.js";
import { halo, sky } from "./sky.js";
import { buildEye, createGaze } from "./eye.js";
import { buildDoor } from "./door.js";
import { day, night, time } from "./theme.js";

const END = 9, SIDE = (i) => (i % 2 ? 1 : -1), DEEP = [0, -2.4, -5.4, -8, -11], WALL = [4.3, 4.2, 4.1, 3.9, 3.5], TURN = [0.95, 0.85, 0.78, 0.66, 0.6], GROW = [1, 0.95, 1, 1.04, 1.08], STEP = 5.6;

function studio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x020303);
  const panel = (w, h, x, y, z, tone, power) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tone).multiplyScalar(power), side: THREE.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(5, 1.6, -5, 7, 5, 0xfff1e0, 9);
  panel(0.5, 9, 8, 2, 4, 0xcfe4ff, 7);
  panel(0.35, 8, -9, 1, 1, 0xffffff, 6);
  panel(9, 0.4, 2, 5, -8, 0xbcd2ff, 5);
  panel(14, 5, 0, -8, 0, 0x20242a, 0.5);
  return new THREE.PMREMGenerator(renderer).fromScene(room, 0.015).texture;
}

export async function buildStage(show, open) {
  const query = new URLSearchParams(location.search), lite = query.has("lite") || matchMedia("(pointer: coarse)").matches;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: query.has("webgl"), powerPreference: "high-performance" });
  const ratios = lite ? [0.7, 1, 1.25] : [0.75, 1, 1.5];
  let quality = 2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.25;
  night.value = isDark() ? 1 : 0;

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 90);
  scene.background = new THREE.Color(0x050607);
  await renderer.init();
  scene.environment = studio(renderer);
  scene.environmentIntensity = 0.42;

  const drawing = buildEye(renderer.toneMappingExposure), { eye } = drawing, watcher = createGaze(drawing, calm);
  scene.add(eye);

  const doors = HALLS.map((hall, i) => buildDoor(hall, i, lite, calm.matches));
  doors.forEach(({ door }) => scene.add(door));
  const light = new THREE.SpotLight(0xffffff, 0, 16, 0.72, 0.55, 1.3);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  light.shadow.camera.near = 0.6;
  light.shadow.bias = -0.0006;
  light.shadow.radius = 4;
  scene.add(light, light.target);

  const key = new THREE.SpotLight(0xfff0de, 900, 60, 0.6, 0.9, 1.7);
  key.position.set(-5, 14, 10);
  key.target.position.set(0, 1.5, -6);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.03;
  const rim = new THREE.SpotLight(0x9dc0ff, 240, 50, 0.8, 1, 1.7);
  rim.position.set(6, 13, -24);
  rim.target = key.target;
  const side = new THREE.SpotLight(0xdfe9ff, 260, 40, 0.75, 1, 1.6);
  side.position.set(0, 5, 12);
  side.target.position.set(0, 1.6, -4);
  scene.add(key, key.target, rim, side, side.target);

  const mirror = reflector({ resolutionScale: lite ? 0.35 : 0.6, bounces: false, generateMipmaps: true });
  mirror.target.rotateX(-Math.PI / 2);
  scene.add(mirror.target);
  const ground = new THREE.MeshPhysicalNodeMaterial({ metalness: 0 });
  const wet = smoothstep(-0.25, 0.12, flat(positionWorld.xz.mul(0.043).add(vec2(0.13, 0.31))).x);
  const grit = flat(positionWorld.xz.mul(0.37)).x;
  const ripple = flat(positionWorld.xz.mul(0.4)).xw;
  ground.colorNode = mix(mix(color(0x0d0e10), color(0x040505), wet), mix(vec3(0.3, 0.29, 0.275), vec3(0.1, 0.097, 0.092), wet), day).mul(grit.mul(mix(0.5, 0.2, day)).add(1));
  ground.roughnessNode = mix(float(0.62).add(grit.mul(0.2)), 0.08, wet);
  ground.normalNode = bumpMap(grit.mul(0.02).mul(wet.oneMinus()));
  mirror.uvNode = mirror.uvNode.add(ripple.mul(mix(0.02, 0.008, wet)));
  ground.emissiveNode = mirror.level(mix(3.6, 0.7, wet)).rgb.mul(mix(0.14, 0.62, wet));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), ground);
  floor.receiveShadow = true;
  scene.add(floor);

  const mist = solid(positionWorld.add(vec3(time.mul(0.3), 0, time.mul(0.2))), 0.03).x.mul(0.6).add(0.8);
  const deep = positionView.z.negate();
  const haze = float(1).sub(exp(deep.sub(9).max(0).mul(-0.024).mul(mist))).add(smoothstep(3.2, 0, positionWorld.y).mul(smoothstep(10, 40, deep)).mul(mist).mul(0.75)).mul(day.mul(-0.5).add(1));
  scene.backgroundNode = sky;
  scene.fogNode = fog(sky, clamp(haze, 0, 1));

  const count = lite ? 60 : 150, dust = new THREE.InstancedMesh(new THREE.SphereGeometry(0.004, 5, 4), new THREE.MeshBasicMaterial({ color: 0x59625e }), count), place = new THREE.Matrix4();
  for (let i = 0; i < count; i++) dust.setMatrixAt(i, place.setPosition((Math.random() - 0.5) * 12, Math.random() * 7, 6 - Math.random() * 20));
  scene.add(dust);

  const look = new THREE.Vector3(), rig = { x: 0, y: 1.95, z: 11.4, lx: 0, ly: 2.35, lz: -2 }, lean = { x: 0, y: 0 };
  const smear = uniform(0), flash = uniform(0), dawn = uniform(1), wash = uniform(new THREE.Color(1, 1, 1)), horizon = uniform(30);

  const scenePass = pass(scene, camera, { samples: 4 });
  const picture = scenePass.getTextureNode("output"), viewZ = scenePass.getViewZNode();
  const sharp = picture;
  const split = screenUV.sub(0.5).mul(screenUV.sub(0.5).length()).mul(float(0.006).add(smear.mul(0.05)));
  const lens = lite ? vec4(sharp.rgb, 1) : vec4(sharp.sample(screenUV.add(split)).r, sharp.sample(screenUV).g, sharp.sample(screenUV.sub(split)).b, 1);
  const shine = bloom(picture.mul(smoothstep(horizon.negate(), horizon.negate().add(1), viewZ).mul(0.92).add(0.08)), 0.3, 0.6, 1);
  const vignette = mix(smoothstep(1.05, 0.28, screenUV.sub(0.5).length()).mul(0.75).add(0.25), 1, day.mul(0.72));
  const graded = renderOutput(vec4(lens.rgb.add(shine.rgb).mul(vignette), 1));
  const quiet = uniformArray(HALLS.map(() => new THREE.Vector2(9, 9))), aspect = uniform(1), drifting = uniform(Math.random() * 90), iris = uniform(new THREE.Vector3(0.5, 0.4, 0.2)), skyline = uniform(0.65);
  const at = vec2(screenUV.x.mul(aspect), screenUV.y), slow = time.add(drifting);
  const bend = vec2(flat(at.mul(0.21).add(slow.mul(0.0011))).x, flat(at.mul(0.19).add(vec2(0.4, slow.mul(-0.0009)))).x);
  const cloud = flat(at.mul(0.17).add(bend.mul(0.09)).add(vec2(slow.mul(0.0016), slow.mul(-0.0008))));
  const veins = flat(at.mul(vec2(0.1, 0.34)).add(bend.mul(0.05)).add(slow.mul(0.0012)));
  const patch = smoothstep(0.3, 0.42, cloud.x.add(cloud.w.mul(0.12))), thread = smoothstep(0.86, 0.97, veins.z).mul(smoothstep(0.05, 0.4, cloud.w)).mul(0.7);
  const calmed = HALLS.reduce((all, _, i) => all.mul(smoothstep(0.05, 0.2, screenUV.sub(quiet.element(i)).mul(vec2(aspect, 1)).length())), smoothstep(skyline, skyline.sub(0.16), screenUV.y).mul(smoothstep(iris.z.mul(1.05), iris.z.mul(1.7), screenUV.sub(iris.xy).mul(vec2(aspect, 1)).length())));
  const far = float(1).sub(smoothstep(horizon.negate(), horizon.negate().add(1), viewZ));
  const spill = patch.max(thread).mul(calmed).mul(far).mul(0.9);
  const lum = graded.rgb.dot(vec3(0.3, 0.6, 0.1)), turned = graded.rgb.add(mix(vec3(0.84, 0.83, 0.81), vec3(0.72, 0.71, 0.7), night).sub(lum.mul(1.85))).max(0);
  const developed = mix(graded.rgb, turned, spill).mul(dawn);
  const grain = rand(screenUV.add(fract(time))).sub(0.5).mul(0.045);
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;
  pipeline.outputNode = vec4(mix(developed, wash, flash).add(grain), 1);

  let tall = false, hover = -1, active = 0, away = state.current !== "sanctum", busy = false, returning = false, running = false, opening = null, stroll = 0, strollTo = 0, pan = 0, panTo = 0, lampOn = -1;

  const base = () => (tall ? { x: pan * STEP, y: 2.4, z: 13.2, lx: pan * STEP, ly: 3.5, lz: -2 } : { x: 0, y: 1.95, z: 11.4 - stroll, lx: 0, ly: 2.35, lz: -3 - stroll });
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, ratios[quality]));
    renderer.setSize(innerWidth, innerHeight, false);
    aspect.value = innerWidth / innerHeight;
    camera.aspect = innerWidth / innerHeight;
    tall = camera.aspect < 1;
    camera.fov = tall ? 46 : Math.min(58, Math.max(34, 34 * (1.78 / camera.aspect)));
    camera.updateProjectionMatrix();
    temple.classList.toggle("walk", tall);
    doors.forEach(({ door, inverse }, i) => {
      door.scale.setScalar(tall ? 0.86 : GROW[i]);
      door.position.set(tall ? i * STEP : SIDE(i) * WALL[i], 0, tall ? 0 : DEEP[i]);
      door.rotation.y = tall ? -0.22 : -SIDE(i) * TURN[i];
      door.updateMatrixWorld();
      inverse.value.copy(door.matrixWorld).invert();
    });
    eye.scale.setScalar(tall ? 5.4 : 11);
    halo.value.set(0.5, tall ? 0.3 : 0.4);
    if (tall) turnTo(active);
    else { hover = -1; speak(-1); temple.classList.remove("over"); gate(-1, 0) }
    if (!away && !busy) Object.assign(rig, base());
  }

  function gate(which, amount, duration = 1000) {
    opening?.pause();
    opening = createTimeline({ defaults: { duration: calm.matches ? 1 : duration, ease: amount > 0.5 ? "inOut(2)" : "out(3)" } });
    doors.forEach((one, i) => {
      const on = i === which;
      opening.add(one.open, { value: on ? amount : 0 }, 0);
      opening.add(one.power, { value: on ? 0.35 + amount * 0.95 : which < 0 ? 0.55 : 0.32 }, 0);
    });
    if (which !== lampOn && which >= 0) {
      const { door, hall } = doors[which];
      light.intensity = 0;
      light.color.set(hall.glow).lerp(new THREE.Color(1, 1, 1), 0.18);
      light.position.copy(door.localToWorld(new THREE.Vector3(0, hall.tall * 0.72, -2.4)));
      light.target.position.copy(door.localToWorld(new THREE.Vector3(0, 0.1, 3.4)));
      lampOn = which;
    }
    opening.add(light, { intensity: which < 0 ? 0 : amount * (tall ? 34 : 165) }, 0);
  }

  let spoken = -1;
  const turns = HALLS.map(() => Math.floor(Math.random() * 3));
  function speak(which) {
    if (which === spoken) return;
    spoken = which;
    [...$("phrase").children].forEach((old) => createTimeline({ onComplete: () => old.remove() }).add(old, { opacity: 0, duration: 180, ease: "linear" }));
    if (which < 0) return;
    const line = document.createElement("span"), list = HALLS[which].phrases, text = list[turns[which]++ % list.length].replace(/ – /g, "\u00a0– ");
    const words = text.split(" ").map((word) => { const node = document.createElement("span"); node.textContent = word; line.append(node, " "); return node });
    $("phrase").append(line);
    createTimeline().add(words, { opacity: [0, 1], y: calm.matches ? 0 : [16, 0], filter: calm.matches ? "none" : ["blur(9px)", "blur(0px)"], duration: calm.matches ? 1 : 620, delay: stagger(calm.matches ? 0 : 80), ease: "out(4)" });
  }

  function setHover(next) {
    if (next === hover || busy || away) return;
    hover = next;
    temple.classList.toggle("over", hover >= 0);
    labels.forEach((label, i) => label.classList.toggle("on", !tall && i === hover));
    if (hover >= 0) play(HALLS[hover].id, 0.4);
    gate(hover, 0.42, hover >= 0 ? 1100 : 900);
    speak(hover);
  }
  function turnTo(next) {
    active = Math.max(0, Math.min(doors.length - 1, next));
    panTo = active;
    $("prev").disabled = active === 0;
    $("next").disabled = active === doors.length - 1;
    if (tall) setHover(active);
  }

  const drift = createAnimatable(lean, { x: { duration: 1400, ease: "out(3)" }, y: { duration: 1400, ease: "out(3)" } });

  const toneOf = (hall, mixing) => new THREE.Color(hall.glow).lerp(new THREE.Color(1, 1, 1), mixing);
  const sheet = (which) => { const { hall } = doors[which]; return shatter(hall.id, toneOf(hall, 0.72).toArray(), new THREE.Color(hall.glow).toArray()) };
  const inner = (which, z) => doors[which].door.localToWorld(new THREE.Vector3(0, doors[which].hall.tall * 0.45, z));
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  async function fly(which) {
    busy = true;
    hover = which;
    speak(-1);
    temple.classList.add("flying");
    gate(which, 1, 900);
    wash.value.copy(toneOf(doors[which].hall, 0.72));
    const goal = inner(which, -2.7), mouth = inner(which, 2.9), aim = inner(which, -6);
    await createTimeline({ defaults: { ease: "inOut(3)" } })
      .add(rig, { x: mouth.x, y: mouth.y, z: mouth.z, duration: 820, ease: "inOut(2.2)" }, 0)
      .add(rig, { lx: aim.x, ly: aim.y, lz: aim.z, duration: 720 }, 0)
      .add(rig, { x: goal.x, y: goal.y, z: goal.z, duration: 560, ease: "in(2.2)" }, 790)
      .add(smear, { value: 1, duration: 560, ease: "in(2)" }, 790)
      .add(light, { intensity: 0, duration: 360 }, 640)
      .add(flash, { value: 1, duration: 300, ease: "in(2)" }, 1050);
  }

  function rest() {
    away = true;
    busy = returning = false;
    hover = -1;
    speak(-1);
    temple.classList.remove("flying", "over");
    labels.forEach((label) => label.classList.remove("on"));
    renderer.setAnimationLoop(null);
    running = false;
  }

  let settled = Promise.resolve();
  function back(previous) {
    const which = HALLS.findIndex((hall) => hall.id === previous);
    away = false;
    hover = -1;
    mouse = null;
    if (which >= 0) { active = panTo = pan = which; if (!tall) stroll = strollTo = Math.max(0, Math.min(END, -DEEP[which] * 0.8)) }
    settled = calm.matches || which < 0 ? still() : leave(which);
  }
  async function still() {
    flash.value = smear.value = 0;
    busy = false;
    gate(-1, 0, 1);
    Object.assign(rig, base());
    if (tall) turnTo(active);
    wake();
  }
  async function leave(from) {
    busy = returning = true;
    temple.classList.add("flying");
    const goal = inner(from, -2.7), aim = inner(from, -6);
    Object.assign(rig, { x: goal.x, y: goal.y, z: goal.z, lx: aim.x, ly: aim.y, lz: aim.z });
    wash.value.copy(toneOf(doors[from].hall, 0.72));
    flash.value = smear.value = 1;
    doors[from].open.value = 1;
    wake();
    await frame();
    veil.replaceChildren();
    gate(-1, 0, 1300);
    await createTimeline({ defaults: { duration: 1200, ease: "out(3)" } })
      .add(flash, { value: 0, duration: 400 }, 0)
      .add(smear, { value: 0, duration: 560 }, 0)
      .add(rig, base(), 0);
    busy = returning = false;
    temple.classList.remove("flying");
    if (tall) turnTo(active);
  }

  async function cross(from, id) {
    const hall = from === "sanctum" ? id : from, which = HALLS.findIndex((one) => one.id === hall);
    if (from === "sanctum") {
      await fly(which);
      const glass = sheet(which);
      await frame();
      await show(id);
      play(id, 0.5);
      $(id)?.animate([{ transform: "scale(1.07)" }, { transform: "none" }], { duration: 850, easing: "cubic-bezier(.16,.8,.3,1)" });
      await glass.open();
    } else {
      play("sanctum");
      await sheet(which).close();
      await show(id);
      await settled;
    }
  }

  function intro() {
    if (calm.matches || busy || away) return;
    setHover(-1);
    opening?.pause();
    temple.classList.add("dawning");
    doors.forEach((one) => { one.open.value = 1; one.power.value = 0; one.born = 0 });
    dawn.value = 0;
    opening = createTimeline({ defaults: { ease: "out(3)" } });
    doors.forEach((one, i) => {
      opening.add(one.open, { value: 0, duration: 1700, ease: "inOut(2.4)" }, 700 + i * 300);
      opening.add(one.power, { value: 0.55, duration: 900 }, 600 + i * 300);
    });
    const rising = createTimeline({ defaults: { ease: "inOut(2)" } }).add(dawn, { value: 1, duration: 1500 }, 0);
    doors.forEach((one, i) => rising.add(one, { born: 1, duration: 600 }, 1700 + i * 300));
    rising.then(() => temple.classList.remove("dawning"));
  }

  const ray = new THREE.Raycaster(), point = new THREE.Vector2(), hits = doors.map((one) => one.hit);
  let mouse = null, drag = null, spun = 0;
  const pick = (x, y) => {
    ray.setFromCamera(point.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
    return ray.intersectObjects(hits)[0]?.object.userData.index ?? -1;
  };
  const go = (z) => {
    strollTo = Math.max(0, Math.min(END, z));
    if (strollTo > 1.5 && !$("hint").classList.contains("done")) { $("hint").classList.add("done"); store.set("strolled", true) }
  };
  if (store.get("strolled", false)) $("hint").classList.add("done");
  addEventListener("pointermove", (event) => {
    if (away || busy) return;
    if (drag) {
      drag.moved = Math.max(drag.moved, Math.abs(event.clientX - drag.x), Math.abs(event.clientY - drag.y));
      if (tall) panTo = drag.pan - ((event.clientX - drag.x) / innerWidth) * 1.1;
      else if (drag.moved > 10) go(drag.stroll - (event.clientY - drag.y) * 0.022);
      return;
    }
    if (event.pointerType !== "mouse") return;
    const on = event.composedPath()[0];
    if (!calm.matches) {
      const x = (event.clientX / innerWidth) * 2 - 1, y = (event.clientY / innerHeight) * 2 - 1;
      drift.x(x); drift.y(y);
      watcher.point(x, -y);
    }
    mouse = on === canvas ? [event.clientX, event.clientY] : null;
    if (!tall) setHover(mouse ? pick(...mouse) : labels.indexOf(on.closest?.(".hall")));
  });
  canvas.addEventListener("pointerdown", (event) => { drag = { x: event.clientX, y: event.clientY, pan: panTo, stroll: strollTo, moved: 0 }; canvas.setPointerCapture(event.pointerId) });
  canvas.addEventListener("pointerup", (event) => {
    if (!drag) return;
    const { moved, x } = drag, dx = event.clientX - x;
    drag = null;
    if (moved > 10) { if (tall) turnTo(Math.abs(dx) > 40 ? active - Math.sign(dx) : active); return }
    const which = pick(event.clientX, event.clientY);
    if (which < 0) return;
    if (tall && which !== active) turnTo(which);
    else open(HALLS[which].id);
  });
  canvas.addEventListener("pointercancel", () => { drag = null; if (tall) turnTo(active) });
  temple.addEventListener("wheel", (event) => {
    if (event.ctrlKey || away) return;
    event.preventDefault();
    if (busy) return;
    const by = (Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX) * [1, 32, 400][event.deltaMode];
    if (!tall) return go(strollTo + by * 0.011);
    if (performance.now() - spun > 380 && Math.abs(by) > 8) { spun = performance.now(); turnTo(active + Math.sign(by)) }
  }, { passive: false });
  document.documentElement.addEventListener("pointerleave", () => { mouse = null; if (!tall) setHover(-1) });
  labels.forEach((label, i) => {
    label.addEventListener("focus", () => { if (tall) turnTo(i); else if (label.matches(":focus-visible")) { go(-DEEP[i] * 0.8); setHover(i) } });
    label.addEventListener("blur", () => { if (!tall) setHover(-1) });
  });
  $("prev").addEventListener("click", () => turnTo(active - 1));
  $("next").addEventListener("click", () => turnTo(active + 1));
  addEventListener("resize", resize);
  $("again").addEventListener("click", () => { play("sanctum"); intro() });

  doors.forEach((one) => (one.born = 1));
  resize();
  const seat = new THREE.Vector3(), aimAt = new THREE.Vector3(), tip = new THREE.Vector3(), frames = [];
  let last = performance.now(), slowness = 0, counted = 0;
  Object.assign(rig, base());
  camera.position.set(rig.x, rig.y, rig.z);
  camera.lookAt(look.set(rig.lx, rig.ly, rig.lz));
  await scenePass.compileAsync(renderer);

  function pace(raw) {
    frames.push(raw);
    if (frames.length > 120) frames.shift();
    if (raw > 250 || ++counted < 50) return;
    slowness = slowness * 0.95 + raw * 0.05;
    if (slowness < 27 || quality === 0 || busy) return;
    quality--;
    slowness = counted = 0;
    resize();
  }

  function tick() {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000), quietly = calm.matches;
    pace(now - last);
    last = now;
    const resting = !away && !busy, moving = quietly || away ? 0 : 1, wanted = isDark() ? 1 : 0;
    if (!quietly) time.value += dt;
    night.value = quietly ? wanted : night.value + Math.max(-dt / 0.9, Math.min(dt / 0.9, wanted - night.value));
    scene.environmentIntensity = 0.42 + (1 - night.value) * 0.35;
    stroll += (strollTo - stroll) * (quietly ? 1 : 1 - Math.exp(-dt * 4.2));
    pan += (panTo - pan) * (quietly ? 1 : 1 - Math.exp(-dt * 6));
    if (resting) Object.assign(rig, base());
    if (resting && mouse && !tall && Math.abs(strollTo - stroll) > 0.02) setHover(pick(...mouse));
    camera.position.set(rig.x + lean.x * 0.45 * moving, rig.y - lean.y * 0.22 * moving, rig.z);
    camera.lookAt(look.set(rig.lx, rig.ly, rig.lz));
    eye.position.set(tall ? pan * STEP : 0, tall ? 9.3 : 5.9, tall ? -14 : -20 - stroll * 0.35);
    camera.updateMatrixWorld();
    horizon.value = Math.max(2, rig.z - eye.position.z - 1.5);
    seat.copy(eye.position).project(camera);
    tip.set(eye.position.x + drawing.gaze.value.x * eye.scale.x, eye.position.y + (drawing.gaze.value.y - 0.05) * eye.scale.x, eye.position.z).project(camera);
    iris.value.set((tip.x + 1) / 2, (1 - tip.y) / 2, (0.335 * eye.scale.x) / (2 * Math.tan((camera.fov * Math.PI) / 360) * (rig.z - eye.position.z)));
    skyline.value = (1 - tip.set(0, 0, camera.position.z - 80).project(camera).y) / 2;
    if (hover >= 0) aimAt.set(0, 1.4, 0).applyMatrix4(doors[hover].door.matrixWorld).project(camera);
    watcher.step(dt, seat, aimAt, busy && !returning ? "enter" : hover >= 0 ? "door" : "rest", Math.max(0, hover));
    doors.forEach((one, i) => {
      tip.copy(camera.position).applyMatrix4(one.inverse.value);
      one.through.value = tip.z < 0.02 && tip.z > -one.long && Math.abs(tip.x) < one.hall.half && tip.y < one.hall.tall ? 1 : 0;
      one.cones.forEach((cone) => { cone.visible = one.open.value > 0.02 && one.born === 1 });
      tip.set(0, one.hall.tall + 0.52, 0.2).applyMatrix4(one.door.matrixWorld);
      const depth = camera.position.z - tip.z;
      tip.project(camera);
      const shown = one.born * (tall ? Math.max(0, 1 - Math.abs(i - pan) * 1.7) : Math.max(0, Math.min(1, (depth - 4.5) / 1.6)) * Math.max(0, Math.min(1, (0.92 - Math.abs(tip.x)) / 0.1)));
      const style = labels[i].style, y = Math.max(tall ? 112 : 92, ((1 - tip.y) / 2) * innerHeight);
      style.transform = `translate(${(((tip.x + 1) / 2) * innerWidth).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
      style.opacity = shown;
      style.visibility = shown < 0.02 ? "hidden" : "visible";
      if (shown > 0.3) quiet.array[i].set((tip.x + 1) / 2, (y - 28) / innerHeight);
      else quiet.array[i].set(9, 9);
    });
    pipeline.render();
  }

  function wake() {
    labels.forEach((label) => label.classList.toggle("seen", state.seen.includes(label.dataset.id)));
    away = false;
    if (running) return;
    running = true;
    last = performance.now();
    renderer.setAnimationLoop(tick);
  }

  if (import.meta.env.DEV) window.lab = { doors, go, frames, camera, rig, night, calls: () => renderer.info.render, backend: renderer.backend.isWebGPUBackend ? "WebGPU" : "WebGL 2" };
  return { wake, intro, pass: cross, back, rest };
}
