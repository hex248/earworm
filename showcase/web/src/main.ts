import * as THREE from "three";
import { Player } from "./audio/player";
import { LOOK } from "./look";
import { type Part, PIECES } from "./pieces";
import { prepareClay, setPose } from "./render/clay";
import { Stage } from "./render/stage";
import { burrow, lamp } from "./scene/burrow";
import { Clouds } from "./scene/clouds";
import { LAMPLIT, lights } from "./scene/lights";
import { type Hearing, Worm } from "./scene/worm";
import { AS_WRITTEN, choicesFor, type Settings } from "./settings";
import { highlight, sourceOf } from "./source";

const find = <T extends Element>(selector: string) => document.querySelector(selector) as T;
const canvas = find<HTMLCanvasElement>("canvas");
const player = new Player();
const stage = new Stage(canvas);
prepareClay(stage.renderer);
canvas.addEventListener("webglcontextrestored", () => prepareClay(stage.renderer));
const worm = new Worm();
const clouds = new Clouds();
const bulb = lamp(LAMPLIT.lamp);
worm.position.set(0, -0.07, -0.75);
stage.scene.add(burrow(LAMPLIT.sky), clouds, bulb, worm, lights(LAMPLIT));

const calm = matchMedia("(prefers-reduced-motion: reduce)");
let last = -1;
let seconds = 0;
/** Whether any of the set is on screen. There's no need to draw it behind the code. */
let seen = true;
new IntersectionObserver(([entry]) => {
  seen = entry.isIntersecting;
}).observe(canvas);

function resize() {
  const { clientWidth: width, clientHeight: height } = canvas;
  // leaves room for the layers and settings before there are any, so the picture doesn't jump when a piece starts
  const row = player.piece ? 0 : 96;
  const covered = find<HTMLElement>("#controls").offsetHeight + row;
  // a tall, narrow page only has room for the worm, so it's centred on that and not the burrow
  const target = new THREE.Vector3(width < height ? -0.55 : 0, 3.05, 0);
  // enough to clear the floor without losing the sky
  stage.frame(width, height, {
    target,
    from: new THREE.Vector3(0.2, 1.05, 18.6),
    wide: 6.2,
    covered: covered * 0.8,
  });
  last = -1;
}
window.addEventListener("resize", resize);

function hear(): Hearing {
  const levels = new Map<Part, number>();
  const off = new Set<Part>();
  const { piece } = player;
  if (!piece) return { levels, off };
  for (const [layer, part] of Object.entries(piece.parts)) {
    if (!player.isOn(layer)) off.add(part);
    levels.set(part, player.level(layer) ?? 0);
  }
  const nod = ((player.progress * piece.beats) / piece.nod) % 1;
  return { levels, off, nod };
}

function show(pose: number) {
  const dt = last < 0 ? 0 : (pose - last) / LOOK.posesPerSecond;
  last = pose;
  seconds = pose / LOOK.posesPerSecond;
  worm.pose(seconds, dt, hear(), calm.matches);
  if (!calm.matches) {
    setPose(pose);
    clouds.pose(seconds);
    bulb.rotation.z = 0.035 * Math.sin(seconds * 1.3);
  }
  stage.render(calm.matches ? 0 : pose);
}

stage.renderer.setAnimationLoop((now) => {
  const pose = Math.floor((now / 1000) * LOOK.posesPerSecond);
  if (pose !== last && seen) show(pose);
});

function toggle(layer: string) {
  const part = player.piece?.parts[layer];
  if (part === undefined) return;
  player.toggle(layer);
  if (!player.isOn(layer)) worm.offend(part, seconds);
}

const ray = new THREE.Raycaster();
/** Where the pointer is on the set, from -1 to 1 across and up. */
function place(event: MouseEvent) {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  return new THREE.Vector2(
    ((event.clientX - left) / width) * 2 - 1,
    1 - ((event.clientY - top) / height) * 2,
  );
}

/** The layer of the segment under the pointer. */
function layerUnder(event: MouseEvent) {
  ray.setFromCamera(place(event), stage.camera);
  const hit = ray.intersectObject(worm, true)[0];
  const part = hit && worm.partOf(hit.object);
  return Object.entries(player.piece?.parts ?? {}).find(([, p]) => p === part)?.[0];
}

window.addEventListener("pointermove", (event) => {
  worm.pointer.copy(place(event)).clampScalar(-1, 1);
  if (event.target === canvas) canvas.style.cursor = layerUnder(event) ? "pointer" : "";
});
canvas.addEventListener("click", (event) => {
  const layer = layerUnder(event);
  if (layer) toggle(layer);
});

function button(label: string, pressed: boolean, act: () => void) {
  const node = document.createElement("button");
  node.textContent = label;
  node.setAttribute("aria-pressed", String(pressed));
  node.addEventListener("click", act);
  return node;
}

async function choose(piece: (typeof PIECES)[number]) {
  if (player.piece === piece) return player.stop();
  find("#status").textContent = "Loading";
  try {
    await player.play(piece);
  } catch (error) {
    console.error(error);
    find("#status").textContent = `Couldn't load ${piece.title}. Check your connection and try again.`;
  }
}

let shown = "";
/** Shows the source of the piece that's playing, or of the first before any has been picked. */
function showCode() {
  const piece = player.piece ?? PIECES[0];
  const { source, line } = sourceOf(piece, player.settings);
  if (source === shown) return;
  shown = source;
  find("#code-title").textContent = piece.title;
  find("#code code").replaceChildren(highlight(source, line));
}

const SETTING_NAMES: Record<keyof Settings, string> = { tempo: "Tempo", up: "Key", room: "Room" };
const pickers = new Map<keyof Settings, HTMLSelectElement>();
let pickersFor: (typeof PIECES)[number] | undefined;
/** Lists of settings are only rebuilt for another piece, because rebuilding one would close it. */
function showSettings() {
  const { piece } = player;
  if (piece !== pickersFor) {
    pickersFor = piece;
    pickers.clear();
    const labels = Object.entries(piece ? choicesFor(piece) : {}).map(([key, choices]) => {
      const setting = key as keyof Settings;
      const select = document.createElement("select");
      select.append(...choices.map(({ value, label }) => new Option(label, String(value))));
      select.addEventListener("change", () =>
        player.change({ ...player.settings, [setting]: Number(select.value) }),
      );
      pickers.set(setting, select);
      const label = document.createElement("label");
      label.append(SETTING_NAMES[setting], select);
      return label;
    });
    find("#settings").replaceChildren(...labels);
  }
  for (const [setting, select] of pickers) {
    select.value = String(player.settings[setting]);
    select.parentElement?.classList.toggle("changed", player.settings[setting] !== AS_WRITTEN[setting]);
  }
}

const STATUS = {
  stopped: "Pick a piece",
  starting: "Playing. The layers are still being rendered",
  changing: "Rendering your changes",
  failed: "Couldn't render that. Pick a setting to try again.",
  ready: "Click a segment of the worm to fade its layer",
};

function showControls() {
  showCode();
  showSettings();
  const { piece } = player;
  const focused = document.activeElement?.textContent;
  find("#pieces").replaceChildren(...PIECES.map((p) => button(p.title, p === piece, () => choose(p))));
  find("#layers").replaceChildren(
    ...Object.keys(piece?.parts ?? {}).map((l) => button(l, player.isOn(l), () => toggle(l))),
  );
  for (const node of document.querySelectorAll("button")) if (node.textContent === focused) node.focus();
  find("#status").textContent = STATUS[player.state];
}
player.onchange = showControls;
showControls();
// the controls grow when their buttons wrap or a piece's layers appear
new ResizeObserver(resize).observe(find("#controls"));

if (import.meta.env.DEV) {
  /** Stops the animation and draws one pose. */
  const hold = (pose: number) => {
    stage.renderer.setAnimationLoop(null);
    show(pose);
  };
  Object.assign(window, { probe: { stage, worm, player, show: hold } });
}
