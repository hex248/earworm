import type { PieceInfo } from "./pieces";

/** What a visitor can change about a piece. */
export interface Settings {
  /** Times the piece's own tempo. */
  tempo: number;
  /** Semitones from the piece's own key. */
  up: number;
  /** Times the size of its hall. */
  room: number;
}

export const AS_WRITTEN: Settings = { tempo: 1, up: 0, room: 1 };

export interface Choice {
  value: number;
  label: string;
}

const NOTES = ["C", "D♭", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const ROOMS: Choice[] = [
  { value: 0.4, label: "Tiny" },
  { value: 0.7, label: "Small" },
  { value: 1, label: "Medium" },
  { value: 1.4, label: "Large" },
  { value: 1.9, label: "Huge" },
];

/** The slowest tempo and the range of keys match `showcase/render/pieces.blood`, which decides what is packed. */
export function choicesFor(piece: PieceInfo): Record<keyof Settings, Choice[]> {
  const root = NOTES.indexOf(piece.root);
  return {
    tempo: [0.75, 0.875, 1, 1.125, 1.25].map((value) => ({
      value,
      label: `${Math.round(piece.bpm * value)} bpm`,
    })),
    // from the lowest to the highest
    up: Array.from({ length: 12 }, (_, i) => i - 5).map((value) => ({
      value,
      label: `${NOTES[(root + value + 12) % 12]} ${piece.mode}`,
    })),
    room: ROOMS,
  };
}

export function same(a: Settings, b: Settings) {
  return a.tempo === b.tempo && a.up === b.up && a.room === b.room;
}

/** The Blood that makes these changes, or nothing if there are none. */
export function adjustment({ tempo, up, room }: Settings) {
  const changes = [
    tempo !== AS_WRITTEN.tempo && `tempo: ${tempo}`,
    up !== AS_WRITTEN.up && `up: ${up}`,
    room !== AS_WRITTEN.room && `room: ${room}`,
  ].filter(Boolean);
  return changes.length ? `piece.adjust(${changes.join(", ")})` : undefined;
}
