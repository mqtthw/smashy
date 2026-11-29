// MADE BY tools/melee-disc/build-di-more.ts: don't edit by hand. The DI trainer's extra hits (round 1020), copied
// from meleeMoves.data.ts (knockback, each move's strongest hit) and killVisuals.data.ts (where it hits), both read
// from the game (NTSC 1.02). Their attackers' outlines are in public/outlines/melee/kill/.
import type { DiMoveLook } from "./diVisuals.data";

export type DiMoreMove = { key: string; by: string; name: string; damage: number; angle: number; base: number; growth: number };
export const DI_MORE_MOVES: DiMoreMove[] = [
  { key: "fox-bair", by: "Fox", name: "back air", damage: 15, angle: 361, base: 0, growth: 100 },
  { key: "fox-fsmash", by: "Fox", name: "forward smash", damage: 15, angle: 361, base: 10, growth: 105 },
  { key: "falco-bair", by: "Falco", name: "back air", damage: 15, angle: 361, base: 0, growth: 100 },
  { key: "falco-dtilt", by: "Falco", name: "down tilt", damage: 13, angle: 75, base: 25, growth: 125 },
  { key: "sheik-bair", by: "Sheik", name: "back air", damage: 14, angle: 361, base: 12, growth: 100 },
  { key: "captain-falcon-bair", by: "Captain Falcon", name: "back air", damage: 14, angle: 361, base: 20, growth: 100 },
  { key: "captain-falcon-uair", by: "Captain Falcon", name: "up air", damage: 13, angle: 361, base: 10, growth: 100 },
  { key: "peach-fair", by: "Peach", name: "forward air", damage: 15, angle: 361, base: 60, growth: 70 },
  { key: "peach-usmash", by: "Peach", name: "up smash", damage: 19, angle: 90, base: 40, growth: 100 },
  { key: "jigglypuff-fsmash", by: "Jigglypuff", name: "forward smash", damage: 17, angle: 361, base: 10, growth: 118 },
  { key: "jigglypuff-bair", by: "Jigglypuff", name: "back air", damage: 12, angle: 361, base: 10, growth: 100 },
  { key: "pikachu-usmash", by: "Pikachu", name: "up smash", damage: 19, angle: 85, base: 40, growth: 110 },
  { key: "pikachu-fsmash", by: "Pikachu", name: "forward smash", damage: 21, angle: 361, base: 25, growth: 92 },
  { key: "ganondorf-bair", by: "Ganondorf", name: "back air", damage: 16, angle: 361, base: 30, growth: 100 },
  { key: "ganondorf-uair", by: "Ganondorf", name: "up air", damage: 13, angle: 361, base: 35, growth: 100 },
  { key: "samus-bair", by: "Samus", name: "back air", damage: 14, angle: 361, base: 42, growth: 100 },
  { key: "luigi-fair", by: "Luigi", name: "forward air", damage: 12, angle: 361, base: 43, growth: 100 },
  { key: "dr-mario-fair", by: "Dr. Mario", name: "forward air", damage: 17, angle: 60, base: 50, growth: 100 },
  { key: "dr-mario-usmash", by: "Dr. Mario", name: "up smash", damage: 16, angle: 83, base: 35, growth: 95 },
  { key: "marth-bair", by: "Marth", name: "back air (tipper)", damage: 13, angle: 361, base: 30, growth: 70 },
];

export const DI_MORE_LOOKS: Record<string, DiMoveLook> = {
  "fox-bair": {"who":"fox","state":"AttackAirB","frames":40,"hit":4,"aerial":true,"boxes":[[4,-8.04,9.59,4.79,1.18],[5,-8.05,9.56,4.79,1.14],[6,-8.06,9.5,4.79,1.16],[7,-8.07,9.43,4.79,1.19],[8,-7.91,9.39,4.79,1.2],[9,-7.7,9.23,4.79,1.21],[10,-7.46,9.09,4.79,1.19],[11,-7.21,8.96,4.79,1.15],[12,-6.95,8.84,4.79,1.14],[13,-6.71,8.72,4.79,1.14],[14,-6.47,8.6,4.79,1.12],[15,-6.24,8.47,4.79,1.08],[16,-6.01,8.33,4.79,1],[17,-5.78,8.18,4.79,0.95],[18,-5.54,8,4.79,0.89],[19,-5.27,7.79,4.79,0.84]],"shot":null},
  "fox-fsmash": {"who":"fox","state":"AttackS4","frames":40,"hit":12,"aerial":false,"boxes":[[12,9.91,13.9,3.37,1.32],[13,12.14,12.14,3.37,2.56],[14,13.27,9.85,3.37,2.92],[15,13.56,7.71,3.37,1.95],[16,13.27,6.4,3.37,1.46],[17,12.81,5.76,3.37,1.34],[18,12.25,5.29,3.37,1.5],[19,11.59,4.88,3.37,2.36],[20,10.82,4.41,3.37,3.02],[21,10.02,4.09,3.37,2.98],[22,8.5,2.9,3.37,2.26]],"shot":null},
  "falco-bair": {"who":"falco","state":"AttackAirB","frames":40,"hit":4,"aerial":true,"boxes":[[4,-9.22,10.98,5.49,2.07],[5,-9.22,10.96,5.49,2.03],[6,-9.24,10.89,5.49,2.05],[7,-9.25,10.81,5.49,2.07],[8,-9.06,10.76,5.49,2.09],[9,-8.83,10.58,5.49,2.09],[10,-8.55,10.42,5.49,2.06],[11,-8.26,10.27,5.49,2],[12,-7.97,10.13,5.49,1.99],[13,-7.68,9.99,5.49,1.99],[14,-7.41,9.85,5.49,1.99],[15,-7.15,9.71,5.49,1.94],[16,-6.89,9.55,5.49,1.86],[17,-6.63,9.38,5.49,1.79],[18,-6.35,9.16,5.49,1.74],[19,-6.04,8.93,5.49,1.68]],"shot":null},
  "falco-dtilt": {"who":"falco","state":"AttackLw3","frames":30,"hit":7,"aerial":false,"boxes":[[7,9.15,2.79,3.44,-0.64],[8,13.53,3.24,3.44,-0.18],[9,8.73,3.33,3.44,-0.39]],"shot":null},
  "sheik-bair": {"who":"sheik","state":"AttackAirB","frames":38,"hit":4,"aerial":true,"boxes":[[4,-14.36,11.76,6.99,-2.59],[5,-13.11,11.47,6.99,-3.47],[6,-11.71,11.36,6.99,-3.19],[7,-11.94,10.87,6.99,-2.91],[8,-12.03,10.72,6.99,-2.84],[9,-12.1,10.65,6.99,-2.76],[10,-12.17,10.63,6.99,-2.72],[11,-12.22,10.65,6.99,-2.7],[12,-12.27,10.7,6.99,-2.68],[13,-12.31,10.77,6.99,-2.66],[14,-12.35,10.83,6.99,-2.64],[15,-12.38,10.87,6.99,-2.62],[16,-12.42,10.85,6.99,-2.61],[17,-12.45,10.78,6.99,-2.6],[18,-12.46,10.7,6.99,-2.59],[19,-12.45,10.62,6.99,-2.59]],"shot":null},
  "captain-falcon-bair": {"who":"captain-falcon","state":"AttackAirB","frames":36,"hit":10,"aerial":true,"boxes":[[10,-12.25,5.24,4.55,-2.25],[11,-11.25,6.42,4.55,-2.22],[12,-11.94,5.99,4.55,-2.16],[13,-11.48,6.31,4.55,-2.08],[14,-11.58,6.4,4.55,-1.99],[15,-11.61,6.6,4.55,-1.87],[16,-11.6,6.87,4.55,-1.73],[17,-11.52,7.18,4.55,-1.59]],"shot":null},
  "captain-falcon-uair": {"who":"captain-falcon","state":"AttackAirHi","frames":34,"hit":6,"aerial":true,"boxes":[[6,5.23,10.63,3.79,-2.04],[7,4.65,12.37,3.79,-1.17],[8,3.35,13.96,3.79,0.14],[9,1.59,14.87,3.79,2.38],[10,-0.54,15.08,3.79,2.37],[11,-2.63,14.54,3.79,2.44],[12,-4.28,13.35,3.79,2.55]],"shot":null},
  "peach-fair": {"who":"peach","state":"AttackAirF","frames":55,"hit":16,"aerial":true,"boxes":[[16,4.81,13,4.49,-3.13],[17,9.91,7.26,4.49,-3.44],[18,9.41,4.01,4.49,-2.85],[19,5.81,1.41,4.49,-2.1],[20,0.52,0.62,4.49,-3.46]],"shot":null},
  "peach-usmash": {"who":"peach","state":"AttackHi4","frames":45,"hit":13,"aerial":false,"boxes":[[13,-2.27,14.03,4.04,-0.39],[14,-2.17,14.78,4.04,-0.33],[15,-2.05,15.48,4.04,-0.36],[16,-2.27,15.57,4.04,-0.33],[17,-2.95,15.52,4.04,-0.37],[18,-3.3,15.46,4.04,-0.41],[19,-3.36,15.49,4.04,-0.41],[20,-3.35,15.53,4.04,-0.33],[21,-3.53,15.57,4.04,-0.29],[22,-3.64,15.63,4.04,-0.27]],"shot":null},
  "jigglypuff-fsmash": {"who":"jigglypuff","state":"AttackS4","frames":45,"hit":12,"aerial":false,"boxes":[[12,3.44,6.16,4.04,1.7],[13,3.4,6.32,4.04,1.74],[14,3.36,6.44,4.04,1.79],[15,3.33,6.55,4.04,1.85],[16,3.3,6.61,4.04,1.77],[17,3.3,6.6,4.04,1.67],[18,3.3,6.56,4.04,1.45],[19,3.3,6.47,4.04,1.17],[20,3.33,6.31,4.04,0.85]],"shot":null},
  "jigglypuff-bair": {"who":"jigglypuff","state":"AttackAirB","frames":40,"hit":9,"aerial":true,"boxes":[[9,-4.21,3.32,4.04,-0.18],[10,-4.28,3.73,4.04,-0.24],[11,-3.99,3.8,4.04,-0.24],[12,-3.47,3.74,4.04,-0.23]],"shot":null},
  "pikachu-usmash": {"who":"pikachu","state":"AttackHi4","frames":44,"hit":8,"aerial":false,"boxes":[[8,3.04,11.27,1.76,0.92],[9,2.31,12.98,1.76,3.97],[10,1.2,14.2,1.76,4.76],[11,-0.04,14.89,1.76,5.32],[12,-1.26,15.11,1.76,5.79],[13,-2.35,14.95,1.76,6.11],[14,-3.26,14.5,1.76,6.25],[15,-3.97,13.85,1.76,6.26],[16,-4.49,13.07,1.76,6.16],[17,-4.85,12.21,1.76,5.61]],"shot":null},
  "pikachu-fsmash": {"who":"pikachu","state":"AttackS4","frames":50,"hit":16,"aerial":false,"boxes":[[16,8.09,3.87,2.6,-0.39],[17,8.09,3.87,2.6,-0.14],[18,8.09,3.87,2.6,0.04],[19,8.09,3.87,2.6,-0.05],[20,8.09,3.87,2.6,-0.36],[21,8.09,3.87,2.6,-0.06],[22,8.09,3.87,2.6,0.02],[23,8.09,3.87,2.6,-0.03]],"shot":null},
  "ganondorf-bair": {"who":"ganondorf","state":"AttackAirB","frames":36,"hit":10,"aerial":true,"boxes":[[10,-15.57,5.17,5.91,-3.59],[11,-14.18,5.88,5.91,-3.48],[12,-15.32,5.83,5.91,-3.5],[13,-14.31,6.15,5.91,-3.4],[14,-14.41,6.23,5.91,-3.24],[15,-14.48,6.31,5.91,-3.05]],"shot":null},
  "ganondorf-uair": {"who":"ganondorf","state":"AttackAirHi","frames":34,"hit":6,"aerial":true,"boxes":[[6,5.8,11.69,4.22,-2.85],[7,5.14,13.87,4.22,-1.87],[8,3.74,15.53,4.22,-0.09],[9,1.77,16.55,4.22,0.44],[10,-0.59,16.79,4.22,-0.34],[11,-2.91,16.2,4.22,-1.28],[12,-4.73,14.94,4.22,-1.97],[13,-5.8,13.32,4.22,-2.43],[14,-6.19,11.65,4.22,-2.59],[15,-6.01,9.8,4.22,-2.15],[16,-5.3,8.11,4.22,-1.07]],"shot":null},
  "samus-bair": {"who":"samus","state":"AttackAirB","frames":40,"hit":9,"aerial":true,"boxes":[[9,-11.86,8.51,3.44,-1.95],[10,-12.37,9.39,3.44,-1.56],[11,-12.36,9.97,3.44,-1.06],[12,-12.42,10.08,3.44,-0.44]],"shot":null},
  "luigi-fair": {"who":"luigi","state":"AttackAirF","frames":35,"hit":7,"aerial":true,"boxes":[[7,2.93,17.95,4.88,0.79],[8,10.81,9.61,4.88,-0.13],[9,11.09,4.33,4.88,1.15],[10,9.63,3.72,4.88,1.79]],"shot":null},
  "dr-mario-fair": {"who":"dr-mario","state":"AttackAirF","frames":75,"hit":18,"aerial":true,"boxes":[[18,2.94,8.33,3.44,0.5],[19,3.19,7.98,3.44,0.55],[20,3.27,7.73,3.44,0.95],[21,3.25,7.58,3.44,-0.04],[22,3.2,7.52,3.44,-0.2]],"shot":null},
  "dr-mario-usmash": {"who":"dr-mario","state":"AttackHi4","frames":40,"hit":9,"aerial":false,"boxes":[[9,-4.78,10.39,3.87,-0.23],[10,1.38,14.2,3.87,-0.33],[11,6.23,9.04,3.87,-0.74]],"shot":null},
  "marth-bair": {"who":"marth","state":"AttackAirB","frames":40,"hit":7,"aerial":true,"boxes":[[7,-14.29,1.8,4.49,-2.06],[8,-18.52,13.41,4.49,-2.43],[9,-12.24,21.74,4.49,-2.57],[10,-2.7,22.28,4.49,-2.58],[11,-1.99,22.08,4.49,-2.73]],"shot":null},
};
