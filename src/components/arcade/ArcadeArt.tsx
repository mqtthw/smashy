// The Arcade's pictures (moved here from ArcadeHub.tsx in round 971 so a quiz's own start screen can show its card's
// picture too): 200 x 110, a few plain shapes each. Since round 1170 the games that show the game while you play have a
// scene painted from it instead (GamePhoto, tools/melee-disc/build-arcade-cards.mjs; Guess the major its top 8's
// lineup) or drawn live from it (TechChaseArt, DiArt, KillArt), the plain shapes showing where those files aren't served
// (the public copy). The others keep the plain shapes (Matthew, round 1171: Guess the move's and Which is faster?'s
// are truer to those games). QUIZ_LOOK: each knowledge quiz's
// title, one-line pitch, colour and picture, shared by its hub card and its start screen. GAME_LOOK (round 972): the
// same for the other play-anytime games, whose pages open with ArcadeBanner.
import type { MessageKey } from "@/lib/i18n/base";
import { T } from "@/lib/i18n/client";
import DiArt from "./DiArt";
import GamePhoto from "./GamePhoto";
import KillArt from "./KillArt";
import TechChaseArt from "./TechChaseArt";

const ink = "#12102e";

export const ART = {
  major: (
    <GamePhoto
      name="major"
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          {/* Each bar is slanted in its own place (a skew on the whole group slid the lower bars into the numbers). */}
          {[0, 1, 2, 3].map((i) => {
            const y = 17 + i * 21;
            const w = 88 - i * 14;
            return <path key={i} d={`M40 ${y}h${w}l-3 14h-${w}z`} fill={ink} opacity={0.85 - i * 0.14} />;
          })}
          {[1, 2, 3, 4].map((n, i) => <text key={n} x={30} y={29 + i * 21} fontSize="13" fontWeight="900" fontStyle="italic" textAnchor="end" fill={ink}>{n}</text>)}
          <rect x={138} y={32} width={48} height={42} fill="#fff" transform="rotate(8 162 53)" />
          <text x={162} y={64} fontSize="30" fontWeight="900" fontStyle="italic" textAnchor="middle" fill={ink} transform="rotate(8 162 53)">?</text>
        </svg>
      }
    />
  ),
  player: (
    <svg viewBox="0 0 200 110" aria-hidden="true">
      <circle cx={100} cy={38} r={22} fill={ink} />
      <path d="M58 110c0-30 18-44 42-44s42 14 42 44z" fill={ink} />
      <text x={100} y={49} fontSize="30" fontWeight="900" fontStyle="italic" textAnchor="middle" fill="#fff">?</text>
      {[0, 1, 2].map((i) => <rect key={i} x={150} y={22 + i * 20} width={34} height={11} fill="#fff" opacity={0.9 - i * 0.25} transform="skewX(-12)" />)}
    </svg>
  ),
  gauntlet: (
    <svg viewBox="0 0 200 110" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={18 + i * 34} y={40} width={28} height={28} rx={5} fill={i === 2 ? "#ff5a4f" : i === 4 ? ink : "#fff"} opacity={0.9} />)}
      <text x={162} y={63} fontSize="22" fontWeight="900" fontStyle="italic" fill="#fff">?</text>
    </svg>
  ),
  hl: (
    <svg viewBox="0 0 200 110" aria-hidden="true">
      <rect x={42} y={52} width={44} height={58} fill={ink} />
      <rect x={114} y={20} width={44} height={90} fill={ink} />
      <path d="M64 40l-12 0 12-16 12 16z" fill="#fff" transform="rotate(180 64 32)" />
      <path d="M136 14l-12 0 12-16 12 16z" fill="#fff" transform="translate(0 4)" />
    </svg>
  ),
  sets: (
    <svg viewBox="0 0 200 110" preserveAspectRatio="xMidYMid slice" className="!w-full" aria-hidden="true">
      <path d="M0 0h104l-24 110H0z" fill={ink} opacity={0.9} />
      <path d="M200 0h-84l-24 110h108z" fill="#fff" opacity={0.85} />
      <text x={100} y={68} fontSize="34" fontWeight="900" fontStyle="italic" textAnchor="middle" fill="#ffd447" stroke={ink} strokeWidth={2} paintOrder="stroke">VS</text>
    </svg>
  ),
  // Since round 976 the real outlines, moving (TechChaseArt); this plain picture shows until they load, or where
  // they aren't served.
  tech: (
    <TechChaseArt
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <rect x={14} y={86} width={172} height={6} fill={ink} />
          <path d="M52 86l4-34h20l6 34z" fill={ink} />
          <circle cx={68} cy={42} r={10} fill={ink} />
          <rect x={76} y={58} width={26} height={7} fill={ink} />
          <circle cx={140} cy={70} r={16} fill="#fff" />
          <path d="M118 50a26 26 0 0 1 36-6" fill="none" stroke="#fff" strokeWidth={4} strokeDasharray="6 5" />
        </svg>
      }
    />
  ),
  // Since round 991 one real hit and its DI, moving (DiArt); this plain picture shows until the outlines load, or
  // where they aren't served.
  di: (
    <DiArt
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <rect x={60} y={90} width={80} height={6} fill={ink} />
          <path d="M100 86C112 40 150 22 190 18" fill="none" stroke="#fff" strokeWidth={3} strokeDasharray="6 5" />
          <path d="M100 86C96 44 116 14 150 4" fill="none" stroke={ink} strokeWidth={5} />
          <circle cx={100} cy={82} r={9} fill={ink} />
          <path d="M70 60h-24m0 0 9-8m-9 8 9 8" fill="none" stroke={ink} strokeWidth={5} />
        </svg>
      }
    />
  ),
  frames: (
    <svg viewBox="0 0 200 110" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <rect key={i} x={22 + i * 13} y={22} width={10} height={24} fill={i < 3 ? "#fff" : ink} opacity={i < 3 ? 0.9 : 0.85} />)}
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <rect key={i} x={22 + i * 13} y={64} width={10} height={24} fill={i < 7 ? "#fff" : ink} opacity={i < 7 ? 0.9 : 0.85} />)}
    </svg>
  ),
  move: (
    <svg viewBox="0 0 200 110" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => <rect key={i} x={12 + i * 13} y={i >= 4 && i <= 6 ? 30 : 40} width={10} height={i >= 4 && i <= 6 ? 50 : 30} fill={i >= 4 && i <= 6 ? "#fff" : ink} opacity={0.9} />)}
      <text x={170} y={30} fontSize="28" fontWeight="900" fontStyle="italic" fill={ink}>?</text>
    </svg>
  ),
  // Call the punish (round 1147): a hit landing, the picture paused, and a question mark for what comes next.
  punish: (
    <GamePhoto
      name="punish"
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <rect x={20} y={86} width={160} height={6} fill={ink} />
          <circle cx={62} cy={58} r={11} fill={ink} />
          <path d="M62 69v15M70 62l20-6" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
          <path d="M96 48l6 8 9-3-5 8 7 6-10-1-3 9-3-9" fill="#fff" />
          <circle cx={122} cy={60} r={10} fill="#fff" opacity={0.85} />
          <rect x={140} y={14} width={8} height={24} fill={ink} />
          <rect x={154} y={14} width={8} height={24} fill={ink} />
          <text x={168} y={74} fontSize="34" fontWeight="900" fontStyle="italic" fill={ink}>?</text>
        </svg>
      }
    />
  ),
  // Who won the exchange? (round 1148): two players facing off, a pause, and the hit not landed yet.
  exchange: (
    <GamePhoto
      name="exchange"
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <rect x={20} y={86} width={160} height={6} fill={ink} />
          <circle cx={58} cy={56} r={11} fill={ink} />
          <path d="M58 67v17M66 60l14 4" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
          <circle cx={142} cy={56} r={11} fill="#fff" />
          <path d="M142 67v17M134 60l-14 4" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
          <path d="M92 52l8 10 8-10" fill="none" stroke={ink} strokeWidth={4} strokeDasharray="3 3" />
          <rect x={90} y={12} width={8} height={24} fill={ink} />
          <rect x={104} y={12} width={8} height={24} fill={ink} />
        </svg>
      }
    />
  ),
  // Stage quiz: a stage with three platforms, and a magnifying glass over a corner of it.
  stage: (
    <GamePhoto
      name="stage"
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <path d="M30 70h120l-14 14H44z" fill={ink} />
          <rect x={44} y={50} width={30} height={5} rx={2} fill={ink} />
          <rect x={106} y={50} width={30} height={5} rx={2} fill={ink} />
          <rect x={75} y={32} width={30} height={5} rx={2} fill={ink} />
          <circle cx={150} cy={52} r={20} fill="#fff" fillOpacity={0.35} stroke={ink} strokeWidth={6} />
          <path d="M164 66l16 16" stroke={ink} strokeWidth={8} strokeLinecap="round" />
        </svg>
      }
    />
  ),
  // React!: a figure mid-swing, and a stopwatch.
  react: (
    <GamePhoto
      name="react"
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <rect x={20} y={88} width={160} height={6} fill={ink} />
          <circle cx={70} cy={40} r={12} fill={ink} />
          <path d="M70 52v22M70 74l-12 14M70 74l12 14M70 58l26-14" fill="none" stroke={ink} strokeWidth={7} strokeLinecap="round" />
          <circle cx={140} cy={50} r={26} fill="#fff" stroke={ink} strokeWidth={6} />
          <rect x={134} y={14} width={12} height={8} rx={2} fill={ink} />
          <path d="M140 50l10-14" stroke={ink} strokeWidth={5} strokeLinecap="round" />
        </svg>
      }
    />
  ),
  // Who's playing? (Name the player): a player whose name tag is a question mark.
  name: (
    <GamePhoto
      name="name"
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <rect x={20} y={88} width={160} height={6} fill={ink} />
          <circle cx={100} cy={52} r={13} fill={ink} />
          <path d="M100 65v21M88 72l24 0" fill="none" stroke={ink} strokeWidth={7} strokeLinecap="round" />
          <rect x={70} y={8} width={60} height={26} rx={5} fill="#fff" />
          <path d="M96 34l4 7 4-7" fill="#fff" />
          <text x={100} y={29} textAnchor="middle" fontSize="22" fontWeight="900" fontStyle="italic" fill={ink}>???</text>
        </svg>
      }
    />
  ),
  // Which is safer on shield? (round 968): a shield bubble taking a hit, and a frame count under it.
  shield: (
    <svg viewBox="0 0 200 110" aria-hidden="true">
      <circle cx={70} cy={52} r={34} fill="rgb(255 255 255 / 0.35)" stroke="#fff" strokeWidth={4} />
      <path d="M150 52h-38m0 0 12-10m-12 10 12 10" fill="none" stroke={ink} strokeWidth={6} />
      <text x={128} y={30} fontSize="26" fontWeight="900" fontStyle="italic" fill={ink}>-12</text>
    </svg>
  ),
  // Since round 1001 a real Melee kill, moving (KillArt: Captain Falcon's knee on Fox on Battlefield); this plain
  // picture shows until the outlines load, or where they aren't served.
  kill: (
    <KillArt
      fallback={
        <svg viewBox="0 0 200 110" aria-hidden="true">
          <rect x={10} y={8} width={180} height={94} fill="none" stroke={ink} strokeWidth={3} strokeDasharray="8 6" />
          <rect x={70} y={78} width={60} height={5} fill={ink} />
          <path d="M100 76C108 46 132 22 176 12" fill="none" stroke={ink} strokeWidth={5} />
          <circle cx={100} cy={72} r={7} fill={ink} />
          <text x={150} y={70} fontSize="30" fontWeight="900" fontStyle="italic" fill="#fff">?</text>
        </svg>
      }
    />
  ),
};

/** `flat`: another colour for its card and title band, where its own is gold (gold means "picked" on the site), red (what to press), or its neighbor's on a shelf. */
export type QuizLook = { title: MessageKey; line: MessageKey; color: string; flat?: string; art: React.ReactNode };
/** The two daily puzzles. */
export const MAJOR_LOOK: QuizLook = { title: "history.arcade.major.title", line: "history.arcade.major.line", color: "#ffd447", flat: "#5ad1ff", art: ART.major };
export const PLAYER_LOOK: QuizLook = { title: "history.arcade.player.title", line: "history.arcade.player.line", color: "#ff6b5e", flat: "#ff9ad5", art: <span className="arcade-shadowed" aria-hidden="true"><GamePhoto name="major" fallback={ART.player} /></span> };
export const QUIZ_LOOK: Record<"frames" | "move" | "kill" | "shield", QuizLook> = {
  kill: { title: "history.arcade.fq.kill.title", line: "history.arcade.fq.kill.line", color: "#9dff6a", art: ART.kill },
  move: { title: "history.arcade.fq.move.title", line: "history.arcade.fq.move.line", color: "#ff9ad5", art: ART.move },
  frames: { title: "history.arcade.fq.frames.title", line: "history.arcade.fq.frames.line", color: "#6aa7ff", art: ART.frames },
  shield: { title: "history.arcade.fq.shield.title", line: "history.arcade.fq.shield.line", color: "#4fe3c1", art: ART.shield },
};

/** The daily gauntlet (round 1362): five answer squares, the last still to come. */
export const GAUNTLET_LOOK: QuizLook = {
  title: "history.arcade.gauntlet.title",
  line: "history.arcade.gauntlet.line",
  color: "#ffd447",
  flat: "#7dff9a",
  // Four painted scenes and the one still to come, cut on the slant (plain shapes don't show behind them).
  art: (
    <span className="arcade-five" aria-hidden="true">
      {["react", "l-cancel", "parry", "punish"].map((name) => <span key={name} data-pic={name}><GamePhoto name={name} fallback={null} /></span>)}
      <span>?</span>
    </span>
  ),
};

export const GAME_LOOK: Record<"getup" | "dodge" | "ledge" | "utech" | "techread" | "parry" | "shorthop" | "lcancel" | "powershield" | "wobble" | "hl" | "sets" | "tech" | "di" | "punish" | "exchange" | "name" | "react" | "stage" | "ultdi", QuizLook> = {
  // Read the getup and Read the dodge (round 1387): Captain Falcon lying on the floor with his two getup rolls faint
  // either side, and Fox shielding with his two rolls faint either side (tools/ultimate-files/build-floor-card.py, from
  // the trainers' outlines); the plain figures show where those pictures aren't there.
  getup: {
    title: "history.arcade.gu.title",
    line: "history.arcade.gu.line",
    color: "#f2c14e",
    flat: "#c58bff",
    art: (
      <GamePhoto
        name="getup"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <rect x={20} y={92} width={160} height={5} fill={ink} />
            <path d="M70 86h60" stroke={ink} strokeWidth={10} strokeLinecap="round" />
            <circle cx={140} cy={84} r={8} fill={ink} />
            <path d="M58 70H34M42 62l-8 8 8 8M150 60h26M168 52l8 8-8 8" fill="none" stroke={ink} strokeWidth={5} strokeLinecap="round" opacity={0.7} />
          </svg>
        }
      />
    ),
  },
  dodge: {
    title: "history.arcade.dg.title",
    line: "history.arcade.dg.line",
    color: "#7fd1ff",
    art: (
      <GamePhoto
        name="dodge"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <rect x={20} y={92} width={160} height={5} fill={ink} />
            <circle cx={100} cy={60} r={28} fill="none" stroke={ink} strokeWidth={5} opacity={0.7} />
            <circle cx={100} cy={52} r={8} fill={ink} />
            <path d="M100 60v14M100 74l-7 17M100 74l7 17M58 60H34M42 52l-8 8 8 8M142 60h24M158 52l8 8-8 8" fill="none" stroke={ink} strokeWidth={5} strokeLinecap="round" />
          </svg>
        }
      />
    ),
  },
  // Read the ledge (round 1386): Fox hanging on the ledge, his roll and ledge attack faint over the stage
  // (tools/ultimate-files/build-ledge-card.py, from the trainer's outlines); the plain figure shows where that picture isn't there.
  ledge: {
    title: "history.arcade.lg.title",
    line: "history.arcade.lg.line",
    color: "#59e0d0",
    art: (
      <GamePhoto
        name="ledge"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <path d="M70 50h120M70 50v50" fill="none" stroke={ink} strokeWidth={5} />
            <circle cx={60} cy={58} r={9} fill={ink} />
            <path d="M60 50l8 0M60 67v18M60 85l-6 14M60 85l6 14" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
            <text x={120} y={40} fontSize="26" fontWeight="900" fontStyle="italic" fill={ink}>?</text>
          </svg>
        }
      />
    ),
  },
  // The Ultimate tech trainers (round 1385): the tech trainer's picture is Wolf falling in tumble toward the floor over
  // the trainer's frame strip; read the tech's, Fox's tech roll in three poses (tools/ultimate-files/build-tech-card.py,
  // from the trainers' outlines). The plain figures show where those pictures aren't there.
  utech: {
    title: "history.arcade.ut.title",
    line: "history.arcade.ut.line",
    color: "#c58bff",
    flat: "#ff9ad5",
    art: (
      <GamePhoto
        name="tech"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <rect x={20} y={92} width={160} height={5} fill={ink} />
            <circle cx={92} cy={30} r={9} fill={ink} />
            <path d="M92 39l14 14M92 39l-16 8M106 53l18-4M106 53l4 18" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
            <path d="M150 20v40M142 52l8 10 8-10" fill="none" stroke={ink} strokeWidth={4} strokeLinecap="round" opacity={0.7} />
          </svg>
        }
      />
    ),
  },
  techread: {
    title: "history.arcade.tr.title",
    line: "history.arcade.tr.line",
    color: "#ff9f6b",
    art: (
      <GamePhoto
        name="tech-read"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <rect x={20} y={92} width={160} height={5} fill={ink} />
            <circle cx={100} cy={70} r={14} fill={ink} />
            <path d="M70 70H40M48 62l-8 8 8 8M130 70h30M152 62l8 8-8 8" fill="none" stroke={ink} strokeWidth={5} strokeLinecap="round" />
            <text x={93} y={40} fontSize="26" fontWeight="900" fontStyle="italic" fill={ink}>?</text>
          </svg>
        }
      />
    ),
  },
  // The parry trainer (round 1381), Ultimate's first: Captain Falcon's forward smash meeting Mario's shield, drawn from
  // the outlines traced from Ultimate's models (tools/ultimate-files/build-parry-card.py); the plain figure shows where
  // that picture isn't there.
  parry: {
    title: "history.arcade.pa.title",
    line: "history.arcade.pa.line",
    color: "#5ab8ff",
    art: (
      <GamePhoto
        name="parry"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <rect x={20} y={92} width={160} height={5} fill={ink} />
            <circle cx={70} cy={44} r={9} fill={ink} />
            <path d="M70 53v18M70 58l26-4M70 71l-10 18M70 71l10 18" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
            <circle cx={128} cy={58} r={26} fill="none" stroke={ink} strokeWidth={5} opacity={0.7} />
            <circle cx={128} cy={50} r={8} fill={ink} />
            <path d="M128 58v14M128 72l-7 17M128 72l7 17" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
          </svg>
        }
      />
    ),
  },
  // The short hop trainer (round 1380): Captain Falcon near the top of a short hop, the full hop's height marked above him (painted
  // from the disc); the plain figure shows where that picture isn't there.
  shorthop: {
    title: "history.arcade.sh.title",
    line: "history.arcade.sh.line",
    color: "#6fe3c1",
    art: (
      <GamePhoto
        name="short-hop"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <rect x={24} y={92} width={152} height={5} fill={ink} />
            <path d="M40 22h120" stroke="#fff" strokeWidth={3} strokeDasharray="8 6" opacity={0.6} />
            <path d="M40 46h120" stroke={ink} strokeWidth={3} strokeDasharray="3 5" />
            <circle cx={100} cy={52} r={9} fill={ink} />
            <path d="M100 61v16M100 66l-13 6M100 66l13 6M100 77l-9 9M100 77l9 9" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
          </svg>
        }
      />
    ),
  },
  // The L-cancel trainer (round 1371): Marth's forward air just above the floor, the seven frames that count lit under
  // it (painted from the disc); the plain figure shows where that picture isn't there.
  lcancel: {
    title: "history.arcade.lc.title",
    line: "history.arcade.lc.line",
    color: "#ff9d5c",
    flat: "#ff9ad5",
    art: (
      <GamePhoto
        name="l-cancel"
        fallback={
          <svg viewBox="0 0 200 110" aria-hidden="true">
            <rect x={24} y={78} width={152} height={5} fill={ink} />
            <circle cx={100} cy={30} r={9} fill={ink} />
            <path d="M100 39v20M100 46l-14-8M100 46l14-8M100 59l-10 14M100 59l10 14" fill="none" stroke={ink} strokeWidth={6} strokeLinecap="round" />
            <path d="M70 18v22M130 18v22" fill="none" stroke="#fff" strokeWidth={3} strokeDasharray="4 5" opacity={0.8} />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => <rect key={i} x={28 + i * 12.2} y={91} width={10} height={9} fill={i >= 4 && i <= 10 ? "#fff" : ink} opacity={i >= 4 && i <= 10 ? 0.95 : 0.5} />)}
          </svg>
        }
      />
    ),
  },
  // The power shield trainer and Wobble (round 1663), with our own training bots.
  powershield: { title: "history.arcade.ps.title", line: "history.arcade.ps.line", color: "#7fe7ff", art: <GamePhoto name="powershield" fallback={<svg viewBox="0 0 200 110" aria-hidden="true"><rect x={16} y={88} width={168} height={6} fill={ink} /><circle cx={138} cy={56} r={32} fill="#fff" opacity={0.45} /><circle cx={138} cy={56} r={32} fill="none" stroke={ink} strokeWidth={5} /><path d="M30 56H100" stroke={ink} strokeWidth={7} strokeLinecap="round" /></svg>} /> },
  wobble: { title: "history.arcade.wob.title", line: "history.arcade.wob.line", color: "#ffc93d", art: <GamePhoto name="wobble" fallback={<svg viewBox="0 0 200 110" aria-hidden="true"><path d="M14 55H186" stroke={ink} strokeWidth={5} />{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={34 + i * 33} cy={55} r={11} fill={i % 2 ? "#fff" : ink} />)}<circle cx={34} cy={55} r={19} fill="none" stroke={ink} strokeWidth={5} /></svg>} /> },
  hl: { title: "history.arcade.hl.title", line: "history.arcade.hl.line", color: "#5ad1ff", art: ART.hl },
  sets: { title: "history.arcade.sets.title", line: "history.arcade.sets.line", color: "#7dff9a", art: ART.sets },
  tech: { title: "history.arcade.tech.title", line: "history.arcade.tech.line", color: "#ffa040", art: ART.tech },
  di: { title: "history.arcade.di.title", line: "history.arcade.di.line", color: "#c58bff", art: ART.di },
  // Ultimate DI survival (round 1540, Matthew: "make an accurate ultimate visual for ultimate's DI Survival"): Final
  // Destination as the game draws it, Captain Falcon's forward smash launching Fox, and the path with and without DI
  // (tools/ultimate-files/build-ult-di-card.py); the plain DI picture shows where it isn't there.
  ultdi: { title: "history.arcade.di.title", line: "history.arcade.di.line", color: "#c58bff", art: <GamePhoto name="ult-di" fallback={<svg viewBox="0 0 200 110" aria-hidden="true"><rect x={60} y={90} width={80} height={6} fill={ink} /><path d="M100 86C112 40 150 22 190 18" fill="none" stroke="#fff" strokeWidth={3} strokeDasharray="6 5" /><path d="M100 86C96 44 116 14 150 4" fill="none" stroke={ink} strokeWidth={5} /><circle cx={100} cy={82} r={9} fill={ink} /></svg>} /> },
  punish: { title: "history.arcade.punish.title", line: "history.arcade.punish.line", color: "#ff8a5c", art: ART.punish },
  exchange: { title: "history.arcade.exchange.title", line: "history.arcade.exchange.line", color: "#5ad1ff", art: ART.exchange },
  name: { title: "history.arcade.name.title", line: "history.arcade.name.line", color: "#ffd447", flat: "#ff9ad5", art: ART.name },
  react: { title: "history.arcade.react.title", line: "history.arcade.react.line", color: "#7dff9a", flat: "#6aa7ff", art: ART.react },
  stage: { title: "history.arcade.stage.title", line: "history.arcade.stage.line", color: "#5ad1ff", flat: "#ffa040", art: ART.stage },
};

/** A game page's title (round 972): its card's picture and colour in a band, the title and one line over it. */
export function ArcadeBanner({ look }: { look: QuizLook }) {
  return (
    <header className="arcade-banner" style={{ "--tile": look.flat ?? look.color } as React.CSSProperties}>
      <span className="arcade-banner-art">{look.art}</span>
      <h1 className="arcade-banner-title"><T k={look.title} /></h1>
      <p className="arcade-banner-line"><T k={look.line} /></p>
    </header>
  );
}
