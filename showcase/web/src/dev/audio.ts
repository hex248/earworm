import type { Layer } from "../audio/layer";
import { loadPack } from "../audio/pack";
import { render } from "../audio/render";
import { AS_WRITTEN } from "../settings";

/** Renders one piece for `scripts/check-audio.ts` to compare with the native render. */
async function check(name: string, piece: number) {
  const module = await WebAssembly.compileStreaming(fetch("/pieces/render.wasm"));
  const began = performance.now();
  const clips = await loadPack(`/pieces/${name}`);
  const decoded = performance.now();
  const { about, layers } = await render(module, piece, AS_WRITTEN, clips);
  const done = performance.now();
  (window as unknown as { layers: Layer[] }).layers = layers;
  return { about, decodeMs: decoded - began, renderMs: done - decoded };
}

/** One layer as base64, because that's what crosses to the script quickly. */
function layer(at: number) {
  const { left, right } = (window as unknown as { layers: Layer[] }).layers[at];
  const both = new Float32Array(left.length * 2);
  for (let i = 0; i < left.length; i++) {
    both[i * 2] = left[i];
    both[i * 2 + 1] = right[i];
  }
  return new Uint8Array(both.buffer).toBase64();
}

Object.assign(window, { check, layer });
