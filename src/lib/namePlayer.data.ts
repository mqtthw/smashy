// The players in Who's playing? (lib/namePlayer.ts), checked by hand on 2026-12-02 (round 1156):
// - from the Melee players with at least 4 major top 8s since 2023 in Smashy's database (id = their start.gg player id,
//   which is their Smashy page), with the characters they played in those top 8s;
// - a code is listed only when Lunar Melee's Slippi name for it is the player's tag, it has hundreds of games, and at
//   least half of its latest 90 netplay games are on those characters. Players with no code passing that are left
//   out (Mang0, Leffen, Plup, aMSa and others): their codes aren't under their own name, or don't show their main.
// The game itself only uses games where the player is on one of these characters.
export type NamePlayer = { tag: string; id: number; codes: string[]; characters: string[] };

export const NAME_PLAYERS: NamePlayer[] = [
  { tag: "Hungrybox", id: 1004, codes: ["HBOX#305"], characters: ["Jigglypuff"] },
  { tag: "Zain", id: 6126, codes: ["ZAIN#0", "ZAIN#344"], characters: ["Marth"] },
  { tag: "Cody Schwab", id: 19554, codes: ["IBDW#0"], characters: ["Fox"] },
  { tag: "moky", id: 5080, codes: ["MOKY#475"], characters: ["Fox"] },
  { tag: "Jmook", id: 16105, codes: ["JM#0", "JMO#192"], characters: ["Sheik"] },
  { tag: "Wizzrobe", id: 1028, codes: ["WIZY#0", "WIZY#170"], characters: ["Captain Falcon"] },
  { tag: "Krudo", id: 147424, codes: ["SHEIK#1"], characters: ["Sheik"] },
  { tag: "lloD", id: 15634, codes: ["LLOD#74", "LLOD#579"], characters: ["Peach"] },
  { tag: "Soonsay", id: 324561, codes: ["SOON#122"], characters: ["Fox"] },
  { tag: "Spark", id: 3357, codes: ["SPARK#0"], characters: ["Sheik"] },
  { tag: "Medz", id: 40476, codes: ["MEDZ#841"], characters: ["Fox", "Marth"] },
];
