/** Quantanite.com palette. Edit colors here. */
export const COLORS = {
  bg: "#0b0a10",
  card: "#181620",
  magenta: "#E41D8A",
  pink: "#ff3da0",
  deepPink: "#E63167",
  navy: "#032970",
  blue: "#0e43ee",
  cyan: "#00abfd",
  white: "#FFFFFF",
  body: "#e8e8e8",
  muted: "#a7a7b4",
} as const;

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

/** Frame ranges at 30fps. Total 1800 frames = 60 seconds. */
export const SCENES = {
  title: { from: 0, duration: 180 },
  job: { from: 180, duration: 300 },
  pipeline: { from: 480, duration: 900 },
  infra: { from: 1380, duration: 300 },
  close: { from: 1680, duration: 120 },
} as const;

export const TOTAL_FRAMES = 1800;
