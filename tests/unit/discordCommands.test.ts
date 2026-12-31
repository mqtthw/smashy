// The bot's slash commands: every description in all four languages, within Discord's 100-character limit.
import { describe, expect, it } from "vitest";
import { COMMANDS } from "../../scripts/discord-commands-list.mjs";

type Cmd = { name: string; description: string; description_localizations?: Record<string, string>; options?: Cmd[] };
const all = (list: Cmd[]): Cmd[] => list.flatMap((c) => [c, ...all(c.options ?? [])]);

describe("Discord commands", () => {
  it("has every command the bot answers", () => {
    expect((COMMANDS as Cmd[]).map((c) => c.name).sort()).toEqual(["assistant", "bracket", "character", "crouchcancel", "h2h", "move", "next", "player", "results", "season", "smashy", "upcoming"]);
  });
  it("keeps a server's commands in servers, and the rest work anywhere (round 1691)", () => {
    const where = (COMMANDS as (Cmd & { integration_types: number[]; contexts: number[] })[]).map((c) => [c.name, c.integration_types.join(), c.contexts.join()]);
    const anywhere = where.filter(([, types, contexts]) => types === "0,1" && contexts === "0,1,2").map(([name]) => name);
    expect(anywhere.sort()).toEqual(["character", "crouchcancel", "h2h", "move", "next", "player"]);
    for (const [name, types, contexts] of where) if (!anywhere.includes(name)) expect([types, contexts], name).toEqual(["0", "0"]);
  });
  it("describes everything in English, Spanish, Japanese and French, under 100 characters", () => {
    for (const c of all(COMMANDS as Cmd[])) {
      const texts = [c.description, ...Object.values(c.description_localizations ?? {})];
      expect(Object.keys(c.description_localizations ?? {}).sort(), c.name).toEqual(["es-419", "es-ES", "fr", "ja"]);
      for (const t of texts) {
        expect(t.length, `${c.name}: ${t}`).toBeGreaterThan(0);
        expect(t.length, `${c.name}: ${t}`).toBeLessThanOrEqual(100);
      }
    }
  });
});
