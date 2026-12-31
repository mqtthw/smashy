// Which of the game's actions make up each move of the Melee frame data pages (round 1689), for all 26 characters.
// Read by build-frame-data.mjs (the numbers) and build-frame-pictures.mjs (the pictures).
//
// A move is a chain of the character's own actions, in the order the game plays them. Each part is an action's name
// ("SpecialN"; "SpecialN#2" is the second row with that name) and how the game plays it:
//   hold    the player (or the ground) decides how long it lasts, so the move has no total and what comes after is
//           counted from where that part starts; `min` is the fewest frames it can last (a number, or the offset in the
//           special attributes as [offset]), which makes the numbers "at the quickest" instead;
//   frames  play this many frames of it instead of the whole animation (a fall that waits for the ground), or [offset];
//   stop    its hitboxes stop working on this frame, though the script leaves them (the game stops looking);
//   gap     nobody to see (a teleport): how long, as an offset in the special attributes (a whole number there);
//   speed   the offset, in the character's special attributes, of how fast the game plays it.
// The orders come from the decompilation (ft/kinds/*/: which state each one changes to when its animation ends).

export const CHARS = [
  ["bowser", "Kp", 5], ["captain-falcon", "Ca", 2], ["donkey-kong", "Dk", 3], ["dr-mario", "Dr", 21], ["falco", "Fc", 22],
  ["fox", "Fx", 1], ["ganondorf", "Gn", 25], ["ice-climbers", "Pp", 10], ["jigglypuff", "Pr", 15], ["kirby", "Kb", 4],
  ["link", "Lk", 6], ["luigi", "Lg", 17], ["mario", "Mr", 0], ["marth", "Ms", 18], ["mewtwo", "Mt", 16],
  ["mr-game-and-watch", "Gw", 24], ["ness", "Ns", 8], ["peach", "Pe", 9], ["pichu", "Pc", 23], ["pikachu", "Pk", 12],
  ["roy", "Fe", 26], ["samus", "Ss", 13], ["sheik", "Sk", 7], ["yoshi", "Ys", 14], ["young-link", "Cl", 20], ["zelda", "Zd", 19],
];

/**
 * The moves everyone has: [key, section, the actions it can be (the first one the character has), options].
 * `late`: the game enters it without playing its first frame at once (a tech, a grab), so it lasts its whole
 * animation; `stuck`: frames held against the wall first, after which any air move can start; everything else is one frame shorter (Marth's forward air: 34 in the file, 33 in play).
 */
export const COMMON = [
  ["nair", "air", ["AttackAirN"], { lag: 0xe8 }],
  ["fair", "air", ["AttackAirF"], { lag: 0xec }],
  ["bair", "air", ["AttackAirB"], { lag: 0xf0 }],
  ["uair", "air", ["AttackAirHi"], { lag: 0xf4 }],
  ["dair", "air", ["AttackAirLw"], { lag: 0xf8 }],
  ["jab1", "ground", ["Attack11"]],
  ["jab2", "ground", ["Attack12"]],
  ["jab3", "ground", ["Attack13"]],
  ["rapidJab", "ground", ["Attack100Loop"], { loops: true }],
  ["dashAttack", "ground", ["AttackDash"]],
  ["ftilt", "ground", ["AttackS3S", "AttackS31", "AttackS3"]],
  ["ftiltUp", "ground", ["AttackS3Hi"]],
  ["ftiltMidUp", "ground", ["AttackS3HiS"]],
  ["ftiltMidDown", "ground", ["AttackS3LwS"]],
  ["ftiltDown", "ground", ["AttackS3Lw"]],
  ["utilt", "ground", ["AttackHi3"]],
  ["dtilt", "ground", ["AttackLw3"]],
  ["fsmash", "ground", ["AttackS4S", "AttackS41", "AttackS4"]],
  ["fsmashUp", "ground", ["AttackS4Hi"]],
  ["fsmashMidUp", "ground", ["AttackS4HiS"]],
  ["fsmashMidDown", "ground", ["AttackS4LwS"]],
  ["fsmashDown", "ground", ["AttackS4Lw"]],
  ["fsmash2", "ground", ["AttackS42"]],
  ["usmash", "ground", ["AttackHi4"]],
  ["dsmash", "ground", ["AttackLw4"]],
  ["grab", "grab", ["Catch"], { late: true, grab: true }],
  ["dashGrab", "grab", ["CatchDash"], { late: true, grab: true }],
  ["zair", "grab", ["AirCatch"], { late: true }],
  ["pummel", "grab", ["CatchAttack"]],
  ["fthrow", "grab", ["ThrowF"]],
  ["bthrow", "grab", ["ThrowB"]],
  ["uthrow", "grab", ["ThrowHi"]],
  ["dthrow", "grab", ["ThrowLw"]],
  ["spotDodge", "dodge", ["EscapeN"]],
  ["rollForward", "dodge", ["EscapeF"]],
  ["rollBack", "dodge", ["EscapeB"]],
  ["airDodge", "dodge", ["EscapeAir"]],
  ["tech", "getup", ["Passive"], { late: true }],
  ["techForward", "getup", ["PassiveStandF"], { late: true }],
  ["techBack", "getup", ["PassiveStandB"], { late: true }],
  ["wallTech", "getup", ["PassiveWall"], { late: true, stuck: 5 }],
  ["wallTechJump", "getup", ["PassiveWallJump"], { late: true, stuck: 5 }],
  ["ceilingTech", "getup", ["PassiveCeil"], { late: true }],
  ["getupUp", "getup", ["DownStandU"]],
  ["getupDown", "getup", ["DownStandD"]],
  ["getupAttackUp", "getup", ["DownAttackU"]],
  ["getupAttackDown", "getup", ["DownAttackD"]],
  ["getupForwardUp", "getup", ["DownFowardU", "DownForwardU"]],
  ["getupForwardDown", "getup", ["DownFowardD", "DownForwardD"]],
  ["getupBackUp", "getup", ["DownBackU"]],
  ["getupBackDown", "getup", ["DownBackD"]],
  ["ledgeClimb", "ledge", ["CliffClimbQuick"]],
  ["ledgeClimbSlow", "ledge", ["CliffClimbSlow"]],
  ["ledgeAttack", "ledge", ["CliffAttackQuick"]],
  ["ledgeAttackSlow", "ledge", ["CliffAttackSlow"]],
  ["ledgeRoll", "ledge", ["CliffEscapeQuick"]],
  ["ledgeRollSlow", "ledge", ["CliffEscapeSlow"]],
  ["ledgeJump", "ledge", ["CliffJumpQuick1"], { then: "CliffJumpQuick2" }],
  ["ledgeJumpSlow", "ledge", ["CliffJumpSlow1"], { then: "CliffJumpSlow2" }],
];

/** Moves some characters keep under other rows: [key, section, chain]. They replace the common one with that key. */
export const OWN = {
  // Her forward smash is one of three, picked at random; the club, pan and racket are what she swings.
  peach: [
    ["fsmashClub", "ground", ["AttackS4#2"]],
    ["fsmashPan", "ground", ["AttackS4#3"]],
    ["fsmashRacket", "ground", ["AttackS4#4"]],
  ],
  // The yo-yo: held, then swung.
  ness: [
    ["usmash", "ground", ["AttackHi4@last"]],
    ["dsmash", "ground", ["AttackLw4@last"]],
  ],
  "donkey-kong": [
    ["cargoForward", "grab", ["ThrowFF"]],
    ["cargoBack", "grab", ["ThrowFB"]],
    ["cargoUp", "grab", ["ThrowFHi"]],
    ["cargoDown", "grab", ["ThrowFLw"]],
  ],
};
/** Common moves a character has rows for but doesn't use. */
export const NOT = { peach: ["fsmash"], ganondorf: ["jab2"] };

/** Fox and Falco shoot whoever they throw (up, down and behind): the same laser, in the state the throws use. */
export const THROW_ITEMS = { fox: [[0, 1, "Laser"]], falco: [[0, 1, "Laser"]] };
const h = (name, frames) => ({ name, hold: true, ...(frames ? { frames } : {}) });
/** A part that can be let go of after `min` frames. */
const quick = (name, min = 0) => ({ name, hold: true, min });
/**
 * Special moves: { id, name, chain, air (the chain in the air: false for none, left out when it's the same names with
 * "SpecialAir"), lag (where its landing lag is in the special attributes: [offset, "int"?]), items: what it throws
 * out ([item slot, item state, name, "varies" when the game scales the damage]), shot: when that comes out: which of the
 * script's signals it is ("f" the "make it now" one, "v2" the script setting variable 2 to 1), or [part, frames into
 * it] where the code does it }. Names are the game's own.
 */
const foxLike = (illusion, fire, item) => [
  { id: "nb", name: "Blaster", chain: ["SpecialNStart", "SpecialNLoop", "SpecialNEnd"], lag: [0x18], shot: "v2", items: [[0, 0, "Laser"]] },
  { id: "sb", name: illusion, chain: ["SpecialSStart", "SpecialS", "SpecialSEnd"], lag: [0x50], shot: "v2", items: [[item, 0, illusion]], airItems: [[item, 1, illusion]] },
  { id: "ub", name: fire, chain: ["SpecialHiHold", { name: "SpecialHi", frames: [0x68] }, "SpecialHiLanding"], air: ["SpecialHiHoldAir", { name: "SpecialHi", frames: [0x68] }, "SpecialHiFall"], lag: [0x90] },
  { id: "db", name: "Reflector", chain: ["SpecialLwStart", quick("SpecialLwLoop", [0x98]), "SpecialLwEnd"] },
];
const swords = (neutral) => [
  { id: "nb", name: neutral, chain: ["SpecialNStart", quick("SpecialNLoop"), "SpecialNEnd"] },
  { id: "nb-full", name: neutral, note: "full", chain: ["SpecialNStart", h("SpecialNLoop"), "SpecialNEnd#2"] },
  ...[["1", "S1"], ["2u", "S2Hi"], ["2s", "S2Lw"], ["3u", "S3Hi"], ["3s", "S3S"], ["3d", "S3Lw"], ["4u", "S4Hi"], ["4s", "S4S"], ["4d", "S4Lw"]].map(([k, s]) => ({
    id: `sb-${k}`, name: neutral === "Flare Blade" ? "Double-Edge Dance" : "Dancing Blade", note: `swing${k}`, chain: [`Special${s}`],
  })),
  { id: "ub", name: neutral === "Flare Blade" ? "Blazer" : "Dolphin Slash", chain: ["SpecialHi"], lag: [0x2c] },
  { id: "db", name: "Counter", chain: ["SpecialLw"] },
  { id: "db-hit", name: "Counter", note: "counterHit", chain: ["SpecialLwHit"] },
];
const falconLike = (n, s, u, d) => [
  { id: "nb", name: n, chain: ["SpecialN"] },
  { id: "sb", name: s, chain: [{ name: "SpecialSStart", stop: 35 }], lag: [0x38] },
  { id: "sb-hit", name: s, note: "onHit", chain: ["SpecialS"], lag: [0x3c] },
  { id: "ub", name: u, chain: ["SpecialHi"], lag: [0x4c] },
  { id: "ub-throw", name: u, note: "onCatch", chain: ["SpecialHiCatch", "SpecialHiThrow"], air: false },
  { id: "db", name: d, chain: ["SpecialLw", { name: "SpecialLwEnd", speed: 0x7c }], air: ["SpecialAirLw", { name: "SpecialAirLwEnd", speed: 0x80 }] },
];
const linkLike = (bow) => [
  { id: "nb", name: bow, chain: [quick("SpecialNStart", 18), quick("SpecialNLoop"), "SpecialNEnd"], lag: [0x8], shot: [2, 0], items: [[3, 0, "Arrow", "varies"]] },
  { id: "sb", name: "Boomerang", chain: ["SpecialS1"], shot: "v0", items: [[1, 0, "Boomerang"], [1, 1, "Boomerang"], [1, 2, "Boomerang"]] },
  { id: "sb-catch", name: "Boomerang", note: "onReturn", chain: ["SpecialS2"] },
  { id: "ub", name: "Spin Attack", chain: ["SpecialHi"], lag: [0x30] },
  { id: "db", name: "Bomb", chain: ["SpecialLw"], shot: "f", items: [[0, 1, "Bomb"], [0, 2, "Bomb"]] },
];
const pikaLike = (up) => [
  { id: "nb", name: "Thunder Jolt", chain: ["SpecialN"], shot: "v0", items: [[2, 0, "Thunder Jolt"], [1, 0, "Thunder Jolt"], [1, 1, "Thunder Jolt"]] },
  { id: "sb", name: "Skull Bash", chain: ["SpecialSStart", quick("SpecialSHold"), h("SpecialS"), "SpecialSEnd"], air: ["SpecialAirSStart", quick("SpecialAirSHold"), h("SpecialS#3"), "SpecialAirSEnd"] },
  { id: "ub", name: up, chain: ["SpecialHiStart", { gap: 0x5c }, "SpecialHiEnd"], lag: [0xb0] },
  { id: "db", name: "Thunder", chain: ["SpecialLwStart", h("SpecialLwLoop"), "SpecialLwEnd"], shot: "f", items: [[0, 0, "Thunder"]] },
  { id: "db-hit", name: "Thunder", note: "onSelf", chain: ["SpecialLwStart", h("SpecialLwLoop"), { name: "SpecialLwLoop#2", frames: 34 }, "SpecialLwEnd"] },
];

export const SPECIALS = {
  bowser: [
    { id: "nb", name: "Fire Breath", chain: ["SpecialNStart", h("SpecialN"), "SpecialNEnd"], shot: [1, 0], items: [[0, 0, "Flame"]] },
    { id: "sb", name: "Koopa Klaw", chain: ["SpecialSStart"] },
    { id: "sb-bite", name: "Koopa Klaw", note: "bite", chain: ["SpecialSHit"] },
    { id: "sb-throwf", name: "Koopa Klaw", note: "throwForward", chain: ["SpecialSEndF"] },
    { id: "sb-throwb", name: "Koopa Klaw", note: "throwBack", chain: ["SpecialSEndB"] },
    { id: "ub", name: "Whirling Fortress", chain: ["SpecialHi"], lag: [0x7c] },
    { id: "db", name: "Bowser Bomb", chain: [h("SpecialLw", 45), "SpecialLwLanding"], air: [h("SpecialAirLw", 36), "SpecialLwLanding"] },
  ],
  "captain-falcon": falconLike("Falcon Punch", "Raptor Boost", "Falcon Dive", "Falcon Kick"),
  ganondorf: falconLike("Warlock Punch", "Gerudo Dragon", "Dark Dive", "Wizard's Foot"),
  "donkey-kong": [
    { id: "nb", name: "Giant Punch", chain: ["SpecialN"], lag: [0x38] },
    { id: "nb-full", name: "Giant Punch", note: "full", chain: ["SpecialN#2"], lag: [0x38] },
    { id: "sb", name: "Headbutt", chain: ["SpecialS"] },
    { id: "ub", name: "Spinning Kong", chain: ["SpecialHi"], lag: [0x64] },
    { id: "db", name: "Hand Slap", chain: ["SpecialLwStart", quick("SpecialLwLoop", null), "SpecialLwEnd"], air: false },
  ],
  "dr-mario": [
    { id: "nb", name: "Megavitamins", chain: ["SpecialN"], shot: "f", items: [[1, 0, "Megavitamin"]] },
    { id: "sb", name: "Super Sheet", chain: ["SpecialS"], air: ["SpecialSAir"] },
    { id: "ub", name: "Super Jump Punch", chain: ["SpecialHi"], lag: [0x1c] },
    { id: "db", name: "Dr. Tornado", chain: ["SpecialLw"], lag: [0x5c, "int"] },
  ],
  mario: [
    { id: "nb", name: "Fireball", chain: ["SpecialN"], shot: "f", items: [[0, 0, "Fireball"]] },
    { id: "sb", name: "Cape", chain: ["SpecialS"], air: ["SpecialSAir"] },
    { id: "ub", name: "Super Jump Punch", chain: ["SpecialHi"], lag: [0x1c] },
    { id: "db", name: "Mario Tornado", chain: ["SpecialLw"], lag: [0x5c, "int"] },
  ],
  luigi: [
    { id: "nb", name: "Fireball", chain: ["SpecialN"], shot: "f", items: [[0, 0, "Fireball"]] },
    { id: "sb", name: "Green Missile", chain: ["SpecialSStart", quick("SpecialSHold"), h("SpecialS"), "SpecialSEnd"], air: ["SpecialAirSStart", quick("SpecialAirSHold"), h("SpecialS#4"), "SpecialAirSEnd"] },
    { id: "sb-misfire", name: "Green Missile", note: "misfire", chain: ["SpecialSStart", quick("SpecialSHold"), h("SpecialS#2"), "SpecialSEnd"], air: ["SpecialAirSStart", quick("SpecialAirSHold"), h("SpecialS#5"), "SpecialAirSEnd"] },
    { id: "ub", name: "Super Jump Punch", chain: ["SpecialHi"], lag: [0x54] },
    { id: "db", name: "Luigi Cyclone", chain: ["SpecialLw"], lag: [0x94, "int"] },
  ],
  falco: foxLike("Falco Phantasm", "Fire Bird", 3),
  fox: foxLike("Fox Illusion", "Fire Fox", 2),
  marth: swords("Shield Breaker"),
  roy: swords("Flare Blade"),
  "ice-climbers": [
    { id: "nb", name: "Ice Shot", chain: ["SpecialN"], lag: [0x8], shot: "v0", items: [[0, 0, "Ice"]] },
    { id: "sb", name: "Squall Hammer", note: "alone", chain: ["SpecialS1"], lag: [0x70] },
    { id: "sb-both", name: "Squall Hammer", note: "together", chain: ["SpecialS2"], lag: [0x70] },
    { id: "ub", name: "Belay", chain: ["SpecialHiStart", "SpecialHiThrow", "SpecialHiThrow2"], lag: [0x78] },
    { id: "db", name: "Blizzard", chain: ["SpecialLw"], shot: "v0", items: [[1, 0, "Blizzard"]] },
  ],
  jigglypuff: [
    { id: "nb", name: "Rollout", chain: ["SpecialNStartR", h("SpecialN"), h("SpecialN#3"), "SpecialNEndR"], air: ["SpecialAirNStartR", h("SpecialN#5"), h("SpecialN#7"), "SpecialAirNEndR"], lag: [0xd8] },
    { id: "sb", name: "Pound", chain: ["SpecialS"] },
    { id: "ub", name: "Sing", chain: ["SpecialHiR"] },
    { id: "db", name: "Rest", chain: ["SpecialLwR"] },
  ],
  kirby: [
    { id: "nb", name: "Swallow", chain: ["SpecialN", h("SpecialNLoop"), "SpecialNEnd"], air: false },
    { id: "nb-spit", name: "Swallow", note: "spit", chain: ["SpecialNSpit"], air: false },
    { id: "nb-drink", name: "Swallow", note: "swallow", chain: ["SpecialNDrink"], air: false },
    { id: "sb", name: "Hammer", chain: ["SpecialS"], lag: [0xd0] },
    { id: "ub", name: "Final Cutter", chain: ["SpecialHi1", "SpecialHi2", h("SpecialHi3"), "SpecialHi4"], shot: "v2", items: [[0, 0, "Cutter beam"]] },
    { id: "db", name: "Stone", chain: ["SpecialLw1", h("SpecialAirLw2"), "SpecialLw2#2"], air: ["SpecialAirLw1", h("SpecialAirLw2"), "SpecialAirLw2#2"] },
  ],
  link: linkLike("Bow"),
  "young-link": linkLike("Fire Bow"),
  mewtwo: [
    { id: "nb", name: "Shadow Ball", chain: ["SpecialNStart", quick("SpecialNLoop", [0x10]), "SpecialNEnd"], lag: [0x14], shot: "v1", items: [1, 2, 3, 4, 5, 6, 7, 8].map((s) => [1, s, "Shadow Ball"]) },
    { id: "sb", name: "Confusion", chain: ["SpecialS"] },
    { id: "ub", name: "Teleport", chain: ["SpecialHiStart", { gap: 0x50 }, "SpecialHi"], lag: [0x74] },
    { id: "db", name: "Disable", chain: ["SpecialLw"], shot: "v0", items: [[0, 0, "Disable"]] },
  ],
  "mr-game-and-watch": [
    { id: "nb", name: "Chef", chain: ["SpecialN"], shot: "v0", items: [[8, 0, "Food"]] },
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ id: `sb-${n}`, name: `Judge ${n}`, chain: [`SpecialS#${n}`], air: [`SpecialAirS#${n}`] })),
    { id: "ub", name: "Fire", chain: ["SpecialHi"], lag: [0x60] },
    { id: "db", name: "Oil Panic", chain: [h("SpecialLw")] },
    { id: "db-catch", name: "Oil Panic", note: "fill", chain: ["SpecialLwCatch"] },
    { id: "db-spill", name: "Oil Panic", note: "spill", chain: ["SpecialLwShoot"] },
  ],
  ness: [
    { id: "nb", name: "PK Flash", chain: ["SpecialNStart", h("SpecialNHold"), "SpecialNEnd"], lag: [0x1c], items: [[8, 0, "PK Flash", "varies"]] },
    { id: "sb", name: "PK Fire", chain: ["SpecialS"], lag: [0x38], shot: "f", items: [[0, 0, "Spark"], [1, 0, "Pillar"]] },
    { id: "ub", name: "PK Thunder", chain: ["SpecialHiStart", h("SpecialHiHold"), "SpecialHiEnd"], shot: [1, 0], items: [[3, 0, "PK Thunder"]] },
    { id: "ub-2", name: "PK Thunder 2", chain: ["SpecialHi"], air: ["SpecialHi#2"], lag: [0x70] },
    { id: "db", name: "PSI Magnet", chain: ["SpecialLwStart", h("SpecialLwHold"), "SpecialLwEnd"] },
  ],
  peach: [
    { id: "nb", name: "Toad", chain: ["SpecialLw"] },
    { id: "nb-hit", name: "Toad", note: "counterHit", chain: ["SpecialLwHit"], shot: "v3", items: [[4, 0, "Spore"]] },
    { id: "sb", name: "Peach Bomber", chain: ["SpecialSStart", { name: "SpecialSJump", frames: 25 }, "SpecialSEnd"], air: ["SpecialAirSStart", { name: "SpecialSJump", frames: 25 }, "SpecialAirSEnd"], items: [[0, 0, "Peach Bomber"]] },
    { id: "ub", name: "Peach Parasol", chain: ["SpecialHiStart"], lag: [0x74] },
    { id: "db", name: "Vegetable", chain: ["SpecialN"], air: false },
  ],
  pichu: pikaLike("Agility"),
  pikachu: pikaLike("Quick Attack"),
  samus: [
    { id: "nb", name: "Charge Shot", chain: ["SpecialNStart", quick("SpecialNHold"), "SpecialN"], air: ["SpecialAirNStart", "SpecialAirN"], lag: [0x24], shot: "v1", items: [1, 2, 3, 4, 5, 6, 7, 8].map((s) => [1, s, "Charge Shot"]) },
    { id: "sb", name: "Missile", note: "homing", chain: ["SpecialS"], shot: "f", items: [[2, 0, "Missile"]] },
    { id: "sb-super", name: "Missile", note: "super", chain: ["Special"], shot: "f", items: [[2, 1, "Super Missile"]] },
    { id: "ub", name: "Screw Attack", chain: ["SpecialHi"], lag: [0x50] },
    { id: "db", name: "Bomb", chain: ["SpecialLw"], shot: "v0", items: [[0, 1, "Bomb"]] },
  ],
  sheik: [
    { id: "nb", name: "Needle Storm", chain: ["SpecialNStart", quick("SpecialNLoop"), "SpecialNEnd"], lag: [0x10], shot: [2, 3], items: [[0, 0, "Needle"]] },
    { id: "sb", name: "Chain", chain: ["SpecialSStart", h("SpecialS"), "SpecialSEnd"] },
    { id: "ub", name: "Vanish", chain: ["SpecialHiStart", { gap: 0x38 }, "SpecialHi"], lag: [0x5c], shot: [1, 0], items: [[2, 0, "Explosion"]] },
    { id: "db", name: "Transform", chain: ["SpecialLw", "SpecialLw2"] },
  ],
  yoshi: [
    { id: "nb", name: "Egg Lay", chain: ["SpecialN1"] },
    { id: "sb", name: "Egg Roll", chain: ["SpecialSStart", h("SpecialSLoop"), "SpecialSEnd"], air: ["SpecialAirSStart", h("SpecialSLoop#4"), "SpecialAirSEnd"], lag: [0xe8] },
    { id: "ub", name: "Egg Throw", chain: ["SpecialHi"], shot: "v0", items: [[0, 0, "Egg"], [0, 1, "Egg"]] },
    { id: "db", name: "Yoshi Bomb", chain: [h("SpecialLw", 32), "SpecialLwLanding"], air: [h("SpecialAirLw", 24), "SpecialLwLanding"] },
  ],
  zelda: [
    { id: "nb", name: "Nayru's Love", chain: ["SpecialN"] },
    { id: "sb", name: "Din's Fire", chain: ["SpecialSStart", quick("SpecialSLoop", [0x1c]), "SpecialSEnd"], lag: [0x34] },
    { id: "ub", name: "Farore's Wind", chain: ["SpecialHiStart", { gap: 0x48 }, "SpecialHi"], lag: [0x6c] },
    { id: "db", name: "Transform", chain: ["SpecialLw", "SpecialLw2"] },
  ],
};
