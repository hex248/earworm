import type { Settings } from "../settings";

/** The Blood renderer's exports. Handles are 64-bit, and every slice is a pointer and a length. */
interface Exports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors?(): void;
  blood_alloc(bytes: number, align: number): number;
  blood_free(ptr: number, bytes: number, align: number): void;
  piece_open(at: number, tempo: number, up: number, room: number): bigint;
  piece_about(handle: bigint, ptr: number, length: number): number;
  piece_clip(handle: bigint, recording: number, frames: number, ptr: number, length: number): number;
  piece_play(handle: bigint, part: number, ptr: number, length: number): number;
  piece_take(handle: bigint, lufs: number, ptr: number, length: number): void;
  piece_mix(handle: bigint): number;
  piece_layer(handle: bigint, layer: number, ptr: number, length: number): void;
}

export interface About {
  frames: number;
  seconds: number;
  parts: string[];
  layers: string[];
  /** The recordings it plays, and how many frames of each. */
  uses: { recording: number; frames: number }[];
}

/** One trimmed recording, ready to give to a renderer. */
export interface Clip {
  recording: number;
  frames: number;
  samples: Float32Array;
}

const ABOUT_BYTES = 32768;

/** One piece open in one copy of the renderer. */
export class Engine {
  readonly about: About;
  private constructor(
    private readonly wasm: Exports,
    private readonly handle: bigint,
  ) {
    this.about = this.withBytes(ABOUT_BYTES, (ptr) => {
      const length = wasm.piece_about(handle, ptr, ABOUT_BYTES);
      if (!length) throw Error("An instrument can't reach one of its notes");
      if (length > ABOUT_BYTES) throw Error("The piece's description is too long");
      return JSON.parse(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, ptr, length)));
    });
  }

  static async open(module: WebAssembly.Module, piece: number, { tempo, up, room }: Settings) {
    const wasm = (await WebAssembly.instantiate(module, {})).exports as unknown as Exports;
    wasm.__wasm_call_ctors?.();
    const handle = wasm.piece_open(piece, tempo, up, room);
    if (!handle) throw Error(`Couldn't open piece ${piece}`);
    return new Engine(wasm, handle);
  }

  load(clip: Clip) {
    this.withSamples(clip.samples, (ptr, length) =>
      this.wasm.piece_clip(this.handle, clip.recording, clip.frames, ptr, length),
    );
  }

  play(part: number) {
    let lufs = 0;
    const samples = this.read((ptr, length) => {
      lufs = this.wasm.piece_play(this.handle, part, ptr, length);
    });
    return { lufs, samples };
  }

  take(lufs: number, samples: Float32Array) {
    this.withSamples(samples, (ptr, length) => this.wasm.piece_take(this.handle, lufs, ptr, length));
  }

  /** Balances every part taken so far and returns the layers. */
  mix() {
    if (!this.wasm.piece_mix(this.handle)) throw Error("A part came out silent");
    return this.about.layers.map((_, i) =>
      this.read((ptr, length) => this.wasm.piece_layer(this.handle, i, ptr, length)),
    );
  }

  /** Reads one loop of stereo. The copy is needed because the memory is reused. */
  private read(fill: (ptr: number, length: number) => void) {
    const length = this.about.frames * 2;
    return this.withBytes(length * 4, (ptr) => {
      fill(ptr, length);
      return new Float32Array(this.wasm.memory.buffer, ptr, length).slice();
    });
  }

  private withSamples<T>(samples: Float32Array, use: (ptr: number, length: number) => T) {
    return this.withBytes(samples.byteLength, (ptr) => {
      new Float32Array(this.wasm.memory.buffer, ptr, samples.length).set(samples);
      return use(ptr, samples.length);
    });
  }

  private withBytes<T>(bytes: number, use: (ptr: number) => T) {
    const ptr = this.wasm.blood_alloc(bytes, 16) >>> 0;
    if (!ptr) throw Error("Out of memory");
    try {
      return use(ptr);
    } finally {
      this.wasm.blood_free(ptr, bytes, 16);
    }
  }
}
