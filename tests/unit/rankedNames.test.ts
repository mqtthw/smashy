// Round 1658: a title that names no game is read by the ranked players it names (lib/rankedNames.ts). The names
// are the community rankings' own (lib/officialRankings.ts), from 2019 on.
import { describe, expect, it } from "vitest";
import { playersGame } from "@/lib/rankedNames";

describe("playersGame", () => {
  it("reads the game off a stream's player list", () => {
    // The live case of 2026-12-25: shown under Ultimate, because the channel's tags say "ultimate" on every video.
    expect(playersGame("🔴 BLITZBOX 2026 FT. ZAIN, PLUP, HBOX, WIZZROBE, MOKY, MAGI, AXE, AKLO, KRUDO, AND MORE!!!")).toBe("melee");
    expect(playersGame("Zain vs Cody Schwab - Grand Finals")).toBe("melee");
    expect(playersGame("MkLeo vs Sparg0")).toBe("ultimate");
    expect(playersGame("acola (Steve) vs Miya (Game & Watch) - Winners Finals")).toBe("ultimate");
    expect(playersGame("Kurabba vs Isai: the oldest game still going")).toBe("smash64");
  });

  it("knows how titles shorten and respell tags", () => {
    expect(playersGame("M2K vs HBOX")).toBe("melee");
    expect(playersGame("mang0 vs zain")).toBe("melee");
    // RapMonster is ranked in Melee too: two more Project+ players settle it. "Morsecode762" loses its number.
    expect(playersGame("RAPMONSTER, MORSECODE AND SIPMASTAH")).toBe("pplus");
    expect(playersGame("Zain vs RapMonster")).toBe("melee");
    expect(playersGame("ZAIN/PLUP doubles")).toBe("melee");
  });

  it("needs two players, and more of one game than of any other", () => {
    expect(playersGame("Zain wins again")).toBeNull();
    expect(playersGame("Nairo vs Dabuz")).toBeNull(); // both are ranked in Ultimate and in Brawl
    expect(playersGame("I Hosted the Dumbest Smash Tournament of All Time")).toBeNull();
    // One player under two tags is one player.
    expect(playersGame("Mang0 (Mango) highlights")).toBeNull();
    expect(playersGame("iBDW is now Cody Schwab")).toBeNull();
  });

  it("doesn't take ordinary words, characters or short tags for players", () => {
    expect(playersGame("Fox vs Wario on Switch")).toBeNull(); // Smash 64's "Fox" and "wario", Project+'s "Switch"
    expect(playersGame("Zero Suit vs Robert the Prince")).toBeNull();
    expect(playersGame("Salt and Aura in the Blue Blitz")).toBeNull();
    expect(playersGame("Light vs Tea")).toBeNull(); // real players, but the words are too ordinary to count on
    expect(playersGame("Axe throw into dvd menu")).toBeNull();
    expect(playersGame("Anther's Ladder with Cody")).toBeNull();
  });

  it("only counts whole words", () => {
    expect(playersGame("Zainab and the Plupper")).toBeNull();
    expect(playersGame("Tweekend at Marsss")).toBeNull();
  });
});
