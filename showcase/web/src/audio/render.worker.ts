import type { Settings } from "../settings";
import { type Clip, Engine } from "./engine";
import { splitLayer } from "./layer";

export type Job =
  | { kind: "open"; module: WebAssembly.Module; piece: number; settings: Settings }
  | { kind: "load"; clips: Clip[] }
  | { kind: "play"; part: number }
  | { kind: "mix"; parts: Played[] };

export interface Played {
  lufs: number;
  samples: Float32Array;
}

let engine: Engine;

self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    if (data.kind === "open") {
      engine = await Engine.open(data.module, data.piece, data.settings);
      reply(engine.about);
    } else if (data.kind === "load") {
      for (const clip of data.clips) engine.load(clip);
      reply(undefined);
    } else if (data.kind === "play") {
      const played = engine.play(data.part);
      reply(played, [played.samples]);
    } else {
      for (const part of data.parts) engine.take(part.lufs, part.samples);
      const layers = engine.mix().map(splitLayer);
      reply(
        layers,
        layers.flatMap((l) => [l.left, l.right, l.level]),
      );
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};

function reply(value: unknown, move: Float32Array[] = []) {
  self.postMessage({ value }, { transfer: move.map((samples) => samples.buffer as ArrayBuffer) });
}
