/** One unit is about 27 mm, so the worm's body is as thick as a real puppet's. */
export const LOOK = {
  /** New poses a second. Stop motion is shot on twos. */
  posesPerSecond: 12,
  /** Seconds an area of a puppet keeps its prints before it's touched again. */
  handledEvery: 5,
  /** How wide one repeat of the clay surface is, in units. A thumbprint is about a fifth of it. */
  clayTile: 2.6,
  maxPixelRatio: 1.75,
  exposure: 1.0,
  /** Thumbnail-sized lens: distance to the sharp plane, and how fast blur grows away from it. */
  blurPerUnit: 0.0011,
  maxBlur: 0.008,
  grain: 0.03,
  vignette: 0.42,
} as const;

/** Clay colours, as sampled from lit plasticine. */
export const CLAY = {
  soil: "#96583f",
  soilDark: "#6b3a2b",
  soilRed: "#a4573c",
  soilPale: "#c08a5c",
  cavity: "#a9694a",
  turf: "#43a63c",
  blade: "#5cc447",
  stone: "#8f8a80",
  stoneMoss: "#77795a",
  root: "#d1a273",
  worm: "#ee7f95",
  wormDeep: "#e36a86",
  saddle: "#f2a07c",
  nose: "#d4506f",
  phones: "#efe0bd",
  pad: "#4a2f2b",
  badge: "#3a9aa5",
  white: "#f4efe4",
  black: "#1b1617",
  cushion: "#3d3a45",
  cloud: "#eef2f0",
} as const;
