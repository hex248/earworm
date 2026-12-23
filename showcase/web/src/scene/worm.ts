import * as THREE from "three";
import { CLAY } from "../look";
import { ball, knead, type Point, path, roll } from "../model/shapes";
import type { Part } from "../pieces";
import { type ClayOptions, clay } from "../render/clay";
import { Spring } from "./spring";

const SKIN = { roughness: 0.6 };

/** From the tail to the base of the head. */
const SPINE: Point[] = [
  [-2.35, 0.5, -1],
  [-1.5, 0.62, -0.8],
  [-0.5, 0.68, -0.75],
  [0.35, 0.85, -0.9],
  [0.75, 1.45, -1.05],
  [0.66, 2.2, -1.05],
];
const SEGMENTS = 5;
const THICK = 0.7;
/** As on a real worm, one segment is fatter, smoother and another colour. */
const SADDLE = 2;

const HEAD = {
  at: [0.6, 2.78, -0.95] as Point,
  size: [0.92, 0.88, 0.84] as Point,
  turn: [0.02, -0.14, 0.05] as Point,
};
const EYES = { size: 0.32, apart: 0.305, up: 0.2 };
const PHONES = { size: 0.5, up: 0.02, band: 0.1 };

/** How the music looks this pose: each part's loudness from 0 to 1, or 0 if its layer is off. */
export interface Hearing {
  levels: Map<Part, number>;
  off: Set<Part>;
  /** How far through a nod the beat is, from 0 to 1. Undefined when nothing is playing. */
  nod?: number;
}

/** The worm. It takes the music seriously. */
export class Worm extends THREE.Group {
  private readonly segments: THREE.Mesh[] = [];
  private readonly rest: THREE.Vector3[] = [];
  readonly head = new THREE.Group();
  private readonly pupils: THREE.Mesh[] = [];
  private brow?: THREE.Mesh;

  private readonly swell = Array.from({ length: SEGMENTS + 1 }, () => new Spring(210, 15));
  private readonly before = new Map<Part, number>();
  private readonly look = { x: new Spring(120, 20), y: new Spring(120, 20) };
  private readonly frown = new Spring(140, 18);
  /** Where the pointer is, from -1 to 1 across and up the view. */
  readonly pointer = new THREE.Vector2();
  private offended?: { part: Part; until: number };

  constructor() {
    super();
    this.buildBody();
    this.buildHead();
    this.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
    });
  }

  /** Which part of the worm an object inside it belongs to. */
  partOf(object: THREE.Object3D): Part | undefined {
    for (let o: THREE.Object3D | null = object; o; o = o.parent) {
      if (o === this.head) return "head";
      const at = this.segments.indexOf(o as THREE.Mesh);
      if (at >= 0) return at as Part;
    }
    return undefined;
  }

  /** Someone turned off a part of it. It looks at that part, then lets it go. */
  offend(part: Part, seconds: number) {
    this.offended = { part, until: seconds + 1.6 };
  }

  /** Moves to the next pose. `calm` is for people who asked for less motion. */
  pose(seconds: number, dt: number, { levels, off, nod }: Hearing, calm: boolean) {
    const parts: Part[] = [0, 1, 2, 3, 4, "head"];
    for (const [i, part] of parts.entries()) {
      const level = levels.get(part) ?? 0;
      const rise = Math.max(0, level - (this.before.get(part) ?? 0));
      this.before.set(part, level);
      const spring = this.swell[i];
      if (rise > 0.07 && !calm) spring.push(rise * 4.2);
      // a part whose layer is off sags and stays still
      spring.to(off.has(part) ? -0.075 : calm ? 0 : level * 0.06, dt);
    }

    for (const [i, segment] of this.segments.entries()) {
      const s = THREE.MathUtils.clamp(this.swell[i].at, -0.12, 0.2);
      segment.scale.set(1 - s * 0.45, 1 + s, 1 - s * 0.45);
      // grow from the ground, not from the middle
      segment.position.copy(this.rest[i]);
      segment.position.y += s * THICK * 0.9 + (i > 2 ? Math.max(0, this.swell[i - 1].at) * 0.25 : 0);
    }

    const bob = nod === undefined || calm ? 0 : Math.sin(nod * Math.PI * 2);
    const own = THREE.MathUtils.clamp(this.swell[SEGMENTS].at, -0.1, 0.14);
    const [tx, ty, tz] = HEAD.turn;
    const lookX = this.look.x.at;
    this.head.rotation.set(tx + 0.04 * bob - this.look.y.at * 0.08, ty + lookX * 0.14, tz - own * 0.35);
    this.head.scale.set(1 - own * 0.3, 1 + own * 0.6, 1 - own * 0.3);
    this.head.position.y = HEAD.at[1] + 0.022 * bob + this.swell[SEGMENTS - 1].at * 0.5 + own * 0.35;
    this.poseFace(seconds, dt);
  }

  private poseFace(seconds: number, dt: number) {
    let [x, y] = [this.pointer.x * 0.8, this.pointer.y * 0.8];
    const cross = this.offended !== undefined && seconds < this.offended.until;
    if (this.offended && cross) {
      const at =
        this.offended.part === "head" ? new THREE.Vector3(HEAD.at[0], 4, 0) : this.rest[this.offended.part];
      [x, y] = [THREE.MathUtils.clamp((at.x - HEAD.at[0]) * 0.8, -1, 1), at.y > HEAD.at[1] ? 1 : -1];
    }
    this.look.x.to(x, dt);
    this.look.y.to(y, dt);
    this.frown.to(cross ? 1 : 0, dt);
    for (const [i, pupil] of this.pupils.entries()) {
      const side = i ? 1 : -1;
      const [px, py] = [0.1 - side * 0.1 + this.look.x.at * 0.34, -0.14 + this.look.y.at * 0.3];
      const { size } = EYES;
      pupil.position.set(px * size, py * size, Math.sqrt(Math.max(0, 1 - px * px - py * py)) * size * 0.96);
      pupil.rotation.set(-Math.asin(py), Math.asin(px), 0);
    }
    if (this.brow) {
      this.brow.position.y = -0.075 * this.frown.at;
      this.brow.rotation.z = 0.05 * this.frown.at;
    }
  }

  private buildBody() {
    const line = path(...SPINE);
    for (let i = 0; i < SEGMENTS; i++) {
      // segments overlap, so they look pressed together
      const [from, to] = [(i - 0.09) / SEGMENTS, (i + 1.09) / SEGMENTS];
      const part = path(
        ...Array.from({ length: 9 }, (_, k) => {
          const u = THREE.MathUtils.clamp(from + ((to - from) * k) / 8, 0, 1);
          return line.getPointAt(u).toArray() as Point;
        }),
      );
      const size = THICK * (0.8 + 0.2 * Math.min(1, i / 1.5)) * (i === SADDLE ? 1.07 : 1);
      // rows bunch up at the ends, where the clay turns in
      const bunch = (u: number) => (1 - Math.cos(Math.PI * u)) / 2;
      const bunched = Object.assign(Object.create(part), {
        getPointAt: (u: number) => part.getPoint(bunch(u)),
      });
      const shape = roll(
        bunched,
        (u) => {
          const end = Math.abs(2 * bunch(u) - 1);
          return size * Math.max(0, 1 - end ** (i === 0 && u < 0.5 ? 2 : 2.7)) ** 0.45;
        },
        56,
        48,
      );
      knead(shape, i === SADDLE ? 0.012 : 0.028, 0.55, i);
      const middle = part.getPoint(0.5);
      shape.translate(-middle.x, -middle.y, -middle.z);
      const color = i === SADDLE ? CLAY.saddle : i % 2 ? CLAY.wormDeep : CLAY.worm;
      const mesh = put(this, shape, { color, ...SKIN });
      mesh.position.copy(middle);
      this.segments.push(mesh);
      this.rest.push(middle);
    }
  }

  private buildHead() {
    this.head.position.set(...HEAD.at);
    this.head.rotation.set(...HEAD.turn);
    this.add(this.head);
    const skull = ball(40);
    skull.scale(...HEAD.size);
    skull.computeVertexNormals();
    put(this.head, knead(skull, 0.022, 0.6, 4), { color: CLAY.worm, ...SKIN });
    this.buildFace();
    this.buildPhones();
  }

  private buildFace() {
    const { size, apart, up } = EYES;
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(side * apart, up, front(apart, up) - size * 0.36);
      eye.rotation.y = side * 0.1;
      this.head.add(eye);
      put(eye, ball(20), { color: CLAY.white, roughness: 0.22, worked: 0.12 }).scale.setScalar(size);
      const pupil = put(eye, ball(12), { color: CLAY.black, roughness: 0.12, worked: 0 });
      pupil.scale.set(size * 0.3, size * 0.3, size * 0.13);
      this.pupils.push(pupil);
    }

    const y = up + size * 0.78;
    const z = front(apart, up) + size * 0.45;
    const wide = apart + size * 0.95;
    const brow = path(
      [-wide, y - 0.02, z - 0.14],
      [-wide * 0.4, y, z],
      [wide * 0.4, y, z],
      [wide, y - 0.02, z - 0.14],
    );
    const thick = (u: number) => 0.11 * (1 - Math.abs(2 * u - 1) ** 5) ** 0.5;
    this.brow = put(this.head, knead(roll(brow, thick, 40, 20), 0.02, 0.2), { color: CLAY.soilDark });

    const nose = ball(20);
    nose.scale(0.24, 0.19, 0.2);
    nose.computeVertexNormals();
    const low = up - size * 1.25;
    const stuck = put(this.head, knead(nose, 0.012, 0.25, 8), { color: CLAY.nose, roughness: 0.42 });
    stuck.position.set(0, low, front(0, low) + 0.08);
  }

  /** Big old studio headphones, with domed cups and a curly lead. */
  private buildPhones() {
    const [w, h] = HEAD.size;
    const { size, up, band } = PHONES;
    const shell = { color: CLAY.phones, roughness: 0.5 };
    const arch = Array.from({ length: 13 }, (_, i): Point => {
      const a = Math.PI * (i / 12);
      const flat = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8;
      return [flat * (w + size * 0.18), up + Math.sin(a) ** 0.9 * (h - up + band * 1.1), 0];
    });
    const strap = roll(path(...arch), () => band, 80, 20).scale(1, 1, 1.9);
    strap.computeVertexNormals();
    // leaning back a little keeps it clear of the eyes
    put(this.head, knead(strap, 0.012, 0.3), shell).rotation.x = -0.12;

    for (const side of [-1, 1]) {
      const cup = new THREE.Group();
      cup.position.set(side * w * 0.93, up, 0);
      cup.rotation.set(0, side * -0.12, side * -0.05);
      this.head.add(cup);
      const pad = new THREE.TorusGeometry(size * 0.66, size * 0.33, 20, 44).rotateY(Math.PI / 2);
      put(cup, knead(pad, 0.014, 0.25, side), { color: CLAY.pad, roughness: 0.72 });
      const deep = side * size * 0.92;
      const dome = roll(
        path([0, 0, 0], [deep * 0.5, 0, 0], [deep, 0, 0]),
        (u) => size * Math.max(0, 1 - u ** 2.2) ** 0.45,
        44,
        44,
      );
      put(cup, knead(dome, 0.012, 0.3, side + 3), shell);
      const badge = ball(12);
      badge.scale(size * 0.1, size * 0.36, size * 0.36);
      badge.computeVertexNormals();
      put(cup, knead(badge, 0.006, 0.2), { color: CLAY.badge, roughness: 0.45 }).position.x = deep * 0.97;
    }

    const lead = path(
      [-w - 0.1, up - size * 0.9, 0],
      [-w - 0.35, up - 1.2, -0.2],
      [-w - 0.1, up - 1.9, -0.6],
    );
    const turns = 15;
    const curl = Array.from({ length: turns * 10 + 1 }, (_, i): Point => {
      const u = i / (turns * 10);
      const at = lead.getPointAt(u);
      const a = u * turns * Math.PI * 2;
      const wide = 0.075 * Math.min(1, u * 9);
      return [at.x + Math.cos(a) * wide, at.y, at.z + Math.sin(a) * wide];
    });
    const wire = roll(path(...curl), () => 0.03, turns * 14, 8);
    put(this.head, wire, { color: CLAY.pad, roughness: 0.5, worked: 0.3 }).name = "lead";
  }
}

/** The front of the head at a point across and up it. */
function front(x: number, y: number) {
  const [w, h, d] = HEAD.size;
  return d * Math.sqrt(Math.max(0, 1 - (x / w) ** 2 - (y / h) ** 2));
}

function put(parent: THREE.Object3D, shape: THREE.BufferGeometry, options: ClayOptions) {
  const mesh = new THREE.Mesh(shape, clay({ puppet: true, ...options }));
  parent.add(mesh);
  return mesh;
}
