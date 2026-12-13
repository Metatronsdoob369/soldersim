import * as THREE from "three";
import { boardToWorld, SCENE_SCALE } from "@/lib/solder/coords";
import { packageBody, PAD_CENTER_Y, PAD_THICKNESS } from "@/lib/solder/geometry";
import type { PadDef, Scenario, World } from "@/lib/solder/types";
import { LIQUIDUS } from "@/lib/solder/types";

const S = SCENE_SCALE;

export type ScopeFrame = {
  scenario: Scenario;
  world: World;
  x: number;
  y: number;
  angle: number;
  pressure: number;
  contacting: boolean;
  ir: boolean;
  inspecting: boolean;
};

type PadView = {
  def: PadDef;
  copper: THREE.Mesh;
  solder: THREE.Mesh;
  flux: THREE.Mesh;
  scorch: THREE.Mesh;
  copperMat: THREE.MeshStandardMaterial;
  solderMat: THREE.MeshStandardMaterial;
  fluxMat: THREE.MeshStandardMaterial;
  scorchMat: THREE.MeshBasicMaterial;
};

type BridgeView = { a: string; b: string; mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial };
type WireView = { padId: string; line: THREE.Line; attr: THREE.BufferAttribute };

const heatStops: [number, THREE.Color][] = [
  [25, new THREE.Color("#142033")],
  [90, new THREE.Color("#1d4e62")],
  [160, new THREE.Color("#8a3030")],
  [215, new THREE.Color("#d06830")],
  [280, new THREE.Color("#f0c078")],
  [400, new THREE.Color("#fff6e4")],
];

const tmp = new THREE.Color();
const ndc = new THREE.Vector2();
const hitPoint = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function heat(t: number, out: THREE.Color): THREE.Color {
  let i = 0;
  while (i < heatStops.length - 2 && t > heatStops[i + 1][0]) i++;
  const [t0, c0] = heatStops[i];
  const [t1, c1] = heatStops[i + 1];
  const u = Math.max(0, Math.min(1, (t - t0) / Math.max(1, t1 - t0)));
  return out.copy(c0).lerp(c1, u);
}

function board(x: number, y: number, h = 0): THREE.Vector3 {
  const point = boardToWorld(x, y, h);
  return new THREE.Vector3(point.x, point.y, point.z);
}

function makeLabel(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = "#eceae4";
  ctx.font = "500 28px IBM Plex Sans, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 32);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sprite.scale.set(0.9, 0.22, 1);
  return sprite;
}

let activePick: ((ndcX: number, ndcY: number) => { x: number; y: number } | null) | null = null;

/** Quad UV with v = 0 at the bottom of the visible image. */
export function scopePick(u: number, v: number): { x: number; y: number } | null {
  if (!activePick) return null;
  return activePick(u * 2 - 1, v * 2 - 1);
}

export type ScopeView = {
  render: (frame: ScopeFrame) => void;
  pickClient: (clientX: number, clientY: number, rect: DOMRect) => { x: number; y: number } | null;
  orbit: (dx: number, dy: number) => void;
  zoomBy: (deltaY: number) => void;
  resetView: () => void;
  dispose: () => void;
};

export function createScope(canvas: HTMLCanvasElement): ScopeView {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setClearColor(0x070808, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ReinhardToneMapping;
  renderer.toneMappingExposure = 1.35;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#070808");

  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 40);
  const root = new THREE.Group();
  scene.add(root);

  const hemi = new THREE.HemisphereLight(0xf4f1ea, 0x1a4a38, 1.6);
  const key = new THREE.DirectionalLight(0xf7f4ee, 3.2);
  key.position.set(2.2, 6, 3.4);
  const fill = new THREE.DirectionalLight(0xc5d0da, 1.4);
  fill.position.set(-3, 2.5, -2);
  const spot = new THREE.SpotLight(0xfff6ea, 80, 18, 0.5, 0.4, 1);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48),
    new THREE.MeshStandardMaterial({
      color: "#21745c",
      emissive: "#0e3a2c",
      emissiveIntensity: 0.7,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.082;
  scene.add(ground);

  const iron = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: "#8e979f", metalness: 0.82, roughness: 0.28 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 16), shaftMat);
  shaft.position.y = 1.1;
  const tipMat = new THREE.MeshStandardMaterial({ color: "#c5ccd4", metalness: 0.7, roughness: 0.35, emissive: "#000000" });
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), tipMat);
  tip.position.y = 0.08;
  const faceMat = new THREE.MeshStandardMaterial({ color: "#d5dbe2", metalness: 0.55, roughness: 0.4, emissive: "#000000" });
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.14), faceMat);
  face.position.y = 0.012;
  const tipLight = new THREE.PointLight(0xffc09a, 0, 1.4);
  tipLight.position.set(0, 0.08, 0);
  iron.add(shaft, tip, face, tipLight);
  scene.add(iron);

  const fumeMat = new THREE.SpriteMaterial({
    map: fumeTexture(),
    transparent: true,
    depthWrite: false,
    color: "#e6e1d4",
  });
  const fumes = [0, 1, 2, 3].map(() => {
    const sprite = new THREE.Sprite(fumeMat.clone());
    sprite.visible = false;
    scene.add(sprite);
    return sprite;
  });

  let pads: PadView[] = [];
  let bridges: BridgeView[] = [];
  let wires: WireView[] = [];
  let builtId = "";
  let yaw = 0;
  let pitch = 0;
  let zoom = 1;

  const copperColor = new THREE.Color("#d9c7a2");
const warmTint = new THREE.Color("#f0b48a");
const solderSolid = new THREE.Color("#8d939a");
const solderLiquid = new THREE.Color("#f2f0ea");
const tipHot = new THREE.Color("#ffd7b0");
const tipBase = new THREE.Color("#c5ccd4");

  function clearRoot() {
    for (const child of [...root.children]) {
      root.remove(child);
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => disposeMat(m));
        else if (mat) disposeMat(mat);
      });
    }
    pads = [];
    bridges = [];
    wires = [];
  }

  function build(scenario: Scenario) {
    clearRoot();
    builtId = scenario.id;
    const frame = scenario.frame;
    const cx = frame.x + frame.w / 2;
    const cy = frame.y + frame.h / 2;
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(frame.w * S, 0.08, frame.h * S),
      new THREE.MeshStandardMaterial({
        color: scenario.pour === "light" ? "#2f8f72" : "#257a62",
        emissive: "#114233",
        emissiveIntensity: 0.55,
        roughness: 0.78,
        metalness: 0.06,
      }),
    );
    deck.position.copy(board(cx, cy, -0.04));
    root.add(deck);

    if (scenario.pour === "island") {
      const island = new THREE.Mesh(
        new THREE.BoxGeometry((frame.w - 200) * S, 0.012, (frame.h - 130) * S),
        new THREE.MeshStandardMaterial({ color: "#184838", roughness: 0.8, metalness: 0.08 }),
      );
      island.position.copy(board(frame.x + 80 + (frame.w - 200) / 2, frame.y + 70 + (frame.h - 130) / 2, 0.006));
      root.add(island);
    }

    for (const via of scenario.vias) {
      const hole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10),
        new THREE.MeshStandardMaterial({ color: "#1a120c", metalness: 0.4, roughness: 0.5 }),
      );
      hole.position.copy(board(via.x, via.y, 0.012));
      root.add(hole);
    }

    if (scenario.pkg) {
      const p = scenario.pkg;
      const body = packageBody(scenario);
      if (body) {
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(p.w * S, body.height, p.h * S),
          new THREE.MeshStandardMaterial({ color: "#1c2128", roughness: 0.55, metalness: 0.22 }),
        );
        mesh.position.copy(board(p.x + p.w / 2, p.y + p.h / 2, body.centerY));
        root.add(mesh);
      }
      if (p.label) {
        const tag = makeLabel(p.label);
        tag.position.copy(board(p.x + p.w / 2, p.y + p.h / 2, 0.14));
        root.add(tag);
      }
    }

    const seen = new Set<string>();
    for (const def of scenario.pads) {
      const geo =
        def.shape === "round"
          ? new THREE.CylinderGeometry((def.w * S) / 2, (def.w * S) / 2, PAD_THICKNESS, 24)
          : new THREE.BoxGeometry(def.w * S, PAD_THICKNESS, def.h * S);
      const copperMat = new THREE.MeshStandardMaterial({ color: copperColor, metalness: 0.72, roughness: 0.32 });
      const copper = new THREE.Mesh(geo, copperMat);
      copper.position.copy(board(def.x + def.w / 2, def.y + def.h / 2, PAD_CENTER_Y));
      root.add(copper);

      const solderMat = new THREE.MeshStandardMaterial({ color: solderSolid, metalness: 0.8, roughness: 0.42 });
      const solder = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), solderMat);
      solder.visible = false;
      root.add(solder);

      const fluxMat = new THREE.MeshStandardMaterial({
        color: "#c49440",
        transparent: true,
        opacity: 0.28,
        roughness: 0.4,
        metalness: 0.05,
      });
      const flux = new THREE.Mesh(new THREE.CircleGeometry(1, 20), fluxMat);
      flux.rotation.x = -Math.PI / 2;
      flux.visible = false;
      root.add(flux);

      const scorchMat = new THREE.MeshBasicMaterial({ color: "#5c2a18", transparent: true, opacity: 0, depthWrite: false });
      const scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 18), scorchMat);
      scorch.rotation.x = -Math.PI / 2;
      root.add(scorch);

      if (def.target && scenario.id !== "smd") {
        const name = makeLabel(def.name);
        name.position.copy(board(def.x + def.w / 2, def.y - 16, 0.16));
        root.add(name);
      }

      pads.push({ def, copper, solder, flux, scorch, copperMat, solderMat, fluxMat, scorchMat });

      for (const nid of def.neighbors) {
        const key = [def.id, nid].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        const mat = new THREE.MeshStandardMaterial({ color: solderLiquid, metalness: 0.75, roughness: 0.3 });
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8), mat);
        mesh.geometry.rotateX(Math.PI / 2);
        mesh.visible = false;
        root.add(mesh);
        bridges.push({ a: def.id, b: nid, mesh, mat });
      }
    }

    for (const wire of scenario.wires) {
      const geo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(new Float32Array(8 * 3), 3);
      geo.setAttribute("position", attr);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: "#c5ccd4" }));
      line.frustumCulled = false;
      root.add(line);
      wires.push({ padId: wire.padId, line, attr });
    }

    for (const silk of scenario.silk) {
      const tag = makeLabel(silk.text);
      tag.position.copy(board(silk.x, silk.y, 0.04));
      tag.scale.set(1.1, 0.26, 1);
      root.add(tag);
    }

    const bar = (scenario.barUm / scenario.umPerPx) * S;
    const barMesh = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.04, bar), 0.008, 0.012),
      new THREE.MeshStandardMaterial({ color: "#e6e1d4", roughness: 0.5, metalness: 0.1 }),
    );
    barMesh.position.copy(board(frame.x + 28, frame.y + frame.h - 28, 0.02));
    barMesh.position.x += bar / 2;
    root.add(barMesh);
    const unit = scenario.barUm >= 1000 ? `${scenario.barUm / 1000} mm` : `${scenario.barUm} µm`;
    const scaleTag = makeLabel(unit);
    scaleTag.position.copy(barMesh.position);
    scaleTag.position.y += 0.12;
    root.add(scaleTag);
  }

  function placeCamera(scenario: Scenario, inspecting: boolean) {
    const frame = scenario.frame;
    const target = board(frame.x + frame.w / 2, frame.y + frame.h / 2, 0);
    const aspect = camera.aspect || 1;
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const dist = Math.max((frame.h * S) / 2 / Math.tan(vFov / 2), (frame.w * S) / 2 / Math.tan(hFov / 2)) * 0.86 * zoom;
    const elev = Math.max(0.42, Math.min(1.2, 0.72 + (inspecting ? pitch : 0)));
    const az = inspecting ? yaw : 0.22;
    camera.position.set(
      target.x + Math.sin(az) * Math.cos(elev) * dist,
      target.y + Math.sin(elev) * dist,
      target.z + Math.cos(az) * Math.cos(elev) * dist,
    );
    camera.lookAt(target);
    spot.position.set(target.x + 0.2, target.y + 3.2, target.z + 0.4);
    spot.target.position.copy(target);
  }

  function pickNdc(ndcX: number, ndcY: number): { x: number; y: number } | null {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.ray.intersectPlane(boardPlane, hitPoint);
    if (!hit) return null;
    return { x: hit.x / S + 500, y: hit.z / S + 320 };
  }

  activePick = pickNdc;

  function render(frame: ScopeFrame) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(rect.width, rect.height, false);
      camera.aspect = rect.width / Math.max(1, rect.height);
      camera.updateProjectionMatrix();
    }
    if (builtId !== frame.scenario.id) {
      yaw = 0;
      pitch = 0;
      zoom = 1;
      build(frame.scenario);
    }
    placeCamera(frame.scenario, frame.inspecting);

    const { world, scenario } = frame;
    const byId = new Map(world.pads.map((p) => [p.id, p]));
    for (const view of pads) {
      const rt = byId.get(view.def.id);
      if (!rt) continue;
      const lift = rt.lift;
      view.copper.position.y = PAD_CENTER_Y + lift * 0.09;
      view.copper.rotation.z = -lift * 0.45;
      view.copper.rotation.x = lift * 0.2;
      const warm = Math.max(0, Math.min(1, (rt.temp - 40) / 300));
      if (frame.ir) {
        heat(rt.temp, tmp);
        view.copperMat.color.copy(tmp);
        view.copperMat.emissive.copy(tmp);
        view.copperMat.emissiveIntensity = 0.85;
        view.copperMat.metalness = 0.05;
      } else {
        view.copperMat.color.copy(copperColor).lerp(warmTint, warm * 0.55);
        view.copperMat.emissive.set("#3a140c");
        view.copperMat.emissiveIntensity = warm * 0.22;
        view.copperMat.metalness = 0.72;
      }

      const vol = Math.min(1.6, rt.solderMg / Math.max(0.05, view.def.idealMg));
      const liquid = rt.temp >= LIQUIDUS;
      view.solder.visible = rt.solderMg > 0.02;
      const spread = (0.45 + rt.wetting * 0.7) * Math.max(view.def.w, view.def.h) * S * 0.42 * Math.max(0.35, vol);
      const tall = (liquid ? 0.55 - rt.wetting * 0.22 : 0.32) * Math.max(0.35, vol);
      view.solder.scale.set(spread, tall, spread * (view.def.shape === "round" ? 1 : 0.82));
      view.solder.position.set(view.copper.position.x, 0.02 + tall * 0.55, view.copper.position.z);
      if (frame.ir) {
        heat(rt.temp, view.solderMat.color);
        view.solderMat.emissive.copy(view.solderMat.color);
        view.solderMat.emissiveIntensity = 0.9;
      } else {
        view.solderMat.color.copy(liquid || rt.wetting > 0.55 ? solderLiquid : solderSolid);
        view.solderMat.emissive.set(liquid ? "#5a3a28" : "#000000");
        view.solderMat.emissiveIntensity = liquid ? 0.35 : 0;
        view.solderMat.roughness = liquid ? 0.16 : 0.48;
        view.solderMat.metalness = liquid ? 0.92 : 0.62;
      }

      view.flux.visible = rt.flux > 0.05 && !frame.ir;
      view.flux.position.set(view.copper.position.x, 0.02, view.copper.position.z);
      view.flux.scale.set(view.def.w * S * 0.62, view.def.h * S * 0.62, 1);
      view.fluxMat.opacity = 0.08 + rt.flux * 0.28;

      view.scorch.position.set(view.copper.position.x, 0.015, view.copper.position.z);
      view.scorch.scale.set(Math.max(view.def.w, view.def.h) * S * 0.9, Math.max(view.def.w, view.def.h) * S * 0.9, 1);
      view.scorchMat.opacity = frame.ir ? 0 : Math.min(0.75, rt.burned);
    }

    for (const bridge of bridges) {
      const left = byId.get(bridge.a);
      const right = byId.get(bridge.b);
      const show = Boolean((left?.bridged || right?.bridged) && (left?.solderMg || 0) + (right?.solderMg || 0) > 0.05);
      bridge.mesh.visible = show;
      if (!show) continue;
      const da = scenario.pads.find((p) => p.id === bridge.a);
      const db = scenario.pads.find((p) => p.id === bridge.b);
      if (!da || !db) continue;
      const pa = board(da.x + da.w / 2, da.y + da.h / 2, 0.04);
      const pb = board(db.x + db.w / 2, db.y + db.h / 2, 0.04);
      bridge.mesh.position.copy(pa).lerp(pb, 0.5);
      bridge.mesh.scale.set(1, 1, Math.max(0.05, pa.distanceTo(pb)));
      bridge.mesh.lookAt(pb);
      const hot = Math.max(left?.temp ?? 25, right?.temp ?? 25);
      if (frame.ir) heat(hot, bridge.mat.color);
      else bridge.mat.color.copy(hot >= LIQUIDUS ? solderLiquid : solderSolid);
    }

    for (const wire of wires) {
      const spec = scenario.wires.find((w) => w.padId === wire.padId);
      const def = scenario.pads.find((p) => p.id === wire.padId);
      const rt = byId.get(wire.padId);
      if (!spec || !def || !rt) continue;
      const endY = rt.wireCaptured ? 0.03 : 0.07;
      const x0 = spec.x1;
      const y0 = spec.y1;
      const x1 = def.x + def.w / 2;
      const y1 = def.y + def.h / 2;
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        const sag = Math.sin(t * Math.PI) * 0.04;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        wire.attr.setXYZ(i, (x - 500) * S, endY + (1 - t) * 0.05 - sag, (y - 320) * S);
      }
      wire.attr.needsUpdate = true;
      const mat = wire.line.material as THREE.LineBasicMaterial;
      mat.color.set(rt.wireCaptured ? "#f2f0ea" : "#c5ccd4");
    }

    const a = (frame.angle * Math.PI) / 180;
    iron.position.copy(board(frame.x, frame.y, frame.contacting ? 0.02 - frame.pressure * 0.008 : 0.11));
    iron.rotation.order = "YXZ";
    iron.rotation.set(Math.PI / 2 - a, -0.9, 0);
    const tipHeat = Math.max(0, Math.min(1, (world.tipC - 180) / 220));
    if (frame.ir) {
      heat(world.tipC, tipMat.emissive);
      tipMat.emissiveIntensity = 0.9;
      faceMat.emissive.copy(tipMat.emissive);
      faceMat.emissiveIntensity = 0.9;
    } else {
      tipMat.color.copy(tipBase).lerp(tipHot, tipHeat);
      tipMat.emissive.set("#ffb080");
      tipMat.emissiveIntensity = tipHeat * 0.45;
      faceMat.emissive.set("#fff1d4");
      faceMat.emissiveIntensity = tipHeat * (frame.contacting ? 0.7 : 0.2);
    }
    tipLight.intensity = frame.contacting ? 0.25 + tipHeat * 1.1 : tipHeat * 0.15;
    key.intensity = frame.ir ? 0.45 : 3.2;
    spot.intensity = frame.ir ? 8 : 80;
    hemi.intensity = frame.ir ? 0.25 : 1.6;

    const smoking = world.fumes > 0.05 && frame.contacting && !frame.ir;
    fumes.forEach((sprite, i) => {
      sprite.visible = smoking;
      if (!smoking) return;
      const ph = (world.time * 0.35 + i * 0.23) % 1;
      sprite.position.copy(iron.position);
      sprite.position.y += 0.12 + ph * 0.45;
      sprite.position.x += Math.sin(i * 2.1) * 0.06;
      sprite.position.z += 0.05 + i * 0.02;
      const s = 0.08 + ph * 0.16;
      sprite.scale.set(s, s, 1);
      sprite.material.opacity = (1 - ph) * world.fumes * 0.35;
    });

    renderer.render(scene, camera);
  }

  return {
    render,
    pickClient: (clientX, clientY, rect) => {
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
      return pickNdc(ndcX, ndcY);
    },
    orbit: (dx, dy) => {
      yaw += dx * 0.005;
      pitch += dy * 0.004;
    },
    zoomBy: (deltaY) => {
      zoom = Math.max(0.55, Math.min(1.85, zoom * (deltaY > 0 ? 1.06 : 0.94)));
    },
    resetView: () => {
      yaw = 0;
      pitch = 0;
      zoom = 1;
    },
    dispose: () => {
      if (activePick === pickNdc) activePick = null;
      clearRoot();
      shaft.geometry.dispose();
      tip.geometry.dispose();
      face.geometry.dispose();
      shaftMat.dispose();
      tipMat.dispose();
      faceMat.dispose();
      fumeMat.map?.dispose();
      fumeMat.dispose();
      for (const sprite of fumes) sprite.material.dispose();
      renderer.dispose();
    },
  };
}

function disposeMat(mat: THREE.Material) {
  const mapped = mat as THREE.MeshStandardMaterial;
  mapped.map?.dispose();
  mat.dispose();
}

function fumeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, "rgba(236,234,228,0.7)");
  g.addColorStop(1, "rgba(236,234,228,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
