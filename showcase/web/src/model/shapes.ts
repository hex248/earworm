import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { noise } from "./noise";

export type Point = [number, number, number];

/** A grid of points joined into a surface. `wrap` joins the last column to the first. */
export function sheet(rows: Point[][], wrap = false) {
  const across = rows[0].length;
  const positions = new Float32Array(rows.flat(2));
  const index: number[] = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < across - (wrap ? 0 : 1); c++) {
      const [a, b] = [r * across + c, r * across + ((c + 1) % across)];
      index.push(a, b, a + across, b, b + across, a + across);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A clay roll along a path. `radius` gets the distance along it, from 0 to 1. */
export function roll(
  path: THREE.Curve<THREE.Vector3>,
  radius: (u: number) => number,
  along = 48,
  around = 28,
) {
  const frames = path.computeFrenetFrames(along, false);
  const rows: Point[][] = [];
  for (let i = 0; i <= along; i++) {
    const u = i / along;
    const at = path.getPointAt(u);
    const r = Math.max(radius(u), 0.0005);
    rows.push(
      Array.from({ length: around }, (_, k) => {
        const a = (k / around) * Math.PI * 2;
        const p = at
          .clone()
          .addScaledVector(frames.normals[i], Math.cos(a) * r)
          .addScaledVector(frames.binormals[i], Math.sin(a) * r);
        return p.toArray() as Point;
      }),
    );
  }
  return sheet(rows, true);
}

export function path(...points: Point[]) {
  return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
}

export function ball(detail = 24) {
  const sphere = new THREE.IcosahedronGeometry(1, detail);
  sphere.deleteAttribute("uv");
  sphere.deleteAttribute("normal");
  const joined = mergeVertices(sphere, 1e-5);
  joined.computeVertexNormals();
  return joined;
}

/** Pushes a surface in and out along its normals, so no outline is perfect. `size` is one lump's width. */
export function knead(geometry: THREE.BufferGeometry, amount: number, size: number, seed = 0) {
  const at = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i) / size + seed * 17.3, at.getY(i) / size + seed * 5.1, at.getZ(i) / size];
    const push = amount * (noise(x, y, z) + 0.4 * noise(x * 2.3, y * 2.3, z * 2.3));
    at.setXYZ(
      i,
      at.getX(i) + normal.getX(i) * push,
      at.getY(i) + normal.getY(i) * push,
      at.getZ(i) + normal.getZ(i) * push,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}
