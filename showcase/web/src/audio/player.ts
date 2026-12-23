import type { PieceInfo } from "../pieces";
import { AS_WRITTEN, type Settings, same } from "../settings";
import type { Clip } from "./engine";
import { loadPack } from "./pack";
import { RATE } from "./rate";
import { type Rendered, render } from "./render";

/** Seconds. */
const FADE = 0.25;
/** The full mix and the layers sound the same, so swapping them only has to avoid a click. */
const SWAP = 0.04;
/** Two versions of a piece sound different, so one has to melt into the other. */
const MELT = 0.2;
const VOLUME = 0.85;

/** One version of a piece, looping: the MP3 of its full mix, or its rendered layers. */
interface Take {
  settings: Settings;
  /** The audio clock's time at the start of the loop, and how long the loop is. */
  began: number;
  seconds: number;
  out: GainNode;
  sources: AudioBufferSourceNode[];
  /** Each layer's volume, and its loudness through the loop. */
  layers?: Map<string, { gain: GainNode; level: Float32Array }>;
}

interface Playing {
  piece: PieceInfo;
  take: Take;
  /** What the visitor asked for, which differs from the take's until it has been rendered. */
  settings: Settings;
  clips?: Promise<Clip[]>;
  stop: AbortController;
  rendering?: AbortController;
  failed: boolean;
}

/**
 * Plays one piece at a time, on a loop. A piece starts from an MP3 of its full mix, then swaps to layers
 * rendered in this browser once they are ready, which is when fading a layer can be heard.
 */
export class Player {
  private readonly context = new AudioContext({ sampleRate: RATE, latencyHint: "interactive" });
  private readonly volume = this.context.createGain();
  private readonly module = WebAssembly.compileStreaming(fetch("/pieces/render.wasm"));
  private readonly silenced = new Set<string>();
  private now?: Playing;
  private asked = 0;
  /** Called when anything a page shows about playback changes. */
  onchange = () => {};

  constructor() {
    this.volume.gain.value = VOLUME;
    this.volume.connect(this.context.destination);
    // failures are reported when a render needs the module
    this.module.catch(() => {});
  }

  get piece() {
    return this.now?.piece;
  }

  get settings() {
    return this.now?.settings ?? AS_WRITTEN;
  }

  get state(): "stopped" | "starting" | "changing" | "failed" | "ready" {
    const { now } = this;
    if (!now) return "stopped";
    if (now.rendering) return now.take.layers ? "changing" : "starting";
    return now.failed ? "failed" : "ready";
  }

  /** How far through the loop it is, from 0 to 1. */
  get progress() {
    if (!this.now) return 0;
    return progress(this.now.take, this.context.currentTime - (this.context.outputLatency || 0));
  }

  isOn(layer: string) {
    return !this.silenced.has(layer);
  }

  /** How loud a layer is right now, from 0 to 1, or undefined before it has been rendered. */
  level(layer: string) {
    const found = this.now?.take.layers?.get(layer);
    if (!found) return undefined;
    return this.isOn(layer) ? found.level[Math.floor(this.progress * found.level.length)] : 0;
  }

  /** Call from a click or key press the first time, because browsers don't allow sound before one. */
  async play(piece: PieceInfo) {
    const mine = ++this.asked;
    const resumed = this.context.resume();
    const [manifest, bytes] = await Promise.all([
      fetch(`/pieces/${piece.file}.json`).then(
        (r) => r.json() as Promise<{ loop_start: number; loop_end: number }>,
      ),
      fetch(`/pieces/${piece.file}.mp3`).then((r) => r.arrayBuffer()),
    ]);
    const buffer = await this.context.decodeAudioData(bytes);
    await resumed;
    if (mine !== this.asked) return;
    this.fadeOut();
    this.silenced.clear();

    const { loop_start, loop_end } = manifest;
    const out = this.output();
    const began = this.context.currentTime + 0.05;
    const source = this.loop(buffer, out, loop_start, loop_end);
    source.start(began, loop_start);
    out.gain.value = 1;
    const seconds = loop_end - loop_start;
    const take: Take = { settings: AS_WRITTEN, began, seconds, out, sources: [source] };
    const now = { piece, take, settings: AS_WRITTEN, stop: new AbortController(), failed: false };
    this.now = now;
    await this.render(now);
  }

  /** Renders the piece again with these settings, then swaps to it at the same point in the music. */
  async change(settings: Settings) {
    const { now } = this;
    if (!now || same(settings, now.settings)) return;
    now.settings = settings;
    now.rendering?.abort();
    now.rendering = undefined;
    if (now.take.layers && same(settings, now.take.settings)) this.onchange();
    else await this.render(now);
  }

  /** Fades a layer out or back in. */
  toggle(layer: string) {
    if (!this.silenced.delete(layer)) this.silenced.add(layer);
    const gain = this.now?.take.layers?.get(layer)?.gain.gain;
    gain?.setTargetAtTime(this.isOn(layer) ? 1 : 0, this.context.currentTime, FADE / 3);
    this.onchange();
  }

  /** Turns the music off and forgets which layers were off. */
  stop() {
    // a piece that's still loading is no longer wanted either
    this.asked++;
    this.fadeOut();
    this.silenced.clear();
    this.onchange();
  }

  private async render(now: Playing) {
    const { piece, settings } = now;
    const mine = new AbortController();
    now.rendering = mine;
    now.failed = false;
    this.onchange();
    const signal = AbortSignal.any([mine.signal, now.stop.signal]);
    try {
      now.clips ??= loadPack(`/pieces/${piece.file}`, now.stop.signal);
      const rendered = await render(await this.module, piece.at, settings, await now.clips, signal);
      signal.throwIfAborted();
      this.swap(now, settings, rendered);
    } catch (error) {
      if (signal.aborted) return;
      console.error("Couldn't render the layers.", error);
      // what was playing carries on, and choosing again tries the download again
      now.clips = undefined;
      now.settings = now.take.settings;
      now.failed = true;
    }
    now.rendering = undefined;
    this.onchange();
  }

  private swap(now: Playing, settings: Settings, { about, layers }: Rendered) {
    const old = now.take;
    const out = this.output();
    const sources: AudioBufferSourceNode[] = [];
    const faders: Take["layers"] = new Map();
    for (const [i, { left, right, level }] of layers.entries()) {
      const buffer = this.context.createBuffer(2, left.length, RATE);
      buffer.copyToChannel(left, 0);
      buffer.copyToChannel(right, 1);
      const gain = this.context.createGain();
      gain.gain.value = this.isOn(about.layers[i]) ? 1 : 0;
      gain.connect(out);
      sources.push(this.loop(buffer, gain, 0, about.seconds));
      faders.set(about.layers[i], { gain, level });
    }
    // filling the buffers takes a while, so the moment to swap is only chosen now
    const start = this.context.currentTime + 0.1;
    const offset = progress(old, start) * about.seconds;
    for (const source of sources) source.start(start, offset);
    const fade = same(settings, old.settings) ? SWAP : MELT;
    out.gain.setValueAtTime(0, start);
    out.gain.linearRampToValueAtTime(1, start + fade);
    old.out.gain.setValueAtTime(1, start);
    old.out.gain.linearRampToValueAtTime(0, start + fade);
    end(old, start + fade);
    now.take = { settings, began: start - offset, seconds: about.seconds, out, sources, layers: faders };
  }

  /** A silent output for one take. */
  private output() {
    const out = this.context.createGain();
    out.gain.value = 0;
    out.connect(this.volume);
    return out;
  }

  private loop(buffer: AudioBuffer, to: AudioNode, loopStart: number, loopEnd: number) {
    const source = this.context.createBufferSource();
    Object.assign(source, { buffer, loop: true, loopStart, loopEnd });
    source.connect(to);
    return source;
  }

  private fadeOut() {
    const old = this.now;
    if (!old) return;
    old.stop.abort();
    const { currentTime } = this.context;
    old.take.out.gain.cancelScheduledValues(currentTime);
    old.take.out.gain.setTargetAtTime(0, currentTime, FADE / 3);
    end(old.take, currentTime + FADE * 4);
    this.now = undefined;
  }
}

/** How far through its loop a take is at a time on the audio clock, from 0 to 1. */
function progress({ began, seconds }: Take, time: number) {
  return ((((time - began) / seconds) % 1) + 1) % 1;
}

/** Stops a take for good, which frees its memory. */
function end({ sources, out }: Take, time: number) {
  sources[0].onended = () => out.disconnect();
  for (const source of sources) source.stop(time);
}
