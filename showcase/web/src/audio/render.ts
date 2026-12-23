import type { Settings } from "../settings";
import type { About, Clip } from "./engine";
import type { Layer } from "./layer";
import type { Job, Played } from "./render.worker";

export interface Rendered {
  about: About;
  /** In the order of `about.layers`. */
  layers: Layer[];
}

/** Plays a piece's parts in parallel, then mixes them. */
export async function render(
  module: WebAssembly.Module,
  piece: number,
  settings: Settings,
  pack: Clip[],
  signal?: AbortSignal,
): Promise<Rendered> {
  const count = Math.max(1, Math.min(6, navigator.hardwareConcurrency - 1));
  const workers = Array.from({ length: count }, () => new Seat());
  const stopped = new Promise<never>((_, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  const work = async () => {
    const mixer = workers[0];
    const open = { kind: "open", module, piece, settings } as const;
    const about = await mixer.ask<About>(open);
    const clips = choose(pack, about);
    const parts: Played[] = [];
    let next = 0;
    await Promise.all(
      workers.slice(0, about.parts.length).map(async (worker) => {
        if (worker !== mixer) await worker.ask(open);
        await worker.ask({ kind: "load", clips });
        while (next < about.parts.length) {
          const part = next++;
          parts[part] = await worker.ask<Played>({ kind: "play", part });
        }
      }),
    );
    const layers = await mixer.ask<Layer[]>(
      { kind: "mix", parts },
      parts.map((p) => p.samples.buffer as ArrayBuffer),
    );
    return { about, layers };
  };
  try {
    signal?.throwIfAborted();
    return await Promise.race([work(), stopped]);
  } finally {
    for (const worker of workers) worker.close();
  }
}

/** The recordings one version plays. A pack holds enough for every version, which is too much to send around. */
function choose(pack: Clip[], { uses }: About) {
  const byRecording = new Map(pack.map((clip) => [clip.recording, clip]));
  return uses.map(({ recording, frames }) => {
    const clip = byRecording.get(recording);
    if (!clip) throw Error(`The pack has no recording ${recording}`);
    const kept = Math.min(frames, clip.frames);
    if (clip.samples.length < kept * 2) throw Error(`Recording ${recording} is cut too short`);
    return { ...clip, samples: clip.samples.slice(0, kept * 2) };
  });
}

/** A worker that does one job at a time. */
class Seat {
  private readonly worker = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" });

  ask<T>(job: Job, move: Transferable[] = []) {
    return new Promise<T>((resolve, reject) => {
      this.worker.onmessage = ({ data }) =>
        "error" in data ? reject(Error(data.error)) : resolve(data.value);
      this.worker.onerror = (event) => reject(Error(event.message));
      this.worker.postMessage(job, move);
    });
  }

  close() {
    this.worker.terminate();
  }
}
