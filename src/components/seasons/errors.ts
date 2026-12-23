// What each error code of the season actions says. Shared by the manage page and the "Add to <season>" buttons (round 1625).
import type { MessageKey } from "@/lib/i18n/core";

export const SEASON_ERRORS: Record<string, MessageKey> = {
  name: "season.err.name", dates: "season.err.dates", points: "season.err.points", bestOf: "season.err.bestOf", minEvents: "season.err.minEvents",
  save: "season.err.save", tooManyEvents: "season.err.tooManyEvents", badLink: "season.err.badLink", pickEvent: "season.err.pickEvent",
  notFinished: "season.err.notFinished", wrongGame: "season.err.wrongGame", teams: "season.err.teams", notFound: "season.err.notFound",
  startggDown: "season.err.startggDown", tooBig: "season.err.tooBig", empty: "season.err.empty", already: "season.err.already", weight: "season.err.weight",
  playerName: "season.err.playerName", noMember: "season.err.noMember", tooManyAdmins: "season.err.tooManyAdmins", ownerOnly: "season.err.ownerOnly",
  confirmDelete: "season.err.confirmDelete",
};
