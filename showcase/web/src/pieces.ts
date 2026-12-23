/** Where a layer shows on the worm: a segment, counted from the tail, or the head. */
export type Part = 0 | 1 | 2 | 3 | 4 | "head";

export interface PieceInfo {
  /** Its file name, and its place in the renderer's list. */
  file: string;
  at: number;
  title: string;
  bpm: number;
  /** How many beats its loop lasts, and how many are in a bar. */
  beats: number;
  meter: number;
  /** Its key: a note, then a mode. */
  root: string;
  mode: string;
  /** How many beats one nod takes, so quick pieces don't make the worm frantic. */
  nod: number;
  /** Which part of the worm moves to each layer. */
  parts: Record<string, Part>;
}

export const PIECES: PieceInfo[] = [
  {
    file: "quarry",
    at: 0,
    title: "Mossback Quarry",
    bpm: 84,
    beats: 128,
    meter: 4,
    root: "D",
    mode: "major",
    nod: 1,
    parts: { pulse: 0, piano: 1, strings: 2, winds: 3, sparkle: 4, chip: "head" },
  },
  {
    file: "anvil_widow",
    at: 1,
    title: "Anvil Widow",
    bpm: 100,
    beats: 128,
    meter: 4,
    root: "F",
    mode: "phrygian",
    nod: 1,
    parts: { growl: 0, drums: 1, stalk: 2, strings: 3, brass: 4 },
  },
  {
    file: "lantern_ferry",
    at: 2,
    title: "Lantern Ferry",
    bpm: 144,
    beats: 192,
    meter: 6,
    root: "E♭",
    mode: "mixolydian",
    nod: 3,
    parts: { keel: 0, water: 1, bank: 2, lanterns: 3, ferry: 4 },
  },
  {
    file: "two_burglars_one_ladder",
    at: 3,
    title: "Two Burglars, One Ladder",
    bpm: 176,
    beats: 176,
    meter: 4,
    root: "B♭",
    mode: "major",
    nod: 2,
    parts: { wheels: 0, band: 1, mishaps: 2, lookout: 3, burglars: 4 },
  },
];
