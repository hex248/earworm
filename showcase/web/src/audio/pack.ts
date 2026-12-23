import type { Clip } from "./engine";
import { RATE } from "./rate";

interface Packed {
  recording: number;
  at: number;
  kept: number;
  frames: number;
  gain: number;
}

/** Decoders start at most this many frames late. */
const LATEST = 4096;

/** Downloads and decodes the recordings one piece plays. */
export async function loadPack(url: string, signal?: AbortSignal): Promise<Clip[]> {
  const [list, audio] = await Promise.all([
    fetch(`${url}.pack.json`, { signal }).then((r) => r.json() as Promise<Packed[]>),
    fetch(`${url}.pack.mp3`, { signal }).then((r) => r.arrayBuffer()),
  ]);
  const whole = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(audio);
  const left = whole.getChannelData(0);
  const right = whole.getChannelData(1);
  const start = marker(left);
  return list.map(({ recording, at, kept, frames, gain }) => {
    const samples = new Float32Array(kept * 2);
    for (let i = 0; i < kept; i++) {
      samples[i * 2] = (left[start + at + i] ?? 0) * gain;
      samples[i * 2 + 1] = (right[start + at + i] ?? 0) * gain;
    }
    return { recording, frames, samples };
  });
}

/** Finds the loud frame at the front of a pack, which shows how late the decoder starts. */
function marker(samples: Float32Array) {
  let best = 0;
  for (let i = 1; i < LATEST; i++) if (Math.abs(samples[i]) > Math.abs(samples[best])) best = i;
  return best;
}
