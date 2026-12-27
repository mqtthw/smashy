import type { GameKey } from "./games";
import type { MessageKey } from "./i18n/core";

/** The Arcade's games and trainers (round 1614; a unit test keeps this the same as the folders in app/arcade). */
export const ARCADE_PAGES = [
  "di", "dodge", "exchange", "frames", "gauntlet", "getup", "higher-lower", "kill", "l-cancel", "ledge", "major", "move",
  "name", "parry", "player", "powershield", "punish", "react", "sets", "shield", "short-hop", "stage", "tech", "tech-chase", "tech-read", "wobble",
];

/** The trainers and quizzes linked from a game's page and its characters' pages (round 1636), most useful first. */
export const GAME_TRAINERS: Partial<Record<GameKey, [page: string, title: MessageKey][]>> = {
  melee: [
    ["l-cancel", "history.arcade.lc.title"], ["short-hop", "history.arcade.sh.title"], ["powershield", "history.arcade.ps.title"], ["di", "history.arcade.di.title"],
    ["tech-chase", "history.arcade.tech.title"], ["punish", "history.arcade.punish.title"], ["react", "history.arcade.react.title"], ["kill", "history.arcade.fq.kill.title"],
  ],
  ultimate: [
    ["parry", "history.arcade.pa.title"], ["di", "history.arcade.di.title"], ["tech", "history.arcade.ut.title"],
    ["ledge", "history.arcade.lg.title"], ["shield", "history.arcade.fq.shield.title"], ["frames", "history.arcade.fq.frames.title"], ["kill", "history.arcade.fq.kill.title"],
  ],
  pplus: [["kill", "history.arcade.fq.kill.title"], ["frames", "history.arcade.fq.frames.title"], ["move", "history.arcade.fq.move.title"]],
};
