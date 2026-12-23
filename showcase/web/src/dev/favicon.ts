import * as THREE from "three";
import { prepareClay } from "../render/clay";
import { Stage } from "../render/stage";
import { LAMPLIT, lights } from "../scene/lights";
import { Worm } from "../scene/worm";

const SIZE = 1024;
/** Units across the picture. The headphones are the widest part. */
const WIDE = 3.1;
const AWAY = 18;

/** Draws the worm's head from straight on, for `scripts/favicon.ts` to cut out with its outline. */
function draw() {
  const canvas = document.querySelector("canvas") as HTMLCanvasElement;
  const stage = new Stage(canvas);
  prepareClay(stage.renderer);
  const worm = new Worm();
  worm.pose(0, 0, { levels: new Map(), off: new Set() }, true);
  for (const part of worm.children) part.visible = part === worm.head;
  worm.head.rotation.set(0, 0, 0);
  const lead = worm.head.getObjectByName("lead");
  if (lead) lead.visible = false;
  // brighter than the burrow, because it's seen very small
  stage.scene.add(worm, lights({ ...LAMPLIT, key: 460, fill: 2.4 }));

  const target = worm.head.position.clone();
  stage.focus.copy(target);
  stage.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(WIDE / 2 / AWAY));
  stage.frame(SIZE, SIZE, { target, from: new THREE.Vector3(0, 0, AWAY), wide: WIDE, covered: 0 });
  stage.render(0);
  const picture = canvas.toDataURL();

  stage.scene.overrideMaterial = new THREE.MeshBasicMaterial();
  stage.renderer.setRenderTarget(null);
  stage.renderer.render(stage.scene, stage.camera);
  return { picture, outline: canvas.toDataURL() };
}

Object.assign(window, { draw });
