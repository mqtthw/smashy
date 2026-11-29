// MADE BY tools/melee-disc/build-stages.mjs: don't edit by hand. Each legal stage as the game draws it (round 1044):
// a picture in public/outlines/melee/stages/ (not in the public copy) covering the game units left..right, bottom..top,
// lined up with the fighters' plane; sky: the colours along its top and bottom, for past its edges.
export type StageArt = { url: string; left: number; right: number; bottom: number; top: number; w: number; h: number; sky: [string, string]; movers?: Record<string, StageMover> };
/** A moving piece drawn on its own (round 1051: Fountain's side platforms), its picture covering left..right, bottom..top at rest. */
export type StageMover = { url: string; left: number; right: number; bottom: number; top: number };
export const STAGE_ART: Record<string, StageArt> = {
  "fd": {
    "url": "/outlines/melee/stages/fd.webp",
    "left": -250,
    "right": 250,
    "bottom": -145,
    "top": 195,
    "w": 2000,
    "h": 1360,
    "sky": [
      "#080f1c",
      "#040c1a"
    ]
  },
  "battlefield": {
    "url": "/outlines/melee/stages/battlefield.webp",
    "left": -230,
    "right": 230,
    "bottom": -115,
    "top": 205,
    "w": 1840,
    "h": 1280,
    "sky": [
      "#8aa7d8",
      "#9cb3df"
    ]
  },
  "yoshis": {
    "url": "/outlines/melee/stages/yoshis.webp",
    "left": -180,
    "right": 180,
    "bottom": -95,
    "top": 175,
    "w": 1440,
    "h": 1080,
    "sky": [
      "#add6f6",
      "#9ba3b7"
    ]
  },
  "fountain": {
    "url": "/outlines/melee/stages/fountain.webp",
    "left": -205,
    "right": 205,
    "bottom": -150,
    "top": 210,
    "w": 1640,
    "h": 1440,
    "sky": [
      "#4b588b",
      "#7c7c7c"
    ],
    "movers": {
      "fodLeft": {
        "url": "/outlines/melee/stages/fountain-fodLeft.webp",
        "left": -68,
        "right": -26,
        "bottom": -4,
        "top": 2
      },
      "fodRight": {
        "url": "/outlines/melee/stages/fountain-fodRight.webp",
        "left": 26,
        "right": 68,
        "bottom": -4,
        "top": 2
      }
    }
  },
  "dreamland": {
    "url": "/outlines/melee/stages/dreamland.webp",
    "left": -260,
    "right": 260,
    "bottom": -130,
    "top": 255,
    "w": 2080,
    "h": 1540,
    "sky": [
      "#82cbf1",
      "#87adc4"
    ]
  },
  "stadium": {
    "url": "/outlines/melee/stages/stadium.webp",
    "left": -235,
    "right": 235,
    "bottom": -115,
    "top": 185,
    "w": 1880,
    "h": 1200,
    "sky": [
      "#000000",
      "#1e1f26"
    ]
  }
};
