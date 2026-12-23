// Characters against the ratings (round 1090, docs/luckystats-parity-plan.md #9 "Insights", like Lucky Stats' how
// characters advance against expectation): over sets at majors where both players had a sure rating going in
// (lib/majorRatings.ts), how many sets each character's players won against the wins their ratings predicted. Only
// characters with MIN_SETS such sets; the page says plainly that small numbers swing.
import Link from "next/link";
import CharacterIcon from "@/components/CharacterIcon";
import { characterName } from "@/lib/characters";
import type { GameKey } from "@/lib/games";
import { getLang, getT } from "@/lib/i18n/server";
import { ratingBoard } from "@/lib/majorRatings";

const MIN_SETS = 40;

export default async function CharactersVsRatings({ game }: { game: GameKey }) {
  const board = await ratingBoard(game).catch(() => null);
  const rows = (board?.characters ?? [])
    .filter((c) => c.sets >= MIN_SETS && characterName(game, c.key))
    .map((c) => ({ ...c, per100: ((c.wins - c.expected) / c.sets) * 100 }))
    .sort((a, b) => b.per100 - a.per100);
  if (!rows.length) return null;
  const [t, lang] = await Promise.all([getT(), getLang()]);
  const num = (x: number, digits = 1) => x.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: digits });
  return (
    <section aria-labelledby="chars-vs" className="flex flex-col gap-2">
      <h2 id="chars-vs" className="font-bold">{t("history.chars.vsTitle")}</h2>
      <p className="text-sm text-muted">{t("history.chars.vsIntro", { min: MIN_SETS })}</p>
      <ol className="card rec">
        {rows.map((c) => (
          <li key={c.key} className="flex items-center gap-3 px-4 py-2">
            <CharacterIcon game={game} character={c.key} size={28} />
            <span className="min-w-0 flex-1">
              <Link href={`/games/${game}/${c.key}`} className="block truncate font-semibold hover:underline">{characterName(game, c.key)}</Link>
              <span className="block text-meta text-muted">{t("history.chars.vsLine", { wins: c.wins, sets: c.sets, expected: num(c.expected) })}</span>
            </span>
            <span className={`shrink-0 text-right font-display text-lg font-bold tabular-nums ${c.per100 >= 1 ? "text-success" : c.per100 <= -1 ? "text-danger" : "text-muted"}`} title={t("history.chars.vsPer100")}>
              {c.per100 > 0 ? "+" : c.per100 < 0 ? "−" : ""}
              {num(Math.abs(c.per100))}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-meta text-muted">{t("history.chars.vsHow")}</p>
    </section>
  );
}
