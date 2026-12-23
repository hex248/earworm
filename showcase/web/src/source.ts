import type { PieceInfo } from "./pieces";
import { adjustment, type Settings } from "./settings";

const FILES = import.meta.glob<string>("../../../pieces/*/main.blood", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The Blood a piece is written in, with a visitor's changes added where it's finished. */
export function sourceOf(piece: PieceInfo, settings: Settings) {
  const source = FILES[`../../../pieces/${piece.file}/main.blood`];
  const line = adjustment(settings);
  return { source: line ? source.replace(FINISHED, `\n    ${line}$&`) : source, line };
}

/** The end of `pub fn piece`, which returns the piece. */
const FINISHED = /\n {4}piece\n}/;

/** In the order they are tried. A block of notes comes before a string, because both start with a quote. */
const TOKENS = [
  ["comment", /\/\/.*/],
  ["score", /"""[\s\S]*?"""/],
  ["string", /"(?:\\.|[^"\\\n])*"/],
  [
    "keyword",
    /\b(?:as|catch|const|continue|else|enum|fail|fails|false|fn|for|if|in|let|loop|match|mut|namespace|needs|priv|provide|pub|return|struct|true|try|while)\b/,
  ],
  ["type", /\.?\b[A-Z][A-Za-z0-9]*[a-z][A-Za-z0-9]*\b|\b(?:[iuf](?:32|64)|bool|str)\b/],
  ["number", /\b\d[\d_]*(?:\.\d+)?\b/],
] as const;
const ANY = new RegExp(TOKENS.map(([name, { source }]) => `(?<${name}>${source})`).join("|"), "g");

/** Source as text and coloured spans. `line` is marked as the visitor's own. */
export function highlight(source: string, line?: string): Node {
  if (line) {
    const at = source.indexOf(line);
    const mark = document.createElement("mark");
    mark.append(highlight(line));
    const whole = document.createDocumentFragment();
    whole.append(highlight(source.slice(0, at)), mark, highlight(source.slice(at + line.length)));
    return whole;
  }
  const out = document.createDocumentFragment();
  let from = 0;
  for (const match of source.matchAll(ANY)) {
    out.append(source.slice(from, match.index));
    const span = document.createElement("span");
    span.className = TOKENS.find(([name]) => match.groups?.[name] !== undefined)?.[0] ?? "";
    span.textContent = match[0];
    out.append(span);
    from = match.index + match[0].length;
  }
  out.append(source.slice(from));
  return out;
}
