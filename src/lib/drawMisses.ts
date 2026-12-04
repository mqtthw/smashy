// What a draw had to leave out because a picture it needs hadn't arrived yet (round 1134, Matthew: "the graphics look
// very strange and choppy when a replay is first loading"): a character's painted sheet (or its costume's recolouring),
// the costume colours, the stage's picture or live stage, a move's effects or the projectiles' pictures. Each drawing
// module notes a miss here; the replay player draws ahead off screen before it starts playing and waits until a pass
// comes back with none, so the first seconds show the finished look instead of outlines and pieces popping in.
let misses = 0;

/** Notes that something was drawn plainer (or left out) because its picture is still loading. */
export function missed(): void {
  misses++;
}

/** How many misses `draw` noted. */
export function countMisses(draw: () => void): number {
  const before = misses;
  draw();
  return misses - before;
}
