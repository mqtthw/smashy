// The screen shaking on hard hits (round 1058), as Melee does it:
// - Which hits: decomp ft/kinds/ftCommon/ftCo_Damage.c. A hit's hitstun is its knockback x 0.4 (PlCo.dat +0x154). Hits
//   of 32 frames or more launch the player into a flying state (+0x160). If they're in the air then, the camera shakes:
//   small, medium from 50 frames (+0x170), large from 70 (+0x174).
// - How: cm/camera.c and gr/grlib.c. Each size plays one of the stage's "quake_model_set" animations for 22 frames, its
//   joint's x and y moving the camera. All six legal stages carry the same three animations, read from the disc below
//   (game units).

/** The flying hit states (DamageFlyHi to DamageFlyRoll, 87-91). */
export const isFlying = (state: number) => state >= 87 && state <= 91;

/** Which shake a launch with `hitstun` frames makes: 0 none, 1 small, 2 medium, 3 large. */
export function quakeSize(hitstun: number): number {
  if (hitstun < 32) return 0;
  return hitstun >= 70 ? 3 : hitstun >= 50 ? 2 : 1;
}

const PATHS: [number[], number[]][] = [
  [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0.33, 0.65, 0.05, -0.55, -0.04, 0.47, 0.03, -0.4, -0.05, 0.29, 0.03, -0.23, -0.03, 0.17, 0.03, -0.11, -0.02, 0.08, 0.01, -0.05, 0.02],
  ],
  [
    [0, -0.12, -0.24, -0.36, -0.03, 0.3, -0.02, -0.34, -0.05, 0.23, 0, -0.22, -0.06, 0.1, -0.02, -0.15, -0.03, 0.09, -0.01, -0.12, -0.02, 0.08],
    [0, 0.75, 1.49, -0.03, -1.55, -0.19, 1.18, 0.09, -1, -0.2, 0.6, 0.05, -0.49, -0.07, 0.36, 0.06, -0.24, -0.04, 0.16, 0.01, -0.14, -0.02],
  ],
  [
    [0, -0.21, -0.42, -0.63, -0.02, 0.59, 0.05, -0.5, -0.02, 0.46, -0.06, -0.57, 0, 0.57, 0.15, -0.26, 0.02, 0.29, 0.09, -0.1, 0.02, 0.14],
    [0, 1.17, 2.34, 0.18, -1.97, -0.06, 1.85, 0.17, -1.51, 0.3, 2.12, 0.49, -1.15, 0.04, 1.23, 0.25, -0.73, -0.11, 0.51, 0.05, -0.4, -0.03],
  ],
];

/** How far the camera is moved on `frame` (game units, y up): the latest shake still playing, else none. */
export function quakeOffset(quakes: readonly (readonly [number, number])[] | null | undefined, frame: number): [number, number] {
  if (!quakes?.length) return [0, 0];
  for (let i = quakes.length - 1; i >= 0; i--) {
    const [at, size] = quakes[i];
    if (at > frame) continue;
    const t = frame - at;
    if (t >= 22) return [0, 0];
    const [xs, ys] = PATHS[size - 1] ?? PATHS[0];
    return [xs[t], ys[t]];
  }
  return [0, 0];
}
