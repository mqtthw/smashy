// Made by tools/lunar-finals/build.mjs: the Melee majors whose grand finals are on Lunar Melee, with the last game
// of the deciding set (the bracket reset when there was one). Don't edit by hand: run the tool again.
export type LunarFinal = { set: string; replay: string; games: number; players: [string, string] };
export const LUNAR_FINALS: Record<string, LunarFinal[]> = {
 "battle-of-bc-7-6": [
  {
   "set": "sgg-87266817",
   "replay": "6ab7878b1dbcafcaf12336c8",
   "games": 3,
   "players": [
    "Zain",
    "Cody Schwab"
   ]
  }
 ],
 "battle-of-bc-8-7": [
  {
   "set": "sgg-103861375",
   "replay": "6ab7878b1dbcafcaf1233756",
   "games": 4,
   "players": [
    "Zain",
    "Liquid | Hungrybox"
   ]
  }
 ],
 "full-house-siege-presented-by-lucky-7s-melee": [
  {
   "set": "sgg-102124744",
   "replay": "6ab7880b1dbcafcaf1236a41",
   "games": 5,
   "players": [
    "L7 | Cody Schwab",
    "Hungrybox"
   ]
  }
 ],
 "get-on-my-level-2026-canadian-fighting-game-championships": [
  {
   "set": "sgg-106051822",
   "replay": "6ab788351dbcafcaf1237cc6",
   "games": 5,
   "players": [
    "ROOTS | S3C | RapMonster",
    "lloD"
   ]
  }
 ],
 "shine-2019": [
  {
   "set": "sgg-22715215",
   "replay": "6ab78a2e1dbcafcaf1246e0a",
   "games": 3,
   "players": [
    "Liquid | Hungrybox",
    "HLC | S2J"
   ]
  }
 ],
 "supernova-2026": [
  {
   "set": "sgg-106279984",
   "replay": "6ab78a6e1dbcafcaf1248708",
   "games": 4,
   "players": [
    "LLD | Cody Schwab",
    "Zain"
   ]
  }
 ],
 "the-big-house-9": [
  {
   "set": "sgg-23742826",
   "replay": "6ab78a6e1dbcafcaf1248b95",
   "games": 5,
   "players": [
    "C9 | Mang0",
    "PG | Zain"
   ]
  }
 ]
};
