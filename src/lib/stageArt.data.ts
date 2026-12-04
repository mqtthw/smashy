// MADE BY tools/melee-disc/build-stages.mjs: don't edit by hand. Each legal stage as the game draws it (round 1044):
// a picture in public/outlines/melee/stages/ (not in the public copy) covering the game units left..right, bottom..top,
// lined up with the fighters' plane; sky: the colours along its top and bottom, for past its edges.
export type StageArt = { url: string; left: number; right: number; bottom: number; top: number; w: number; h: number; sky: [string, string]; scale?: number; movers?: Record<string, StageMover>; forms?: Record<string, string> };
/** A moving piece drawn on its own (round 1051: Fountain's side platforms), its picture covering left..right, bottom..top at rest. */
export type StageMover = { url: string; left: number; right: number; bottom: number; top: number };
export const STAGE_ART: Record<string, StageArt> = {
  "fd": {
    "url": "/outlines/melee/stages/fd.webp?h=8dfe239912",
    "left": -250,
    "right": 250,
    "bottom": -145,
    "top": 195,
    "w": 2000,
    "h": 1360,
    "sky": [
      "#0a0a15",
      "#020a17"
    ],
    "scale": 1
  },
  "battlefield": {
    "url": "/outlines/melee/stages/battlefield.webp?h=a8bfba2e42",
    "left": -230,
    "right": 230,
    "bottom": -115,
    "top": 205,
    "w": 1840,
    "h": 1280,
    "sky": [
      "#c9cdd6",
      "#d6e8e7"
    ],
    "scale": 0.8
  },
  "yoshis": {
    "url": "/outlines/melee/stages/yoshis.webp?h=1b58bbc818",
    "left": -180,
    "right": 180,
    "bottom": -95,
    "top": 175,
    "w": 1440,
    "h": 1080,
    "sky": [
      "#add5f6",
      "#82a3c5"
    ],
    "scale": 0.7
  },
  "fountain": {
    "url": "/outlines/melee/stages/fountain.webp?h=ef95538414",
    "left": -205,
    "right": 205,
    "bottom": -150,
    "top": 210,
    "w": 1640,
    "h": 1440,
    "sky": [
      "#000000",
      "#000000"
    ],
    "scale": 0.75,
    "movers": {
      "fodLeft": {
        "url": "/outlines/melee/stages/fountain-fodLeft.webp?h=71ce0ac656",
        "left": -68,
        "right": -26,
        "bottom": -4,
        "top": 2
      },
      "fodRight": {
        "url": "/outlines/melee/stages/fountain-fodRight.webp?h=5c43074e82",
        "left": 26,
        "right": 68,
        "bottom": -4,
        "top": 2
      }
    }
  },
  "dreamland": {
    "url": "/outlines/melee/stages/dreamland.webp?h=a746feff5a",
    "left": -260,
    "right": 260,
    "bottom": -130,
    "top": 255,
    "w": 2080,
    "h": 1540,
    "sky": [
      "#82cbf1",
      "#94bbd1"
    ],
    "scale": 1
  },
  "stadium": {
    "url": "/outlines/melee/stages/stadium.webp?h=9413f9204d",
    "left": -235,
    "right": 235,
    "bottom": -115,
    "top": 185,
    "w": 1880,
    "h": 1200,
    "sky": [
      "#010305",
      "#212128"
    ],
    "scale": 1,
    "forms": {
      "stadiumFire": "/outlines/melee/stages/stadiumFire.webp?h=21b59f3916",
      "stadiumGrass": "/outlines/melee/stages/stadiumGrass.webp?h=1e7ce2f874",
      "stadiumWater": "/outlines/melee/stages/stadiumWater.webp?h=a4e2c57ec4",
      "stadiumRock": "/outlines/melee/stages/stadiumRock.webp?h=20d4f65186"
    }
  }
};
