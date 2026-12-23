import * as THREE from "three";

/** Dusk outside, with the bulb doing most of the work. */
export const LAMPLIT = { sky: "#1f3f66", key: 210, fill: 0.62, cool: 210, lamp: 74 };

/** Studio lights: a warm one at the front left, a dim cool sky, and a cool one from the right. */
export function lights({ key: keyPower, fill: fillPower, cool: coolPower }: typeof LAMPLIT) {
  const rig = new THREE.Group();
  const key = new THREE.SpotLight("#ffd3a1", keyPower, 40, 0.6, 1, 1.9);
  key.position.set(-6.5, 8.2, 12.5);
  key.target.position.set(0.1, 1.9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 8;
  key.shadow.camera.far = 30;
  key.shadow.radius = 7;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  const fill = new THREE.HemisphereLight("#7f9fd6", "#6e3826", fillPower);
  const cool = new THREE.SpotLight("#7ea6ff", coolPower, 40, 0.5, 1, 1.9);
  cool.position.set(10, 5, 9);
  cool.target.position.set(1, 2.2, 0);
  rig.add(key, key.target, fill, cool, cool.target);
  return rig;
}
