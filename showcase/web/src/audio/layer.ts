import { RATE } from "./rate";

/** How many times a second a layer's loudness is measured, for the worm to follow. */
export const LEVEL_RATE = 60;

/** One layer's loop, split for playback. */
export interface Layer {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
  /** Loudness through the loop, from 0 to 1 against the layer's own loudest moment. */
  level: Float32Array<ArrayBuffer>;
}

export function splitLayer(samples: Float32Array): Layer {
  const frames = samples.length / 2;
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const step = RATE / LEVEL_RATE;
  const level = new Float32Array(Math.ceil(frames / step));
  for (let i = 0; i < frames; i++) {
    left[i] = samples[i * 2];
    right[i] = samples[i * 2 + 1];
    level[Math.floor(i / step)] += left[i] ** 2 + right[i] ** 2;
  }
  let loudest = 1e-9;
  for (const power of level) loudest = Math.max(loudest, power);
  // the root of the root, because ears hear quiet notes as nearer to loud ones than they measure
  for (let i = 0; i < level.length; i++) level[i] = (level[i] / loudest) ** 0.3;
  return { left, right, level };
}
