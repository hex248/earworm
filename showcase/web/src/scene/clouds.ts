import * as THREE from "three";
import { CLAY } from "../look";
import { ball, knead } from "../model/shapes";
import { clay } from "../render/clay";

/** Clouds leave past this far to the right, and come back as far to the left. */
const EDGE = 15;

/** Where each cloud starts, its height and size, and how many units a second it drifts. */
const SKY = [
  { x: -11, y: 7.35, size: 0.6, speed: 0.2 },
  { x: -4.4, y: 7, size: 0.85, speed: 0.28 },
  { x: 3.4, y: 7.4, size: 0.55, speed: 0.17 },
  { x: 9.2, y: 7.05, size: 0.75, speed: 0.24 },
];

const PUFFS = [
  [-0.85, -0.12, 0.46],
  [-0.2, 0.16, 0.62],
  [0.5, 0.02, 0.52],
  [1.05, -0.16, 0.34],
];

/** Clay clouds that an animator nudges along between shots. */
export class Clouds extends THREE.Group {
  constructor() {
    super();
    for (const [i, { y, size }] of SKY.entries()) {
      const cloud = new THREE.Group();
      for (const [x, up, r] of PUFFS) {
        const puff = ball(16);
        puff.scale(r * 1.15, r, 0.22);
        puff.computeVertexNormals();
        const shape = knead(puff, 0.03, 0.4, x + i);
        const mesh = new THREE.Mesh(shape, clay({ color: CLAY.cloud, glow: 0.12, puppet: true }));
        mesh.position.set(x, up, x * 0.05);
        cloud.add(mesh);
      }
      cloud.position.set(0, y, -4 - i * 0.6);
      // every other one is turned round, so they don't look like copies
      cloud.scale.set(size, size, size);
      cloud.rotation.y = i % 2 ? Math.PI : 0;
      this.add(cloud);
    }
    this.pose(0);
  }

  pose(seconds: number) {
    for (const [i, cloud] of this.children.entries()) {
      const { x, y, speed } = SKY[i];
      cloud.position.x = ((x + seconds * speed + EDGE) % (EDGE * 2)) - EDGE;
      cloud.position.y = y + 0.05 * Math.sin(seconds * 0.7 + i * 2);
      cloud.rotation.z = 0.03 * Math.sin(seconds * 0.9 + i * 1.7);
    }
  }
}
