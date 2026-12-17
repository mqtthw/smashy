// Made by tools/glossary-demos/build.ts: where each glossary term is shown in a real tournament game on Lunar Melee
// (the game's id there, the frames counted from the replay's first, and the port of the player doing it).
// Don't edit by hand: run the tool again.
export type TermDemo = { replay: string; from: number; to: number; port: number };
export const TERM_DEMOS: Partial<Record<string, TermDemo>> = {
 "boostgrab": {
  "replay": "6ab7878b1dbcafcaf12336c6",
  "from": 2203,
  "to": 2317,
  "port": 4
 },
 "djc": {
  "replay": "6ab788351dbcafcaf1237cc3",
  "from": 6352,
  "to": 6471,
  "port": 4
 },
 "edgehog": {
  "replay": "6ab7880b1dbcafcaf1236a3e",
  "from": 6375,
  "to": 6553,
  "port": 4
 },
 "gentleman": {
  "replay": "6ab78a2e1dbcafcaf1246e08",
  "from": 764,
  "to": 870,
  "port": 4
 },
 "intangible": {
  "replay": "6ab78a6e1dbcafcaf1248b92",
  "from": 255,
  "to": 364,
  "port": 1
 },
 "invincible": {
  "replay": "6ab7878b1dbcafcaf1233753",
  "from": 10414,
  "to": 10584,
  "port": 4
 },
 "jcgrab": {
  "replay": "6ab7878b1dbcafcaf12336c8",
  "from": 8624,
  "to": 8727,
  "port": 4
 },
 "jumpcancel": {
  "replay": "6ab7878b1dbcafcaf12336c6",
  "from": 791,
  "to": 917,
  "port": 1
 },
 "kencombo": {
  "replay": "6ab7878b1dbcafcaf12336c7",
  "from": 2762,
  "to": 2961,
  "port": 4
 },
 "lightshield": {
  "replay": "6ab788351dbcafcaf1237cc6",
  "from": 10737,
  "to": 10878,
  "port": 4
 },
 "semispike": {
  "replay": "6ab78a6e1dbcafcaf1248707",
  "from": 5948,
  "to": 6173,
  "port": 4
 },
 "shffl": {
  "replay": "6ab7878b1dbcafcaf12336c6",
  "from": 1056,
  "to": 1163,
  "port": 1
 },
 "shieldgrab": {
  "replay": "6ab7878b1dbcafcaf12336c7",
  "from": 5817,
  "to": 5944,
  "port": 4
 },
 "shieldstun": {
  "replay": "6ab7878b1dbcafcaf1233756",
  "from": 4832,
  "to": 4963,
  "port": 4
 },
 "shinespike": {
  "replay": "6ab78a6e1dbcafcaf1248707",
  "from": 5948,
  "to": 6173,
  "port": 4
 },
 "wallofpain": {
  "replay": "6ab7878b1dbcafcaf1233753",
  "from": 9895,
  "to": 10176,
  "port": 1
 },
 "zerotodeath": {
  "replay": "6ab7878b1dbcafcaf12336c7",
  "from": 5661,
  "to": 6210,
  "port": 4
 }
};
