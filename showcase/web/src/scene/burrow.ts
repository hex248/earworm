import * as THREE from "three";
import { CLAY } from "../look";
import { noise, seeded } from "../model/noise";
import { ball, knead, path, roll, sheet } from "../model/shapes";
import { clay, layerAt } from "../render/clay";

/** Half the width of the hole, and how high its ceiling is. The floor is at zero. */
const HALF = 4.3;
const HIGH = 4.35;
const DEEP = 4.2;
const TURF = 5.75;

/** The hole's outline: a flat-bottomed, uneven arch. */
function rim(a: number, swell = 0): [number, number] {
  const wobble = 1 + 0.035 * noise(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 3) + swell;
  const round = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
  const x = round(Math.cos(a), 0.72) * HALF * wobble;
  const y =
    Math.sin(a) >= 0
      ? round(Math.sin(a), 0.8) * (HIGH - 1.1) * wobble + 1.1
      : round(Math.sin(a), 0.45) * 1.1 * (1 + swell) + 1.1;
  return [x, y];
}

const AROUND = 420;

/** Evenly spaced points round the hole, with the direction away from it at each. */
const outline = (() => {
  const fine = Array.from({ length: 4000 }, (_, i) => {
    const [x, y] = rim((i / 4000) * Math.PI * 2);
    return new THREE.Vector3(x, y, 0);
  });
  const curve = new THREE.CatmullRomCurve3(fine, true);
  curve.arcLengthDivisions = 4000;
  return Array.from({ length: AROUND }, (_, i) => {
    const at = curve.getPointAt(i / AROUND);
    const along = curve.getTangentAt(i / AROUND);
    return { x: at.x, y: at.y, dx: along.y, dy: -along.x };
  });
})();

/** The inside of the hole, from just behind its lip to the back wall. */
function cavity() {
  const rows = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    // straight back at first, then closing towards the middle of the back wall
    const close = Math.max(0, (t - 0.45) / 0.55);
    const keep = Math.sqrt(Math.max(0, 1 - close * close));
    const z = -0.3 - DEEP * (0.8 * Math.min(1, t / 0.62) + 0.2 * Math.sin((close * Math.PI) / 2));
    // a little wider than the hole in the face, so the join is hidden behind the lip
    rows.push(
      outline.map(({ x, y, dx, dy }): [number, number, number] => [
        (x + dx * 0.1) * keep,
        1.75 + (y + dy * 0.1 - 1.75) * keep,
        z,
      ]),
    );
  }
  return knead(sheet(rows, true), 0.09, 0.95, 2);
}

/** The cut face of the soil: pressed layers around the hole, with a thumbed lip. Starts `from` units out. */
function face(from = 0) {
  const rows = [];
  for (let i = 260; i >= 0; i--) {
    const t = i / 260;
    const out = from + t ** 1.6 * 9.5;
    rows.push(
      outline.map(({ x: rx, y: ry, dx, dy }): [number, number, number] => {
        // directions spread out with distance, so the rings end up as a wide sheet
        const x = rx + THREE.MathUtils.lerp(dx, rx / HALF, Math.min(1, out / 3)) * out;
        const y = Math.min(
          TURF,
          ry + THREE.MathUtils.lerp(dy, (ry - 1.75) / 2.3, Math.min(1, out / 3)) * out,
        );
        const layer = layerAt(x, y);
        const across = 2 * (layer - Math.floor(layer)) - 1;
        const lip = 0.32 * Math.exp(-(((out - 0.28) / 0.26) ** 2));
        const edge = -0.85 * Math.exp(-((out / 0.13) ** 2));
        const bulge = 0.17 * Math.sqrt(1 - Math.min(0.98, across * across)) * Math.min(1, out / 0.6);
        return [x, y, lip + edge + bulge];
      }),
    );
  }
  return knead(sheet(rows, true), 0.055, 0.8, 5);
}

/** A thick sheet of green laid over the top, sagging over the edge. */
function turf() {
  const rows = [];
  for (let i = 0; i <= 320; i++) {
    const x = -13 + (i / 320) * 26;
    const drip = 0.42 + 0.3 * Math.max(0, noise(x * 0.9, 0, 8)) + 0.2 * Math.max(0, noise(x * 2.1, 3, 8));
    const rise = 0.16 * noise(x * 0.45, 9, 1);
    const thick = 0.24;
    const section: [number, number][] = [
      [-5, 0.3],
      [-3, 0.34],
      [-1.4, 0.34],
      [-0.4, 0.33],
      [0.15, 0.27],
      [0.38, 0.1],
      [0.48, -0.12],
      [0.5, -drip * 0.6],
      [0.47, -drip * 0.9],
      [0.38, -drip],
      [0.26, -drip * 0.96],
      [thick - 0.1, -drip * 0.7],
    ];
    const curve = new THREE.SplineCurve(section.map(([z, y]) => new THREE.Vector2(z, y)));
    rows.push(curve.getPoints(44).map((p): [number, number, number] => [x, TURF + rise + p.y, p.x]));
  }
  return knead(sheet(rows), 0.05, 0.5, 9);
}

function tuft(random: () => number, size: number) {
  const group = new THREE.Group();
  const count = 2 + Math.floor(random() * 3);
  for (let i = 0; i < count; i++) {
    const lean = (i - (count - 1) / 2) * 0.55 + (random() - 0.5) * 0.3;
    const tall = size * (0.75 + random() * 0.5);
    const depth = (random() - 0.5) * 0.3;
    const line = path(
      [lean * 0.12, -0.1, 0],
      [lean * 0.3 * tall, tall * 0.5, depth * 0.4],
      [lean * 1.1 * tall, tall, depth],
    );
    const blade = roll(
      line,
      (u) => 0.13 * size * Math.sin(Math.PI * Math.min(1, 0.32 + u * 0.68)) ** 0.8,
      18,
      12,
    );
    group.add(new THREE.Mesh(blade, clay({ color: i % 2 ? CLAY.blade : CLAY.turf, roughness: 0.58 })));
  }
  return group;
}

function lump(
  seed: number,
  [x, y, z]: [number, number, number],
  [w, h, d]: [number, number, number],
  color: string,
) {
  const geometry = ball(10);
  geometry.scale(w, h, d);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    knead(geometry, Math.min(w, h) * 0.2, w * 1.1, seed),
    clay({ color, roughness: 0.72 }),
  );
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, seed * 2.1, (noise(seed, 1, 1) * Math.PI) / 9);
  return mesh;
}

/** The set. It stays still, as a real one would, and only the lamp swings. */
export function burrow(sky: string) {
  const set = new THREE.Group();
  const random = seeded(7);
  set.add(new THREE.Mesh(cavity(), clay({ color: CLAY.cavity, roughness: 0.74 })));
  const soil = [CLAY.soil, CLAY.soilDark, CLAY.soilRed, CLAY.soilPale, CLAY.soilDark];
  set.add(new THREE.Mesh(face(), clay({ color: CLAY.cavity, roughness: 0.72, layers: soil })));
  // the face is only a skin, so an unseen one behind it stops the lamp shining through
  const backing = new THREE.Mesh(
    face(0.45),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
  );
  backing.position.z = -0.1;
  set.add(backing);
  set.add(new THREE.Mesh(turf(), clay({ color: CLAY.turf, roughness: 0.62, side: THREE.DoubleSide })));

  for (const [x, size] of [
    [-6.6, 0.75],
    [-4.6, 0.55],
    [-2.1, 0.8],
    [0.9, 0.5],
    [3.2, 0.85],
    [5.7, 0.6],
    [7.2, 0.8],
  ]) {
    const grass = tuft(random, size);
    grass.position.set(x, TURF + 0.25, 0.1 + random() * 0.2);
    set.add(grass);
  }

  const stones: [number, number, number, number][] = [
    [-3.35, -0.9, 0.78, 0.6],
    [-2.6, -1.6, 0.5, 0.42],
    [3.3, -1.3, 0.85, 0.75],
    [2.65, -0.35, 0.36, 0.26],
    [3.75, -0.2, 0.42, 0.3],
  ];
  for (const [i, [x, z, w, h]] of stones.entries()) {
    set.add(lump(i + 1, [x, h * 0.62, z], [w, h, w * 0.8], i % 2 ? CLAY.stone : CLAY.stoneMoss));
  }
  // stones and crumbs pressed into the cut face
  for (const [x, y, w] of [
    [-6.1, 3.2, 0.5],
    [-5.6, 0.6, 0.3],
    [6.2, 1.5, 0.55],
    [5.6, 3.9, 0.28],
    [-6.9, 1.4, 0.24],
    [7, 3.2, 0.3],
    [2.4, -0.95, 0.3],
    [-3, -1.05, 0.36],
  ]) {
    set.add(lump(x + 20, [x, y, 0.12], [w, w * 0.75, w * 0.5], random() > 0.5 ? CLAY.stone : CLAY.soilPale));
  }
  for (let i = 0; i < 26; i++) {
    const x = (random() * 2 - 1) * 3.6;
    const w = 0.07 + random() * 0.13;
    set.add(
      lump(
        i + 40,
        [x, w * 0.45, 0.2 - random() * 2.8],
        [w, w * 0.6, w * 0.9],
        random() > 0.4 ? CLAY.soilDark : CLAY.soil,
      ),
    );
  }

  const roots = [
    path([-2.5, 4.6, -0.6], [-2.45, 3.9, -0.5], [-2.75, 3.4, -0.45], [-2.55, 2.95, -0.35]),
    path([-1.9, 4.7, -1.2], [-1.95, 4.1, -1.1], [-1.75, 3.7, -1.1]),
    path([2.9, 4.5, -0.8], [2.8, 3.8, -0.7], [3.1, 3.3, -0.7], [2.9, 2.7, -0.55], [3.05, 2.4, -0.5]),
  ];
  for (const [i, line] of roots.entries()) {
    const shape = roll(line, (u) => 0.13 * (1 - u * 0.75), 40, 14);
    const root = new THREE.Mesh(knead(shape, 0.02, 0.2, i), clay({ color: CLAY.root }));
    root.name = "root";
    set.add(root);
  }

  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 30),
    new THREE.MeshBasicMaterial({ color: sky }),
  );
  backdrop.position.set(0, 9, -9);
  set.add(backdrop);
  set.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.receiveShadow = true;
    // the roots hug the ceiling, so their shadows are long black lines that look like cracks
    o.castShadow = o.name !== "root";
  });
  return set;
}

/** A bare bulb in a clay holder, hung from the ceiling. The scene's own light. */
export function lamp(power: number) {
  const swing = new THREE.Group();
  swing.position.set(-1.5, 4.5, -0.3);
  const flex = new THREE.Mesh(
    roll(path([0, 0.3, 0], [0.03, -0.4, 0], [0, -0.85, 0]), () => 0.035, 12, 8),
    clay({ color: CLAY.black }),
  );
  const holder = new THREE.Mesh(
    knead(
      roll(path([0, -0.75, 0], [0, -0.95, 0], [0, -1.08, 0]), (u) => 0.1 + 0.07 * u, 12, 20),
      0.01,
      0.2,
    ),
    clay({ color: CLAY.cushion }),
  );
  const glass = new THREE.Mesh(
    ball(8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.5, 1.25) }),
  );
  glass.scale.set(0.17, 0.2, 0.17);
  glass.position.y = -1.25;
  const light = new THREE.PointLight("#ffb163", power, 14, 1.7);
  light.position.y = -1.3;
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.radius = 5;
  light.shadow.bias = -0.004;
  light.shadow.normalBias = 0.03;
  light.shadow.camera.near = 0.25;
  swing.add(flex, holder, glass, light);
  return swing;
}
