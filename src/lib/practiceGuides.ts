// Guides from top players (round 1276, Matthew: "Youtube guides from the best players like Cody Schwab(IBDW) would be
// the best for specific things like for example Cody Schwab's marth killer edgeguard flowchart"). Each guide is one
// named video by the player who made it. Smashy writes the steps in its own short words from what the video says
// (nothing added from memory: Smashy makes no claims of its own), each step links to that moment in the video, and
// the guide can be added as a practice routine. The video is the real guide; this is a map of it.
import type { Lang } from "./i18n/base";
import type { Block } from "./practice";

type L = Record<Lang, string>;

/** One step of a flowchart: the situation, what to do, the moment in the video (seconds), and what can follow. */
export type GuideStep = { when: L; then: L; at: number; next?: GuideStep[] };
export type GuideBlock = { title: L; minutes: number; note: L; count?: boolean; link?: string };

export type Guide = {
  key: string;
  title: L;
  /** Who made it, as their channel names them. */
  by: string;
  url: string;
  /** A written version of the same guide, and who wrote it. */
  doc?: { url: string; by: string };
  /** When the video was posted. */
  posted: string;
  /** The character the guide is for, and against (roster slugs from characters.ts). */
  as: string;
  vs: string | null;
  about: L;
  steps: GuideStep[];
  routine: { name: L; blocks: GuideBlock[] };
};

/** A link to a moment in a YouTube video. */
export const at = (url: string, seconds: number): string => `${url}${url.includes("?") ? "&" : "?"}t=${Math.max(0, Math.floor(seconds))}s`;
/** "3:50" for 230 seconds. */
export const clockAt = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const CODY_MARTH = "https://www.youtube.com/watch?v=gGsxOlV8aBw";
const BIGYELLOW_GNW = "https://www.youtube.com/watch?v=a4R4P0HsFcM";
const WALT_LINK = "https://www.youtube.com/watch?v=Nrd9JpP-UBE";
const RISHI_YOUNG_LINK = "https://www.youtube.com/watch?v=oeFRdDZ4utU";
const BIOHAZARD_NESS = "https://www.youtube.com/watch?v=dpv3ETJ53LA";
const RAMBLER_ZELDA = "https://www.youtube.com/watch?v=MNluDau1fGA";
const SKELETON_BOWSER = "https://www.youtube.com/watch?v=bkJubBzOcmQ";
const CHUDAT_PICHU = "https://www.youtube.com/watch?v=6kwkkDKzBms";
const SSBMT_KIRBY = "https://www.youtube.com/watch?v=ME-crYf5w0A";
const JUNEBUG_ROY = "https://www.youtube.com/watch?v=jwOC8khv-QE";
const JUNEBUG_MARIO = "https://www.youtube.com/watch?v=ptwewAayuTA";
const JUNEBUG_MEWTWO = "https://www.youtube.com/watch?v=G7kYJVF3-FE";
const M2K_SHEIK = "https://www.youtube.com/watch?v=tSNJxEkKoFM";
const JUNEBUG_DK = "https://www.youtube.com/watch?v=05m5VlU6Clg";
const SSBMT_FALCO = "https://www.youtube.com/watch?v=15myVh03yos";
const SSBMT_FALCON = "https://www.youtube.com/watch?v=sZQhGlHQ9uY";
const CDK_PEACH = "https://www.youtube.com/watch?v=4z3zzQpT2tE";
const SSBMT_SHEIK = "https://www.youtube.com/watch?v=0alnT4DiOco";
const PPMD_MOVEMENT = "https://www.youtube.com/watch?v=RRZeUKvPdhA";
const SSBMT_PUFF = "https://www.youtube.com/watch?v=ycpehXvkgsU";
const KODO_MARTH = "https://www.youtube.com/watch?v=NEiId-rbuv8";
const SSBMT_LUIGI = "https://www.youtube.com/watch?v=hXzI1QMr-UU";
const SSBMT_FOX = "https://www.youtube.com/watch?v=kXpQ9-TRop4";
const SLUG_ICS = "https://www.youtube.com/watch?v=QjFrQw77otY";
const MEKK_GANON = "https://www.youtube.com/watch?v=0Fjk4lKQVbY";
const FRANZ_DOC = "https://www.youtube.com/watch?v=DLJMZ7BXmUE";
const AXE_MARTH = "https://www.youtube.com/watch?v=RezJvR1OmO4";
const HUGS_SAMUS = "https://www.youtube.com/watch?v=is0DOA5lYuw";
const AMSA_YOSHI = "https://www.youtube.com/watch?v=AHJ_P14T5i4";
const PPMD_MARTH = "https://www.youtube.com/watch?v=bIm6oEMR5Ik";
const S2J_FALCON = "https://www.youtube.com/watch?v=Jn_u2kenwcc";
const MANGO_FALCO = "https://www.youtube.com/watch?v=4pEMYYOYs3A";
const ARMADA_PEACH = "https://www.youtube.com/watch?v=mKLGhUAO-V8";
const HBOX_MARTH = "https://www.youtube.com/watch?v=h7IkCDl9Fqg";
const PIP_FOX = "https://www.youtube.com/watch?v=z5bL18yWvuU";
const PIP_SHEIK = "https://www.youtube.com/watch?v=YOFaIv9u7j4";

export const GUIDES: Guide[] = [
  {
    key: "cody-fox-marth-edgeguard",
    title: {
      en: "Fox edgeguarding Marth: the Marth killer flowchart",
      es: "Fox contra Marth fuera del escenario: el diagrama del Marth killer",
      fr: "Fox contre Marth hors du terrain : l’organigramme du Marth killer",
      ja: "フォックスのマルス復帰阻止：マルスキラーのフローチャート",
    },
    by: "Cody Schwab (iBDW)",
    url: CODY_MARTH,
    posted: "2020-12-03",
    as: "fox",
    vs: "marth",
    about: {
      en: "A base to build on, not every case. The point: a mix-up Marth can’t react to, and if you guess wrong you’re still safe.",
      es: "Una base para construir, no todos los casos. La idea: una mezcla a la que Marth no puede reaccionar, y si fallas sigues a salvo.",
      fr: "Une base sur laquelle construire, pas tous les cas. L’idée : un mix-up auquel Marth ne peut pas réagir, et si tu te trompes tu restes en sécurité.",
      ja: "全ケースではなく土台。ポイントは、マルスが反応できない択で、読み違えても安全なこと。",
    },
    steps: [
      {
        when: { en: "Marth is low, coming back to the ledge", es: "Marth está abajo, volviendo al borde", fr: "Marth est bas et revient vers le bord", ja: "マルスが低い位置から崖に戻ってくる" },
        then: {
          en: "Light-shield at the ledge, angled away from the stage: the Marth killer. Do it late, as he gets close; too early and he can react.",
          es: "Escudo ligero en el borde, inclinado hacia fuera del escenario: el Marth killer. Hazlo tarde, cuando esté cerca; si es pronto, puede reaccionar.",
          fr: "Bouclier léger au bord, incliné vers l’extérieur : le Marth killer. Fais-le tard, quand il approche ; trop tôt, il peut réagir.",
          ja: "崖でステージの外側に傾けたライトシールド：マルスキラー。近づいてから遅めに。早いと反応される。",
        },
        at: 230,
        next: [
          {
            when: { en: "He up-Bs to grab the ledge", es: "Usa arriba+B para agarrar el borde", fr: "Il fait haut+B pour prendre le bord", ja: "上Bで崖をつかみに来る" },
            then: {
              en: "Jump out of shield and shine (back air at high percent). Hold toward the stage, so if he hits you, you land on stage.",
              es: "Salta desde el escudo y shine (aéreo trasero con porcentaje alto). Mantén hacia el escenario: si te golpea, caes en él.",
              fr: "Saute depuis le bouclier et shine (arrière aérien à haut pourcentage). Tiens vers le terrain : s’il te touche, tu retombes dessus.",
              ja: "シールドからジャンプしてシャイン（高％なら後ろ空中攻撃）。ステージ方向に入れておけば、当てられてもステージに戻れる。",
            },
            at: 198,
          },
          {
            when: { en: "His up-B goes past your shield and misses you", es: "Su arriba+B pasa por detrás de tu escudo sin tocarte", fr: "Son haut+B passe derrière ton bouclier sans te toucher", ja: "上Bがシールドの後ろを通って当たらない" },
            then: {
              en: "Jump and shine back toward him. Jumping is right almost every time; a drop-shield shine only in rare spots.",
              es: "Salta y haz shine hacia atrás, hacia él. Saltar es lo correcto casi siempre; soltar escudo y shine, solo en casos raros.",
              fr: "Saute et shine vers l’arrière, sur lui. Sauter est le bon choix presque toujours ; lâcher le bouclier puis shine, seulement dans de rares cas.",
              ja: "ジャンプして後ろ向きにシャイン。ほぼ毎回ジャンプが正解。シールド解除シャインはまれな場面だけ。",
            },
            at: 408,
          },
          {
            when: { en: "He air-dodges to the ledge, or up-Bs early", es: "Hace esquive aéreo al borde, o arriba+B pronto", fr: "Il esquive vers le bord, ou fait haut+B tôt", ja: "崖へ空中回避、または早めの上B" },
            then: {
              en: "Short hop back and shine, or drop shield and shine. The short hop is the better default.",
              es: "Salto corto hacia atrás y shine, o suelta el escudo y shine. El salto corto es mejor por defecto.",
              fr: "Petit saut arrière et shine, ou lâche le bouclier et shine. Le petit saut est le meilleur réflexe.",
              ja: "後ろ小ジャンプでシャイン、またはシールド解除でシャイン。基本は小ジャンプの方が良い。",
            },
            at: 371,
          },
          {
            when: { en: "He uses Counter", es: "Usa Contraataque", fr: "Il utilise Contre", ja: "カウンターを使う" },
            then: {
              en: "If it hits, be ready to survive or get back to the stage. If it misses, shine the end of it on reaction.",
              es: "Si te golpea, prepárate para sobrevivir o volver al escenario. Si falla, haz shine al final por reacción.",
              fr: "S’il te touche, prépare-toi à survivre ou à revenir. S’il rate, shine la fin de l’attaque en réaction.",
              ja: "当たったら耐えるかステージに戻る準備を。外れたら、終わり際に反応でシャイン。",
            },
            at: 252,
          },
          {
            when: { en: "His up-B reaches the stage and knocks you to the ledge", es: "Su arriba+B llega al escenario y te manda al borde", fr: "Son haut+B atteint le terrain et te renvoie au bord", ja: "上Bがステージまで届き、自分が崖に押し出される" },
            then: {
              en: "Punish from the ledge. High percent: ledge hop, up smash. Under about 40%: ledge hop, grab (he can ASDI down and tech a drill). About 40–70%: late drill, then grab or shine. A messy ledgedash still works.",
              es: "Castiga desde el borde. Porcentaje alto: salto desde el borde y smash arriba. Menos de ~40 %: salto desde el borde y agarre (puede hacer ASDI abajo y tech al taladro). ~40–70 %: taladro tardío y luego agarre o shine. Un ledgedash torpe también sirve.",
              fr: "Punis depuis le bord. Haut pourcentage : saut depuis le bord, smash haut. Moins de ~40 % : saut depuis le bord, choppe (il peut faire un ASDI bas et tech la vrille). ~40–70 % : vrille tardive, puis choppe ou shine. Un ledgedash approximatif suffit.",
              ja: "崖から反撃。高％：崖ジャンプから上スマ。約40％未満：崖ジャンプからつかみ（下ASDIでドリルを受け身される）。約40〜70％：遅めのドリルからつかみかシャイン。雑な崖ダッシュでも大丈夫。",
            },
            at: 269,
          },
          {
            when: { en: "He hits the pixel-perfect sweet spot", es: "Acierta el punto exacto al píxel", fr: "Il réussit le sweet spot au pixel près", ja: "ピクセル単位の完璧なスイートスポット" },
            then: {
              en: "He earned that one. Nobody gets it every time.",
              es: "Esa se la ganó. Nadie lo logra siempre.",
              fr: "Celle-là, il l’a méritée. Personne ne la réussit à chaque fois.",
              ja: "それは相手の勝ち。毎回できる人はいない。",
            },
            at: 181,
          },
        ],
      },
      {
        when: { en: "Marth is high or far out", es: "Marth está alto o lejos", fr: "Marth est haut ou loin", ja: "マルスが高い、または遠い" },
        then: {
          en: "Jump out toward him. If he side-Bs, shine on reaction; if not, fall back and grab the ledge around his up-B.",
          es: "Salta hacia él. Si usa lateral+B, shine por reacción; si no, vuelve y agarra el borde esquivando su arriba+B.",
          fr: "Saute vers lui. S’il fait côté+B, shine en réaction ; sinon, reviens et prends le bord autour de son haut+B.",
          ja: "外へジャンプ。横Bなら反応でシャイン。しなければ戻って、上Bをかわして崖をつかむ。",
        },
        at: 92,
      },
    ],
    routine: {
      name: { en: "Edgeguarding Marth (Cody’s flowchart)", es: "Fuera del escenario vs Marth (diagrama de Cody)", fr: "Hors du terrain contre Marth (organigramme de Cody)", ja: "マルス復帰阻止（Codyのフローチャート）" },
      blocks: [
        {
          title: { en: "Watch Cody’s flowchart", es: "Mira el diagrama de Cody", fr: "Regarde l’organigramme de Cody", ja: "Codyのフローチャートを見る" },
          minutes: 9,
          note: { en: "Cody Schwab (iBDW), December 2020.", es: "Cody Schwab (iBDW), diciembre de 2020.", fr: "Cody Schwab (iBDW), décembre 2020.", ja: "Cody Schwab（iBDW）、2020年12月。" },
          link: CODY_MARTH,
        },
        {
          title: { en: "Late Marth killer at the ledge", es: "Marth killer tardío en el borde", fr: "Marth killer tardif au bord", ja: "崖で遅めのマルスキラー" },
          minutes: 5,
          count: true,
          note: {
            en: "A friend or a CPU Marth recovering low. Light shield, angled away, late. J hit, K miss.",
            es: "Un amigo o una CPU Marth volviendo por abajo. Escudo ligero, inclinado hacia fuera, tarde. J acierto, K fallo.",
            fr: "Un ami ou un Marth ordinateur qui revient bas. Bouclier léger, incliné vers l’extérieur, tard. J réussi, K raté.",
            ja: "友達かCPUのマルスに低く復帰してもらう。外側に傾けたライトシールドを遅めに。J成功、K失敗。",
          },
        },
        {
          title: { en: "Jump out of shield and shine", es: "Salta desde el escudo y shine", fr: "Saute depuis le bouclier et shine", ja: "シールドからジャンプしてシャイン" },
          minutes: 5,
          count: true,
          note: {
            en: "From the Marth killer shield: jump toward him and shine, holding toward the stage. J hit, K miss.",
            es: "Desde el escudo del Marth killer: salta hacia él y shine, manteniendo hacia el escenario. J acierto, K fallo.",
            fr: "Depuis le bouclier du Marth killer : saute vers lui et shine, en tenant vers le terrain. J réussi, K raté.",
            ja: "マルスキラーのシールドから、相手へジャンプしてシャイン。ステージ方向に入れたまま。J成功、K失敗。",
          },
        },
        {
          title: { en: "Ledge punishes by percent", es: "Castigos desde el borde según porcentaje", fr: "Punitions depuis le bord selon le pourcentage", ja: "％別の崖からの反撃" },
          minutes: 5,
          note: {
            en: "High: ledge hop up smash. Under ~40%: ledge hop grab. ~40–70%: late drill, then grab or shine.",
            es: "Alto: salto desde el borde y smash arriba. Menos de ~40 %: agarre. ~40–70 %: taladro tardío y agarre o shine.",
            fr: "Haut : saut depuis le bord, smash haut. Moins de ~40 % : choppe. ~40–70 % : vrille tardive, puis choppe ou shine.",
            ja: "高％：崖ジャンプ上スマ。約40％未満：崖ジャンプつかみ。約40〜70％：遅めのドリルからつかみかシャイン。",
          },
        },
        {
          title: { en: "Play Marths with the flowchart", es: "Juega contra Marths con el diagrama", fr: "Joue contre des Marth avec l’organigramme", ja: "フローチャートを使ってマルスと対戦" },
          minutes: 0,
          link: "/play",
          note: {
            en: "Netplay or friends. One cue: late shield, then jump and shine.",
            es: "Netplay o amigos. Una pista: escudo tarde, luego salta y shine.",
            fr: "Netplay ou amis. Une consigne : bouclier tard, puis saut et shine.",
            ja: "ネット対戦か友達と。意識すること：遅めのシールド、それからジャンプしてシャイン。",
          },
        },
      ],
    },
  },
  {
    key: "pipsqueak-sheik-falcon-edgeguard",
    title: {
      en: "Sheik edgeguarding Captain Falcon: the full flowchart",
      es: "Sheik contra Captain Falcon fuera del escenario: el diagrama completo",
      fr: "Sheik contre Captain Falcon hors du terrain : l’organigramme complet",
      ja: "シークのキャプテン・ファルコン復帰阻止：フローチャート完全版",
    },
    by: "Pipsqueak",
    url: PIP_SHEIK,
    doc: { url: "https://docs.google.com/document/d/1pPfKAK0C-OFe_aYYuB5bxXxnoqc8qj8wpKTKFlQ6_7Y/edit", by: "Luu (@SSBM_Luu)" },
    posted: "2021-12-01",
    as: "sheik",
    vs: "captain-falcon",
    about: {
      en: "The rule of thumb: if Falcon can’t double jump to the ledge, he has to up-B, and you should be able to kill him. If he can, you have to play a mix-up.",
      es: "La regla general: si Falcon no puede llegar al borde con el doble salto, tiene que usar arriba+B y deberías poder matarlo. Si puede, tienes que jugar una mezcla.",
      fr: "La règle de base : si Falcon ne peut pas atteindre le bord au double saut, il doit faire haut+B, et tu devrais pouvoir le tuer. S’il peut, il faut jouer un mix-up.",
      ja: "基本ルール：ファルコンが2段ジャンプで崖に届かないなら上Bしかなく、倒せるはず。届くなら択をかける必要がある。",
    },
    steps: [
      {
        when: { en: "You’ve just hit Falcon offstage", es: "Acabas de mandar a Falcon fuera del escenario", fr: "Tu viens d’envoyer Falcon hors du terrain", ja: "ファルコンをステージ外に飛ばした直後" },
        then: {
          en: "Roll toward the ledge and see where he is. Don’t grab the ledge when he can go high: most far-away up-Bs are covered from the stage.",
          es: "Rueda hacia el borde y mira dónde está. No agarres el borde si puede subir alto: casi todos los arriba+B lejanos se cubren desde el escenario.",
          fr: "Roule vers le bord et regarde où il est. Ne prends pas le bord s’il peut monter haut : la plupart des haut+B lointains se couvrent depuis le terrain.",
          ja: "崖の方へ回避して相手の位置を確認。高く来られる時は崖をつかまない。遠くからの上Bはほぼステージ上から対応できる。",
        },
        at: 84,
      },
      {
        when: { en: "He’s high", es: "Está alto", fr: "Il est haut", ja: "相手が高い" },
        then: {
          en: "Jump out and back air every up-B. The very high up-B is the hardest. If he fades back, you still get to the ledge first even when the back air misses.",
          es: "Salta y haz aéreo trasero a cada arriba+B. El arriba+B muy alto es el más difícil. Si se aleja, llegas al borde antes aunque falles el aéreo.",
          fr: "Saute et fais un arrière aérien sur chaque haut+B. Le haut+B très haut est le plus dur. S’il recule, tu prends le bord avant lui même si l’aérien rate.",
          ja: "外へジャンプして毎回後ろ空中攻撃。とても高い上Bが一番難しい。相手が後ろに下がれば、空振りしても先に崖を取れる。",
        },
        at: 550,
      },
      {
        when: { en: "He’s at middle height", es: "Está a media altura", fr: "Il est à mi-hauteur", ja: "相手が中くらいの高さ" },
        then: {
          en: "Jump out on top of him and back air (maybe twice). If he double jumps and air-dodges to the stage, short hop reverse neutral air.",
          es: "Salta encima de él y aéreo trasero (quizá dos). Si hace doble salto y esquive aéreo al escenario, salto corto y aéreo neutro invertido.",
          fr: "Saute au-dessus de lui et arrière aérien (peut-être deux). S’il double saute et esquive vers le terrain, petit saut et neutre aérien inversé.",
          ja: "相手の真上にジャンプして後ろ空中攻撃（2回のことも）。2段ジャンプと空中回避でステージに来たら、小ジャンプ反転空N。",
        },
        at: 738,
      },
      {
        when: { en: "He’s low, right below the ledge", es: "Está bajo, justo debajo del borde", fr: "Il est bas, juste sous le bord", ja: "相手が低く、崖のすぐ下" },
        then: {
          en: "If you have time to run off before he up-Bs: soft neutral air (he can’t tech it under 74%), soft back air, or needles. A strong back air can be teched.",
          es: "Si tienes tiempo de bajar antes de su arriba+B: aéreo neutro suave (no puede hacer tech por debajo del 74 %), aéreo trasero suave o agujas. Un aéreo trasero fuerte se puede tech.",
          fr: "Si tu as le temps de descendre avant son haut+B : neutre aérien faible (il ne peut pas tech sous 74 %), arrière aérien faible ou aiguilles. Un arrière aérien fort peut être tech.",
          ja: "上Bの前に崖から降りる時間があれば：弱い空N（74％未満は受け身不可）、弱い後ろ空中攻撃、または仕込み針。強い後ろ空中攻撃は受け身される。",
        },
        at: 268,
        next: [
          {
            when: { en: "You want to down smash", es: "Quieres hacer smash abajo", fr: "Tu veux faire un smash bas", ja: "下スマをしたくなる" },
            then: {
              en: "Don’t, unless you’re under 12% (his up-B won’t knock you down): then take the up-B and run off forward air before he can act. Down smash loses to tech, then up-B.",
              es: "No, salvo que tengas menos del 12 % (su arriba+B no te derriba): recibe el arriba+B y baja con aéreo delantero antes de que actúe. El smash abajo pierde contra tech y arriba+B.",
              fr: "Non, sauf sous 12 % (son haut+B ne te met pas au sol) : encaisse le haut+B et descends avec avant aérien avant qu’il agisse. Le smash bas perd contre tech puis haut+B.",
              ja: "やめる。12％未満（上Bでダウンしない）なら別：上Bを受けてから、相手が動く前に崖から降りて前空中攻撃。下スマは受け身→上Bに負ける。",
            },
            at: 124,
          },
          {
            when: { en: "He techs and up-Bs", es: "Hace tech y arriba+B", fr: "Il tech puis fait haut+B", ja: "受け身して上B" },
            then: {
              en: "Down tilt, forward air, neutral air and needles all work with good timing; forward air or needles if there’s time. After the hit, dash back. If he up-Bs instantly, back air after the dash back.",
              es: "Tilt abajo, aéreo delantero, aéreo neutro y agujas sirven con buen timing; aéreo delantero o agujas si hay tiempo. Tras el golpe, retrocede corriendo. Si usa arriba+B al instante, aéreo trasero tras retroceder.",
              fr: "Tilt bas, avant aérien, neutre aérien et aiguilles marchent avec un bon timing ; avant aérien ou aiguilles si tu as le temps. Après le coup, dash arrière. S’il fait haut+B tout de suite, arrière aérien après le dash.",
              ja: "下強、前空中攻撃、空N、仕込み針はタイミング次第でどれも有効。時間があれば前空中攻撃か仕込み針。当てたらダッシュで下がる。即上Bなら、下がった後に後ろ空中攻撃。",
            },
            at: 835,
          },
          {
            when: { en: "He delays his up-B", es: "Retrasa su arriba+B", fr: "Il retarde son haut+B", ja: "上Bを遅らせる" },
            then: {
              en: "Reset with needles, or wavedash back to the ledge: you can react to either timing.",
              es: "Reinicia con agujas o haz wavedash atrás hacia el borde: puedes reaccionar a cualquiera de los dos tiempos.",
              fr: "Recommence avec des aiguilles, ou wavedash arrière vers le bord : tu peux réagir aux deux timings.",
              ja: "仕込み針でリセットするか、崖へ後ろ向きにウェーブダッシュ。どちらのタイミングにも反応できる。",
            },
            at: 1001,
          },
          {
            when: { en: "He techs and air-dodges to the stage", es: "Hace tech y esquive aéreo al escenario", fr: "Il tech puis esquive vers le terrain", ja: "受け身して空中回避でステージへ" },
            then: { en: "Dash back and grab.", es: "Retrocede corriendo y agarra.", fr: "Dash arrière et choppe.", ja: "ダッシュで下がってつかみ。" },
            at: 481,
          },
        ],
      },
    ],
    routine: {
      name: { en: "Edgeguarding Falcon as Sheik (Pipsqueak’s flowchart)", es: "Sheik vs Falcon fuera del escenario (diagrama de Pipsqueak)", fr: "Sheik contre Falcon hors du terrain (organigramme de Pipsqueak)", ja: "シークのファルコン復帰阻止（Pipsqueakのフローチャート）" },
      blocks: [
        {
          title: { en: "Watch Pipsqueak’s flowchart", es: "Mira el diagrama de Pipsqueak", fr: "Regarde l’organigramme de Pipsqueak", ja: "Pipsqueakのフローチャートを見る" },
          minutes: 22,
          note: { en: "Pipsqueak, December 2021. Written version by Luu.", es: "Pipsqueak, diciembre de 2021. Versión escrita de Luu.", fr: "Pipsqueak, décembre 2021. Version écrite par Luu.", ja: "Pipsqueak、2021年12月。文章版はLuu。" },
          link: PIP_SHEIK,
        },
        {
          title: { en: "Back air the high up-B", es: "Aéreo trasero al arriba+B alto", fr: "Arrière aérien sur le haut+B haut", ja: "高い上Bに後ろ空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "From the stage, not the ledge. Jump out and back air. J hit, K miss.", es: "Desde el escenario, no el borde. Salta y aéreo trasero. J acierto, K fallo.", fr: "Depuis le terrain, pas le bord. Saute et arrière aérien. J réussi, K raté.", ja: "崖ではなくステージから。外へジャンプして後ろ空中攻撃。J成功、K失敗。" },
        },
        {
          title: { en: "Run-off soft neutral air", es: "Bajar con aéreo neutro suave", fr: "Descente avec neutre aérien faible", ja: "崖降り弱空N" },
          minutes: 5,
          count: true,
          note: { en: "Falcon low below the ledge. Run off, soft neutral air (untechable under 74%). J hit, K miss.", es: "Falcon bajo el borde. Baja y aéreo neutro suave (sin tech por debajo del 74 %). J acierto, K fallo.", fr: "Falcon sous le bord. Descends, neutre aérien faible (pas de tech sous 74 %). J réussi, K raté.", ja: "ファルコンが崖の下。崖から降りて弱空N（74％未満は受け身不可）。J成功、K失敗。" },
        },
        {
          title: { en: "Hit, then dash back", es: "Golpea y retrocede corriendo", fr: "Touche, puis dash arrière", ja: "当ててからダッシュで下がる" },
          minutes: 5,
          count: true,
          note: { en: "Forward air or needles on the tech, dash back right away, back air an instant up-B. J hit, K miss.", es: "Aéreo delantero o agujas al tech, retrocede enseguida, aéreo trasero si usa arriba+B al instante. J acierto, K fallo.", fr: "Avant aérien ou aiguilles sur le tech, dash arrière tout de suite, arrière aérien sur un haut+B immédiat. J réussi, K raté.", ja: "受け身に前空中攻撃か仕込み針、すぐダッシュで下がり、即上Bには後ろ空中攻撃。J成功、K失敗。" },
        },
        {
          title: { en: "Play Falcons with the flowchart", es: "Juega contra Falcons con el diagrama", fr: "Joue contre des Falcon avec l’organigramme", ja: "フローチャートを使ってファルコンと対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: can he double jump to the ledge? If not, he’s dead.", es: "Una pista: ¿llega al borde con el doble salto? Si no, está muerto.", fr: "Une consigne : peut-il atteindre le bord au double saut ? Sinon, il est mort.", ja: "意識すること：2段ジャンプで崖に届く？届かないなら倒せる。" },
        },
      ],
    },
  },
  {
    key: "pipsqueak-fox-falcon-edgeguard",
    title: {
      en: "Fox edgeguarding Captain Falcon: roll to ledge, then read his height",
      es: "Fox contra Captain Falcon fuera del escenario: rueda al borde y lee su altura",
      fr: "Fox contre Captain Falcon hors du terrain : roulade au bord, puis lis sa hauteur",
      ja: "フォックスのキャプテン・ファルコン復帰阻止：崖へ回避して高さを見る",
    },
    by: "Pipsqueak",
    url: PIP_FOX,
    posted: "2021-10-04",
    as: "fox",
    vs: "captain-falcon",
    about: {
      en: "Three steps: how far is he, how high is he, then ledge or back air. If he can’t double jump to the ledge, he should be dead every time.",
      es: "Tres pasos: a qué distancia está, a qué altura, y luego borde o aéreo trasero. Si no llega al borde con el doble salto, debería morir siempre.",
      fr: "Trois étapes : à quelle distance il est, à quelle hauteur, puis bord ou arrière aérien. S’il ne peut pas atteindre le bord au double saut, il devrait mourir à chaque fois.",
      ja: "3ステップ：距離、高さ、そして崖か後ろ空中攻撃。2段ジャンプで崖に届かないなら、毎回倒せるはず。",
    },
    steps: [
      {
        when: { en: "He’s close enough to double jump to the ledge", es: "Está lo bastante cerca para llegar al borde con el doble salto", fr: "Il est assez près pour atteindre le bord au double saut", ja: "2段ジャンプで崖に届く距離" },
        then: {
          en: "Nothing is guaranteed: it’s a 50/50. A run-off shine beats an air dodge to the stage, and a walk-off shine lets you air dodge if he gets the ledge. A missed forward smash gets you hit from the ledge.",
          es: "Nada es seguro: es un 50/50. Un shine bajando del borde gana al esquive aéreo al escenario, y bajar caminando con shine te deja esquivar si agarra el borde. Si fallas un smash lateral, te golpea desde el borde.",
          fr: "Rien n’est garanti : c’est du 50/50. Un shine en descendant bat l’esquive vers le terrain, et un shine en marchant te laisse esquiver s’il prend le bord. Un smash avant raté, et il te touche depuis le bord.",
          ja: "確定はなく五分の読み合い。崖降りシャインはステージへの空中回避に勝ち、歩き降りシャインなら崖を取られても空中回避できる。横スマを外すと崖から反撃される。",
        },
        at: 64,
      },
      {
        when: { en: "He’s too far to double jump to the ledge", es: "Está demasiado lejos para llegar con el doble salto", fr: "Il est trop loin pour atteindre le bord au double saut", ja: "2段ジャンプでは崖に届かない距離" },
        then: {
          en: "Roll to the ledge (a dash and edge cancel works too) to stand as close as you can. Then wait for his up-B and react to its height.",
          es: "Rueda hacia el borde (también sirve correr y cancelar en el borde) para quedar lo más cerca posible. Luego espera su arriba+B y reacciona a la altura.",
          fr: "Roule vers le bord (une course avec edge cancel marche aussi) pour être au plus près. Puis attends son haut+B et réagis à sa hauteur.",
          ja: "崖へ回避（ダッシュからのエッジキャンセルでも可）してできるだけ崖に近づく。上Bを待って高さに反応する。",
        },
        at: 198,
        next: [
          {
            when: { en: "His up-B is high", es: "Su arriba+B es alto", fr: "Son haut+B est haut", ja: "上Bが高い" },
            then: {
              en: "Double jump (or full jump) back air, timed with his up-B; later than you think. Even if it misses, it walls him and you get to the ledge first. If it hits soft, the situation resets: do it again.",
              es: "Doble salto (o salto completo) y aéreo trasero, a la vez que su arriba+B; más tarde de lo que crees. Aunque falle, le hace de muro y llegas antes al borde. Si golpea suave, se reinicia: repítelo.",
              fr: "Double saut (ou grand saut) et arrière aérien, en même temps que son haut+B ; plus tard que tu ne crois. Même raté, ça lui fait un mur et tu prends le bord avant lui. Si ça touche faiblement, tout recommence : refais-le.",
              ja: "上Bに合わせて2段ジャンプ（または大ジャンプ）後ろ空中攻撃。思ったより遅め。外れても壁になり、先に崖を取れる。弱く当たれば同じ状況に戻るので、もう一度。",
            },
            at: 327,
          },
          {
            when: { en: "His up-B is low", es: "Su arriba+B es bajo", fr: "Son haut+B est bas", ja: "上Bが低い" },
            then: {
              en: "Grab the ledge and shine him (or a rising back air). His up-B is slow, so you don’t need a fast reaction.",
              es: "Agarra el borde y haz shine (o aéreo trasero subiendo). Su arriba+B es lento, no necesitas reaccionar rápido.",
              fr: "Prends le bord et shine-le (ou arrière aérien en montant). Son haut+B est lent, pas besoin d’une réaction rapide.",
              ja: "崖をつかんでシャイン（または上昇後ろ空中攻撃）。上Bは遅いので、反応は速くなくていい。",
            },
            at: 621,
          },
          {
            when: { en: "You want to grab the ledge early", es: "Quieres agarrar el borde pronto", fr: "Tu veux prendre le bord tôt", ja: "早めに崖をつかみたくなる" },
            then: {
              en: "Wait. Check his distance, then his height, then grab: grab too early and your invincibility runs out, so he can hug you on the way up.",
              es: "Espera. Mira la distancia, luego la altura, y entonces agarra: si agarras pronto se acaba tu invencibilidad y puede abrazarte al subir.",
              fr: "Attends. Regarde la distance, puis la hauteur, puis prends le bord : trop tôt, ton invincibilité s’arrête et il peut t’agripper en montant.",
              ja: "待つ。距離、高さを確認してからつかむ。早すぎると無敵が切れて、上Bでつかまれる。",
            },
            at: 743,
          },
        ],
      },
      {
        when: { en: "He’s at low percent", es: "Tiene poco porcentaje", fr: "Il est à bas pourcentage", ja: "相手が低％" },
        then: {
          en: "A back air may not send him far; keep looping the same flowchart until he’s high enough to die.",
          es: "Un aéreo trasero puede no mandarlo lejos; repite el mismo diagrama hasta que tenga porcentaje para morir.",
          fr: "Un arrière aérien peut ne pas l’envoyer loin ; reboucle le même organigramme jusqu’à ce qu’il ait assez de pourcentage pour mourir.",
          ja: "後ろ空中攻撃で遠くに飛ばないこともある。倒せる％になるまで同じフローチャートを繰り返す。",
        },
        at: 701,
      },
    ],
    routine: {
      name: { en: "Edgeguarding Falcon as Fox (Pipsqueak’s flowchart)", es: "Fox vs Falcon fuera del escenario (diagrama de Pipsqueak)", fr: "Fox contre Falcon hors du terrain (organigramme de Pipsqueak)", ja: "フォックスのファルコン復帰阻止（Pipsqueakのフローチャート）" },
      blocks: [
        {
          title: { en: "Watch Pipsqueak’s flowchart", es: "Mira el diagrama de Pipsqueak", fr: "Regarde l’organigramme de Pipsqueak", ja: "Pipsqueakのフローチャートを見る" },
          minutes: 16,
          note: { en: "Pipsqueak, October 2021. His video’s description links the save state he uses.", es: "Pipsqueak, octubre de 2021. La descripción del vídeo enlaza el estado guardado que usa.", fr: "Pipsqueak, octobre 2021. La description de sa vidéo donne la sauvegarde d’état qu’il utilise.", ja: "Pipsqueak、2021年10月。動画の説明欄に使っているセーブステートのリンクがある。" },
          link: PIP_FOX,
        },
        {
          title: { en: "Roll to ledge, back air the high up-B", es: "Rueda al borde, aéreo trasero al arriba+B alto", fr: "Roulade au bord, arrière aérien sur le haut+B haut", ja: "崖へ回避、高い上Bに後ろ空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "Roll to the ledge, wait for the up-B, double jump back air, later than feels right. J hit, K miss.", es: "Rueda al borde, espera el arriba+B, doble salto y aéreo trasero, más tarde de lo que parece. J acierto, K fallo.", fr: "Roulade au bord, attends le haut+B, double saut et arrière aérien, plus tard que tu ne crois. J réussi, K raté.", ja: "崖へ回避、上Bを待って2段ジャンプ後ろ空中攻撃。感覚より遅め。J成功、K失敗。" },
        },
        {
          title: { en: "Low up-B: ledge, then shine", es: "Arriba+B bajo: borde y shine", fr: "Haut+B bas : bord, puis shine", ja: "低い上B：崖つかみからシャイン" },
          minutes: 5,
          count: true,
          note: { en: "Grab the ledge late, then shine him. J hit, K miss.", es: "Agarra el borde tarde y luego shine. J acierto, K fallo.", fr: "Prends le bord tard, puis shine. J réussi, K raté.", ja: "遅めに崖をつかんでシャイン。J成功、K失敗。" },
        },
        {
          title: { en: "Play Falcons with the flowchart", es: "Juega contra Falcons con el diagrama", fr: "Joue contre des Falcon avec l’organigramme", ja: "フローチャートを使ってファルコンと対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: distance first, then height. Don’t grab the ledge early.", es: "Una pista: primero la distancia, luego la altura. No agarres el borde pronto.", fr: "Une consigne : la distance d’abord, puis la hauteur. Ne prends pas le bord trop tôt.", ja: "意識すること：まず距離、次に高さ。早く崖をつかまない。" },
        },
      ],
    },
  },
  {
    key: "hbox-puff-marth",
    title: {
      en: "Jigglypuff against Marth: Hungrybox’s edgeguard and rest notes",
      es: "Jigglypuff contra Marth: las notas de Hungrybox sobre el borde y el descanso",
      fr: "Rondoudou contre Marth : les notes de Hungrybox sur le bord et Repos",
      ja: "プリンのマルス対策：Hungryboxの復帰阻止とねむるのメモ",
    },
    by: "Hungrybox",
    url: HBOX_MARTH,
    posted: "2015-11-17",
    as: "jigglypuff",
    vs: "marth",
    about: {
      en: "From one of his early streams, explaining as he plays (uploaded by a fan channel, so the picture is old). Marth is all about pokes: play the long game.",
      es: "De uno de sus primeros directos, explicando mientras juega (lo subió un canal de fans, así que la imagen es vieja). Marth vive de los toques: juega a largo plazo.",
      fr: "Tiré d’un de ses premiers streams, où il explique en jouant (mis en ligne par une chaîne de fans, l’image est vieille). Marth, c’est des petites touches : joue sur la durée.",
      ja: "初期の配信から、プレイしながらの解説（ファンのチャンネルが投稿したので画質は古い）。マルスは差し合いのキャラ。長期戦で。",
    },
    steps: [
      {
        when: { en: "You get a grab near the ledge", es: "Consigues un agarre cerca del borde", fr: "Tu chopes près du bord", ja: "崖の近くでつかんだ" },
        then: {
          en: "His bread and butter: back throw, hit him once, then regrab the ledge timed so your invincibility lasts.",
          es: "Su básico: lanzamiento trasero, golpéalo una vez y vuelve a agarrar el borde a tiempo para que te dure la invencibilidad.",
          fr: "Sa base : lancer arrière, touche-le une fois, puis reprends le bord au bon moment pour garder l’invincibilité.",
          ja: "基本：後ろ投げ、1回当てて、無敵が続くタイミングで崖をつかみ直す。",
        },
        at: 99,
        next: [
          {
            when: { en: "He up-Bs through you", es: "Usa arriba+B a través de ti", fr: "Il fait haut+B à travers toi", ja: "上Bで自分をすり抜けてくる" },
            then: {
              en: "You’re invincible on the ledge, so he falls to his death, or lands on the stage. If he lands, rest him.",
              es: "Eres invencible en el borde, así que cae y muere, o aterriza en el escenario. Si aterriza, descanso.",
              fr: "Tu es invincible au bord, donc il tombe et meurt, ou il atterrit sur le terrain. S’il atterrit, Repos.",
              ja: "崖で無敵なので、相手は落ちるか、ステージに着地する。着地したら、ねむる。",
            },
            at: 123,
          },
        ],
      },
      {
        when: { en: "He shields at low percent", es: "Hace escudo con poco porcentaje", fr: "Il bouclier à bas pourcentage", ja: "低％でシールドしている" },
        then: {
          en: "Up tilt can poke his shield. Around 10%, up tilt leads into rest; at 0% he can DI or crouch cancel it.",
          es: "El tilt arriba puede tocar a través de su escudo. Sobre el 10 %, tilt arriba lleva al descanso; al 0 % puede hacer DI o crouch cancel.",
          fr: "Le tilt haut peut toucher à travers son bouclier. Vers 10 %, tilt haut mène à Repos ; à 0 % il peut faire de la DI ou un crouch cancel.",
          ja: "上強でシールドの隙間を突ける。10％前後なら上強からねむる。0％だとずらしかしゃがみキャンセルされる。",
        },
        at: 48,
      },
      {
        when: { en: "You’re looking for a way in", es: "Buscas cómo entrar", fr: "Tu cherches à entrer", ja: "攻め込みたい" },
        then: {
          en: "Back air is your main approach (your longest range). Cancel the aerial on landing. Once one hit lands, keep stringing back airs and up airs.",
          es: "El aéreo trasero es tu forma principal de entrar (tu mayor alcance). Cancela el aéreo al aterrizar. Cuando conectes uno, encadena aéreos traseros y aéreos arriba.",
          fr: "L’arrière aérien est ton approche principale (ta plus longue portée). Annule l’aérien à l’atterrissage. Dès qu’un coup passe, enchaîne arrière aériens et haut aériens.",
          ja: "後ろ空中攻撃が主な攻め（一番リーチが長い）。着地でキャンセル。1回当たったら後ろ空中と上空中でつなげ続ける。",
        },
        at: 74,
      },
      {
        when: { en: "He grabs at you", es: "Intenta agarrarte", fr: "Il tente de te choper", ja: "つかみに来る" },
        then: {
          en: "Crouch cancel: you can usually rest out of the crouch cancel against his grabs.",
          es: "Crouch cancel: normalmente puedes hacer descanso desde el crouch cancel contra sus agarres.",
          fr: "Crouch cancel : en général tu peux faire Repos depuis le crouch cancel contre ses chopes.",
          ja: "しゃがみキャンセル：つかみに対して、しゃがみキャンセルからねむるが大体間に合う。",
        },
        at: 144,
      },
      {
        when: { en: "You shield on a platform above him", es: "Haces escudo en una plataforma sobre él", fr: "Tu boucliers sur une plateforme au-dessus de lui", ja: "相手の上の台でシールド" },
        then: {
          en: "Safe, unless he charges Shield Breaker. If Jigglypuff’s shield breaks, she dies at almost any percent: avoid it at all costs.",
          es: "Seguro, salvo que cargue Rompescudos. Si se rompe el escudo de Jigglypuff, muere casi con cualquier porcentaje: evítalo a toda costa.",
          fr: "Sûr, sauf s’il charge Brise-bouclier. Si le bouclier de Rondoudou casse, elle meurt à presque n’importe quel pourcentage : évite-le à tout prix.",
          ja: "安全。ただしシールドブレイカーを溜められたら別。プリンはシールドが割れるとほぼどの％でも撃墜される。絶対に避ける。",
        },
        at: 233,
      },
    ],
    routine: {
      name: { en: "Jigglypuff vs Marth (Hungrybox’s notes)", es: "Jigglypuff vs Marth (notas de Hungrybox)", fr: "Rondoudou contre Marth (notes de Hungrybox)", ja: "プリン対マルス（Hungryboxのメモ）" },
      blocks: [
        {
          title: { en: "Watch Hungrybox’s notes", es: "Mira las notas de Hungrybox", fr: "Regarde les notes de Hungrybox", ja: "Hungryboxのメモを見る" },
          minutes: 7,
          note: { en: "Hungrybox, from an early stream (posted 2015).", es: "Hungrybox, de un directo antiguo (subido en 2015).", fr: "Hungrybox, d’un ancien stream (mis en ligne en 2015).", ja: "Hungrybox、初期の配信より（2015年投稿）。" },
          link: HBOX_MARTH,
        },
        {
          title: { en: "Back throw, hit, regrab the ledge", es: "Lanzamiento trasero, golpe, vuelve al borde", fr: "Lancer arrière, coup, reprise du bord", ja: "後ろ投げ、1回当てて、崖をつかみ直す" },
          minutes: 5,
          count: true,
          note: { en: "Time the regrab so you’re still invincible when he up-Bs. J hit, K miss.", es: "Agarra el borde a tiempo para seguir invencible cuando use arriba+B. J acierto, K fallo.", fr: "Reprends le bord pour être encore invincible quand il fait haut+B. J réussi, K raté.", ja: "上Bの時にまだ無敵が残るようにつかみ直す。J成功、K失敗。" },
        },
        {
          title: { en: "Crouch cancel, then rest", es: "Crouch cancel y descanso", fr: "Crouch cancel, puis Repos", ja: "しゃがみキャンセルからねむる" },
          minutes: 5,
          count: true,
          note: { en: "A friend or CPU Marth grabbing at you. Hold down, then rest. J hit, K miss.", es: "Un amigo o una CPU Marth intentando agarrarte. Mantén abajo y descanso. J acierto, K fallo.", fr: "Un ami ou un Marth ordinateur qui tente de te choper. Tiens bas, puis Repos. J réussi, K raté.", ja: "友達かCPUのマルスにつかみに来てもらう。下を入れて、ねむる。J成功、K失敗。" },
        },
        {
          title: { en: "Play Marths with the notes", es: "Juega contra Marths con las notas", fr: "Joue contre des Marth avec les notes", ja: "メモを使ってマルスと対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: back air first, and never let your shield break.", es: "Una pista: primero aéreo trasero, y que nunca se rompa tu escudo.", fr: "Une consigne : arrière aérien d’abord, et ne laisse jamais casser ton bouclier.", ja: "意識すること：まず後ろ空中攻撃。シールドは絶対に割らせない。" },
        },
      ],
    },
  },
  {
    key: "armada-peach-tips",
    title: {
      en: "Peach: Armada’s five tips",
      es: "Peach: los cinco consejos de Armada",
      fr: "Peach : les cinq conseils d’Armada",
      ja: "ピーチ：Armadaの5つのアドバイス",
    },
    by: "Armada",
    url: ARMADA_PEACH,
    posted: "2017-06-22",
    as: "peach",
    vs: null,
    about: {
      en: "Not for one matchup: five habits he sees Peach players get wrong. (And no, it isn’t “don’t spam down smash”: he calls that too obvious.)",
      es: "No es para un enfrentamiento: cinco hábitos que ve fallar a los jugadores de Peach. (Y no, no es «no abuses del smash abajo»: dice que eso es demasiado obvio.)",
      fr: "Pas pour un matchup précis : cinq habitudes que les joueurs de Peach ratent selon lui. (Et non, ce n’est pas « ne spamme pas le smash bas » : il trouve ça trop évident.)",
      ja: "特定のキャラ対策ではなく、ピーチ使いがよく間違える5つの習慣。（「下スマを連発するな」は当たり前すぎるので入っていない。）",
    },
    steps: [
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回りで" },
        then: {
          en: "Use her wavedash: it’s short, but it’s a real tool. Run up and wavedash back to bait moves; wavedash back down tilt against Sheik. It works out of shield too.",
          es: "Usa su wavedash: es corto, pero es una herramienta de verdad. Corre y haz wavedash atrás para provocar ataques; wavedash atrás y tilt abajo contra Sheik. También sirve desde el escudo.",
          fr: "Utilise son wavedash : il est court, mais c’est un vrai outil. Cours puis wavedash arrière pour provoquer des attaques ; wavedash arrière tilt bas contre Sheik. Ça marche aussi depuis le bouclier.",
          ja: "ウェーブダッシュを使う。短いが立派な道具。走って後ろにウェーブダッシュで技を誘う。シーク相手には後ろウェーブダッシュ下強。シールドからも使える。",
        },
        at: 16,
      },
      {
        when: { en: "Moving around", es: "Al moverte", fr: "En te déplaçant", ja: "移動するとき" },
        then: {
          en: "Don’t be lazy and wait for the big down smash. Work on wavelands, float cancels and moving out of shield: most Peaches move far too slowly.",
          es: "No seas perezoso esperando el gran smash abajo. Practica wavelands, float cancels y moverte desde el escudo: la mayoría de Peaches se mueven demasiado lento.",
          fr: "Ne sois pas paresseux à attendre le gros smash bas. Travaille wavelands, float cancels et déplacements depuis le bouclier : la plupart des Peach bougent bien trop lentement.",
          ja: "大きな下スマを待つだけの怠けた動きをしない。ウェーブランド、浮遊キャンセル、シールドからの移動を練習。ほとんどのピーチは動きが遅すぎる。",
        },
        at: 119,
      },
      {
        when: { en: "You dash in and get too close", es: "Entras corriendo y te acercas demasiado", fr: "Tu arrives en courant et tu es trop près", ja: "ダッシュで近づきすぎた" },
        then: {
          en: "Shield more than with faster characters: run-up shield, wait, see what they do, then act. Down smash comes out fast out of shield.",
          es: "Usa más el escudo que con personajes rápidos: corre y escudo, espera, mira qué hacen y actúa. El smash abajo sale rápido desde el escudo.",
          fr: "Bouclier plus qu’avec les personnages rapides : course puis bouclier, attends, regarde ce qu’ils font, puis agis. Le smash bas sort vite depuis le bouclier.",
          ja: "速いキャラより多くシールドを使う。走ってシールド、待って相手を見てから動く。下スマはシールドから速く出る。",
        },
        at: 172,
      },
      {
        when: { en: "Tech chasing", es: "Persiguiendo el tech", fr: "En tech chase", ja: "受け身狩り" },
        then: {
          en: "React most of the time. Many Peaches guess, and always the same way (like dash attack for tech in place), without noticing.",
          es: "Reacciona la mayoría de las veces. Muchas Peaches adivinan, y siempre igual (como ataque en carrera al tech en el sitio), sin darse cuenta.",
          fr: "Réagis la plupart du temps. Beaucoup de Peach devinent, et toujours pareil (comme une attaque en course sur le tech sur place), sans s’en rendre compte.",
          ja: "ほとんどの場合は反応で。多くのピーチは読みで、しかも毎回同じ選択（その場受け身にダッシュ攻撃など）をして、それに気づいていない。",
        },
        at: 260,
      },
      {
        when: { en: "They’re offstage", es: "Están fuera del escenario", fr: "Ils sont hors du terrain", ja: "相手がステージ外" },
        then: {
          en: "Be brave and go out after them. Staying on stage won’t make your edgeguards better; dying in friendlies while you learn is fine.",
          es: "Sé valiente y sal a por ellos. Quedarte en el escenario no mejora tus edgeguards; morir en amistosos mientras aprendes está bien.",
          fr: "Sois courageux et va les chercher. Rester sur le terrain n’améliore pas tes edgeguards ; mourir en amical pendant que tu apprends, c’est très bien.",
          ja: "勇気を出して外へ追う。ステージに残っても復帰阻止は上手くならない。練習試合で自滅しながら学ぶのはいいこと。",
        },
        at: 313,
      },
    ],
    routine: {
      name: { en: "Peach habits (Armada’s five tips)", es: "Hábitos de Peach (los cinco consejos de Armada)", fr: "Habitudes de Peach (les cinq conseils d’Armada)", ja: "ピーチの習慣（Armadaの5つのアドバイス）" },
      blocks: [
        {
          title: { en: "Watch Armada’s five tips", es: "Mira los cinco consejos de Armada", fr: "Regarde les cinq conseils d’Armada", ja: "Armadaの5つのアドバイスを見る" },
          minutes: 7,
          note: { en: "Armada, June 2017.", es: "Armada, junio de 2017.", fr: "Armada, juin 2017.", ja: "Armada、2017年6月。" },
          link: ARMADA_PEACH,
        },
        {
          title: { en: "Run up, wavedash back", es: "Corre y wavedash atrás", fr: "Course, puis wavedash arrière", ja: "走ってから後ろウェーブダッシュ" },
          minutes: 5,
          count: true,
          note: { en: "Clean ones only, then add a down tilt after. J clean, K messed up.", es: "Solo limpios; luego añade un tilt abajo. J limpio, K fallado.", fr: "Seulement propres, puis ajoute un tilt bas après. J propre, K raté.", ja: "きれいに出たものだけ。慣れたら後に下強を足す。Jきれい、K失敗。" },
        },
        {
          title: { en: "Float cancels and wavelands", es: "Float cancels y wavelands", fr: "Float cancels et wavelands", ja: "浮遊キャンセルとウェーブランド" },
          minutes: 5,
          count: true,
          note: { en: "Move around the stage with them, fast. J clean, K messed up.", es: "Muévete por el escenario con ellos, rápido. J limpio, K fallado.", fr: "Déplace-toi sur le terrain avec, vite. J propre, K raté.", ja: "それで素早くステージを動き回る。Jきれい、K失敗。" },
        },
        {
          title: { en: "Play, going offstage", es: "Juega saliendo fuera del escenario", fr: "Joue en sortant du terrain", ja: "ステージ外に出て対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: react to tech chases, and chase them offstage even if you die.", es: "Una pista: reacciona al tech y persíguelos fuera aunque mueras.", fr: "Une consigne : réagis aux techs, et va les chercher hors du terrain même si tu meurs.", ja: "意識すること：受け身は反応で。自滅してもステージ外まで追う。" },
        },
      ],
    },
  },
  {
    key: "mang0-falco-fox-review",
    title: {
      en: "Falco against Fox: Mang0 reviews a mid-level Falco",
      es: "Falco contra Fox: Mang0 revisa a un Falco de nivel medio",
      fr: "Falco contre Fox : Mang0 analyse un Falco de niveau moyen",
      ja: "ファルコ対フォックス：Mang0が中級ファルコをレビュー",
    },
    by: "Mang0",
    url: MANGO_FALCO,
    posted: "2026-03-10",
    as: "falco",
    vs: "fox",
    about: {
      en: "From his “Zero 2 Hero” series: Mang0 watches a longtime viewer’s games and points things out as they happen. His main point: a lot of your openings aren’t real; you’re getting hit for lasering badly.",
      es: "De su serie «Zero 2 Hero»: Mang0 mira las partidas de un seguidor y comenta sobre la marcha. Su idea principal: muchas de las aperturas que das no son reales; te golpean por disparar mal los láseres.",
      fr: "Tiré de sa série « Zero 2 Hero » : Mang0 regarde les parties d’un fidèle spectateur et commente en direct. Son idée principale : beaucoup des ouvertures que tu donnes ne sont pas réelles ; tu te fais toucher parce que tu lasers mal.",
      ja: "「Zero 2 Hero」シリーズより。Mang0が長年の視聴者の試合を見ながら指摘していく。要点：取られている隙の多くは本物ではなく、レーザーの撃ち方が悪いだけ。",
    },
    steps: [
      {
        when: { en: "Fox is close", es: "Fox está cerca", fr: "Fox est proche", ja: "フォックスが近い" },
        then: {
          en: "Don’t dash dance and then laser: you’re adding inputs and wasting time. Commit to one: laser in place, or dash dance to bait.",
          es: "No hagas dash dance y luego láser: añades acciones y pierdes tiempo. Comprométete con una: láser en el sitio, o dash dance para provocar.",
          fr: "Ne fais pas dash dance puis laser : tu ajoutes des actions et perds du temps. Choisis-en une : laser sur place, ou dash dance pour provoquer.",
          ja: "ダッシュダンスしてからレーザーはやめる。入力が増えて時間を無駄にする。その場レーザーか、ダッシュダンスで誘うか、どちらかに決める。",
        },
        at: 306,
      },
      {
        when: { en: "Your laser puts him in shield", es: "Tu láser lo mete en el escudo", fr: "Ton laser le met en bouclier", ja: "レーザーで相手をシールドさせた" },
        then: {
          en: "Don’t back off and let him out. A laser is to lock him in place: follow up with something (jab, spaced forward tilt, anything).",
          es: "No retrocedas dejándolo salir. El láser sirve para fijarlo: sigue con algo (jab, tilt lateral espaciado, lo que sea).",
          fr: "Ne recule pas en le laissant sortir. Le laser sert à le bloquer : enchaîne avec quelque chose (jab, tilt avant espacé, n’importe quoi).",
          ja: "下がって相手を解放しない。レーザーは相手を固めるためのもの。何か続ける（弱、間合いを取った横強、何でも）。",
        },
        at: 446,
      },
      {
        when: { en: "You want to laser and grab", es: "Quieres láser y agarre", fr: "Tu veux laser puis chopper", ja: "レーザーからつかみたい" },
        then: {
          en: "The old full-distance laser, walk in, grab doesn’t work like it used to. Laser, dash in close, see what they do, then grab; or laser then forward tilt.",
          es: "El antiguo láser a distancia, caminar y agarrar ya no funciona igual. Láser, entra corriendo, mira qué hacen y agarra; o láser y tilt lateral.",
          fr: "L’ancien laser de loin, marcher, chopper ne marche plus comme avant. Laser, entre en courant, regarde ce qu’ils font, puis choppe ; ou laser puis tilt avant.",
          ja: "昔の遠距離レーザーから歩いてつかみは、もう通用しにくい。レーザー、ダッシュで近づいて様子を見てからつかみ。またはレーザーから横強。",
        },
        at: 568,
      },
      {
        when: { en: "You’re about to laser on the approach", es: "Vas a disparar el láser al acercarte", fr: "Tu vas laser en approche", ja: "近づきながらレーザーを撃とうとしている" },
        then: {
          en: "Only when you think you’re right, not just to do it. Watch where they really are (people don’t sit in the corner anymore), and keep your lasers from going too high.",
          es: "Solo cuando creas que aciertas, no por hacerlo. Mira dónde están de verdad (ya nadie se queda en la esquina) y que tus láseres no salgan demasiado altos.",
          fr: "Seulement quand tu penses avoir raison, pas pour le faire. Regarde où ils sont vraiment (plus personne ne reste dans le coin), et évite les lasers trop hauts.",
          ja: "当たると思った時だけ。なんとなく撃たない。相手が本当にどこにいるか見る（もう端に居座る人はいない）。レーザーが高すぎないように。",
        },
        at: 728,
      },
      {
        when: { en: "Fox is coming down without his jump", es: "Fox baja sin su salto", fr: "Fox redescend sans son saut", ja: "フォックスがジャンプなしで落ちてくる" },
        then: {
          en: "Shine him before he gets his jump back: that’s checkmate. Shine a little further to counter his DI.",
          es: "Haz shine antes de que recupere el salto: es jaque mate. Haz el shine un poco más lejos para contrarrestar su DI.",
          fr: "Shine-le avant qu’il récupère son saut : c’est échec et mat. Shine un peu plus loin pour contrer sa DI.",
          ja: "ジャンプが戻る前にシャイン。これでチェックメイト。ずらしに合わせて少し遠めにシャイン。",
        },
        at: 1022,
      },
      {
        when: { en: "He’s recovering and can only go straight up", es: "Se recupera y solo puede subir recto", fr: "Il revient et ne peut monter que tout droit", ja: "相手がまっすぐ上にしか復帰できない" },
        then: {
          en: "Drop a back air on him: it gets you what you need every time.",
          es: "Déjale caer un aéreo trasero: te da lo que necesitas cada vez.",
          fr: "Lâche-lui un arrière aérien dessus : ça te donne ce qu’il faut à chaque fois.",
          ja: "後ろ空中攻撃を落とす。毎回それで十分。",
        },
        at: 678,
      },
      {
        when: { en: "He’s on the ledge", es: "Está en el borde", fr: "Il est au bord", ja: "相手が崖につかまっている" },
        then: {
          en: "You can’t cover everything with Falco. Hold down and pick one thing to cover (like forward smash on his get-up); once it’s covered, you can laser freely.",
          es: "Con Falco no puedes cubrirlo todo. Mantén abajo y elige una opción que cubrir (como smash lateral a su subida); cubierta esa, puedes disparar láser libremente.",
          fr: "Avec Falco, tu ne peux pas tout couvrir. Tiens bas et choisis une option à couvrir (comme un smash avant sur sa remontée) ; une fois couverte, tu peux laser librement.",
          ja: "ファルコで全部はカバーできない。下を入れて1つに絞る（崖上がりに横スマなど）。それを押さえれば、自由にレーザーを撃てる。",
        },
        at: 1143,
      },
      {
        when: { en: "You reach for dash attack or a second up tilt", es: "Recurres al ataque en carrera o a un segundo tilt arriba", fr: "Tu sors une attaque en course ou un deuxième tilt haut", ja: "ダッシュ攻撃や2回目の上強に頼りたくなる" },
        then: {
          en: "His take: leaning on them makes you lazy. If the first up tilt misses, shield and play from there.",
          es: "Su opinión: depender de ellos te vuelve perezoso. Si falla el primer tilt arriba, escudo y juega desde ahí.",
          fr: "Son avis : s’appuyer dessus rend paresseux. Si le premier tilt haut rate, bouclier et joue à partir de là.",
          ja: "彼の考え：それに頼ると怠ける。1回目の上強が外れたら、シールドしてそこから立て直す。",
        },
        at: 624,
      },
    ],
    routine: {
      name: { en: "Falco vs Fox (Mang0’s review notes)", es: "Falco vs Fox (notas de Mang0)", fr: "Falco contre Fox (notes de Mang0)", ja: "ファルコ対フォックス（Mang0のレビューメモ）" },
      blocks: [
        {
          title: { en: "Watch Mang0’s review", es: "Mira la revisión de Mang0", fr: "Regarde l’analyse de Mang0", ja: "Mang0のレビューを見る" },
          minutes: 22,
          note: { en: "Mang0, “Zero 2 Hero – Falco 101”, March 2026.", es: "Mang0, «Zero 2 Hero – Falco 101», marzo de 2026.", fr: "Mang0, « Zero 2 Hero – Falco 101 », mars 2026.", ja: "Mang0「Zero 2 Hero – Falco 101」、2026年3月。" },
          link: MANGO_FALCO,
        },
        {
          title: { en: "Laser, then forward tilt", es: "Láser y luego tilt lateral", fr: "Laser, puis tilt avant", ja: "レーザーから横強" },
          minutes: 5,
          count: true,
          note: { en: "Against a shielding CPU or friend: laser into shield, then follow up right away; don’t back off. J clean, K messed up.", es: "Contra una CPU o amigo con escudo: láser al escudo y sigue enseguida; no retrocedas. J limpio, K fallado.", fr: "Contre un ordinateur ou un ami en bouclier : laser dans le bouclier, puis enchaîne tout de suite ; ne recule pas. J propre, K raté.", ja: "シールドしているCPUか友達に：レーザーでシールドさせて、すぐ続ける。下がらない。Jきれい、K失敗。" },
        },
        {
          title: { en: "Shine Fox before his jump comes back", es: "Shine a Fox antes de que recupere el salto", fr: "Shine Fox avant que son saut revienne", ja: "ジャンプが戻る前にフォックスへシャイン" },
          minutes: 5,
          count: true,
          note: { en: "Fox falling with no jump: run under and shine, a bit further than feels right. J hit, K miss.", es: "Fox cayendo sin salto: pasa por debajo y shine, un poco más lejos de lo que parece. J acierto, K fallo.", fr: "Fox qui tombe sans saut : passe dessous et shine, un peu plus loin que tu ne crois. J réussi, K raté.", ja: "ジャンプなしで落ちるフォックス：下に入ってシャイン。感覚より少し遠め。J成功、K失敗。" },
        },
        {
          title: { en: "Play Foxes with the notes", es: "Juega contra Foxes con las notas", fr: "Joue contre des Fox avec les notes", ja: "メモを使ってフォックスと対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: was that hit a real opening, or a bad laser? Laser only when you think you’re right.", es: "Una pista: ¿ese golpe fue una apertura real o un mal láser? Dispara solo cuando creas que aciertas.", fr: "Une consigne : ce coup, vraie ouverture ou mauvais laser ? Laser seulement quand tu penses avoir raison.", ja: "意識すること：その被弾は本当の隙？悪いレーザー？当たると思った時だけ撃つ。" },
        },
      ],
    },
  },
  {
    key: "s2j-falcon-approach",
    title: {
      en: "Captain Falcon: S2J’s guide to approaching",
      es: "Captain Falcon: la guía de S2J para acercarse",
      fr: "Captain Falcon : le guide de S2J pour approcher",
      ja: "キャプテン・ファルコン：S2Jの攻め込み方ガイド",
    },
    by: "S2J",
    url: S2J_FALCON,
    posted: "2021-08-28",
    as: "captain-falcon",
    vs: null,
    about: {
      en: "Not “always do this”: a menu of approaches to mix, because only spacing stomps and back airs from a defensive dash dance makes you too easy to read. Which one is best depends on your opponent.",
      es: "No es «haz siempre esto»: un menú de formas de acercarse para mezclar, porque solo espaciar pisotones y aéreos traseros desde un dash dance defensivo te hace demasiado predecible. Cuál es mejor depende del rival.",
      fr: "Pas « fais toujours ça » : un menu d’approches à mélanger, car espacer seulement des stomps et des arrière aériens depuis un dash dance défensif te rend trop prévisible. Le meilleur choix dépend de l’adversaire.",
      ja: "「いつもこれをやれ」ではなく、混ぜるための攻め方のメニュー。守りのダッシュダンスから間合いのメテオと後ろ空中攻撃だけだと読まれやすい。どれが最善かは相手次第。",
    },
    steps: [
      {
        when: { en: "They poke a lot (like Sheik’s forward tilt, Marth’s aerials)", es: "Tocan mucho (como el tilt lateral de Sheik o los aéreos de Marth)", fr: "Ils pokent beaucoup (comme le tilt avant de Sheik, les aériens de Marth)", ja: "相手が差し技を多用する（シークの横強、マルスの空中攻撃など）" },
        then: {
          en: "Run up and crouch cancel their poke, then grab or hit back right away. Even if they hit you at low percent, you don’t get opened up, and it puts them somewhere they’re not used to.",
          es: "Corre y haz crouch cancel a su toque, luego agarra o golpea enseguida. Aunque te golpeen con poco porcentaje, no te abren, y los pones en una situación poco habitual.",
          fr: "Cours et fais un crouch cancel sur leur poke, puis choppe ou frappe tout de suite. Même s’ils te touchent à bas pourcentage, tu ne t’ouvres pas, et ça les met dans une situation inhabituelle.",
          ja: "走って差し技をしゃがみキャンセルし、すぐつかみか反撃。低％で当てられても崩されず、相手を慣れない状況に置ける。",
        },
        at: 650,
      },
      {
        when: { en: "They dash dance mindlessly, or they’re tall and jump a lot", es: "Hacen dash dance sin pensar, o son altos y saltan mucho", fr: "Ils dash dancent sans réfléchir, ou sont grands et sautent beaucoup", ja: "考えずにダッシュダンスする、または背が高くよく跳ぶ相手" },
        then: {
          en: "Running grab is a solid choice. Careful against characters who crouch a lot.",
          es: "El agarre en carrera es buena opción. Cuidado con personajes que se agachan mucho.",
          fr: "La choppe en course est un bon choix. Attention aux personnages qui s’accroupissent souvent.",
          ja: "ダッシュつかみが有効。よくしゃがむキャラには注意。",
        },
        at: 219,
      },
      {
        when: { en: "They’re crouch canceling, waiting for your mistake", es: "Hacen crouch cancel esperando tu error", fr: "Ils font crouch cancel en attendant ton erreur", ja: "しゃがみキャンセルでこちらのミスを待っている" },
        then: {
          en: "Running stomp: his favorite risk-reward aerial. It can’t be crouch canceled and usually gets you something. Mix it in; don’t spam it.",
          es: "Pisotón en carrera: su aéreo favorito en riesgo y recompensa. No se le puede hacer crouch cancel y suele darte algo. Mézclalo; no abuses.",
          fr: "Stomp en course : son aérien préféré en risque/récompense. Impossible à crouch cancel, il rapporte presque toujours quelque chose. Mélange-le ; ne le spamme pas.",
          ja: "ダッシュからのメテオ：彼が一番好きなリスクとリターンの空中攻撃。しゃがみキャンセルされず、大抵何か取れる。混ぜて使い、連発しない。",
        },
        at: 287,
      },
      {
        when: { en: "You want to go for the knee", es: "Quieres ir a por la rodilla", fr: "Tu veux tenter le genou", ja: "膝を狙いたい" },
        then: {
          en: "Worth more on laggy netplay. Offline, a weak knee can be crouch canceled. Against Marth it trades well, and landing behind him is a good spot.",
          es: "Vale más en netplay con lag. En local, una rodilla débil se puede crouch cancel. Contra Marth intercambia bien, y caer detrás de él es buena posición.",
          fr: "Vaut plus en netplay avec du lag. En local, un genou faible peut être crouch cancel. Contre Marth il échange bien, et atterrir derrière lui est une bonne position.",
          ja: "ラグのあるネット対戦では価値が上がる。オフラインでは弱い膝はしゃがみキャンセルされる。マルス相手は相打ちに強く、背後に着地できればいい位置。",
        },
        at: 359,
      },
      {
        when: { en: "You’re very close", es: "Estás muy cerca", fr: "Tu es très proche", ja: "とても近い" },
        then: {
          en: "Cross them up with only the first hit of neutral air, then dash away; if they swing out of shield, come back in.",
          es: "Pásales por encima con solo el primer golpe del aéreo neutro y retrocede; si atacan desde el escudo, vuelve a entrar.",
          fr: "Passe-leur derrière avec seulement le premier coup du neutre aérien, puis dash au loin ; s’ils frappent depuis le bouclier, reviens.",
          ja: "空Nの1段目だけで裏に回り、ダッシュで離れる。シールドから振ってきたら戻って反撃。",
        },
        at: 482,
      },
      {
        when: { en: "They up tilt you a lot (Fox, Falco)", es: "Te hacen mucho tilt arriba (Fox, Falco)", fr: "Ils te mettent beaucoup de tilt haut (Fox, Falco)", ja: "上強を多用してくる（フォックス、ファルコ）" },
        then: {
          en: "Short hop backwards toward them: his backflip is hard to hit with up tilt. Then knee.",
          es: "Salto corto hacia atrás acercándote: su voltereta es difícil de golpear con tilt arriba. Luego rodilla.",
          fr: "Petit saut arrière vers eux : son salto est difficile à toucher au tilt haut. Puis genou.",
          ja: "相手に向かって後ろ小ジャンプ。バク宙は上強で当たりにくい。そこから膝。",
        },
        at: 875,
      },
    ],
    routine: {
      name: { en: "Falcon approaches (S2J’s guide)", es: "Acercamientos de Falcon (guía de S2J)", fr: "Approches de Falcon (guide de S2J)", ja: "ファルコンの攻め込み（S2Jのガイド）" },
      blocks: [
        {
          title: { en: "Watch S2J’s guide", es: "Mira la guía de S2J", fr: "Regarde le guide de S2J", ja: "S2Jのガイドを見る" },
          minutes: 18,
          note: { en: "S2J, August 2021.", es: "S2J, agosto de 2021.", fr: "S2J, août 2021.", ja: "S2J、2021年8月。" },
          link: S2J_FALCON,
        },
        {
          title: { en: "Run up, crouch cancel, grab", es: "Corre, crouch cancel, agarre", fr: "Course, crouch cancel, choppe", ja: "走ってしゃがみキャンセルからつかみ" },
          minutes: 5,
          count: true,
          note: { en: "A CPU Sheik set to forward tilt: run up, crouch cancel it, grab. J clean, K messed up.", es: "Una CPU Sheik que use tilt lateral: corre, crouch cancel y agarra. J limpio, K fallado.", fr: "Une Sheik ordinateur qui fait des tilts avant : cours, crouch cancel, choppe. J propre, K raté.", ja: "横強を振るCPUシーク：走ってしゃがみキャンセル、つかみ。Jきれい、K失敗。" },
        },
        {
          title: { en: "Backwards short hop, then knee", es: "Salto corto hacia atrás y rodilla", fr: "Petit saut arrière, puis genou", ja: "後ろ小ジャンプから膝" },
          minutes: 5,
          count: true,
          note: { en: "Toward a Fox that up tilts. J hit, K miss.", es: "Hacia un Fox que usa tilt arriba. J acierto, K fallo.", fr: "Vers un Fox qui fait des tilts haut. J réussi, K raté.", ja: "上強を振るフォックスに向かって。J成功、K失敗。" },
        },
        {
          title: { en: "Play, mixing your approaches", es: "Juega mezclando acercamientos", fr: "Joue en mélangeant tes approches", ja: "攻め方を混ぜて対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: don’t approach the same way twice in a row.", es: "Una pista: no te acerques igual dos veces seguidas.", fr: "Une consigne : n’approche jamais deux fois de suite de la même façon.", ja: "意識すること：同じ攻め方を2回続けない。" },
        },
      ],
    },
  },
  {
    key: "ppmd-marth-foundations",
    title: {
      en: "Marth: PPMD’s guide to what the sword does",
      es: "Marth: la guía de PPMD sobre lo que hace la espada",
      fr: "Marth : le guide de PPMD sur ce que fait l’épée",
      ja: "マルス：PPMDの剣の性質ガイド",
    },
    by: "PPMD",
    url: PPMD_MARTH,
    posted: "2019-05-24",
    as: "marth",
    vs: null,
    about: {
      en: "Part 1 of his Marth guide: you can’t know how to move until you know what your moves do. Marth is a zoner: abuse range and disjoint, hide the lag, and push people into spots where they can’t beat your sword.",
      es: "Parte 1 de su guía de Marth: no sabes cómo moverte hasta saber qué hacen tus ataques. Marth controla el espacio: aprovecha el alcance y la espada, esconde el retraso y lleva al rival a donde no pueda ganarle a tu espada.",
      fr: "Partie 1 de son guide de Marth : impossible de savoir comment bouger sans savoir ce que font tes coups. Marth est un zoner : exploite la portée et l’épée, cache le lag, et pousse l’adversaire là où il ne peut pas battre ton épée.",
      ja: "マルスガイドのパート1：技の性質を知らないと動き方もわからない。マルスはゾーナー。リーチと判定の強さを生かし、隙を隠し、剣に勝てない位置へ相手を追い込む。",
    },
    steps: [
      {
        when: { en: "You hit with the tip or the inside of the sword", es: "Golpeas con la punta o con el interior de la espada", fr: "Tu touches avec la pointe ou l’intérieur de l’épée", ja: "剣の先端か根元で当てる" },
        then: {
          en: "The tipper does more and sends at a different angle than the inner hit (forward air: 13 against 9). Both matter later for punishes.",
          es: "La punta hace más daño y manda en otro ángulo que el golpe interior (aéreo delantero: 13 frente a 9). Ambas cosas importan luego para los castigos.",
          fr: "Le tipper fait plus de dégâts et envoie selon un autre angle que le coup intérieur (avant aérien : 13 contre 9). Les deux comptent ensuite pour les punitions.",
          ja: "先端は根元より威力が高く、飛ぶ角度も違う（前空中攻撃で13対9）。どちらも後の追撃で重要。",
        },
        at: 193,
      },
      {
        when: { en: "You swing at someone", es: "Le lanzas un espadazo a alguien", fr: "Tu donnes un coup d’épée", ja: "剣を振るとき" },
        then: {
          en: "The sword arcs and covers each spot for only a frame or two (forward air goes high, then in front, then low). Time the swing for where they are: against a crouching Sheik, forward air has to come much later, right on top of her.",
          es: "La espada traza un arco y cubre cada punto solo un fotograma o dos (el aéreo delantero va arriba, luego al frente, luego abajo). Ajusta el golpe a donde están: contra una Sheik agachada, el aéreo delantero debe salir mucho más tarde, justo encima.",
          fr: "L’épée décrit un arc et ne couvre chaque endroit qu’une ou deux frames (l’avant aérien va en haut, devant, puis en bas). Cale le coup sur leur position : contre une Sheik accroupie, l’avant aérien doit sortir bien plus tard, juste au-dessus d’elle.",
          ja: "剣は弧を描き、各位置を1〜2フレームしか判定しない（前空中攻撃は上、前、下の順）。相手の位置に合わせて振る。しゃがんだシークには、真上でかなり遅めに前空中攻撃。",
        },
        at: 486,
      },
      {
        when: { en: "You’re above them, trying to get down", es: "Estás encima, intentando bajar", fr: "Tu es au-dessus, à essayer de redescendre", ja: "相手の上にいて降りたい" },
        then: {
          en: "That’s hard for Marth for the same reason. Down air is your main tool: it stays below you a few frames longer, but you still have to time it.",
          es: "Es difícil para Marth por la misma razón. El aéreo abajo es tu herramienta principal: se queda debajo unos fotogramas más, pero igual hay que calcularlo.",
          fr: "C’est dur pour Marth pour la même raison. Le bas aérien est ton outil principal : il reste sous toi quelques frames de plus, mais il faut quand même bien le caler.",
          ja: "同じ理由でマルスは降りるのが苦手。下空中攻撃が主な手段。少し長く真下に残るが、タイミングは必要。",
        },
        at: 604,
      },
      {
        when: { en: "You approach with aerials", es: "Te acercas con aéreos", fr: "Tu approches avec des aériens", ja: "空中攻撃で攻める" },
        then: {
          en: "Auto-canceling cuts landing lag, but always using the same early timing makes you predictable. A short hop neutral air stays put and does well against crouch and shield, but it’s out so long they can wait and dash-dance grab you.",
          es: "Cancelar automáticamente reduce el retraso al aterrizar, pero usar siempre el mismo timing temprano te hace predecible. Un salto corto con aéreo neutro se queda en su sitio y va bien contra agacharse y escudo, pero dura tanto que pueden esperar y agarrarte con dash dance.",
          fr: "L’auto-cancel réduit le lag d’atterrissage, mais toujours le même timing précoce te rend prévisible. Le neutre aérien en petit saut reste en place et marche bien contre l’accroupi et le bouclier, mais il dure si longtemps qu’ils peuvent attendre et te chopper en dash dance.",
          ja: "オートキャンセルで着地隙は減るが、いつも同じ早いタイミングだと読まれる。小ジャンプ空Nはその場に残り、しゃがみやシールドに強いが、出ている時間が長いので待たれてダッシュダンスつかみされる。",
        },
        at: 726,
      },
      {
        when: { en: "You want a quick, safe poke", es: "Quieres un toque rápido y seguro", fr: "Tu veux un poke rapide et sûr", ja: "速くて安全な差し技がほしい" },
        then: {
          en: "Down tilt: it sits in one spot on the ground and you can move out of it early. Watch for players walking into its weak hit to punish you back.",
          es: "Tilt abajo: se queda en un punto en el suelo y puedes moverte antes de que acabe. Ojo con quien entra a recibir el golpe débil para castigarte.",
          fr: "Tilt bas : il reste à un endroit au sol et tu peux bouger avant la fin. Attention aux joueurs qui avancent dans son coup faible pour te punir.",
          ja: "下強：地上の一か所に残り、早めに動ける。弱い部分にわざと当たって反撃してくる相手に注意。",
        },
        at: 956,
      },
      {
        when: { en: "Their move reaches your sword", es: "Su ataque alcanza tu espada", fr: "Leur coup touche ton épée", ja: "相手の技が剣に届く" },
        then: {
          en: "The sword is disjointed: hitting it doesn’t hurt you. Even jab, a frame or two late, beats Falco’s neutral air approach.",
          es: "La espada está separada de tu cuerpo: golpearla no te hace daño. Hasta el jab, uno o dos fotogramas tarde, gana al aéreo neutro de Falco.",
          fr: "L’épée est disjointe : la toucher ne te blesse pas. Même le jab, une ou deux frames en retard, bat l’approche au neutre aérien de Falco.",
          ja: "剣には食らい判定がない。剣に当たってもダメージを受けない。弱でも1〜2フレーム遅れてファルコの空N攻めに勝つ。",
        },
        at: 1380,
      },
      {
        when: { en: "You have the advantage", es: "Tienes la ventaja", fr: "Tu as l’avantage", ja: "有利な状況" },
        then: {
          en: "Push them where they can’t beat your moves: shielding in front of you (a spaced forward air outranges Fox’s options out of shield), or cornered, where they can’t back up and get predictable.",
          es: "Llévalos a donde no puedan ganarle a tus ataques: con escudo frente a ti (un aéreo delantero espaciado supera las opciones de Fox desde el escudo) o arrinconados, donde no pueden retroceder y se vuelven predecibles.",
          fr: "Pousse-les là où ils ne peuvent pas battre tes coups : en bouclier devant toi (un avant aérien espacé dépasse les options de Fox depuis le bouclier), ou dans le coin, où ils ne peuvent plus reculer et deviennent prévisibles.",
          ja: "技に勝てない状況へ追い込む。目の前でシールドさせる（間合いを取った前空中攻撃はフォックスのシールドからの反撃が届かない）、または端に追い込む（下がれず読みやすくなる）。",
        },
        at: 1567,
      },
      {
        when: { en: "You’re in shield, or cornered", es: "Estás con escudo o arrinconado", fr: "Tu es en bouclier, ou dans le coin", ja: "自分がシールド中、または端に追い込まれた" },
        then: {
          en: "Marth is worse here: you mostly have to guess. Wavedash back out of shield if you can. Up-B out of shield is fast but very risky.",
          es: "Marth lo pasa peor aquí: casi siempre toca adivinar. Si puedes, wavedash atrás desde el escudo. Arriba+B desde el escudo es rápido pero muy arriesgado.",
          fr: "Marth est plus faible ici : tu dois surtout deviner. Wavedash arrière depuis le bouclier si tu peux. Haut+B depuis le bouclier est rapide mais très risqué.",
          ja: "マルスはここが苦手で、ほぼ読みになる。できればシールドから後ろウェーブダッシュ。シールドから上Bは速いがリスクが大きい。",
        },
        at: 1891,
      },
    ],
    routine: {
      name: { en: "Marth foundations (PPMD’s guide)", es: "Bases de Marth (guía de PPMD)", fr: "Bases de Marth (guide de PPMD)", ja: "マルスの基礎（PPMDのガイド）" },
      blocks: [
        {
          title: { en: "Watch PPMD’s guide", es: "Mira la guía de PPMD", fr: "Regarde le guide de PPMD", ja: "PPMDのガイドを見る" },
          minutes: 39,
          note: { en: "PPMD, “General Marth Guide (Part 1)”, May 2019.", es: "PPMD, «General Marth Guide (Part 1)», mayo de 2019.", fr: "PPMD, « General Marth Guide (Part 1) », mai 2019.", ja: "PPMD「General Marth Guide (Part 1)」、2019年5月。" },
          link: PPMD_MARTH,
        },
        {
          title: { en: "Late forward air on a crouching Sheik", es: "Aéreo delantero tardío a una Sheik agachada", fr: "Avant aérien tardif sur une Sheik accroupie", ja: "しゃがんだシークに遅めの前空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "CPU Sheik set to crouch. Drift in and swing right on top of her. J hit, K miss.", es: "CPU Sheik agachada. Entra flotando y golpea justo encima. J acierto, K fallo.", fr: "Sheik ordinateur accroupie. Dérive vers elle et frappe juste au-dessus. J réussi, K raté.", ja: "しゃがみのCPUシーク。近づいて真上で振る。J成功、K失敗。" },
        },
        {
          title: { en: "Spaced forward air on shield", es: "Aéreo delantero espaciado al escudo", fr: "Avant aérien espacé sur bouclier", ja: "シールドへの間合い前空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "CPU Fox holding shield: short hop forward air at the range where only the sword reaches him. J clean, K too close.", es: "CPU Fox con escudo: salto corto y aéreo delantero a la distancia donde solo llega la espada. J limpio, K demasiado cerca.", fr: "Fox ordinateur en bouclier : petit saut avant aérien à la distance où seule l’épée le touche. J propre, K trop près.", ja: "シールドを張ったCPUフォックス：剣先だけが届く距離で小ジャンプ前空中攻撃。Jきれい、K近すぎ。" },
        },
        {
          title: { en: "Play, controlling space", es: "Juega controlando el espacio", fr: "Joue en contrôlant l’espace", ja: "空間を支配して対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: push them to the corner, then make them shield in front of you.", es: "Una pista: llévalos a la esquina y hazlos escudarse frente a ti.", fr: "Une consigne : pousse-les dans le coin, puis fais-les bouclier devant toi.", ja: "意識すること：端へ追い込み、目の前でシールドさせる。" },
        },
      ],
    },
  },
  {
    key: "amsa-yoshi-beginner-tips",
    title: {
      en: "Yoshi: aMSa’s five tips for beginners",
      es: "Yoshi: los cinco consejos de aMSa para principiantes",
      fr: "Yoshi : les cinq conseils d’aMSa pour débutants",
      ja: "ヨッシー：aMSaの初心者向け5つのアドバイス",
    },
    by: "aMSa",
    url: AMSA_YOSHI,
    posted: "2022-01-30",
    as: "yoshi",
    vs: null,
    about: {
      en: "Yoshi has a lot of unusual movement. These are the five things aMSa says to learn first, in order.",
      es: "Yoshi tiene muchos movimientos poco comunes. Estas son las cinco cosas que aMSa dice aprender primero, en orden.",
      fr: "Yoshi a beaucoup de déplacements inhabituels. Voici les cinq choses qu’aMSa conseille d’apprendre d’abord, dans l’ordre.",
      ja: "ヨッシーには独特の動きが多い。aMSaが最初に覚えるべきと言う5つを順番に。",
    },
    steps: [
      {
        when: { en: "First: your combos", es: "Primero: tus combos", fr: "D’abord : tes combos", ja: "まず：コンボ" },
        then: {
          en: "Double jump cancel neutral air and up air: jump, double jump, aerial right away, Z on landing. They lead to big combos.",
          es: "Cancelación de doble salto con aéreo neutro y aéreo arriba: salto, doble salto, aéreo enseguida, Z al aterrizar. Llevan a combos grandes.",
          fr: "Double jump cancel avec neutre aérien et haut aérien : saut, double saut, aérien tout de suite, Z à l’atterrissage. Ça mène à de gros combos.",
          ja: "2段ジャンプキャンセル空Nと上空中攻撃：ジャンプ、2段ジャンプ、すぐ空中攻撃、着地でZ。大きなコンボにつながる。",
        },
        at: 44,
      },
      {
        when: { en: "They hit your shield", es: "Golpean tu escudo", fr: "Ils frappent ton bouclier", ja: "シールドに攻撃を受けた" },
        then: {
          en: "Yoshi has no shield stun, so shield drop and up air punishes their aerials. Shield drop also makes your movement faster.",
          es: "Yoshi no tiene aturdimiento de escudo, así que soltar el escudo hacia abajo y aéreo arriba castiga sus aéreos. También acelera tu movimiento.",
          fr: "Yoshi n’a pas d’étourdissement de bouclier, donc shield drop puis haut aérien punit leurs aériens. Le shield drop rend aussi tes déplacements plus rapides.",
          ja: "ヨッシーにはシールド硬直がないので、シールドドロップから上空中攻撃で空中攻撃に反撃できる。シールドドロップは移動も速くする。",
        },
        at: 151,
      },
      {
        when: { en: "Moving on platforms", es: "Moviéndote en plataformas", fr: "Déplacements sur plateformes", ja: "台の上での移動" },
        then: {
          en: "During his double jump, Yoshi can wavedash perfectly by holding just left or right and pressing a trigger. It’s much faster, and works from the ledge too.",
          es: "Durante su doble salto, Yoshi puede hacer un wavedash perfecto manteniendo solo izquierda o derecha y pulsando un gatillo. Es mucho más rápido y también sirve desde el borde.",
          fr: "Pendant son double saut, Yoshi peut faire un wavedash parfait en tenant juste gauche ou droite et en appuyant sur une gâchette. C’est bien plus rapide, et ça marche aussi depuis le bord.",
          ja: "2段ジャンプ中なら、左右だけを入れてトリガーで完璧なウェーブダッシュができる。ずっと速く、崖からも使える。",
        },
        at: 348,
      },
      {
        when: { en: "They swing a single-hit move at you", es: "Te lanzan un ataque de un solo golpe", fr: "Ils lancent un coup à un seul impact", ja: "単発技を振ってくる" },
        then: {
          en: "Parry: the first frames of his shield. Easier from crouch. Bad against multi-hit moves; great against Falco. Practice the timing on lasers.",
          es: "Parry: los primeros fotogramas de su escudo. Más fácil agachado. Malo contra ataques de varios golpes; muy bueno contra Falco. Practica el timing con láseres.",
          fr: "Parry : les premières frames de son bouclier. Plus facile depuis l’accroupi. Mauvais contre les coups multiples ; excellent contre Falco. Entraîne le timing sur les lasers.",
          ja: "パリィ：シールドの最初の数フレーム。しゃがみからの方が簡単。多段技には弱く、ファルコには強い。レーザーでタイミングを練習。",
        },
        at: 509,
      },
      {
        when: { en: "They attack you in the air", es: "Te atacan en el aire", fr: "Ils t’attaquent en l’air", ja: "空中で攻撃される" },
        then: {
          en: "Double jump armor: double jump into their attack and counter on reaction. Turn rumble on so you feel the hit and react faster.",
          es: "Armadura del doble salto: haz el doble salto contra su ataque y contraataca por reacción. Activa la vibración para sentir el golpe y reaccionar antes.",
          fr: "Armure du double saut : double saute dans leur attaque et contre en réaction. Active la vibration pour sentir le coup et réagir plus vite.",
          ja: "2段ジャンプのアーマー：攻撃に2段ジャンプで突っ込み、反応で反撃。振動をオンにすると被弾を感じて反応しやすい。",
        },
        at: 850,
      },
      {
        when: { en: "You’re on the ledge", es: "Estás en el borde", fr: "Tu es au bord", ja: "崖につかまっている" },
        then: {
          en: "Learn edge cancel egg throw, aimed at them. Practice it on Event 50 against Crazy Hand and Master Hand.",
          es: "Aprende el lanzamiento de huevo con edge cancel, apuntando al rival. Practícalo en el Evento 50 contra Crazy Hand y Master Hand.",
          fr: "Apprends le lancer d’œuf en edge cancel, en visant l’adversaire. Entraîne-toi sur l’Événement 50 contre Crazy Hand et Master Hand.",
          ja: "エッジキャンセルたまご投げを相手に狙って覚える。イベント50でクレイジーハンドとマスターハンド相手に練習。",
        },
        at: 1003,
      },
    ],
    routine: {
      name: { en: "Yoshi basics (aMSa’s five tips)", es: "Bases de Yoshi (los cinco consejos de aMSa)", fr: "Bases de Yoshi (les cinq conseils d’aMSa)", ja: "ヨッシーの基礎（aMSaの5つのアドバイス）" },
      blocks: [
        {
          title: { en: "Watch aMSa’s five tips", es: "Mira los cinco consejos de aMSa", fr: "Regarde les cinq conseils d’aMSa", ja: "aMSaの5つのアドバイスを見る" },
          minutes: 21,
          note: { en: "aMSa, January 2022.", es: "aMSa, enero de 2022.", fr: "aMSa, janvier 2022.", ja: "aMSa、2022年1月。" },
          link: AMSA_YOSHI,
        },
        {
          title: { en: "Double jump cancel neutral air and up air", es: "Cancelación de doble salto con aéreo neutro y arriba", fr: "Double jump cancel neutre aérien et haut aérien", ja: "2段ジャンプキャンセル空Nと上空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "Both directions. J clean, K messed up.", es: "En ambas direcciones. J limpio, K fallado.", fr: "Dans les deux sens. J propre, K raté.", ja: "左右両方で。Jきれい、K失敗。" },
        },
        {
          title: { en: "Shield drop up air", es: "Soltar escudo y aéreo arriba", fr: "Shield drop haut aérien", ja: "シールドドロップ上空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "On a platform: shield, drop through, up air. J clean, K messed up.", es: "En una plataforma: escudo, bájate, aéreo arriba. J limpio, K fallado.", fr: "Sur une plateforme : bouclier, traverse, haut aérien. J propre, K raté.", ja: "台の上で：シールド、すり抜け、上空中攻撃。Jきれい、K失敗。" },
        },
        {
          title: { en: "Event 50: edge cancel eggs", es: "Evento 50: huevos con edge cancel", fr: "Événement 50 : œufs en edge cancel", ja: "イベント50：エッジキャンセルたまご" },
          minutes: 5,
          note: { en: "Hit Crazy Hand and Master Hand with eggs from the ledge.", es: "Golpea a Crazy Hand y Master Hand con huevos desde el borde.", fr: "Touche Crazy Hand et Master Hand avec des œufs depuis le bord.", ja: "崖からたまごでクレイジーハンドとマスターハンドを狙う。" },
        },
        {
          title: { en: "Play with rumble on", es: "Juega con vibración", fr: "Joue avec la vibration", ja: "振動オンで対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: parry single hits, double jump through aerials.", es: "Una pista: parry a los golpes simples, doble salto a través de los aéreos.", fr: "Une consigne : parry les coups simples, double saut à travers les aériens.", ja: "意識すること：単発はパリィ、空中攻撃は2段ジャンプで抜ける。" },
        },
      ],
    },
  },
  {
    key: "hugs-samus-neutral",
    title: {
      en: "Samus: Hugs on her neutral game",
      es: "Samus: Hugs sobre su juego neutral",
      fr: "Samus : Hugs sur son jeu en neutre",
      ja: "サムス：Hugsが語る立ち回り",
    },
    by: "Hugs",
    url: HUGS_SAMUS,
    posted: "2015-06-01",
    as: "samus",
    vs: null,
    about: {
      en: "Hugs splits Samus’s neutral in two: going in (missiles, wavedash forward tilt, catching jumps) and reacting, where he says she really shines.",
      es: "Hugs divide el neutral de Samus en dos: entrar (misiles, wavedash y tilt lateral, atrapar saltos) y reaccionar, donde dice que de verdad brilla.",
      fr: "Hugs coupe le neutre de Samus en deux : aller au contact (missiles, wavedash tilt avant, attraper les sauts) et réagir, là où elle brille vraiment selon lui.",
      ja: "Hugsはサムスの立ち回りを2つに分ける。攻める（ミサイル、ウェーブダッシュ横強、ジャンプ狩り）と、本領を発揮する受け。",
    },
    steps: [
      {
        when: { en: "You have any spare moment", es: "Tienes un momento libre", fr: "Tu as un instant de libre", ja: "少しでも余裕がある" },
        then: {
          en: "Fit a missile in: its hitbox moves in front of you and protects your approach, and it has no lag if fired right before you land (like falling off a platform).",
          es: "Mete un misil: su golpe avanza delante de ti y protege tu entrada, y no tiene retraso si lo lanzas justo antes de aterrizar (como al caer de una plataforma).",
          fr: "Glisse un missile : sa hitbox avance devant toi et protège ton approche, et il n’a pas de lag s’il part juste avant l’atterrissage (comme en tombant d’une plateforme).",
          ja: "ミサイルを挟む。前に進む判定が攻めを守り、着地直前に撃てば隙がない（台から降りる時など）。",
        },
        at: 36,
      },
      {
        when: { en: "You want to cover ground", es: "Quieres cubrir terreno", fr: "Tu veux couvrir du terrain", ja: "間合いを詰めたい" },
        then: {
          en: "Wavedash forward into forward tilt, her best long-range tool. Space it so it isn’t punished on shield.",
          es: "Wavedash adelante y tilt lateral, su mejor herramienta de largo alcance. Espácialo para que no lo castiguen en el escudo.",
          fr: "Wavedash avant puis tilt avant, son meilleur outil à longue portée. Espace-le pour ne pas être puni sur bouclier.",
          ja: "前ウェーブダッシュから横強。一番の長距離技。シールドで反撃されない間合いで。",
        },
        at: 62,
      },
      {
        when: { en: "They jump a lot, or they’re cornered", es: "Saltan mucho o están arrinconados", fr: "Ils sautent beaucoup, ou sont dans le coin", ja: "よく跳ぶ、または端にいる" },
        then: {
          en: "Meet them in the air with your own aerials. Which one depends on the character and percent; read when they like to jump.",
          es: "Recíbelos en el aire con tus aéreos. Cuál depende del personaje y el porcentaje; lee cuándo les gusta saltar.",
          fr: "Va les chercher en l’air avec tes aériens. Lequel dépend du personnage et du pourcentage ; repère quand ils aiment sauter.",
          ja: "空中攻撃で迎え撃つ。どれを使うかはキャラと％次第。跳ぶタイミングを読む。",
        },
        at: 85,
      },
      {
        when: { en: "You’re about to get hit and can’t avoid it", es: "Te van a golpear y no puedes evitarlo", fr: "Tu vas être touché sans pouvoir l’éviter", ja: "被弾を避けられない" },
        then: {
          en: "Crouch cancel the badly spaced aerial or weak grounded move, then down smash or down tilt to start a combo.",
          es: "Crouch cancel al aéreo mal espaciado o ataque débil en el suelo, luego smash abajo o tilt abajo para empezar un combo.",
          fr: "Crouch cancel sur l’aérien mal espacé ou le coup faible au sol, puis smash bas ou tilt bas pour lancer un combo.",
          ja: "間合いの悪い空中攻撃や弱い地上技をしゃがみキャンセルし、下スマか下強でコンボ開始。",
        },
        at: 130,
      },
      {
        when: { en: "They hit high on your shield, or they’re right above you", es: "Golpean alto en tu escudo o están justo encima", fr: "Ils frappent haut sur ton bouclier, ou sont juste au-dessus", ja: "シールドの上の方を叩かれる、または真上にいる" },
        then: {
          en: "Up-B out of shield: it’s invincible as it starts, so it can even beat spacie shine pressure. Up-B on reaction also beats grabs if you’re quick.",
          es: "Arriba+B desde el escudo: es invencible al empezar, así que puede ganar incluso a la presión con shine de Fox y Falco. Por reacción también gana a los agarres si eres rápido.",
          fr: "Haut+B depuis le bouclier : il est invincible au démarrage, il peut même battre la pression au shine de Fox et Falco. En réaction, il bat aussi les choppes si tu es rapide.",
          ja: "シールドから上B。出始めが無敵なので、フォックスやファルコのシャイン連携にも勝てる。素早く反応すればつかみにも勝つ。",
        },
        at: 158,
      },
      {
        when: { en: "A scramble gets hectic", es: "Una refriega se complica", fr: "Une mêlée devient chaotique", ja: "乱戦になった" },
        then: {
          en: "Wavedash back: hers is long, so you slip their attack and get a free down smash, down tilt or forward tilt.",
          es: "Wavedash atrás: el suyo es largo, así que esquivas su ataque y consigues un smash abajo, tilt abajo o tilt lateral gratis.",
          fr: "Wavedash arrière : le sien est long, tu esquives leur attaque et obtiens un smash bas, tilt bas ou tilt avant gratuit.",
          ja: "後ろウェーブダッシュ。距離が長いので攻撃をかわして下スマ、下強、横強が確定。",
        },
        at: 196,
      },
      {
        when: { en: "They smash your shield", es: "Hacen un smash a tu escudo", fr: "Ils smashent ton bouclier", ja: "シールドにスマッシュ攻撃" },
        then: {
          en: "Many smashes are unsafe on shield (Fox up smash, Marth forward smash, Falcon down smash, and others): wavedash out of shield into down smash or down tilt. Grab Sheik’s and Peach’s down smash.",
          es: "Muchos smash no son seguros en el escudo (smash arriba de Fox, smash lateral de Marth, smash abajo de Falcon y otros): wavedash desde el escudo y smash abajo o tilt abajo. Agarra el smash abajo de Sheik y de Peach.",
          fr: "Beaucoup de smashs ne sont pas sûrs sur bouclier (smash haut de Fox, smash avant de Marth, smash bas de Falcon, et d’autres) : wavedash depuis le bouclier puis smash bas ou tilt bas. Choppe le smash bas de Sheik et de Peach.",
          ja: "多くのスマッシュはガードされると不利（フォックスの上スマ、マルスの横スマ、ファルコンの下スマなど）。シールドからウェーブダッシュして下スマか下強。シークとピーチの下スマはつかみ。",
        },
        at: 228,
      },
    ],
    routine: {
      name: { en: "Samus neutral (Hugs’s guide)", es: "Neutral de Samus (guía de Hugs)", fr: "Neutre de Samus (guide de Hugs)", ja: "サムスの立ち回り（Hugsのガイド）" },
      blocks: [
        {
          title: { en: "Watch Hugs’s guide", es: "Mira la guía de Hugs", fr: "Regarde le guide de Hugs", ja: "Hugsのガイドを見る" },
          minutes: 5,
          note: { en: "Hugs, on SSBM Tutorials, June 2015.", es: "Hugs, en SSBM Tutorials, junio de 2015.", fr: "Hugs, sur SSBM Tutorials, juin 2015.", ja: "Hugs、SSBM Tutorials、2015年6月。" },
          link: HUGS_SAMUS,
        },
        {
          title: { en: "Wavedash forward tilt", es: "Wavedash y tilt lateral", fr: "Wavedash tilt avant", ja: "ウェーブダッシュ横強" },
          minutes: 5,
          count: true,
          note: { en: "Perfect wavedash, then forward tilt at max range. J clean, K messed up.", es: "Wavedash perfecto y tilt lateral al máximo alcance. J limpio, K fallado.", fr: "Wavedash parfait, puis tilt avant à portée max. J propre, K raté.", ja: "完璧なウェーブダッシュから最大間合いで横強。Jきれい、K失敗。" },
        },
        {
          title: { en: "Wavedash out of shield, down smash", es: "Wavedash desde el escudo y smash abajo", fr: "Wavedash hors bouclier, smash bas", ja: "シールドからウェーブダッシュ下スマ" },
          minutes: 5,
          count: true,
          note: { en: "CPU Fox up smashing your shield: wavedash out, down smash. J hit, K miss.", es: "CPU Fox haciendo smash arriba a tu escudo: sal con wavedash y smash abajo. J acierto, K fallo.", fr: "Fox ordinateur qui fait des smashs haut sur ton bouclier : sors en wavedash, smash bas. J réussi, K raté.", ja: "シールドに上スマを振るCPUフォックス：ウェーブダッシュで出て下スマ。J成功、K失敗。" },
        },
        {
          title: { en: "Play, missiles in every gap", es: "Juega, misiles en cada hueco", fr: "Joue, un missile dans chaque creux", ja: "隙間ごとにミサイルを挟んで対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: when in doubt, missile.", es: "Una pista: si dudas, misil.", fr: "Une consigne : dans le doute, missile.", ja: "意識すること：迷ったらミサイル。" },
        },
      ],
    },
  },
  {
    key: "axe-pikachu-marth",
    title: {
      en: "Pikachu against Marth: Axe’s matchup guide",
      es: "Pikachu contra Marth: la guía de Axe",
      fr: "Pikachu contre Marth : le guide d’Axe",
      ja: "ピカチュウ対マルス：Axeの対策ガイド",
    },
    by: "Axe",
    url: AXE_MARTH,
    posted: "2024-08-22",
    as: "pikachu",
    vs: "marth",
    about: {
      en: "The free episode of his “Pikachu Deconstructed” course. The plan: attack a lot, make Marth guess where to swing, and take risks, since Marth usually can’t punish Pikachu very hard.",
      es: "El episodio gratuito de su curso «Pikachu Deconstructed». El plan: atacar mucho, hacer que Marth adivine dónde golpear y arriesgar, porque Marth no suele castigar muy fuerte a Pikachu.",
      fr: "L’épisode gratuit de son cours « Pikachu Deconstructed ». Le plan : attaquer beaucoup, forcer Marth à deviner où frapper, et prendre des risques, car Marth punit rarement Pikachu très fort.",
      ja: "講座「Pikachu Deconstructed」の無料回。方針：たくさん攻めて、マルスにどこを振るか迷わせる。マルスはピカチュウに大きな反撃を取りにくいので、リスクを取っていい。",
    },
    steps: [
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回り" },
        then: {
          en: "Attack from the ground, not from platforms (he’s comfortable with you above him). Run in and crouch cancel his forward air or down tilt, then come in right after with a short hop aerial or a wavedash down tilt.",
          es: "Ataca desde el suelo, no desde plataformas (se siente cómodo contigo encima). Corre y haz crouch cancel a su aéreo delantero o tilt abajo, y entra enseguida con un aéreo en salto corto o wavedash y tilt abajo.",
          fr: "Attaque depuis le sol, pas depuis les plateformes (il est à l’aise quand tu es au-dessus). Cours et fais un crouch cancel sur son avant aérien ou tilt bas, puis entre aussitôt avec un aérien en petit saut ou un wavedash tilt bas.",
          ja: "台からではなく地上から攻める（上にいられるのはマルスの得意）。走って前空中攻撃や下強をしゃがみキャンセルし、すぐ小ジャンプ空中攻撃かウェーブダッシュ下強で入る。",
        },
        at: 329,
      },
      {
        when: { en: "He keeps dashing back from your approach", es: "Retrocede corriendo ante tu acercamiento", fr: "Il recule en dash face à ton approche", ja: "攻めにダッシュで下がられる" },
        then: {
          en: "Take his space away: running down tilt into an approaching short hop neutral air covers almost the whole stage. Cross him up with aerials too. If you can’t get in at all, full jump thunder jolt.",
          es: "Quítale espacio: tilt abajo en carrera y luego aéreo neutro en salto corto cubre casi todo el escenario. Pásale por encima con aéreos. Si no puedes entrar, salto completo y Impactrueno.",
          fr: "Prends-lui l’espace : tilt bas en course puis neutre aérien en petit saut couvre presque tout le terrain. Passe-lui derrière avec des aériens. Si tu n’arrives pas du tout à entrer, grand saut et Éclair.",
          ja: "下がる場所を奪う。ダッシュ下強から小ジャンプ空Nでほぼステージ全体をカバー。空中攻撃で裏に回るのも有効。どうしても入れなければ大ジャンプでんげき。",
        },
        at: 420,
      },
      {
        when: { en: "You land a hit", es: "Consigues un golpe", fr: "Tu places un coup", ja: "攻撃が当たった" },
        then: {
          en: "Up throw into neutral air or up air, then a finishing aerial; end the combo with him high or offstage, and get to the ground first. At high percent, up throw neutral air or up throw up air thunder is a DI mix-up.",
          es: "Lanzamiento arriba y aéreo neutro o aéreo arriba, luego un aéreo para rematar; termina el combo con él alto o fuera del escenario, y aterriza tú primero. Con porcentaje alto, lanzamiento arriba y aéreo neutro, o arriba y aéreo arriba con Trueno, es una mezcla contra su DI.",
          fr: "Lancer haut puis neutre aérien ou haut aérien, puis un aérien de fin ; termine le combo avec lui en hauteur ou hors du terrain, et touche le sol avant lui. À haut pourcentage, lancer haut neutre aérien ou lancer haut haut aérien Tonnerre est un mix-up de DI.",
          ja: "上投げから空Nか上空中攻撃、締めの空中攻撃へ。相手を高く、またはステージ外に飛ばして終え、先に着地する。高％では上投げ空Nと上投げ上空中かみなりがずらしの択になる。",
        },
        at: 492,
      },
      {
        when: { en: "He’s offstage", es: "Está fuera del escenario", fr: "Il est hors du terrain", ja: "マルスがステージ外" },
        then: {
          en: "Thunder jolt offstage to take his double jump. Grab the ledge just as his up-B could reach it. Ledge attack hits him even behind you; hold down after it so if he hits you, you ASDI down and down tilt. Staying on stage works better than jumping out.",
          es: "Impactrueno fuera del escenario para quitarle el doble salto. Agarra el borde justo cuando su arriba+B podría llegar. El ataque desde el borde le golpea incluso detrás de ti; mantén abajo después para que, si te golpea, hagas ASDI abajo y tilt abajo. Quedarse en el escenario funciona mejor que salir.",
          fr: "Éclair hors du terrain pour lui prendre son double saut. Prends le bord juste quand son haut+B pourrait l’atteindre. L’attaque depuis le bord le touche même derrière toi ; tiens bas ensuite pour, s’il te touche, faire un ASDI bas et un tilt bas. Rester sur le terrain marche mieux que sortir.",
          ja: "ステージ外へでんげきで2段ジャンプを使わせる。上Bが崖に届くタイミングで崖をつかむ。崖攻撃は背後にも当たる。その後は下を入れておき、当てられたら下ASDIから下強。外に出るよりステージに残る方がいい。",
        },
        at: 726,
      },
      {
        when: { en: "He’s pushed you into the corner", es: "Te ha arrinconado", fr: "Il t’a poussé dans le coin", ja: "端に追い込まれた" },
        then: {
          en: "Crouch cancel and dash right after; block a move, then wavedash forward down tilt; full jump thunder jolt (on platform stages they wrap around the side platforms); or go to the ledge and use your ledge options.",
          es: "Crouch cancel y corre enseguida; bloquea un ataque y luego wavedash adelante y tilt abajo; salto completo con Impactrueno (en escenarios con plataformas rodean las laterales); o ve al borde y usa tus opciones desde ahí.",
          fr: "Crouch cancel puis dash tout de suite ; bloque un coup, puis wavedash avant tilt bas ; grand saut Éclair (sur les terrains à plateformes, ils contournent les plateformes latérales) ; ou va au bord et utilise tes options de bord.",
          ja: "しゃがみキャンセルしてすぐダッシュ。技をガードしてから前ウェーブダッシュ下強。大ジャンプでんげき（台のあるステージでは横の台を回り込む）。または崖に行って崖からの選択肢を使う。",
        },
        at: 990,
      },
      {
        when: { en: "He spams down tilt", es: "Abusa del tilt abajo", fr: "Il spamme le tilt bas", ja: "下強を連打してくる" },
        then: {
          en: "Jump over it with aerials, or shield it: if he isn’t at tipper range, up smash out of shield hits his hand on the next one (great around 80%).",
          es: "Sáltalo con aéreos o bloquéalo: si no está a distancia de punta, smash arriba desde el escudo le golpea la mano en el siguiente (muy bueno sobre el 80 %).",
          fr: "Saute par-dessus avec des aériens, ou bloque-le : s’il n’est pas à portée de tipper, smash haut hors bouclier touche sa main sur le suivant (super vers 80 %).",
          ja: "空中攻撃で飛び越えるか、ガードする。先端の間合いでなければ、シールドから上スマで次の下強の手に当たる（80％前後で強力）。",
        },
        at: 1178,
      },
      {
        when: { en: "He hits you", es: "Te golpea", fr: "Il te touche", ja: "攻撃を受けた" },
        then: {
          en: "Holding down gets you out of almost everything. Against up throw, DI slightly behind him, never in front, then head for the top platform. On Final Destination, drift to a side and up-B to the ledge, or fall on him with down air.",
          es: "Mantener abajo te saca de casi todo. Contra el lanzamiento arriba, DI un poco detrás de él, nunca delante, y ve a la plataforma de arriba. En Destino Final, ve a un lado y usa arriba+B al borde, o cae sobre él con aéreo abajo.",
          fr: "Tenir bas te sort de presque tout. Contre le lancer haut, DI légèrement derrière lui, jamais devant, puis file vers la plateforme du haut. Sur Destination Finale, dérive sur un côté et fais haut+B vers le bord, ou tombe sur lui avec un bas aérien.",
          ja: "下入れでほぼ全部から抜けられる。上投げには少し後ろへずらす（前は絶対ダメ）、そして上の台へ。終点では端へ流れて上Bで崖へ、または下空中攻撃で落ちる。",
        },
        at: 1224,
      },
      {
        when: { en: "He’s tech chasing you", es: "Te persigue el tech", fr: "Il te tech chase", ja: "受け身狩りされている" },
        then: {
          en: "Pikachu’s tech in place has more invincibility than any other character’s: use it a lot, but mix in tech rolls against Marths who punish it.",
          es: "El tech en el sitio de Pikachu tiene más invencibilidad que el de cualquier otro personaje: úsalo mucho, pero mezcla tech rodando contra Marths que lo castigan.",
          fr: "Le tech sur place de Pikachu a plus d’invincibilité que celui de n’importe quel autre personnage : utilise-le beaucoup, mais mélange des tech roulés contre les Marth qui le punissent.",
          ja: "ピカチュウのその場受け身は全キャラで一番無敵が長い。多めに使い、狩ってくるマルスには転がり受け身を混ぜる。",
        },
        at: 1443,
      },
      {
        when: { en: "You’re recovering", es: "Te estás recuperando", fr: "Tu reviens sur le terrain", ja: "復帰中" },
        then: {
          en: "Thunder jolt to push him off the ledge, then up-B just after it reaches him. Against a Marth waiting at the ledge, use one zip straight to the ledge, or go low; use platforms if he times it well.",
          es: "Impactrueno para alejarlo del borde y arriba+B justo después de que le llegue. Contra un Marth esperando en el borde, un solo trazo directo al borde, o ve por abajo; usa plataformas si calcula bien.",
          fr: "Éclair pour l’éloigner du bord, puis haut+B juste après qu’il l’atteigne. Contre un Marth qui attend au bord, un seul zip direct vers le bord, ou passe bas ; utilise les plateformes s’il timing bien.",
          ja: "でんげきで崖から下がらせ、届いた直後に上B。崖で待つマルスには、崖へ一直線の1回移動か低めの復帰。タイミングが上手い相手には台を使う。",
        },
        at: 1516,
      },
    ],
    routine: {
      name: { en: "Pikachu vs Marth (Axe’s guide)", es: "Pikachu vs Marth (guía de Axe)", fr: "Pikachu contre Marth (guide d’Axe)", ja: "ピカチュウ対マルス（Axeのガイド）" },
      blocks: [
        {
          title: { en: "Watch Axe’s guide", es: "Mira la guía de Axe", fr: "Regarde le guide d’Axe", ja: "Axeのガイドを見る" },
          minutes: 31,
          note: { en: "Axe, “Pikachu Deconstructed: How To Fight Marth”, August 2024.", es: "Axe, «Pikachu Deconstructed: How To Fight Marth», agosto de 2024.", fr: "Axe, « Pikachu Deconstructed: How To Fight Marth », août 2024.", ja: "Axe「Pikachu Deconstructed: How To Fight Marth」、2024年8月。" },
          link: AXE_MARTH,
        },
        {
          title: { en: "Crouch cancel, then dash in", es: "Crouch cancel y entra corriendo", fr: "Crouch cancel, puis dash", ja: "しゃがみキャンセルからダッシュで入る" },
          minutes: 5,
          count: true,
          note: { en: "A friend or CPU Marth swinging forward air: crouch it, then short hop aerial in. J clean, K messed up.", es: "Un amigo o CPU Marth lanzando aéreos delanteros: agáchate y entra con aéreo en salto corto. J limpio, K fallado.", fr: "Un ami ou un Marth ordinateur qui lance des avant aériens : accroupis-toi, puis entre en petit saut aérien. J propre, K raté.", ja: "前空中攻撃を振る友達かCPUマルス：しゃがんで受け、小ジャンプ空中攻撃で入る。Jきれい、K失敗。" },
        },
        {
          title: { en: "Running down tilt, short hop neutral air", es: "Tilt abajo en carrera, aéreo neutro en salto corto", fr: "Tilt bas en course, neutre aérien en petit saut", ja: "ダッシュ下強から小ジャンプ空N" },
          minutes: 5,
          count: true,
          note: { en: "Clean ones only. J clean, K messed up.", es: "Solo limpios. J limpio, K fallado.", fr: "Seulement propres. J propre, K raté.", ja: "きれいに出たものだけ。Jきれい、K失敗。" },
        },
        {
          title: { en: "Play Marths, attacking a lot", es: "Juega contra Marths atacando mucho", fr: "Joue contre des Marth en attaquant beaucoup", ja: "たくさん攻めてマルスと対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: from the ground, not the platforms. Don’t be afraid to take hits.", es: "Una pista: desde el suelo, no desde las plataformas. No temas recibir golpes.", fr: "Une consigne : depuis le sol, pas les plateformes. N’aie pas peur d’encaisser.", ja: "意識すること：台ではなく地上から。被弾を怖がらない。" },
        },
      ],
    },
  },
  {
    key: "franz-doc-crash-course",
    title: {
      en: "Dr. Mario: Franz’s crash course",
      es: "Dr. Mario: el curso rápido de Franz",
      fr: "Dr. Mario : le cours express de Franz",
      ja: "ドクターマリオ：Franzの速習講座",
    },
    by: "Franz",
    url: FRANZ_DOC,
    posted: "2023-10-16",
    as: "dr-mario",
    vs: null,
    about: {
      en: "Franz teaches PPMD and n0ne on GG Melee: the first seven minutes are his explanation, then he coaches them live. Doc wins with grabs, edgeguards and kill power, not by out-hitting people in neutral.",
      es: "Franz enseña a PPMD y n0ne en GG Melee: los primeros siete minutos son su explicación y luego les da consejos en directo. Doc gana con agarres, edgeguards y poder para matar, no ganando intercambios en neutral.",
      fr: "Franz enseigne à PPMD et n0ne sur GG Melee : les sept premières minutes sont son explication, puis il les coache en direct. Doc gagne avec les choppes, les edgeguards et sa puissance pour tuer, pas en gagnant les échanges en neutre.",
      ja: "GG MeleeでFranzがPPMDとn0neに教える回。最初の7分が解説で、その後は実戦でコーチング。ドクターは立ち回りの打ち合いではなく、つかみ・崖狩り・撃墜力で勝つ。",
    },
    steps: [
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回り" },
        then: {
          en: "His moves lack priority and range, so don’t force it. Threaten with movement without committing, use pills to hit and run, and look for grabs in scrambles. A well-spaced, retreating back air is safe.",
          es: "Sus ataques tienen poca prioridad y alcance, así que no fuerces. Amenaza con el movimiento sin comprometerte, usa píldoras para golpear y alejarte, y busca agarres en las refriegas. Un aéreo trasero bien espaciado y retrocediendo es seguro.",
          fr: "Ses coups manquent de priorité et de portée, donc ne force pas. Menace par le déplacement sans t’engager, utilise les pilules pour frapper et reculer, et cherche les choppes dans les mêlées. Un arrière aérien bien espacé en reculant est sûr.",
          ja: "技の判定もリーチも弱いので無理しない。動きで圧をかけつつ技は振らず、カプセルでヒット＆アウェイ、乱戦でつかみを狙う。間合いを取って下がりながらの後ろ空中攻撃は安全。",
        },
        at: 70,
      },
      {
        when: { en: "You grab them", es: "Los agarras", fr: "Tu les choppes", ja: "つかんだ" },
        then: {
          en: "Up throw chain grabs up to about 40%, mixed with forward throw for a tech chase in the corner. Against fast fallers, up throw forward air kills around 100–130%.",
          es: "Lanzamiento arriba en cadena hasta un 40 % aprox., mezclado con lanzamiento adelante para perseguir el tech en la esquina. Contra los que caen rápido, lanzamiento arriba y aéreo delantero mata sobre el 100–130 %.",
          fr: "Lancer haut en chaîne jusqu’à environ 40 %, mélangé avec le lancer avant pour un tech chase dans le coin. Contre les fast fallers, lancer haut avant aérien tue vers 100–130 %.",
          ja: "上投げのつかみ連は40％くらいまで。端では前投げからの受け身狩りを混ぜる。落下の速いキャラには上投げ前空中攻撃が100〜130％で撃墜。",
        },
        at: 123,
      },
      {
        when: { en: "They’re offstage", es: "Están fuera del escenario", fr: "Ils sont hors du terrain", ja: "相手がステージ外" },
        then: {
          en: "Back air and cape. Don’t just hold the ledge: shadow their options and respect their jump. After sending them out, turn around and wavedash back to set up the back air.",
          es: "Aéreo trasero y capa. No te quedes solo en el borde: sigue sus opciones y respeta su salto. Tras mandarlos fuera, gírate y haz wavedash atrás para preparar el aéreo trasero.",
          fr: "Arrière aérien et cape. Ne reste pas juste au bord : suis leurs options et respecte leur saut. Après les avoir envoyés dehors, retourne-toi et wavedash arrière pour préparer l’arrière aérien.",
          ja: "後ろ空中攻撃とマント。崖につかまるだけでなく、相手の選択肢に合わせて動き、ジャンプを警戒する。外に出したら振り向いて後ろウェーブダッシュし、後ろ空中攻撃の準備。",
        },
        at: 137,
      },
      {
        when: { en: "They hit your shield", es: "Golpean tu escudo", fr: "Ils frappent ton bouclier", ja: "シールドに攻撃を受けた" },
        then: {
          en: "Against floaties a plain up-B out of shield is fine. Against fast fallers, buffer a roll or shield grab instead.",
          es: "Contra los flotantes, un arriba+B desde el escudo normal sirve. Contra los que caen rápido, mejor una voltereta con buffer o agarre desde el escudo.",
          fr: "Contre les flottants, un simple haut+B hors bouclier suffit. Contre les fast fallers, préfère une roulade bufferisée ou une choppe hors bouclier.",
          ja: "ふわふわ系には普通にシールドから上Bでいい。落下の速いキャラには先行入力の回避かガードキャンセルつかみ。",
        },
        at: 342,
      },
      {
        when: { en: "You’re recovering", es: "Te estás recuperando", fr: "Tu reviens sur le terrain", ja: "復帰中" },
        then: {
          en: "Save your double jump; down-B works like a second one. Use pills sparingly, and don’t double jump and pill. Drift low to the ledge. Turning around is a visual mix-up that fools people.",
          es: "Guarda el doble salto; abajo+B funciona como un segundo salto. Usa las píldoras con moderación y no hagas doble salto con píldora. Ve bajo hacia el borde. Girarte es una mezcla visual que engaña.",
          fr: "Garde ton double saut ; bas+B sert de deuxième saut. Utilise les pilules avec parcimonie, et ne fais pas double saut puis pilule. Reviens bas vers le bord. Se retourner est un mix-up visuel qui trompe.",
          ja: "2段ジャンプは温存。下Bがもう1回のジャンプ代わり。カプセルは控えめに、2段ジャンプしてからカプセルはNG。低めに崖へ。振り向きは見た目のフェイントになる。",
        },
        at: 374,
      },
      {
        when: { en: "You land a pill on a fast faller", es: "Aciertas una píldora a uno que cae rápido", fr: "Tu touches un fast faller avec une pilule", ja: "落下の速いキャラにカプセルが当たった" },
        then: {
          en: "Dash attack knocks them down from very low percent: tech chase from there.",
          es: "El ataque en carrera los derriba desde porcentaje muy bajo: persigue el tech desde ahí.",
          fr: "L’attaque en course les met au sol dès un pourcentage très bas : tech chase à partir de là.",
          ja: "ダッシュ攻撃で低％からダウンを取れる。そこから受け身狩り。",
        },
        at: 407,
      },
    ],
    routine: {
      name: { en: "Dr. Mario basics (Franz’s crash course)", es: "Bases de Dr. Mario (curso de Franz)", fr: "Bases de Dr. Mario (cours de Franz)", ja: "ドクターマリオの基礎（Franzの講座）" },
      blocks: [
        {
          title: { en: "Watch Franz’s explanation", es: "Mira la explicación de Franz", fr: "Regarde l’explication de Franz", ja: "Franzの解説を見る" },
          minutes: 7,
          note: { en: "The first seven minutes; the rest is live coaching. GG Melee, October 2023.", es: "Los primeros siete minutos; el resto es coaching en directo. GG Melee, octubre de 2023.", fr: "Les sept premières minutes ; la suite est du coaching en direct. GG Melee, octobre 2023.", ja: "最初の7分。残りは実戦コーチング。GG Melee、2023年10月。" },
          link: FRANZ_DOC,
        },
        {
          title: { en: "Up throw chain grab", es: "Lanzamiento arriba en cadena", fr: "Lancer haut en chaîne", ja: "上投げつかみ連" },
          minutes: 5,
          count: true,
          note: { en: "CPU Fox from 0%: count regrabs until 40%. J hit, K miss.", es: "CPU Fox desde 0 %: cuenta los reagarres hasta 40 %. J acierto, K fallo.", fr: "Fox ordinateur à 0 % : compte les rechoppes jusqu’à 40 %. J réussi, K raté.", ja: "0％のCPUフォックス：40％まで再つかみを数える。J成功、K失敗。" },
        },
        {
          title: { en: "Wavedash back, back air", es: "Wavedash atrás, aéreo trasero", fr: "Wavedash arrière, arrière aérien", ja: "後ろウェーブダッシュ後ろ空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "Turn around at the ledge, wavedash back, back air. J clean, K messed up.", es: "Gírate en el borde, wavedash atrás, aéreo trasero. J limpio, K fallado.", fr: "Retourne-toi au bord, wavedash arrière, arrière aérien. J propre, K raté.", ja: "崖際で振り向き、後ろウェーブダッシュ、後ろ空中攻撃。Jきれい、K失敗。" },
        },
        {
          title: { en: "Play, saving your jump", es: "Juega guardando el salto", fr: "Joue en gardant ton saut", ja: "ジャンプを温存して対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: ease into grabs, don’t force them.", es: "Una pista: busca los agarres con calma, no los fuerces.", fr: "Une consigne : amène les choppes en douceur, ne les force pas.", ja: "意識すること：つかみは無理せず自然に狙う。" },
        },
      ],
    },
  },
  {
    key: "mekk-ganondorf-crash-course",
    title: {
      en: "Ganondorf: Mekk’s crash course",
      es: "Ganondorf: el curso rápido de Mekk",
      fr: "Ganondorf : le cours express de Mekk",
      ja: "ガノンドロフ：Mekkの速習講座",
    },
    by: "Mekk",
    url: MEKK_GANON,
    posted: "2023-08-15",
    as: "ganondorf",
    vs: null,
    about: {
      en: "Mekk teaches PPMD and HMW on GG Melee. His explanation runs from 1:30 to about 7:00; the rest is live coaching. Ganon is brutally strong once his laggy moves feel normal.",
      es: "Mekk enseña a PPMD y HMW en GG Melee. Su explicación va del 1:30 al 7:00 aprox.; el resto es coaching en directo. Ganon es brutalmente fuerte cuando te acostumbras a lo lentos que son sus ataques.",
      fr: "Mekk enseigne à PPMD et HMW sur GG Melee. Son explication va de 1:30 à environ 7:00 ; la suite est du coaching en direct. Ganon est brutalement fort une fois habitué à la lenteur de ses coups.",
      ja: "GG MeleeでMekkがPPMDとHMWに教える回。解説は1:30〜7:00ごろ、残りは実戦コーチング。技の隙に慣れればガノンは圧倒的に強い。",
    },
    steps: [
      {
        when: { en: "First", es: "Primero", fr: "D’abord", ja: "まず" },
        then: {
          en: "Get used to L-canceling every aerial. His moves are laggy, so it takes a while to feel normal; once it does, they’re great.",
          es: "Acostúmbrate a hacer L-cancel en todos los aéreos. Sus ataques tienen mucho retraso, así que tarda en sentirse normal; cuando lo hace, son muy buenos.",
          fr: "Habitue-toi à L-cancel chaque aérien. Ses coups ont beaucoup de lag, il faut du temps pour que ça paraisse normal ; après, ils sont excellents.",
          ja: "すべての空中攻撃でLキャンセルに慣れる。隙が大きいので慣れるまで時間がかかるが、慣れれば技はとても強い。",
        },
        at: 97,
      },
      {
        when: { en: "They’re above you", es: "Están encima de ti", fr: "Ils sont au-dessus de toi", ja: "相手が上にいる" },
        then: {
          en: "Aerial loops: rise with an aerial, double jump into another, land with a third (even three back airs in one jump). Up air is as fast as Falcon’s, bigger, and hits a standing Fox.",
          es: "Bucles de aéreos: sube con un aéreo, doble salto con otro, aterriza con un tercero (incluso tres aéreos traseros en un salto). El aéreo arriba es tan rápido como el de Falcon, más grande, y golpea a un Fox de pie.",
          fr: "Boucles d’aériens : monte avec un aérien, double saut avec un autre, atterris avec un troisième (même trois arrière aériens en un saut). Le haut aérien est aussi rapide que celui de Falcon, plus grand, et touche un Fox debout.",
          ja: "空中攻撃ループ：上昇で1発、2段ジャンプで1発、着地で1発（後ろ空中攻撃3回も可能）。上空中攻撃はファルコン並みに速く、判定が大きく、立っているフォックスにも当たる。",
        },
        at: 125,
      },
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回り" },
        then: {
          en: "Space around them for a knockdown or a hit, build damage, and send them offstage early. Back air works like a wall and is amazing for edgeguarding.",
          es: "Espácialo para conseguir un derribo o un golpe, acumula daño y sácalos del escenario pronto. El aéreo trasero funciona como un muro y es genial para edgeguard.",
          fr: "Espace-toi autour d’eux pour une mise au sol ou un coup, accumule les dégâts et envoie-les hors du terrain tôt. L’arrière aérien fait un mur et est génial pour edgeguard.",
          ja: "間合いを取ってダウンやヒットを狙い、ダメージを稼いで早めにステージ外へ。後ろ空中攻撃は壁になり、崖狩りにも最高。",
        },
        at: 151,
      },
      {
        when: { en: "You grab them", es: "Los agarras", fr: "Tu les choppes", ja: "つかんだ" },
        then: {
          en: "Against characters that aren’t fast fallers, down throw into forward air or back air. Against fast fallers, wait and react to how they tech. Against Sheik, down throw chain grabs from 0%.",
          es: "Contra personajes que no caen rápido, lanzamiento abajo y aéreo delantero o trasero. Contra los que caen rápido, espera y reacciona a su tech. Contra Sheik, lanzamiento abajo en cadena desde 0 %.",
          fr: "Contre les personnages qui ne sont pas des fast fallers, lancer bas puis avant aérien ou arrière aérien. Contre les fast fallers, attends et réagis à leur tech. Contre Sheik, lancer bas en chaîne dès 0 %.",
          ja: "落下の速くないキャラには下投げから前空中攻撃か後ろ空中攻撃。落下の速いキャラには待って受け身に反応。シークには0％から下投げつかみ連。",
        },
        at: 167,
      },
      {
        when: { en: "Looking for a grab", es: "Buscando un agarre", fr: "Tu cherches une choppe", ja: "つかみを狙う" },
        then: {
          en: "His grab is fast: grab their normal getup after a stray forward air, turn around and grab, or drop from the ledge and jump back on for an invincible grab.",
          es: "Su agarre es rápido: agarra su levantada normal tras un aéreo delantero suelto, gírate y agarra, o suéltate del borde y vuelve a subir saltando para un agarre invencible.",
          fr: "Sa choppe est rapide : choppe leur relevé normal après un avant aérien isolé, retourne-toi et choppe, ou lâche le bord et remonte en sautant pour une choppe invincible.",
          ja: "つかみは速い。前空中攻撃の後のその場起きをつかむ、振り向きつかみ、崖離しジャンプで戻って無敵つかみ。",
        },
        at: 195,
      },
      {
        when: { en: "You’re stuck in shield", es: "Estás atrapado en el escudo", fr: "Tu es bloqué en bouclier", ja: "シールドで固められている" },
        then: {
          en: "Roll away: his roll is one of the best in the game, long and fast. It’s also the quickest way to get to someone you’ve knocked far away.",
          es: "Rueda para alejarte: su voltereta es de las mejores del juego, larga y rápida. También es la forma más rápida de llegar a alguien que mandaste lejos.",
          fr: "Roule pour t’éloigner : sa roulade est l’une des meilleures du jeu, longue et rapide. C’est aussi le moyen le plus rapide de rejoindre quelqu’un que tu as envoyé loin.",
          ja: "回避で離れる。ガノンの回避は全キャラ屈指の長さと速さ。遠くに飛ばした相手に一番速く近づく手段でもある。",
        },
        at: 225,
      },
    ],
    routine: {
      name: { en: "Ganondorf basics (Mekk’s crash course)", es: "Bases de Ganondorf (curso de Mekk)", fr: "Bases de Ganondorf (cours de Mekk)", ja: "ガノンドロフの基礎（Mekkの講座）" },
      blocks: [
        {
          title: { en: "Watch Mekk’s explanation", es: "Mira la explicación de Mekk", fr: "Regarde l’explication de Mekk", ja: "Mekkの解説を見る" },
          minutes: 6,
          note: { en: "From 1:30 to about 7:00. GG Melee, August 2023.", es: "Del 1:30 al 7:00 aprox. GG Melee, agosto de 2023.", fr: "De 1:30 à environ 7:00. GG Melee, août 2023.", ja: "1:30〜7:00ごろ。GG Melee、2023年8月。" },
          link: MEKK_GANON,
        },
        {
          title: { en: "Aerial loops", es: "Bucles de aéreos", fr: "Boucles d’aériens", ja: "空中攻撃ループ" },
          minutes: 5,
          count: true,
          note: { en: "Three aerials in one jump, landing L-canceled. J clean, K messed up.", es: "Tres aéreos en un salto, aterrizando con L-cancel. J limpio, K fallado.", fr: "Trois aériens en un saut, atterrissage L-cancel. J propre, K raté.", ja: "1回のジャンプで空中攻撃3回、着地はLキャンセル。Jきれい、K失敗。" },
        },
        {
          title: { en: "Down throw, back air", es: "Lanzamiento abajo, aéreo trasero", fr: "Lancer bas, arrière aérien", ja: "下投げ後ろ空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "CPU Marth or Peach. J hit, K miss.", es: "CPU Marth o Peach. J acierto, K fallo.", fr: "Marth ou Peach ordinateur. J réussi, K raté.", ja: "CPUのマルスかピーチ。J成功、K失敗。" },
        },
        {
          title: { en: "Play, L-canceling everything", es: "Juega, L-cancel en todo", fr: "Joue en L-cancel partout", ja: "全部Lキャンセルして対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: send them offstage early, then edgeguard with back air.", es: "Una pista: sácalos pronto del escenario y haz edgeguard con aéreo trasero.", fr: "Une consigne : envoie-les tôt hors du terrain, puis edgeguard à l’arrière aérien.", ja: "意識すること：早めに外へ出し、後ろ空中攻撃で崖狩り。" },
        },
      ],
    },
  },
  {
    key: "slug-ice-climbers-tech",
    title: {
      en: "Ice Climbers: SluG’s five essential techniques",
      es: "Ice Climbers: las cinco técnicas esenciales de SluG",
      fr: "Ice Climbers : les cinq techniques essentielles de SluG",
      ja: "アイスクライマー：SluGの必須テクニック5選",
    },
    by: "SluG",
    url: SLUG_ICS,
    posted: "2022-03-11",
    as: "ice-climbers",
    vs: null,
    about: {
      en: "Ice Climbers can feel overwhelming. SluG picks five Ice Climbers-specific skills for beginner and intermediate players, assuming you already have the Melee basics (wavedash, short hop, L-cancel).",
      es: "Los Ice Climbers pueden abrumar. SluG elige cinco habilidades propias de los Ice Climbers para jugadores principiantes e intermedios, dando por hecho que ya tienes las bases de Melee (wavedash, salto corto, L-cancel).",
      fr: "Les Ice Climbers peuvent sembler écrasants. SluG choisit cinq techniques propres aux Ice Climbers pour débutants et intermédiaires, en supposant que tu maîtrises déjà les bases de Melee (wavedash, petit saut, L-cancel).",
      ja: "アイクラは覚えることが多い。SluGが初中級者向けにアイクラ特有のスキルを5つ選ぶ。ウェーブダッシュ・小ジャンプ・Lキャンセルなどの基礎はできている前提。",
    },
    steps: [
      {
        when: { en: "You grab them", es: "Los agarras", fr: "Tu les choppes", ja: "つかんだ" },
        then: {
          en: "Down throw, Nana down air: learn both the full hop and short hop versions. Moving Nana changes where they go; sending them behind you sets up a turnaround grab and corner handoffs.",
          es: "Lanzamiento abajo y aéreo abajo de Nana: aprende la versión con salto completo y con salto corto. Mover a Nana cambia adónde los mandas; mandarlos detrás de ti prepara un agarre girándote y handoffs en la esquina.",
          fr: "Lancer bas, bas aérien de Nana : apprends la version grand saut et petit saut. Déplacer Nana change où ils partent ; les envoyer derrière toi prépare une choppe en se retournant et des handoffs dans le coin.",
          ja: "下投げからナナの下空中攻撃：大ジャンプ版と小ジャンプ版の両方を覚える。ナナの位置で飛ぶ方向が変わる。背後に送れば振り向きつかみと端でのハンドオフにつながる。",
        },
        at: 28,
      },
      {
        when: { en: "You grab Fox, Falco or Falcon", es: "Agarras a Fox, Falco o Falcon", fr: "Tu choppes Fox, Falco ou Falcon", ja: "フォックス、ファルコ、ファルコンをつかんだ" },
        then: {
          en: "Down throw up smash, then regrab. If they DI to a platform, waveland and tech chase. It’s also a kill confirm against most characters; the timing depends on their weight.",
          es: "Lanzamiento abajo y smash arriba, luego reagarra. Si hacen DI a una plataforma, waveland y persigue el tech. También confirma muertes contra casi todos; el timing depende de su peso.",
          fr: "Lancer bas smash haut, puis rechoppe. S’ils DI vers une plateforme, waveland et tech chase. C’est aussi un kill confirm contre la plupart des personnages ; le timing dépend de leur poids.",
          ja: "下投げ上スマから再つかみ。台へずらされたら台にウェーブランドして受け身狩り。多くのキャラへの撃墜確定にもなる。タイミングは相手の重さ次第。",
        },
        at: 77,
      },
      {
        when: { en: "You want to desync in neutral", es: "Quieres desincronizar en neutral", fr: "Tu veux désynchroniser en neutre", ja: "立ち回りでデシンクしたい" },
        then: {
          en: "Dash dance desync: rolls and spot dodges are slow and easy to read. For a blizzard: dash forward, back, forward, then roll the stick from forward to down and hold B.",
          es: "Desincronización con dash dance: las volteretas y esquivas son lentas y fáciles de leer. Para la ventisca: corre adelante, atrás, adelante, luego gira el stick de adelante a abajo y mantén B.",
          fr: "Désync en dash dance : les roulades et esquives sur place sont lentes et lisibles. Pour un blizzard : dash avant, arrière, avant, puis roule le stick de l’avant vers le bas et tiens B.",
          ja: "ダッシュダンスデシンク：回避やその場回避は遅く読まれやすい。ブリザードなら前・後ろ・前とダッシュし、スティックを前から下へ回してBを押しっぱなし。",
        },
        at: 124,
      },
      {
        when: { en: "Handing off", es: "Haciendo handoffs", fr: "Pendant les handoffs", ja: "ハンドオフ" },
        then: {
          en: "Learn both: down throw handoffs move them less so you get more regrabs in the corner (timing depends on weight); forward throw handoffs carry them into corner range and have the same timing on everyone.",
          es: "Aprende ambos: los handoffs con lanzamiento abajo los mueven menos y consigues más reagarres en la esquina (el timing depende del peso); los de lanzamiento adelante los llevan a la esquina y tienen el mismo timing contra todos.",
          fr: "Apprends les deux : les handoffs au lancer bas les déplacent moins, donc plus de rechoppes dans le coin (timing selon le poids) ; ceux au lancer avant les amènent à portée du coin et ont le même timing contre tous.",
          ja: "両方覚える。下投げハンドオフは移動が少なく端で再つかみを多く取れる（タイミングは重さ次第）。前投げハンドオフは端の範囲まで運べ、全キャラ同じタイミング。",
        },
        at: 164,
      },
      {
        when: { en: "Pressuring or anti-airing", es: "Presionando o antiaéreo", fr: "Pression ou anti-air", ja: "固めや対空" },
        then: {
          en: "Short hop auto-cancel up air and back air, done while still rising. SluG presses A for these rather than the C-stick: short hop with Y, slide your thumb to A.",
          es: "Aéreo arriba y trasero con autocancelación en salto corto, hechos mientras aún subes. SluG usa A en vez del stick C: salto corto con Y y desliza el pulgar a A.",
          fr: "Haut aérien et arrière aérien en auto-cancel en petit saut, faits pendant la montée. SluG utilise A plutôt que le stick C : petit saut avec Y, glisse le pouce sur A.",
          ja: "小ジャンプ上昇中のオートキャンセル上空中攻撃と後ろ空中攻撃。SluGはCスティックではなくAで出す：Yで小ジャンプし、親指をAへ滑らせる。",
        },
        at: 207,
      },
    ],
    routine: {
      name: { en: "Ice Climbers essentials (SluG)", es: "Esenciales de Ice Climbers (SluG)", fr: "Essentiels des Ice Climbers (SluG)", ja: "アイクラの必須練習（SluG）" },
      blocks: [
        {
          title: { en: "Watch SluG’s video", es: "Mira el vídeo de SluG", fr: "Regarde la vidéo de SluG", ja: "SluGの動画を見る" },
          minutes: 5,
          note: { en: "SluG, March 2022.", es: "SluG, marzo de 2022.", fr: "SluG, mars 2022.", ja: "SluG、2022年3月。" },
          link: SLUG_ICS,
        },
        {
          title: { en: "Down throw, Nana down air", es: "Lanzamiento abajo, aéreo abajo de Nana", fr: "Lancer bas, bas aérien de Nana", ja: "下投げナナ下空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "Full hop and short hop versions. J hit, K miss.", es: "Versiones con salto completo y corto. J acierto, K fallo.", fr: "Versions grand saut et petit saut. J réussi, K raté.", ja: "大ジャンプ版と小ジャンプ版。J成功、K失敗。" },
        },
        {
          title: { en: "Dash dance desync blizzard", es: "Ventisca desincronizada con dash dance", fr: "Blizzard désync en dash dance", ja: "ダッシュダンスデシンクブリザード" },
          minutes: 5,
          count: true,
          note: { en: "Only Nana should blizzard. J clean, K messed up.", es: "Solo Nana debe lanzar la ventisca. J limpio, K fallado.", fr: "Seule Nana doit faire le blizzard. J propre, K raté.", ja: "ナナだけがブリザードを出せたら成功。Jきれい、K失敗。" },
        },
        {
          title: { en: "Short hop auto-cancel up air and back air", es: "Aéreo arriba y trasero autocancelados en salto corto", fr: "Haut et arrière aériens auto-cancel en petit saut", ja: "小ジャンプオートキャンセル上空中・後ろ空中" },
          minutes: 3,
          count: true,
          note: { en: "No landing lag. J clean, K messed up.", es: "Sin retraso al aterrizar. J limpio, K fallado.", fr: "Sans lag d’atterrissage. J propre, K raté.", ja: "着地隙なし。Jきれい、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: desync from a dash dance, not a roll.", es: "Una pista: desincroniza con dash dance, no con voltereta.", fr: "Une consigne : désync depuis un dash dance, pas une roulade.", ja: "意識すること：回避ではなくダッシュダンスからデシンク。" },
        },
      ],
    },
  },
  {
    key: "ssbmt-fox-practice-drills",
    title: {
      en: "Fox: practice drills (SSBM Tutorials)",
      es: "Fox: ejercicios de práctica (SSBM Tutorials)",
      fr: "Fox : exercices d’entraînement (SSBM Tutorials)",
      ja: "フォックス：練習メニュー（SSBM Tutorials）",
    },
    by: "SSBM Tutorials",
    url: SSBMT_FOX,
    posted: "2016-03-31",
    as: "fox",
    vs: null,
    about: {
      en: "A community tutorial channel’s solo practice plan for Fox, made with the 20XX training pack: execution, waveshines, up throw combos, ledge and platform movement.",
      es: "El plan de práctica en solitario para Fox de un canal de tutoriales de la comunidad, hecho con el pack de entrenamiento 20XX: ejecución, waveshines, combos con lanzamiento arriba, borde y plataformas.",
      fr: "Le plan d’entraînement solo pour Fox d’une chaîne de tutoriels de la communauté, fait avec le pack d’entraînement 20XX : exécution, waveshines, combos au lancer haut, bord et plateformes.",
      ja: "コミュニティのチュートリアルチャンネルによるフォックスの一人練習メニュー。20XXトレーニングパック使用：精度、ウェーブシャイン、上投げコンボ、崖と台の動き。",
    },
    steps: [
      {
        when: { en: "Setting up", es: "Preparando", fr: "Mise en place", ja: "準備" },
        then: {
          en: "Turn on the color overlays so you can see when a shine after an aerial came late. Drill aerials into shine, jab, dash back, up tilt and grab, and neutral, back and down air shine on shield.",
          es: "Activa los colores superpuestos para ver cuándo un shine tras un aéreo llegó tarde. Practica aéreos a shine, jab, correr atrás, tilt arriba y agarre, y aéreo neutro, trasero y abajo con shine en el escudo.",
          fr: "Active les couleurs superposées pour voir quand un shine après un aérien arrive en retard. Entraîne aérien vers shine, jab, dash arrière, tilt haut et choppe, et neutre, arrière et bas aérien shine sur bouclier.",
          ja: "色表示をオンにして、空中攻撃後のシャインが遅れたかを見えるようにする。空中攻撃からシャイン・弱・後ろダッシュ・上強・つかみ、シールドへの空N・後ろ空・下空からシャインを練習。",
        },
        at: 18,
      },
      {
        when: { en: "Linking moves", es: "Enlazando ataques", fr: "Enchaîner les coups", ja: "技をつなぐ" },
        then: {
          en: "Chain moves with no wasted frames, two at a time at first. One frame late beats one frame early: early, nothing comes out.",
          es: "Encadena ataques sin fotogramas perdidos, de dos en dos al principio. Un fotograma tarde es mejor que uno pronto: si es pronto, no sale nada.",
          fr: "Enchaîne les coups sans frame perdue, deux par deux au début. Une frame en retard vaut mieux qu’une en avance : en avance, rien ne sort.",
          ja: "無駄なフレームなしで技をつなぐ。最初は2つずつ。1フレーム早いより1フレーム遅い方がいい（早いと何も出ない）。",
        },
        at: 62,
      },
      {
        when: { en: "Wavedashing", es: "Wavedash", fr: "Wavedash", ja: "ウェーブダッシュ" },
        then: {
          en: "Roll to the ledge and wavedash onto it: only a frame-perfect wavedash catches the ledge; anything else is an air dodge.",
          es: "Rueda hacia el borde y haz wavedash hacia él: solo un wavedash perfecto agarra el borde; cualquier otro es un esquive aéreo.",
          fr: "Roule vers le bord et wavedash dessus : seul un wavedash parfait attrape le bord ; sinon c’est une esquive aérienne.",
          ja: "崖へ回避してからウェーブダッシュで崖をつかむ。フレーム完璧でないと崖はつかめず空中回避になる。",
        },
        at: 119,
      },
      {
        when: { en: "Waveshining", es: "Waveshine", fr: "Waveshine", ja: "ウェーブシャイン" },
        then: {
          en: "Waveshine Peach first, then Falcon and Samus, forwards and backwards (backwards: jump before moving the stick). Then shine into up smash or a running grab on Marth.",
          es: "Waveshine a Peach primero, luego a Falcon y Samus, hacia delante y atrás (atrás: salta antes de mover el stick). Luego shine a smash arriba o agarre corriendo contra Marth.",
          fr: "Waveshine Peach d’abord, puis Falcon et Samus, en avant et en arrière (en arrière : saute avant de bouger le stick). Puis shine vers smash haut ou choppe en course sur Marth.",
          ja: "まずピーチ、次にファルコンとサムスにウェーブシャイン。前後両方（後ろはスティックを倒す前にジャンプ）。その後マルスにシャインから上スマかダッシュつかみ。",
        },
        at: 143,
      },
      {
        when: { en: "Up throw", es: "Lanzamiento arriba", fr: "Lancer haut", ja: "上投げ" },
        then: {
          en: "With random CPU DI: up throw up air on every floaty at different percents, and up throw regrabs on fast fallers. Keep the overlays on to move as soon as you can after the throw.",
          es: "Con DI aleatorio de la CPU: lanzamiento arriba y aéreo arriba contra cada flotante a distintos porcentajes, y reagarres con lanzamiento arriba contra los que caen rápido. Mantén los colores para moverte lo antes posible tras el lanzamiento.",
          fr: "Avec DI aléatoire de l’ordinateur : lancer haut haut aérien sur chaque flottant à différents pourcentages, et rechoppes au lancer haut sur les fast fallers. Garde les couleurs pour bouger au plus tôt après le lancer.",
          ja: "CPUのずらしをランダムにして、ふわふわ系全員に％を変えて上投げ上空中攻撃、落下の速いキャラには上投げ再つかみ。色表示で投げ後すぐ動けるようにする。",
        },
        at: 186,
      },
      {
        when: { en: "Ledge and platforms", es: "Borde y plataformas", fr: "Bord et plateformes", ja: "崖と台" },
        then: {
          en: "Learn the invincible ledgedash, practice recoveries, and fly around platforms. Extras: jump-cancel up smash, shine grab, neutral air into turnaround up tilt; more than four multishines is rarely useful.",
          es: "Aprende el ledgedash invencible, practica recuperaciones y muévete por las plataformas. Extras: smash arriba cancelando salto, shine y agarre, aéreo neutro a tilt arriba girándote; más de cuatro multishines rara vez sirve.",
          fr: "Apprends le ledgedash invincible, entraîne tes retours et déplace-toi sur les plateformes. En plus : smash haut en jump cancel, shine choppe, neutre aérien vers tilt haut retourné ; plus de quatre multishines sert rarement.",
          ja: "無敵崖ダッシュを覚え、復帰を練習し、台の上を素早く動く。おまけ：ジャンプキャンセル上スマ、シャインつかみ、空Nから振り向き上強。マルチシャインは4回超えるとほぼ無意味。",
        },
        at: 245,
      },
    ],
    routine: {
      name: { en: "Fox practice drills (SSBM Tutorials)", es: "Ejercicios de Fox (SSBM Tutorials)", fr: "Exercices de Fox (SSBM Tutorials)", ja: "フォックス練習メニュー（SSBM Tutorials）" },
      blocks: [
        {
          title: { en: "Watch the drills", es: "Mira los ejercicios", fr: "Regarde les exercices", ja: "練習メニューを見る" },
          minutes: 6,
          note: { en: "SSBM Tutorials, March 2016.", es: "SSBM Tutorials, marzo de 2016.", fr: "SSBM Tutorials, mars 2016.", ja: "SSBM Tutorials、2016年3月。" },
          link: SSBMT_FOX,
        },
        {
          title: { en: "Waveshine CPU Peach", es: "Waveshine a CPU Peach", fr: "Waveshine sur Peach ordinateur", ja: "CPUピーチにウェーブシャイン" },
          minutes: 5,
          count: true,
          note: { en: "Forwards and backwards. J clean, K messed up.", es: "Hacia delante y atrás. J limpio, K fallado.", fr: "En avant et en arrière. J propre, K raté.", ja: "前後両方。Jきれい、K失敗。" },
        },
        {
          title: { en: "Up throw up air", es: "Lanzamiento arriba, aéreo arriba", fr: "Lancer haut, haut aérien", ja: "上投げ上空中攻撃" },
          minutes: 5,
          count: true,
          note: { en: "A floaty CPU with random DI. J hit, K miss.", es: "Una CPU flotante con DI aleatorio. J acierto, K fallo.", fr: "Un ordinateur flottant avec DI aléatoire. J réussi, K raté.", ja: "ずらしランダムのふわふわ系CPU。J成功、K失敗。" },
        },
        {
          title: { en: "Roll, wavedash to the ledge", es: "Voltereta, wavedash al borde", fr: "Roulade, wavedash vers le bord", ja: "回避から崖へウェーブダッシュ" },
          minutes: 3,
          count: true,
          note: { en: "Caught the ledge or air dodged. J clean, K messed up.", es: "Agarraste el borde o hiciste esquive aéreo. J limpio, K fallado.", fr: "Bord attrapé ou esquive aérienne. J propre, K raté.", ja: "崖をつかめたか空中回避になったか。Jきれい、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: one frame late beats one frame early.", es: "Una pista: un fotograma tarde es mejor que uno pronto.", fr: "Une consigne : une frame en retard vaut mieux qu’une en avance.", ja: "意識すること：早いより遅い方がまし。" },
        },
      ],
    },
  },
  {
    key: "ssbmt-luigi-game-plan",
    title: {
      en: "Luigi: his game plan (SSBM Tutorials)",
      es: "Luigi: su plan de juego (SSBM Tutorials)",
      fr: "Luigi : son plan de jeu (SSBM Tutorials)",
      ja: "ルイージ：戦い方（SSBM Tutorials）",
    },
    by: "SSBM Tutorials",
    url: SSBMT_LUIGI,
    posted: "2016-11-20",
    as: "luigi",
    vs: null,
    about: {
      en: "A community tutorial channel’s overview of how Luigi plays: explosive on the ground, huge combos, weak in the air and while recovering. The tips start around 1:40.",
      es: "La visión general de cómo se juega Luigi de un canal de tutoriales de la comunidad: explosivo en el suelo, combos enormes, débil en el aire y al recuperarse. Los consejos empiezan hacia el 1:40.",
      fr: "Le survol d’une chaîne de tutoriels de la communauté sur la façon de jouer Luigi : explosif au sol, énormes combos, faible en l’air et en revenant. Les conseils commencent vers 1:40.",
      ja: "コミュニティのチュートリアルチャンネルによるルイージの概要。地上では爆発的、コンボは強烈、空中と復帰が弱い。アドバイスは1:40ごろから。",
    },
    steps: [
      {
        when: { en: "Approaching", es: "Acercándote", fr: "Pour approcher", ja: "攻める時" },
        then: {
          en: "He has the best wavedash in the game. Wavedash into down smash is a common approach that starts his combos.",
          es: "Tiene el mejor wavedash del juego. Wavedash y smash abajo es una entrada habitual que empieza sus combos.",
          fr: "Il a le meilleur wavedash du jeu. Wavedash puis smash bas est une approche courante qui lance ses combos.",
          ja: "ゲーム最高のウェーブダッシュを持つ。ウェーブダッシュ下スマはよくある攻め方でコンボの起点。",
        },
        at: 103,
      },
      {
        when: { en: "Starting combos", es: "Empezando combos", fr: "Pour lancer les combos", ja: "コンボ始動" },
        then: {
          en: "Throws and neutral air are his most common combo starters, and they lead to huge damage on almost every character.",
          es: "Los lanzamientos y el aéreo neutro son sus inicios de combo más comunes, y llevan a muchísimo daño contra casi todos.",
          fr: "Les lancers et le neutre aérien sont ses débuts de combo les plus courants, et mènent à d’énormes dégâts sur presque tout le casting.",
          ja: "投げと空Nが主なコンボ始動技。ほぼ全キャラに大ダメージを取れる。",
        },
        at: 117,
      },
      {
        when: { en: "They’re on the defensive", es: "Están a la defensiva", fr: "Ils sont sur la défensive", ja: "相手が守りに入った" },
        then: {
          en: "Keep threatening a fast approach. Mix crouch cancel down smash, grabs and anti-airs. Short hop double aerials, then grounded moves, keep them in shield.",
          es: "Sigue amenazando con entrar rápido. Mezcla crouch cancel con smash abajo, agarres y antiaéreos. Dos aéreos en salto corto y luego ataques en el suelo los mantienen en el escudo.",
          fr: "Continue de menacer une approche rapide. Mélange crouch cancel smash bas, choppes et anti-airs. Deux aériens en petit saut puis des coups au sol les gardent en bouclier.",
          ja: "素早い攻めで圧をかけ続ける。しゃがみキャンセル下スマ、つかみ、対空を混ぜる。小ジャンプ空中攻撃2回から地上技でシールドに閉じ込める。",
        },
        at: 162,
      },
      {
        when: { en: "They stay mobile in the air", es: "Se quedan móviles en el aire", fr: "Ils restent mobiles en l’air", ja: "相手が空中で動き回る" },
        then: {
          en: "Jump up to challenge them, or punish a whiffed attack as they come down.",
          es: "Salta para desafiarlos, o castiga un ataque fallado cuando bajen.",
          fr: "Saute pour les contester, ou punis un coup raté quand ils redescendent.",
          ja: "ジャンプして迎え撃つか、降りてくる時の空振りに反撃。",
        },
        at: 198,
      },
      {
        when: { en: "You get hit", es: "Te golpean", fr: "Tu te fais toucher", ja: "攻撃を受けた" },
        then: {
          en: "Neutral air is his combo breaker and starts combos of its own. High in the air, Cyclone helps you get back to the ground, where he thrives.",
          es: "El aéreo neutro rompe combos y empieza los suyos. En lo alto, el Ciclón te ayuda a volver al suelo, donde brilla.",
          fr: "Le neutre aérien casse les combos et en lance d’autres. En hauteur, la Tornade t’aide à revenir au sol, là où il excelle.",
          ja: "空Nはコンボ脱出技で、そこからコンボにもなる。高い所ではサイクロンで地上へ戻る。ルイージは地上でこそ強い。",
        },
        at: 208,
      },
      {
        when: { en: "You’re recovering", es: "Te estás recuperando", fr: "Tu reviens sur le terrain", ja: "復帰中" },
        then: {
          en: "His recovery is laggy and easy to exploit, so mix green missile, Cyclone, double jump, air dodge and up-B.",
          es: "Su recuperación tiene mucho retraso y es fácil de explotar, así que mezcla misil verde, Ciclón, doble salto, esquive aéreo y arriba+B.",
          fr: "Son retour a beaucoup de lag et est facile à exploiter, donc mélange missile vert, Tornade, double saut, esquive aérienne et haut+B.",
          ja: "復帰は隙が大きく狙われやすいので、ルイージロケット、サイクロン、2段ジャンプ、空中回避、上Bを混ぜる。",
        },
        at: 230,
      },
    ],
    routine: {
      name: { en: "Luigi basics (SSBM Tutorials)", es: "Bases de Luigi (SSBM Tutorials)", fr: "Bases de Luigi (SSBM Tutorials)", ja: "ルイージの基礎（SSBM Tutorials）" },
      blocks: [
        {
          title: { en: "Watch the overview", es: "Mira la visión general", fr: "Regarde le survol", ja: "概要を見る" },
          minutes: 7,
          note: { en: "SSBM Tutorials, November 2016.", es: "SSBM Tutorials, noviembre de 2016.", fr: "SSBM Tutorials, novembre 2016.", ja: "SSBM Tutorials、2016年11月。" },
          link: SSBMT_LUIGI,
        },
        {
          title: { en: "Wavedash down smash", es: "Wavedash y smash abajo", fr: "Wavedash smash bas", ja: "ウェーブダッシュ下スマ" },
          minutes: 5,
          count: true,
          note: { en: "Both directions. J clean, K messed up.", es: "En ambas direcciones. J limpio, K fallado.", fr: "Dans les deux sens. J propre, K raté.", ja: "左右両方で。Jきれい、K失敗。" },
        },
        {
          title: { en: "Short hop double aerial", es: "Dos aéreos en salto corto", fr: "Deux aériens en petit saut", ja: "小ジャンプ空中攻撃2回" },
          minutes: 5,
          count: true,
          note: { en: "On a shielding CPU, then a grounded move. J clean, K messed up.", es: "Contra una CPU con escudo, luego un ataque en el suelo. J limpio, K fallado.", fr: "Sur un ordinateur en bouclier, puis un coup au sol. J propre, K raté.", ja: "シールドするCPUに当て、地上技へ。Jきれい、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: get back to the ground.", es: "Una pista: vuelve al suelo.", fr: "Une consigne : reviens au sol.", ja: "意識すること：地上に戻る。" },
        },
      ],
    },
  },
  {
    key: "kodorin-marth-practice-plan",
    title: {
      en: "Marth: KoDoRiN on how to practice him (10-minute plans)",
      es: "Marth: KoDoRiN sobre cómo practicarlo (planes de 10 minutos)",
      fr: "Marth : KoDoRiN sur comment l’entraîner (plans de 10 minutes)",
      ja: "マルス：KoDoRiNの練習法（10分プラン）",
    },
    by: "KoDoRiN",
    url: KODO_MARTH,
    posted: "2022-08-27",
    as: "marth",
    vs: null,
    about: {
      en: "Marth’s best moves change from matchup to matchup, so KoDoRiN says there’s no one routine for him. Instead, write a short plan per matchup and drill only what matters there. His Fox plan is the routine below.",
      es: "Los mejores ataques de Marth cambian de un enfrentamiento a otro, así que KoDoRiN dice que no hay una sola rutina para él. En su lugar, escribe un plan corto por enfrentamiento y practica solo lo que importa ahí. Su plan contra Fox es la rutina de abajo.",
      fr: "Les meilleurs coups de Marth changent d’un matchup à l’autre, donc KoDoRiN dit qu’il n’y a pas de routine unique pour lui. À la place, écris un plan court par matchup et n’entraîne que ce qui compte là. Son plan contre Fox est la routine ci-dessous.",
      ja: "マルスの強い技は対戦相手ごとに変わるので、KoDoRiNは万能の練習メニューはないと言う。代わりにキャラ対ごとに短いプランを書き、そこで大事なことだけを練習する。下のルーティンは彼のフォックス対策プラン。",
    },
    steps: [
      {
        when: { en: "Why one routine doesn’t work", es: "Por qué una sola rutina no sirve", fr: "Pourquoi une seule routine ne marche pas", ja: "万能メニューがない理由" },
        then: {
          en: "Forward air is great against Fox and Peach but nearly useless against Falco and Falcon; auto-cancel neutral air is the reverse. Practicing one move for everyone wastes time.",
          es: "El aéreo delantero es genial contra Fox y Peach pero casi inútil contra Falco y Falcon; el aéreo neutro autocancelado es al revés. Practicar un ataque para todos pierde tiempo.",
          fr: "L’avant aérien est excellent contre Fox et Peach mais presque inutile contre Falco et Falcon ; le neutre aérien auto-cancel, c’est l’inverse. Entraîner un coup pour tout le monde fait perdre du temps.",
          ja: "前空中攻撃はフォックスやピーチには強いがファルコやファルコンにはほぼ無意味。オートキャンセル空Nはその逆。全員向けに1つの技を練習するのは時間の無駄。",
        },
        at: 60,
      },
      {
        when: { en: "Before you practice", es: "Antes de practicar", fr: "Avant de t’entraîner", ja: "練習の前に" },
        then: {
          en: "Write it down per matchup: which of your moves beat their tools, a starting plan, and short bullet points you can recall mid-set without overthinking.",
          es: "Escríbelo por enfrentamiento: qué ataques tuyos ganan a sus herramientas, un plan de inicio y puntos cortos que puedas recordar en mitad del set sin pensar de más.",
          fr: "Écris-le par matchup : lesquels de tes coups battent leurs outils, un plan de départ, et des points courts à te rappeler en plein set sans trop réfléchir.",
          ja: "キャラ対ごとに書き出す：相手の技に勝てる自分の技、最初の作戦、試合中に考えすぎず思い出せる短い箇条書き。",
        },
        at: 176,
      },
      {
        when: { en: "Against Fox: neutral", es: "Contra Fox: neutral", fr: "Contre Fox : neutre", ja: "対フォックス：立ち回り" },
        then: {
          en: "Counter-approach: start just inside his running-shine range and dash back pivot grab. Then watch whether he overshoots, undershoots or goes to platforms.",
          es: "Contraataca su entrada: empieza justo dentro del alcance de su shine en carrera y corre atrás con agarre en pivote. Luego mira si se pasa, se queda corto o va a las plataformas.",
          fr: "Contre-approche : commence juste à portée de son shine en course et fais dash arrière choppe pivot. Puis regarde s’il dépasse, s’arrête court ou va sur les plateformes.",
          ja: "迎撃型で：走りシャインが届くギリギリ内側から始め、後ろダッシュ振り向きつかみ。相手が行き過ぎるか、手前で止まるか、台を使うかを見る。",
        },
        at: 275,
      },
      {
        when: { en: "Against Fox: punishes", es: "Contra Fox: castigos", fr: "Contre Fox : punitions", ja: "対フォックス：確定反撃" },
        then: {
          en: "Once up air knocks him down, tech chase on platforms by reacting to the sound of the tech. Watch for when he uses his double jump to know when to go out and edgeguard; otherwise cover with jab and forward tilt.",
          es: "Cuando el aéreo arriba ya lo derribe, persigue el tech en plataformas reaccionando al sonido. Fíjate en cuándo usa el doble salto para saber cuándo salir a hacer edgeguard; si no, cubre con jab y tilt lateral.",
          fr: "Dès que le haut aérien le met au sol, tech chase sur les plateformes en réagissant au son du tech. Repère quand il utilise son double saut pour savoir quand sortir edgeguard ; sinon couvre au jab et tilt avant.",
          ja: "上空中攻撃でダウンするようになったら、台上で受け身の音に反応して受け身狩り。2段ジャンプを使ったタイミングで外へ崖狩りに出る。出られなければ弱と横強でカバー。",
        },
        at: 335,
      },
      {
        when: { en: "Recovering against Fox", es: "Recuperándote contra Fox", fr: "Revenir contre Fox", ja: "対フォックスの復帰" },
        then: {
          en: "Be careful how you spend double jump and side-B, and watch where he is.",
          es: "Ten cuidado con cómo gastas el doble salto y el lateral+B, y mira dónde está.",
          fr: "Fais attention à comment tu dépenses le double saut et côté+B, et regarde où il est.",
          ja: "2段ジャンプと横Bの使い方に注意し、相手の位置を見る。",
        },
        at: 398,
      },
      {
        when: { en: "Against Sheik", es: "Contra Sheik", fr: "Contre Sheik", ja: "対シーク" },
        then: {
          en: "A different plan: know her grab range, reaction tech chase with grab and down smash, land on platforms with shield drop up air, wavedash down tilt, and up throw up tilt timing.",
          es: "Otro plan: conoce el alcance de su agarre, persigue el tech por reacción con agarre y smash abajo, aterriza en plataformas con soltar escudo y aéreo arriba, wavedash y tilt abajo, y el timing de lanzamiento arriba y tilt arriba.",
          fr: "Un autre plan : connais la portée de sa choppe, tech chase en réaction avec choppe et smash bas, atterris sur les plateformes avec shield drop haut aérien, wavedash tilt bas, et le timing lancer haut tilt haut.",
          ja: "別のプラン：シークのつかみ範囲を把握、つかみと下スマで反応受け身狩り、台ではシールドドロップ上空中攻撃で着地、ウェーブダッシュ下強、上投げ上強のタイミング。",
        },
        at: 555,
      },
    ],
    routine: {
      name: { en: "Marth vs Fox, 10 minutes before bracket (KoDoRiN)", es: "Marth vs Fox, 10 minutos antes del bracket (KoDoRiN)", fr: "Marth contre Fox, 10 minutes avant le bracket (KoDoRiN)", ja: "マルス対フォックス、本番前10分（KoDoRiN）" },
      blocks: [
        {
          title: { en: "Watch KoDoRiN’s video", es: "Mira el vídeo de KoDoRiN", fr: "Regarde la vidéo de KoDoRiN", ja: "KoDoRiNの動画を見る" },
          minutes: 12,
          note: { en: "KoDoRiN, August 2022. Watch once; skip it on bracket day.", es: "KoDoRiN, agosto de 2022. Míralo una vez; sáltalo el día del bracket.", fr: "KoDoRiN, août 2022. Regarde une fois ; saute-le le jour du bracket.", ja: "KoDoRiN、2022年8月。一度見れば本番の日は飛ばしてよい。" },
          link: KODO_MARTH,
        },
        {
          title: { en: "Auto-cancel fast fall neutral air", es: "Aéreo neutro autocancelado con caída rápida", fr: "Neutre aérien auto-cancel en fast fall", ja: "オートキャンセル急降下空N" },
          minutes: 2,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Jump back forward air", es: "Salto atrás con aéreo delantero", fr: "Saut arrière avant aérien", ja: "後ろジャンプ前空中攻撃" },
          minutes: 2,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Dash back pivot grab", es: "Correr atrás y agarre en pivote", fr: "Dash arrière choppe pivot", ja: "後ろダッシュ振り向きつかみ" },
          minutes: 2,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Forward throw reaction tech chase", es: "Lanzamiento adelante y tech por reacción", fr: "Lancer avant, tech chase en réaction", ja: "前投げから反応受け身狩り" },
          minutes: 2,
          count: true,
          note: { en: "CPU Fox with random tech. J caught, K missed.", es: "CPU Fox con tech aleatorio. J atrapado, K fallado.", fr: "Fox ordinateur avec tech aléatoire. J attrapé, K raté.", ja: "受け身ランダムのCPUフォックス。J成功、K失敗。" },
        },
        {
          title: { en: "Down throw down tilt timing", es: "Timing de lanzamiento abajo y tilt abajo", fr: "Timing lancer bas tilt bas", ja: "下投げ下強のタイミング" },
          minutes: 2,
          count: true,
          note: { en: "As soon as possible. J hit, K miss.", es: "Lo antes posible. J acierto, K fallo.", fr: "Le plus tôt possible. J réussi, K raté.", ja: "できるだけ早く。J成功、K失敗。" },
        },
      ],
    },
  },
  {
    key: "ssbmt-jigglypuff-practice",
    title: {
      en: "Jigglypuff: how to practice her (SSBM Tutorials)",
      es: "Jigglypuff: cómo practicarla (SSBM Tutorials)",
      fr: "Rondoudou : comment l’entraîner (SSBM Tutorials)",
      ja: "プリン：練習方法（SSBM Tutorials）",
    },
    by: "SSBM Tutorials",
    url: SSBMT_PUFF,
    posted: "2016-12-20",
    as: "jigglypuff",
    vs: null,
    about: {
      en: "A community tutorial channel’s solo practice plan for Jigglypuff: back air timing, drift and aim, landing lag, rest setups, platforms. Made with the 20XX training pack for random CPU DI and techs.",
      es: "El plan de práctica en solitario para Jigglypuff de un canal de tutoriales de la comunidad: timing del aéreo trasero, deriva y puntería, retraso al aterrizar, setups de Descanso, plataformas. Hecho con el pack 20XX para DI y tech aleatorios de la CPU.",
      fr: "Le plan d’entraînement solo pour Rondoudou d’une chaîne de tutoriels de la communauté : timing de l’arrière aérien, dérive et visée, lag d’atterrissage, setups de Repos, plateformes. Fait avec le pack 20XX pour un DI et des techs aléatoires de l’ordinateur.",
      ja: "コミュニティのチュートリアルチャンネルによるプリンの一人練習メニュー：後ろ空中攻撃のタイミング、空中制御と狙い、着地隙、ねむるの始動、台。CPUのずらしと受け身をランダムにするため20XXトレーニングパックを使用。",
    },
    steps: [
      {
        when: { en: "Back air timing", es: "Timing del aéreo trasero", fr: "Timing de l’arrière aérien", ja: "後ろ空中攻撃のタイミング" },
        then: {
          en: "Hold up to buffer each jump and time the back air right as you jump, so it comes out while rising. With the stick held diagonally back, turning around into a forward air means you were late.",
          es: "Mantén arriba para encadenar cada salto y lanza el aéreo trasero justo al saltar, para que salga subiendo. Con el stick en diagonal atrás, si te giras y sale un aéreo delantero, llegaste tarde.",
          fr: "Tiens haut pour bufferiser chaque saut et lance l’arrière aérien au moment du saut, pour qu’il sorte en montant. Stick en diagonale arrière : si tu te retournes en avant aérien, tu étais en retard.",
          ja: "上を押しっぱなしでジャンプを先行入力し、ジャンプと同時に後ろ空中攻撃を出して上昇中に出す。スティックを斜め後ろに入れて振り向き前空中攻撃になったら遅い。",
        },
        at: 41,
      },
      {
        when: { en: "Drift and aim", es: "Deriva y puntería", fr: "Dérive et visée", ja: "空中制御と狙い" },
        then: {
          en: "Vary every aerial: short hop one way, fade back at the start or the last second, full hop, double jump, early or no fast fall. Then pick a spot on the stage and land a perfectly spaced aerial on it from different starting points.",
          es: "Varía cada aéreo: salto corto en una dirección, retrocede al principio o en el último momento, salto completo, doble salto, caída rápida pronto o ninguna. Luego elige un punto del escenario y coloca allí un aéreo bien espaciado desde distintos puntos de inicio.",
          fr: "Varie chaque aérien : petit saut dans un sens, recule au début ou à la dernière seconde, grand saut, double saut, fast fall tôt ou pas du tout. Puis choisis un point du terrain et places-y un aérien parfaitement espacé depuis différents départs.",
          ja: "空中攻撃に変化をつける：小ジャンプで片方へ、出だしか最後に後ろへ戻る、大ジャンプ、2段ジャンプ、急降下を早めたりしなかったり。その後ステージの一点を決め、色々な位置から完璧な間合いで空中攻撃を当てる。",
        },
        at: 77,
      },
      {
        when: { en: "Landing", es: "Aterrizando", fr: "À l’atterrissage", ja: "着地" },
        then: {
          en: "Her L-canceled landing lag is long, so nail the timing. Neutral air and back air can auto-cancel from a short hop, which is even less lag. Late back air into up smash, dash attack or another aerial; an empty landing into a turnaround grab mixes up shield pressure.",
          es: "Su retraso al aterrizar con L-cancel es largo, así que clava el timing. El aéreo neutro y el trasero se autocancelan desde un salto corto, con aún menos retraso. Aéreo trasero tardío a smash arriba, ataque en carrera u otro aéreo; aterrizar sin atacar y agarrar girándote mezcla la presión al escudo.",
          fr: "Son lag d’atterrissage en L-cancel est long, donc soigne le timing. Le neutre et l’arrière aérien s’auto-cancel depuis un petit saut, encore moins de lag. Arrière aérien tardif vers smash haut, attaque en course ou un autre aérien ; atterrir à vide puis choppe retournée varie la pression sur bouclier.",
          ja: "Lキャンセルしても着地隙が長いのでタイミングを正確に。空Nと後ろ空中は小ジャンプでオートキャンセルでき、さらに隙が少ない。遅め後ろ空中から上スマ・ダッシュ攻撃・空中攻撃へ。何も出さず着地して振り向きつかみでシールド固めに変化。",
        },
        at: 164,
      },
      {
        when: { en: "Rest setups", es: "Setups de Descanso", fr: "Setups de Repos", ja: "ねむるの始動" },
        then: {
          en: "Up throw rest on Fox and Falco; on some stages they won’t die at 0%, so short hop up air and regrab. Double jump rest can be easier. If they DI behind you, short hop back air; in front, short hop up air.",
          es: "Lanzamiento arriba y Descanso contra Fox y Falco; en algunos escenarios no mueren al 0 %, así que aéreo arriba en salto corto y reagarra. Descanso con doble salto puede ser más fácil. Si hacen DI detrás de ti, aéreo trasero en salto corto; delante, aéreo arriba en salto corto.",
          fr: "Lancer haut Repos sur Fox et Falco ; sur certains terrains ils ne meurent pas à 0 %, donc petit saut haut aérien et rechoppe. Repos en double saut peut être plus facile. S’ils DI derrière toi, petit saut arrière aérien ; devant, petit saut haut aérien.",
          ja: "フォックスとファルコに上投げねむる。ステージによっては0％で撃墜できないので小ジャンプ上空中攻撃から再つかみ。2段ジャンプねむるの方が簡単なことも。後ろにずらされたら小ジャンプ後ろ空中、前なら小ジャンプ上空中。",
        },
        at: 255,
      },
      {
        when: { en: "Platforms and tech chasing", es: "Plataformas y persecución de tech", fr: "Plateformes et tech chase", ja: "台と受け身狩り" },
        then: {
          en: "Up air onto side platforms and tech chase with aerials or rest. A grounded down air (drill) leads to a free grab or up smash at higher percents.",
          es: "Aéreo arriba hacia las plataformas laterales y persigue el tech con aéreos o Descanso. Un aéreo abajo en el suelo (taladro) lleva a un agarre o smash arriba gratis con más porcentaje.",
          fr: "Haut aérien vers les plateformes latérales et tech chase avec des aériens ou Repos. Un bas aérien au sol (la perceuse) mène à une choppe ou un smash haut gratuit à plus haut pourcentage.",
          ja: "横の台へ上空中攻撃で運び、空中攻撃かねむるで受け身狩り。地上に当てた下空中攻撃（ドリル）は高％でつかみか上スマが確定。",
        },
        at: 293,
      },
      {
        when: { en: "Moving on platforms", es: "Moviéndote en plataformas", fr: "Se déplacer sur les plateformes", ja: "台の上での移動" },
        then: {
          en: "Know when to waveland off, drop through, or drop into an aerial, and how to reach the top platform with any attack (on Battlefield, full hop then double jump up air).",
          es: "Sabe cuándo hacer waveland fuera, atravesar la plataforma o caer con un aéreo, y cómo llegar a la plataforma de arriba con cualquier ataque (en Campo de Batalla, salto completo y doble salto con aéreo arriba).",
          fr: "Sache quand waveland hors de la plateforme, la traverser, ou tomber en aérien, et comment atteindre la plateforme du haut avec n’importe quel coup (sur Champ de Bataille, grand saut puis double saut haut aérien).",
          ja: "台からウェーブランドで降りる、すり抜ける、空中攻撃で降りるの使い分けと、どの技でも上の台に届かせる方法（戦場なら大ジャンプから2段ジャンプ上空中攻撃）を覚える。",
        },
        at: 333,
      },
    ],
    routine: {
      name: { en: "Jigglypuff practice (SSBM Tutorials)", es: "Práctica de Jigglypuff (SSBM Tutorials)", fr: "Entraînement Rondoudou (SSBM Tutorials)", ja: "プリンの練習（SSBM Tutorials）" },
      blocks: [
        {
          title: { en: "Watch the practice plan", es: "Mira el plan de práctica", fr: "Regarde le plan d’entraînement", ja: "練習メニューを見る" },
          minutes: 7,
          note: { en: "SSBM Tutorials, December 2016.", es: "SSBM Tutorials, diciembre de 2016.", fr: "SSBM Tutorials, décembre 2016.", ja: "SSBM Tutorials、2016年12月。" },
          link: SSBMT_PUFF,
        },
        {
          title: { en: "Rising back air", es: "Aéreo trasero subiendo", fr: "Arrière aérien en montée", ja: "上昇後ろ空中攻撃" },
          minutes: 4,
          count: true,
          note: { en: "Stick diagonally back. J back air, K turned into a forward air.", es: "Stick en diagonal atrás. J aéreo trasero, K salió aéreo delantero.", fr: "Stick en diagonale arrière. J arrière aérien, K avant aérien.", ja: "スティックは斜め後ろ。J後ろ空中、K前空中になった。" },
        },
        {
          title: { en: "Auto-cancel short hop neutral air", es: "Aéreo neutro autocancelado en salto corto", fr: "Neutre aérien auto-cancel en petit saut", ja: "小ジャンプオートキャンセル空N" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Up throw rest on Fox", es: "Lanzamiento arriba y Descanso contra Fox", fr: "Lancer haut Repos sur Fox", ja: "フォックスに上投げねむる" },
          minutes: 4,
          count: true,
          note: { en: "CPU with random DI. J hit, K miss.", es: "CPU con DI aleatorio. J acierto, K fallo.", fr: "Ordinateur avec DI aléatoire. J réussi, K raté.", ja: "ずらしランダムのCPU。J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: vary your drift every jump.", es: "Una pista: varía la deriva en cada salto.", fr: "Une consigne : varie ta dérive à chaque saut.", ja: "意識すること：ジャンプごとに空中制御を変える。" },
        },
      ],
    },
  },
  {
    key: "ppmd-movement-practice",
    title: {
      en: "Movement practice: PPMD’s guide (shown with Falco and Marth)",
      es: "Práctica de movimiento: la guía de PPMD (con Falco y Marth)",
      fr: "Entraînement du déplacement : le guide de PPMD (avec Falco et Marth)",
      ja: "移動の練習：PPMDのガイド（ファルコとマルスで解説）",
    },
    by: "PPMD",
    url: PPMD_MOVEMENT,
    posted: "2021-04-27",
    as: "falco",
    vs: null,
    about: {
      en: "PPMD on a stream, showing how he practices movement alone. It works for any character: if you can move, you can combo, edgeguard and pressure. He demonstrates with Falco, then Marth.",
      es: "PPMD en un directo, mostrando cómo practica el movimiento solo. Sirve para cualquier personaje: si sabes moverte, sabes hacer combos, edgeguard y presión. Lo muestra con Falco y luego con Marth.",
      fr: "PPMD en stream, montrant comment il entraîne son déplacement seul. Ça marche pour tous les personnages : si tu sais bouger, tu sais comboter, edgeguard et mettre la pression. Il le montre avec Falco, puis Marth.",
      ja: "配信でPPMDが一人での移動練習を見せる。どのキャラにも通用する：動ければコンボも崖狩りも固めもできる。ファルコ、次にマルスで実演。",
    },
    steps: [
      {
        when: { en: "Learn first", es: "Aprende primero", fr: "À apprendre d’abord", ja: "最初に覚えること" },
        then: {
          en: "Wavedash, dash dance, and your character’s own basics: Marth pivot neutral air and pivot grab, Falco short hop laser, Peach float cancel aerials, Puff auto-cancel back air, Sheik auto-cancel forward air and boost grab.",
          es: "Wavedash, dash dance y lo básico de tu personaje: aéreo neutro y agarre en pivote de Marth, láser en salto corto de Falco, aéreos con float cancel de Peach, aéreo trasero autocancelado de Puff, aéreo delantero autocancelado y agarre impulsado de Sheik.",
          fr: "Wavedash, dash dance, et les bases de ton personnage : neutre aérien et choppe pivot de Marth, laser en petit saut de Falco, aériens en float cancel de Peach, arrière aérien auto-cancel de Rondoudou, avant aérien auto-cancel et boost grab de Sheik.",
          ja: "ウェーブダッシュ、ダッシュダンス、自キャラの基本：マルスの振り向き空Nと振り向きつかみ、ファルコの小ジャンプレーザー、ピーチの浮遊キャンセル空中攻撃、プリンのオートキャンセル後ろ空中、シークのオートキャンセル前空中とブーストつかみ。",
        },
        at: 0,
      },
      {
        when: { en: "Learning to wavedash", es: "Aprendiendo el wavedash", fr: "Apprendre le wavedash", ja: "ウェーブダッシュを覚える" },
        then: {
          en: "Start slowly, straight down in place, then to the sides, then while moving, facing both ways. Training tools that show frames help confirm it, but don’t obsess over the numbers.",
          es: "Empieza despacio, recto hacia abajo en el sitio, luego hacia los lados, luego en movimiento, mirando a ambos lados. Las herramientas que muestran fotogramas ayudan a confirmarlo, pero no te obsesiones con los números.",
          fr: "Commence lentement, droit vers le bas sur place, puis sur les côtés, puis en mouvement, dans les deux sens. Les outils qui affichent les frames aident à vérifier, mais ne fais pas une fixation sur les chiffres.",
          ja: "最初はゆっくり、その場で真下に、次に左右、次に動きながら、両方向で。フレーム表示のある練習ツールは確認に便利だが、数字にこだわりすぎない。",
        },
        at: 106,
      },
      {
        when: { en: "Basic movement", es: "Movimiento básico", fr: "Déplacement de base", ja: "基本の移動" },
        then: {
          en: "Count how many dashes it takes to cross the stage. Then dash and wavedash back so you end where you started: from the same spot you can attack or retreat, and they can’t cover both.",
          es: "Cuenta cuántos dashes necesitas para cruzar el escenario. Luego corre y haz wavedash atrás para acabar donde empezaste: desde el mismo punto puedes atacar o retirarte, y no pueden cubrir ambas.",
          fr: "Compte combien de dashes il faut pour traverser le terrain. Puis dash et wavedash arrière pour finir où tu as commencé : du même endroit tu peux attaquer ou reculer, et ils ne peuvent pas couvrir les deux.",
          ja: "ステージを横断するのに何回ダッシュが必要か数える。次にダッシュから後ろウェーブダッシュで元の位置に戻る。同じ位置から攻めも引きもできるので、相手は両方は対処できない。",
        },
        at: 300,
      },
      {
        when: { en: "Grabbing the ledge fast", es: "Agarrar el borde rápido", fr: "Prendre le bord vite", ja: "素早く崖をつかむ" },
        then: {
          en: "Hold down past the edge, then let go to catch it. Or fake an attack, dash away, turn and wavedash back to the ledge. Practice on both sides of the stage.",
          es: "Mantén abajo pasado el borde y suelta para agarrarlo. O finge un ataque, corre en dirección contraria, gírate y haz wavedash atrás hacia el borde. Practica en ambos lados del escenario.",
          fr: "Tiens bas en dépassant le bord, puis relâche pour l’attraper. Ou feinte une attaque, dash à l’opposé, retourne-toi et wavedash arrière vers le bord. Entraîne-toi des deux côtés du terrain.",
          ja: "崖を越えたら下を押し、離して崖をつかむ。または攻撃のふりをして逆にダッシュし、振り向いて後ろウェーブダッシュで崖へ。ステージの左右両方で練習。",
        },
        at: 455,
      },
      {
        when: { en: "Mixing up how you go in", es: "Variando cómo entras", fr: "Varier tes entrées", ja: "攻め方に変化をつける" },
        then: {
          en: "Change your dash length and when you attack, so your moves land in different places. For cornering: pivot back air, or wavedash then jump right away to keep the momentum.",
          es: "Cambia la longitud del dash y cuándo atacas, para que tus ataques caigan en sitios distintos. Para arrinconar: aéreo trasero en pivote, o wavedash y salta enseguida para mantener el impulso.",
          fr: "Change la longueur de ton dash et le moment où tu attaques, pour que tes coups tombent à des endroits différents. Pour coincer : arrière aérien en pivot, ou wavedash puis saut immédiat pour garder l’élan.",
          ja: "ダッシュの長さと攻撃のタイミングを変えて、技の当たる位置を変える。端に追い込むには振り向き後ろ空中、またはウェーブダッシュ直後にジャンプして勢いを保つ。",
        },
        at: 590,
      },
      {
        when: { en: "Falco’s lasers", es: "Los láseres de Falco", fr: "Les lasers de Falco", ja: "ファルコのレーザー" },
        then: {
          en: "Practice low lasers, then move off the laser as fast as you can (laser, dash back). Also flip it: dash, then laser, so they respect your forward movement.",
          es: "Practica láseres bajos y luego sal del láser lo antes posible (láser, correr atrás). También al revés: corre y luego láser, para que respeten tu avance.",
          fr: "Entraîne les lasers bas, puis quitte le laser au plus vite (laser, dash arrière). Inverse aussi : dash, puis laser, pour qu’ils respectent ton avancée.",
          ja: "低いレーザーを練習し、撃ったらすぐ動く（レーザー→後ろダッシュ）。逆の「ダッシュ→レーザー」もやって、前進を警戒させる。",
        },
        at: 735,
      },
      {
        when: { en: "Every drill", es: "En cada ejercicio", fr: "Pour chaque exercice", ja: "すべての練習で" },
        then: {
          en: "Practice the way you play: let each action finish instead of spamming it, go forwards, backwards and both ways across the stage, and change the rhythm of your dash dance (slow, fast, slow).",
          es: "Practica como juegas: deja que cada acción termine en vez de repetirla sin parar, ve hacia delante, atrás y en ambos sentidos del escenario, y cambia el ritmo de tu dash dance (lento, rápido, lento).",
          fr: "Entraîne-toi comme tu joues : laisse chaque action finir au lieu de la spammer, va en avant, en arrière et dans les deux sens du terrain, et change le rythme de ton dash dance (lent, rapide, lent).",
          ja: "試合と同じように練習する：連打せず1つずつ動作を完了させ、前後・左右両方向で、ダッシュダンスのリズムも変える（遅・速・遅）。",
        },
        at: 1290,
      },
    ],
    routine: {
      name: { en: "Movement practice (PPMD)", es: "Práctica de movimiento (PPMD)", fr: "Entraînement du déplacement (PPMD)", ja: "移動の練習（PPMD）" },
      blocks: [
        {
          title: { en: "Watch PPMD’s guide", es: "Mira la guía de PPMD", fr: "Regarde le guide de PPMD", ja: "PPMDのガイドを見る" },
          minutes: 25,
          note: { en: "The first 25 minutes cover the drills; the rest is more examples. PPMD, April 2021.", es: "Los primeros 25 minutos cubren los ejercicios; el resto son más ejemplos. PPMD, abril de 2021.", fr: "Les 25 premières minutes couvrent les exercices ; la suite donne d’autres exemples. PPMD, avril 2021.", ja: "最初の25分で練習内容は網羅。残りは追加の例。PPMD、2021年4月。" },
          link: PPMD_MOVEMENT,
        },
        {
          title: { en: "Wavedash across the stage and back", es: "Wavedash de lado a lado y de vuelta", fr: "Wavedash d’un bout à l’autre et retour", ja: "ウェーブダッシュでステージ往復" },
          minutes: 3,
          count: true,
          note: { en: "Facing both ways. J clean, K messed up.", es: "Mirando a ambos lados. J limpio, K fallado.", fr: "Dans les deux sens. J propre, K raté.", ja: "両方向で。Jきれい、K失敗。" },
        },
        {
          title: { en: "Dash, wavedash back to where you started", es: "Dash y wavedash atrás hasta el punto de inicio", fr: "Dash, wavedash arrière jusqu’au départ", ja: "ダッシュから後ろウェーブダッシュで元の位置へ" },
          minutes: 3,
          count: true,
          note: { en: "Let it stop fully each time. J back on the spot, K off.", es: "Deja que pare del todo cada vez. J en el sitio, K desviado.", fr: "Laisse-le s’arrêter complètement à chaque fois. J au bon endroit, K à côté.", ja: "毎回完全に止まる。J元の位置、Kずれた。" },
        },
        {
          title: { en: "Dash away, wavedash back to the ledge", es: "Corre lejos y wavedash atrás al borde", fr: "Dash à l’opposé, wavedash arrière vers le bord", ja: "逆にダッシュして後ろウェーブダッシュで崖へ" },
          minutes: 3,
          count: true,
          note: { en: "Both sides of the stage. J caught it, K missed.", es: "En ambos lados. J lo agarraste, K fallaste.", fr: "Des deux côtés. J attrapé, K raté.", ja: "左右両方で。Jつかめた、K失敗。" },
        },
        {
          title: { en: "Dash dance, changing the rhythm", es: "Dash dance cambiando el ritmo", fr: "Dash dance en changeant le rythme", ja: "リズムを変えてダッシュダンス" },
          minutes: 2,
          note: { en: "Slow, fast, slow; then two fast and a slow.", es: "Lento, rápido, lento; luego dos rápidos y uno lento.", fr: "Lent, rapide, lent ; puis deux rapides et un lent.", ja: "遅・速・遅、次に速・速・遅。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: move first, then hit.", es: "Una pista: muévete primero, luego golpea.", fr: "Une consigne : bouge d’abord, frappe ensuite.", ja: "意識すること：まず動いてから当てる。" },
        },
      ],
    },
  },
  {
    key: "ssbmt-sheik-practice",
    title: {
      en: "Sheik: how to practice her (SSBM Tutorials)",
      es: "Sheik: cómo practicarla (SSBM Tutorials)",
      fr: "Sheik : comment l’entraîner (SSBM Tutorials)",
      ja: "シーク：練習方法（SSBM Tutorials）",
    },
    by: "SSBM Tutorials",
    url: SSBMT_SHEIK,
    posted: "2016-05-24",
    as: "sheik",
    vs: null,
    about: {
      en: "A community tutorial channel’s solo practice plan for Sheik in five parts: ground movement, aerials, platforms, offstage and needles, plus tech chasing and chain grabs.",
      es: "El plan de práctica en solitario para Sheik de un canal de tutoriales de la comunidad, en cinco partes: movimiento en el suelo, aéreos, plataformas, fuera del escenario y agujas, más persecución de tech y agarres en cadena.",
      fr: "Le plan d’entraînement solo pour Sheik d’une chaîne de tutoriels de la communauté, en cinq parties : déplacement au sol, aériens, plateformes, hors du terrain et aiguilles, plus tech chase et choppes en chaîne.",
      ja: "コミュニティのチュートリアルチャンネルによるシークの一人練習メニュー。地上の移動・空中攻撃・台・ステージ外・仕込み針の5部構成に、受け身狩りとつかみ連。",
    },
    steps: [
      {
        when: { en: "Ground movement", es: "Movimiento en el suelo", fr: "Déplacement au sol", ja: "地上の移動" },
        then: {
          en: "Her dash dance is short; letting go of the stick between dashes gives a longer, looser one. Grab, dash attack and aerial out of both. Crouch just outside your dash dance range and tilt, down smash or jab; dash back out of crouch to tech chase.",
          es: "Su dash dance es corto; soltar el stick entre dashes da uno más largo y menos preciso. Agarra, ataque en carrera y aéreo desde ambos. Agáchate justo fuera de tu rango de dash dance y usa tilt, smash abajo o jab; corre atrás desde agachado para perseguir el tech.",
          fr: "Son dash dance est court ; relâcher le stick entre les dashes en donne un plus long et moins précis. Choppe, attaque en course et aérien depuis les deux. Accroupis-toi juste hors de ta portée de dash dance puis tilt, smash bas ou jab ; dash arrière depuis l’accroupi pour tech chase.",
          ja: "ダッシュダンスは短い。ダッシュの間にスティックを離すと長めで粗いものになる。両方からつかみ・ダッシュ攻撃・空中攻撃を出す。ダッシュダンスの範囲のすぐ外でしゃがみ、強攻撃・下スマ・弱。しゃがみから後ろダッシュで受け身狩り。",
        },
        at: 31,
      },
      {
        when: { en: "Wavedashing", es: "Wavedash", fr: "Wavedash", ja: "ウェーブダッシュ" },
        then: {
          en: "She wavedashes a lot, so make it frame-perfect, several in a row, mixed with dashes. Learn the soonest you can attack after one; it’s earlier than you think.",
          es: "Usa mucho el wavedash, así que hazlo perfecto, varios seguidos, mezclados con dashes. Aprende cuándo puedes atacar lo antes posible tras uno; es antes de lo que crees.",
          fr: "Elle wavedash beaucoup, donc rends-le parfait, plusieurs d’affilée, mélangés à des dashes. Apprends le plus tôt où tu peux attaquer après ; c’est plus tôt que tu ne crois.",
          ja: "ウェーブダッシュを多用するので、フレーム完璧に、連続で、ダッシュと混ぜて。ウェーブダッシュ後に最速で攻撃できるタイミングを覚える。思ったより早い。",
        },
        at: 80,
      },
      {
        when: { en: "Aerials", es: "Aéreos", fr: "Aériens", ja: "空中攻撃" },
        then: {
          en: "L-cancel every aerial into jab, forward tilt, dash back or another aerial, full hop first, then short hop. Forward air auto-cancels very late (hit near the top of their head, then fast fall); mix that with fast fall first, then forward air.",
          es: "Haz L-cancel en cada aéreo y luego jab, tilt lateral, correr atrás u otro aéreo, primero con salto completo y luego corto. El aéreo delantero se autocancela muy tarde (golpea cerca de la parte superior de su cabeza y cae rápido); mézclalo con caer rápido primero y luego aéreo delantero.",
          fr: "L-cancel chaque aérien vers jab, tilt avant, dash arrière ou un autre aérien, en grand saut puis en petit saut. L’avant aérien s’auto-cancel très tard (touche vers le haut de sa tête puis fast fall) ; mélange avec fast fall d’abord puis avant aérien.",
          ja: "全空中攻撃をLキャンセルして弱・横強・後ろダッシュ・別の空中攻撃へ。まず大ジャンプ、次に小ジャンプ。前空中はかなり遅くてもオートキャンセルできる（相手の頭の上あたりで出して急降下）。先に急降下してから前空中も混ぜる。",
        },
        at: 110,
      },
      {
        when: { en: "Platforms", es: "Plataformas", fr: "Plateformes", ja: "台" },
        then: {
          en: "Waveland on and off every platform: from the ground, out of shield, running at them, running off them, and double jumping.",
          es: "Waveland dentro y fuera de cada plataforma: desde el suelo, desde el escudo, corriendo hacia ellas, saliendo de ellas y con doble salto.",
          fr: "Waveland sur et hors de chaque plateforme : depuis le sol, depuis le bouclier, en courant vers elles, en courant hors d’elles, et en double saut.",
          ja: "すべての台へのウェーブランドの乗り降り：地上から、シールドから、走って向かう時、走って降りる時、2段ジャンプで。",
        },
        at: 155,
      },
      {
        when: { en: "Offstage", es: "Fuera del escenario", fr: "Hors du terrain", ja: "ステージ外" },
        then: {
          en: "Learn her stalls and the distance for double jump up-B. Go deep offstage to see how low you can go and still make it back, and practice the ledgedash.",
          es: "Aprende sus stalls y la distancia del doble salto con arriba+B. Sal lejos del escenario para ver cuán bajo puedes ir y aún volver, y practica el ledgedash.",
          fr: "Apprends ses stalls et la distance du double saut haut+B. Va loin hors du terrain pour voir jusqu’où tu peux descendre et revenir, et entraîne le ledgedash.",
          ja: "ストールと、2段ジャンプ上Bの距離を覚える。ステージ外へ深く出て、どこまで下がっても戻れるか確かめ、崖ダッシュも練習。",
        },
        at: 210,
      },
      {
        when: { en: "Needles", es: "Agujas", fr: "Aiguilles", ja: "仕込み針" },
        then: {
          en: "Falling needles into attacks or a dash back, from full and short hop; reverse needles to the ledge; needle turnaround back air; needle cancels into aerials. Landing from a needle throw is as fast as an auto-cancel.",
          es: "Agujas cayendo y luego ataques o correr atrás, desde salto completo y corto; agujas hacia atrás al borde; agujas girándote con aéreo trasero; cancelar agujas en aéreos. Aterrizar tras lanzar agujas es tan rápido como un autocancel.",
          fr: "Aiguilles en tombant vers des attaques ou un dash arrière, en grand et petit saut ; aiguilles inversées vers le bord ; aiguilles retournées arrière aérien ; annulations d’aiguilles en aériens. Atterrir après un lancer d’aiguilles est aussi rapide qu’un auto-cancel.",
          ja: "落下しながら針を投げて攻撃か後ろダッシュへ（大・小ジャンプ両方）。崖へ向けての反転針。振り向き針から後ろ空中。針キャンセルから空中攻撃。針を投げての着地はオートキャンセル並みに速い。",
        },
        at: 235,
      },
      {
        when: { en: "Tech chasing and chain grabs", es: "Persecución de tech y agarres en cadena", fr: "Tech chase et choppes en chaîne", ja: "受け身狩りとつかみ連" },
        then: {
          en: "Reaction tech chasing is extremely hard, so don’t get down when you miss. Practice down throw chain grabs on every character they work on, with the CPU’s DI set to random.",
          es: "Perseguir el tech por reacción es dificilísimo, así que no te desanimes al fallar. Practica agarres en cadena con lanzamiento abajo contra cada personaje donde funcionan, con el DI de la CPU aleatorio.",
          fr: "Le tech chase en réaction est extrêmement dur, donc ne te décourage pas quand tu rates. Entraîne les choppes en chaîne au lancer bas sur chaque personnage où elles marchent, avec le DI de l’ordinateur en aléatoire.",
          ja: "反応での受け身狩りは非常に難しいので、失敗しても落ち込まない。下投げつかみ連は効く全キャラに、CPUのずらしをランダムにして練習。",
        },
        at: 268,
      },
    ],
    routine: {
      name: { en: "Sheik practice (SSBM Tutorials)", es: "Práctica de Sheik (SSBM Tutorials)", fr: "Entraînement Sheik (SSBM Tutorials)", ja: "シークの練習（SSBM Tutorials）" },
      blocks: [
        {
          title: { en: "Watch the practice plan", es: "Mira el plan de práctica", fr: "Regarde le plan d’entraînement", ja: "練習メニューを見る" },
          minutes: 6,
          note: { en: "SSBM Tutorials, May 2016.", es: "SSBM Tutorials, mayo de 2016.", fr: "SSBM Tutorials, mai 2016.", ja: "SSBM Tutorials、2016年5月。" },
          link: SSBMT_SHEIK,
        },
        {
          title: { en: "Wavedash, soonest attack", es: "Wavedash y ataque lo antes posible", fr: "Wavedash, attaque au plus tôt", ja: "ウェーブダッシュから最速攻撃" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Late auto-cancel forward air", es: "Aéreo delantero autocancelado tardío", fr: "Avant aérien auto-cancel tardif", ja: "遅めオートキャンセル前空中" },
          minutes: 3,
          count: true,
          note: { en: "On a standing CPU. J clean, K messed up.", es: "Contra una CPU quieta. J limpio, K fallado.", fr: "Sur un ordinateur immobile. J propre, K raté.", ja: "立っているCPUに。Jきれい、K失敗。" },
        },
        {
          title: { en: "Falling needles into an attack", es: "Agujas cayendo y luego ataque", fr: "Aiguilles en tombant puis attaque", ja: "落下針から攻撃" },
          minutes: 3,
          count: true,
          note: { en: "Full hop and short hop. J clean, K messed up.", es: "Salto completo y corto. J limpio, K fallado.", fr: "Grand et petit saut. J propre, K raté.", ja: "大ジャンプと小ジャンプ。Jきれい、K失敗。" },
        },
        {
          title: { en: "Down throw chain grab", es: "Agarre en cadena con lanzamiento abajo", fr: "Choppe en chaîne au lancer bas", ja: "下投げつかみ連" },
          minutes: 4,
          count: true,
          note: { en: "CPU with random DI. J regrab, K miss.", es: "CPU con DI aleatorio. J reagarre, K fallo.", fr: "Ordinateur avec DI aléatoire. J rechoppe, K raté.", ja: "ずらしランダムのCPU。J再つかみ成功、K失敗。" },
        },
      ],
    },
  },
  {
    key: "cdk-peach-practice",
    title: {
      en: "Peach: how to practice her (CDK, SSBM Tutorials)",
      es: "Peach: cómo practicarla (CDK, SSBM Tutorials)",
      fr: "Peach : comment l’entraîner (CDK, SSBM Tutorials)",
      ja: "ピーチ：練習方法（CDK、SSBM Tutorials）",
    },
    by: "CDK (SSBM Tutorials)",
    url: CDK_PEACH,
    posted: "2016-02-29",
    as: "peach",
    vs: null,
    about: {
      en: "Peach player CDK’s drills and challenges for practicing Peach alone: movement, float cancels, turnips, edgeguarding, platforms, the ledge and out of shield.",
      es: "Los ejercicios y retos del jugador de Peach CDK para practicarla en solitario: movimiento, float cancel, nabos, edgeguard, plataformas, el borde y desde el escudo.",
      fr: "Les exercices et défis du joueur de Peach CDK pour l’entraîner seul : déplacement, float cancel, navets, edgeguard, plateformes, le bord et hors bouclier.",
      ja: "ピーチ使いCDKによる一人練習のドリルと課題：移動、浮遊キャンセル、野菜、崖狩り、台、崖、シールドからの行動。",
    },
    steps: [
      {
        when: { en: "Movement", es: "Movimiento", fr: "Déplacement", ja: "移動" },
        then: {
          en: "Dash dance at different lengths (platforms are good for this). When wavedashing, don’t hold jump and down, or she floats instead. Mix dash dances and float cancel aerials between wavedashes.",
          es: "Dash dance con distintas longitudes (las plataformas sirven para esto). Al hacer wavedash, no mantengas salto y abajo, o flotará en su lugar. Mezcla dash dances y aéreos con float cancel entre wavedashes.",
          fr: "Dash dance à différentes longueurs (les plateformes sont bien pour ça). En wavedash, ne tiens pas saut et bas, sinon elle flotte. Mélange dash dances et aériens en float cancel entre les wavedashes.",
          ja: "長さを変えてダッシュダンス（台の上が練習に向く）。ウェーブダッシュ時にジャンプと下を押しっぱなしにしない。浮遊してしまう。ウェーブダッシュの間にダッシュダンスと浮遊キャンセル空中攻撃を混ぜる。",
        },
        at: 8,
      },
      {
        when: { en: "Float cancel aerials", es: "Aéreos con float cancel", fr: "Aériens en float cancel", ja: "浮遊キャンセル空中攻撃" },
        then: {
          en: "Do them from different heights, on shield and on characters: shield and hitstun change the fast fall timing.",
          es: "Hazlos desde distintas alturas, en escudo y contra personajes: el escudo y el aturdimiento cambian el timing de la caída rápida.",
          fr: "Fais-les depuis différentes hauteurs, sur bouclier et sur personnage : le bouclier et l’hitstun changent le timing du fast fall.",
          ja: "高さを変えて、シールドとキャラ両方に。シールドやヒットストップで急降下のタイミングが変わる。",
        },
        at: 36,
      },
      {
        when: { en: "Turnips", es: "Nabos", fr: "Navets", ja: "野菜" },
        then: {
          en: "Learn how far normal and smash turnip throws travel, on the ground and in the air, to cover the ledge, approach and edgeguard.",
          es: "Aprende hasta dónde llegan los lanzamientos de nabo normales y smash, en el suelo y en el aire, para cubrir el borde, acercarte y hacer edgeguard.",
          fr: "Apprends jusqu’où vont les lancers de navets normaux et smash, au sol et en l’air, pour couvrir le bord, approcher et edgeguard.",
          ja: "通常投げとスマッシュ投げの野菜が地上・空中でどこまで飛ぶか覚え、崖のカバー、攻め、崖狩りに使う。",
        },
        at: 107,
      },
      {
        when: { en: "Edgeguarding", es: "Edgeguard", fr: "Edgeguard", ja: "崖狩り" },
        then: {
          en: "Against Fox and Falcon, time float aerials to hit their up-B during startup, and float neutral air or back air at the height they side-B. He suggests watching how Armada covers recoveries.",
          es: "Contra Fox y Falcon, calcula los aéreos flotando para golpear su arriba+B al empezar, y aéreo neutro o trasero flotando a la altura de su lateral+B. Recomienda ver cómo Armada cubre las recuperaciones.",
          fr: "Contre Fox et Falcon, timing tes aériens en flottant pour toucher leur haut+B au démarrage, et neutre ou arrière aérien en flottant à la hauteur de leur côté+B. Il conseille de regarder comment Armada couvre les retours.",
          ja: "フォックスとファルコンには、浮遊空中攻撃で上Bの出始めを狙い、横Bの高さで浮遊空Nか後ろ空中。Armadaの復帰阻止を見るのがおすすめとのこと。",
        },
        at: 140,
      },
      {
        when: { en: "Platforms", es: "Plataformas", fr: "Plateformes", ja: "台" },
        then: {
          en: "Double jump landing on platforms is slightly faster than wavelanding; float cancel aerials onto platforms to tech chase. Shield drop neutral air, up air and back air.",
          es: "Aterrizar con doble salto en plataformas es algo más rápido que el waveland; aéreos con float cancel hacia plataformas para perseguir el tech. Soltar escudo con aéreo neutro, arriba y trasero.",
          fr: "L’atterrissage en double saut sur les plateformes est un peu plus rapide que le waveland ; aériens en float cancel sur les plateformes pour tech chase. Shield drop neutre, haut et arrière aérien.",
          ja: "台への2段ジャンプ着地はウェーブランドより少し速い。浮遊キャンセル空中攻撃で台上の受け身狩り。シールドドロップから空N・上空中・後ろ空中。",
        },
        at: 170,
      },
      {
        when: { en: "The ledge", es: "El borde", fr: "Le bord", ja: "崖" },
        then: {
          en: "Fast fall to grab the ledge, but not too long or you’ll drop past it. Practice every way to grab it, then invincible float aerials off the ledge for edgeguards and air dodging onto the stage to recover.",
          es: "Caída rápida para agarrar el borde, pero no demasiado o lo pasarás. Practica todas las formas de agarrarlo, luego aéreos flotando invencibles desde el borde para edgeguard y esquive aéreo al escenario para recuperarte.",
          fr: "Fast fall pour prendre le bord, mais pas trop longtemps ou tu le dépasses. Entraîne toutes les façons de le prendre, puis aériens flottants invincibles depuis le bord pour edgeguard et esquive aérienne sur le terrain pour revenir.",
          ja: "急降下で崖をつかむが、長すぎると通り過ぎる。あらゆる崖のつかみ方を練習し、崖から無敵浮遊空中攻撃で崖狩り、空中回避でステージへ戻る復帰も。",
        },
        at: 200,
      },
      {
        when: { en: "Out of shield", es: "Desde el escudo", fr: "Hors bouclier", ja: "シールドから" },
        then: {
          en: "Float cancel back air and neutral air out of shield, and plain neutral air; they’re quick and get her out of tight spots.",
          es: "Aéreo trasero y neutro con float cancel desde el escudo, y aéreo neutro normal; son rápidos y la sacan de apuros.",
          fr: "Arrière et neutre aérien en float cancel hors bouclier, et neutre aérien simple ; ils sont rapides et la sortent des situations serrées.",
          ja: "シールドから浮遊キャンセル後ろ空中と空N、普通の空Nも。速く、苦しい状況から抜け出せる。",
        },
        at: 260,
      },
    ],
    routine: {
      name: { en: "Peach practice (CDK)", es: "Práctica de Peach (CDK)", fr: "Entraînement Peach (CDK)", ja: "ピーチの練習（CDK）" },
      blocks: [
        {
          title: { en: "Watch the practice plan", es: "Mira el plan de práctica", fr: "Regarde le plan d’entraînement", ja: "練習メニューを見る" },
          minutes: 6,
          note: { en: "CDK on SSBM Tutorials, February 2016.", es: "CDK en SSBM Tutorials, febrero de 2016.", fr: "CDK sur SSBM Tutorials, février 2016.", ja: "CDK、SSBM Tutorials、2016年2月。" },
          link: CDK_PEACH,
        },
        {
          title: { en: "Wavedash without floating", es: "Wavedash sin flotar", fr: "Wavedash sans flotter", ja: "浮遊せずにウェーブダッシュ" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K floated.", es: "J limpio, K flotó.", fr: "J propre, K a flotté.", ja: "Jきれい、K浮遊した。" },
        },
        {
          title: { en: "Float cancel aerials from different heights", es: "Aéreos con float cancel desde distintas alturas", fr: "Aériens en float cancel depuis différentes hauteurs", ja: "高さを変えて浮遊キャンセル空中攻撃" },
          minutes: 4,
          count: true,
          note: { en: "On a shield, then a CPU. J clean, K messed up.", es: "En un escudo, luego en una CPU. J limpio, K fallado.", fr: "Sur un bouclier, puis un ordinateur. J propre, K raté.", ja: "シールドに、次にCPUに。Jきれい、K失敗。" },
        },
        {
          title: { en: "Fast fall to the ledge", es: "Caída rápida al borde", fr: "Fast fall vers le bord", ja: "急降下で崖をつかむ" },
          minutes: 3,
          count: true,
          note: { en: "J caught it, K dropped past.", es: "J lo agarraste, K lo pasaste.", fr: "J attrapé, K dépassé.", ja: "Jつかめた、K通り過ぎた。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: vary your dash dance length.", es: "Una pista: varía la longitud de tu dash dance.", fr: "Une consigne : varie la longueur de ton dash dance.", ja: "意識すること：ダッシュダンスの長さを変える。" },
        },
      ],
    },
  },
  {
    key: "ssbmt-falco-practice",
    title: {
      en: "Falco: how to practice him (SSBM Tutorials)",
      es: "Falco: cómo practicarlo (SSBM Tutorials)",
      fr: "Falco : comment l’entraîner (SSBM Tutorials)",
      ja: "ファルコ：練習方法（SSBM Tutorials）",
    },
    by: "SSBM Tutorials",
    url: SSBMT_FALCO,
    posted: "2016-02-24",
    as: "falco",
    vs: null,
    about: {
      en: "A community tutorial channel’s drills for new Falco players, in five skills: lasers, shield pressure, combos, recovery and grabs. When a drill is hard, break it into pieces and build back up.",
      es: "Los ejercicios de un canal de tutoriales de la comunidad para quien empieza con Falco, en cinco habilidades: láseres, presión al escudo, combos, recuperación y agarres. Si un ejercicio cuesta, divídelo en partes y vuelve a construirlo.",
      fr: "Les exercices d’une chaîne de tutoriels de la communauté pour débuter Falco, en cinq compétences : lasers, pression sur bouclier, combos, retour et choppes. Quand un exercice est dur, découpe-le et reconstruis-le.",
      ja: "コミュニティのチュートリアルチャンネルによるファルコ初心者向けドリル。5つのスキル：レーザー、シールド固め、コンボ、復帰、つかみ。難しい練習は分解してから組み立て直す。",
    },
    steps: [
      {
        when: { en: "Lasers", es: "Láseres", fr: "Lasers", ja: "レーザー" },
        then: {
          en: "Short hop lasers with no fast fall, then mid height, then very low; high and low are mix-ups in themselves. Aim for five to ten in a row, then add jumping forward, turnaround, jumping back and shield-stop lasers.",
          es: "Láseres en salto corto sin caída rápida, luego a media altura, luego muy bajos; alto y bajo ya son una mezcla. Busca de cinco a diez seguidos, luego añade saltando adelante, girándote, saltando atrás y parando con escudo.",
          fr: "Lasers en petit saut sans fast fall, puis à mi-hauteur, puis très bas ; haut et bas sont déjà des mix-ups. Vise cinq à dix d’affilée, puis ajoute en sautant en avant, retourné, en sautant en arrière et arrêt au bouclier.",
          ja: "急降下なしの小ジャンプレーザー、次に中くらい、次にかなり低く。高低そのものが択になる。5〜10回連続を目標に、前ジャンプ・振り向き・後ろジャンプ・シールドストップのレーザーも。",
        },
        at: 62,
      },
      {
        when: { en: "A drill is too hard", es: "Un ejercicio es demasiado difícil", fr: "Un exercice est trop dur", ja: "練習が難しすぎる" },
        then: {
          en: "Break it down: short hop forward; then add the laser; then the fast fall; then three in a row across the stage.",
          es: "Divídelo: salto corto adelante; luego añade el láser; luego la caída rápida; luego tres seguidos cruzando el escenario.",
          fr: "Découpe-le : petit saut en avant ; puis ajoute le laser ; puis le fast fall ; puis trois d’affilée à travers le terrain.",
          ja: "分解する：前に小ジャンプ→レーザーを足す→急降下を足す→ステージを横断して3回連続。",
        },
        at: 107,
      },
      {
        when: { en: "Shield pressure", es: "Presión al escudo", fr: "Pression sur bouclier", ja: "シールド固め" },
        then: {
          en: "Down air and neutral air into shine, at two timings: early (high on the shield) and late (low, just before landing). Build it up: short hop late aerial, then add the L-cancel, then the fast fall, then the shine. Down air always needs the fast fall.",
          es: "Aéreo abajo y aéreo neutro a shine, con dos timings: pronto (alto en el escudo) y tarde (bajo, justo antes de aterrizar). Constrúyelo: salto corto con aéreo tardío, luego L-cancel, luego caída rápida, luego shine. El aéreo abajo siempre necesita caída rápida.",
          fr: "Bas aérien et neutre aérien vers shine, à deux timings : tôt (haut sur le bouclier) et tard (bas, juste avant l’atterrissage). Construis-le : petit saut aérien tardif, puis L-cancel, puis fast fall, puis shine. Le bas aérien demande toujours le fast fall.",
          ja: "下空中と空Nからシャイン、早め（シールドの上）と遅め（下、着地直前）の2つのタイミングで。段階的に：小ジャンプ遅め空中→Lキャンセル→急降下→シャイン。下空中は必ず急降下。",
        },
        at: 140,
      },
      {
        when: { en: "Combos", es: "Combos", fr: "Combos", ja: "コンボ" },
        then: {
          en: "Bread and butter first: on fast fallers, down air, shine, down air, up tilt, then forward smash to send them off. On floaties, the same but double jump after the down air shine. Later, shine wavelands for more follow-ups.",
          es: "Lo básico primero: contra los que caen rápido, aéreo abajo, shine, aéreo abajo, tilt arriba y smash lateral para sacarlos. Contra los flotantes, igual pero con doble salto tras el aéreo abajo y shine. Más adelante, shine con waveland para más continuaciones.",
          fr: "Les bases d’abord : sur les fast fallers, bas aérien, shine, bas aérien, tilt haut, puis smash avant pour les sortir. Sur les flottants, pareil mais double saut après bas aérien shine. Plus tard, shine waveland pour plus de suites.",
          ja: "まず基本コンボ：落下の速いキャラには下空中→シャイン→下空中→上強→横スマで外へ。ふわふわ系には下空中シャインの後に2段ジャンプ。慣れたらシャインウェーブランドで追撃を増やす。",
        },
        at: 208,
      },
      {
        when: { en: "Recovering", es: "Recuperándote", fr: "Revenir sur le terrain", ja: "復帰" },
        then: {
          en: "Get comfortable with every recovery option so you can switch on the fly; a shine stall first doubles them.",
          es: "Acostúmbrate a todas las opciones de recuperación para cambiar sobre la marcha; un shine stall antes las duplica.",
          fr: "Sois à l’aise avec toutes les options de retour pour varier à la volée ; un shine stall avant les double.",
          ja: "すべての復帰手段に慣れ、その場で切り替えられるように。先にシャインで滞空すると選択肢が倍になる。",
        },
        at: 250,
      },
      {
        when: { en: "Grabs", es: "Agarres", fr: "Choppes", ja: "つかみ" },
        then: {
          en: "Beginners underuse them: laser into grab smoothly and get damage from your throws, and your shield pressure gets far more effective.",
          es: "Los principiantes los usan poco: láser a agarre con fluidez y saca daño de tus lanzamientos, y tu presión al escudo será mucho más efectiva.",
          fr: "Les débutants les sous-utilisent : laser vers choppe avec fluidité et tire des dégâts de tes lancers, et ta pression sur bouclier devient bien plus efficace.",
          ja: "初心者は使わなすぎ。レーザーからスムーズにつかみ、投げからダメージを取れれば、シールド固めがずっと効くようになる。",
        },
        at: 281,
      },
    ],
    routine: {
      name: { en: "Falco practice (SSBM Tutorials)", es: "Práctica de Falco (SSBM Tutorials)", fr: "Entraînement Falco (SSBM Tutorials)", ja: "ファルコの練習（SSBM Tutorials）" },
      blocks: [
        {
          title: { en: "Watch the drills", es: "Mira los ejercicios", fr: "Regarde les exercices", ja: "ドリルを見る" },
          minutes: 6,
          note: { en: "SSBM Tutorials, February 2016.", es: "SSBM Tutorials, febrero de 2016.", fr: "SSBM Tutorials, février 2016.", ja: "SSBM Tutorials、2016年2月。" },
          link: SSBMT_FALCO,
        },
        {
          title: { en: "Short hop lasers, three heights", es: "Láseres en salto corto, tres alturas", fr: "Lasers en petit saut, trois hauteurs", ja: "小ジャンプレーザー3つの高さ" },
          minutes: 4,
          count: true,
          note: { en: "Aim for ten in a row. J clean, K messed up.", es: "Busca diez seguidos. J limpio, K fallado.", fr: "Vise dix d’affilée. J propre, K raté.", ja: "10回連続を目標に。Jきれい、K失敗。" },
        },
        {
          title: { en: "Late down air, shine on shield", es: "Aéreo abajo tardío y shine en escudo", fr: "Bas aérien tardif, shine sur bouclier", ja: "シールドへ遅め下空中シャイン" },
          minutes: 4,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Down air, shine, down air, up tilt", es: "Aéreo abajo, shine, aéreo abajo, tilt arriba", fr: "Bas aérien, shine, bas aérien, tilt haut", ja: "下空中→シャイン→下空中→上強" },
          minutes: 4,
          count: true,
          note: { en: "CPU Fox. J hit, K miss.", es: "CPU Fox. J acierto, K fallo.", fr: "Fox ordinateur. J réussi, K raté.", ja: "CPUフォックス。J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: laser into grab.", es: "Una pista: láser a agarre.", fr: "Une consigne : laser vers choppe.", ja: "意識すること：レーザーからつかみ。" },
        },
      ],
    },
  },
  {
    key: "ssbmt-falcon-practice",
    title: {
      en: "Captain Falcon: how to practice him (SSBM Tutorials)",
      es: "Captain Falcon: cómo practicarlo (SSBM Tutorials)",
      fr: "Captain Falcon : comment l’entraîner (SSBM Tutorials)",
      ja: "キャプテン・ファルコン：練習方法（SSBM Tutorials）",
    },
    by: "SSBM Tutorials",
    url: SSBMT_FALCON,
    posted: "2015-09-22",
    as: "captain-falcon",
    vs: null,
    about: {
      en: "A community tutorial channel’s solo drills for Falcon: much of his skill is timing and putting moves exactly where you want. Homework: seven in a row on every drill, revisited several times a week.",
      es: "Los ejercicios en solitario para Falcon de un canal de tutoriales de la comunidad: gran parte de su habilidad es el timing y colocar los ataques justo donde quieres. Deberes: siete seguidos en cada ejercicio, repasados varias veces por semana.",
      fr: "Les exercices solo pour Falcon d’une chaîne de tutoriels de la communauté : une grande partie de son niveau, c’est le timing et placer ses coups exactement où on veut. Devoirs : sept d’affilée sur chaque exercice, revus plusieurs fois par semaine.",
      ja: "コミュニティのチュートリアルチャンネルによるファルコンの一人練習。ファルコンの技術の多くはタイミングと狙った位置に技を置くこと。宿題：全ドリル7回連続、週に何度か復習。",
    },
    steps: [
      {
        when: { en: "Movement", es: "Movimiento", fr: "Déplacement", ja: "移動" },
        then: {
          en: "Dash dance at the longest and shortest ranges, across the stage and back, on short and long platforms, as close to the edge as you can without falling. Wavedash without leaving the ground, and really far; stand up then wavedash back onto the stage over and over.",
          es: "Dash dance al máximo y mínimo alcance, cruzando el escenario y volviendo, en plataformas cortas y largas, lo más cerca del borde sin caer. Wavedash sin despegar del suelo y muy largo; levántate y haz wavedash de vuelta al escenario una y otra vez.",
          fr: "Dash dance aux portées les plus longues et les plus courtes, d’un bout à l’autre du terrain, sur plateformes courtes et longues, au plus près du bord sans tomber. Wavedash sans quitter le sol, et très loin ; relève-toi puis wavedash vers le terrain encore et encore.",
          ja: "最長と最短の範囲でダッシュダンス、ステージ往復、短い台と長い台、落ちないギリギリまで端で。地面から離れないウェーブダッシュと、すごく長いもの。崖から立ち上がってステージへウェーブダッシュを繰り返す。",
        },
        at: 27,
      },
      {
        when: { en: "Up-B", es: "Arriba+B", fr: "Haut+B", ja: "上B" },
        then: {
          en: "Sweetspot it, but also practice barely making it to the stage to mix up opponents holding the ledge, and steer it so you land exactly where you want.",
          es: "Agarra el borde con precisión, pero también practica llegar justo al escenario para confundir a rivales que se quedan en el borde, y dirígelo para caer donde quieras.",
          fr: "Sweetspot-le, mais entraîne aussi d’atteindre le terrain de justesse pour piéger ceux qui tiennent le bord, et dirige-le pour atterrir exactement où tu veux.",
          ja: "崖つかまりを正確に。崖待ちの相手を惑わすためギリギリでステージに乗る練習も、狙った位置に降りる操作も。",
        },
        at: 68,
      },
      {
        when: { en: "Aerials", es: "Aéreos", fr: "Aériens", ja: "空中攻撃" },
        then: {
          en: "Short hop neutral air as fast as possible: start it as you leave the ground, fast fall on the earliest frame, land the second hit low, then jump, jab or dash back right away. Stomp’s L-cancel timing differs on hit and on whiff. Mix in instant double jump aerials for other angles.",
          es: "Aéreo neutro en salto corto lo más rápido posible: empiézalo al despegar, caída rápida en el primer fotograma, segundo golpe bajo, y luego salta, jab o corre atrás enseguida. El timing de L-cancel del pisotón cambia si aciertas o fallas. Mezcla aéreos con doble salto inmediato para otros ángulos.",
          fr: "Neutre aérien en petit saut le plus vite possible : lance-le en quittant le sol, fast fall à la première frame, deuxième coup bas, puis saute, jab ou dash arrière tout de suite. Le timing L-cancel du stomp change selon qu’il touche ou pas. Mélange des aériens en double saut immédiat pour d’autres angles.",
          ja: "小ジャンプ空Nを最速で：地面を離れた瞬間に出し、最速で急降下、2段目を低く当て、すぐジャンプ・弱・後ろダッシュへ。メテオ（下空中）のLキャンセルは当てた時と外した時でタイミングが違う。即2段ジャンプ空中攻撃で角度に変化を。",
        },
        at: 86,
      },
      {
        when: { en: "Beating shield grabs", es: "Ganar a los agarres desde el escudo", fr: "Battre les choppes hors bouclier", ja: "ガーキャンつかみに勝つ" },
        then: {
          en: "Knee, jab, grab: be quick, and include the fast fall.",
          es: "Rodilla, jab, agarre: sé rápido e incluye la caída rápida.",
          fr: "Genou, jab, choppe : sois rapide, et inclus le fast fall.",
          ja: "膝→弱→つかみ。素早く、急降下も入れて。",
        },
        at: 158,
      },
      {
        when: { en: "Kill setups", es: "Setups para matar", fr: "Setups pour tuer", ja: "撃墜の起点" },
        then: {
          en: "Down throw, up throw and stomp into knee. Which throw depends on the character and their percent; connect them all as fast and cleanly as you can. Down throw into turnaround back air on heavies checks your speed.",
          es: "Lanzamiento abajo, lanzamiento arriba y pisotón a rodilla. Cuál usar depende del personaje y su porcentaje; conéctalos lo más rápido y limpio posible. Lanzamiento abajo y aéreo trasero girándote contra pesados comprueba tu velocidad.",
          fr: "Lancer bas, lancer haut et stomp vers genou. Le lancer dépend du personnage et du pourcentage ; enchaîne-les tous aussi vite et proprement que possible. Lancer bas puis arrière aérien retourné sur les lourds teste ta vitesse.",
          ja: "下投げ、上投げ、メテオから膝。どの投げかはキャラと％次第。どれも速くきれいにつなぐ。重いキャラへの下投げ振り向き後ろ空中で速さを確認。",
        },
        at: 171,
      },
    ],
    routine: {
      name: { en: "Falcon practice (SSBM Tutorials)", es: "Práctica de Falcon (SSBM Tutorials)", fr: "Entraînement Falcon (SSBM Tutorials)", ja: "ファルコンの練習（SSBM Tutorials）" },
      blocks: [
        {
          title: { en: "Watch the drills", es: "Mira los ejercicios", fr: "Regarde les exercices", ja: "ドリルを見る" },
          minutes: 5,
          note: { en: "SSBM Tutorials, September 2015.", es: "SSBM Tutorials, septiembre de 2015.", fr: "SSBM Tutorials, septembre 2015.", ja: "SSBM Tutorials、2015年9月。" },
          link: SSBMT_FALCON,
        },
        {
          title: { en: "Fastest short hop neutral air", es: "Aéreo neutro en salto corto lo más rápido", fr: "Neutre aérien en petit saut le plus rapide", ja: "最速小ジャンプ空N" },
          minutes: 4,
          count: true,
          note: { en: "Seven in a row is the goal. J clean, K messed up.", es: "La meta es siete seguidos. J limpio, K fallado.", fr: "L’objectif : sept d’affilée. J propre, K raté.", ja: "7回連続が目標。Jきれい、K失敗。" },
        },
        {
          title: { en: "Stomp L-cancel, on hit and on whiff", es: "L-cancel del pisotón, acertando y fallando", fr: "L-cancel du stomp, touché et raté", ja: "メテオのLキャンセル（当て・空振り）" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Stomp to knee", es: "Pisotón a rodilla", fr: "Stomp vers genou", ja: "メテオから膝" },
          minutes: 4,
          count: true,
          note: { en: "CPU at kill percent. J hit, K miss.", es: "CPU con porcentaje para matar. J acierto, K fallo.", fr: "Ordinateur à pourcentage de kill. J réussi, K raté.", ja: "撃墜％のCPU。J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: don’t just spam short hop aerials; change the angle.", es: "Una pista: no abuses de los aéreos en salto corto; cambia el ángulo.", fr: "Une consigne : ne spamme pas les aériens en petit saut ; change d’angle.", ja: "意識すること：小ジャンプ空中攻撃の連発ではなく角度を変える。" },
        },
      ],
    },
  },
  {
    key: "junebug-dk-crash-course",
    title: {
      en: "Donkey Kong: Junebug’s crash course",
      es: "Donkey Kong: el curso rápido de Junebug",
      fr: "Donkey Kong : le cours express de Junebug",
      ja: "ドンキーコング：Junebugの速習講座",
    },
    by: "Junebug",
    url: JUNEBUG_DK,
    posted: "2023-06-29",
    as: "donkey-kong",
    vs: null,
    about: {
      en: "Junebug, who has been beating top 50 players with DK, teaches GG Melee. His explanation runs from about 0:30 to 6:00; the rest is live coaching. DK is simple in theory: back air and grab.",
      es: "Junebug, que ha ganado a jugadores del top 50 con DK, enseña en GG Melee. Su explicación va del 0:30 al 6:00 aprox.; el resto es coaching en directo. DK es simple en teoría: aéreo trasero y agarre.",
      fr: "Junebug, qui bat des joueurs du top 50 avec DK, enseigne sur GG Melee. Son explication va d’environ 0:30 à 6:00 ; la suite est du coaching en direct. DK est simple en théorie : arrière aérien et choppe.",
      ja: "DKでトップ50プレイヤーに勝っているJunebugがGG Meleeで教える回。解説は0:30〜6:00ごろ、残りは実戦コーチング。DKは理屈ではシンプル：後ろ空中とつかみ。",
    },
    steps: [
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回り" },
        then: {
          en: "Back air and grab are his two main tools. His shield doesn’t cover his whole body, so tilt it to cover feet or head; dash back shield is good for powershielding lasers. Don’t rely on outspacing with dash dance; his dash speed lets you dash out of things.",
          es: "El aéreo trasero y el agarre son sus dos herramientas principales. Su escudo no cubre todo el cuerpo, así que inclínalo para cubrir pies o cabeza; correr atrás y escudo va bien para hacer powershield a los láseres. No dependas de ganar el espacio con dash dance; su velocidad de carrera te deja salir corriendo.",
          fr: "L’arrière aérien et la choppe sont ses deux outils principaux. Son bouclier ne couvre pas tout son corps, donc incline-le pour couvrir les pieds ou la tête ; dash arrière bouclier est bien pour powershield les lasers. Ne compte pas sur l’espacement au dash dance ; sa vitesse de dash permet de s’échapper.",
          ja: "後ろ空中とつかみが2大ツール。シールドが体全体を覆わないので、傾けて足か頭をカバー。後ろダッシュからのシールドはレーザーのジャストシールドに向く。ダッシュダンスでの差し合いに頼らず、ダッシュの速さで逃げる。",
        },
        at: 30,
      },
      {
        when: { en: "You grab them", es: "Los agarras", fr: "Tu les choppes", ja: "つかんだ" },
        then: {
          en: "Cargo throw, then up throw sends them straight up. Tilt the stick up gently: tapping up jumps.",
          es: "Lanzamiento de carga y luego lanzamiento arriba los manda recto hacia arriba. Inclina el stick arriba con suavidad: si lo golpeas, saltas.",
          fr: "Lancer cargo, puis le lancer haut les envoie tout droit vers le haut. Incline le stick doucement vers le haut : un coup sec fait sauter.",
          ja: "担ぎ投げから上投げで真上に飛ばす。スティックはゆっくり上に倒す。弾くとジャンプしてしまう。",
        },
        at: 73,
      },
      {
        when: { en: "After the up throw", es: "Tras el lanzamiento arriba", fr: "Après le lancer haut", ja: "上投げの後" },
        then: {
          en: "Auto-cancel fast fall up airs, regrab, then set up back airs and forward airs offstage. On floaties, up throw then grounded double jump up air.",
          es: "Aéreos arriba autocancelados con caída rápida, reagarra y luego prepara aéreos traseros y delanteros fuera del escenario. Contra flotantes, lanzamiento arriba y doble salto desde el suelo con aéreo arriba.",
          fr: "Haut aériens auto-cancel en fast fall, rechoppe, puis prépare arrière et avant aériens hors du terrain. Sur les flottants, lancer haut puis double saut depuis le sol haut aérien.",
          ja: "オートキャンセル急降下上空中を繰り返して再つかみ、その後ステージ外で後ろ空中や前空中へ。ふわふわ系には上投げから地上2段ジャンプ上空中。",
        },
        at: 195,
      },
      {
        when: { en: "Up-B", es: "Arriba+B", fr: "Haut+B", ja: "上B" },
        then: {
          en: "Its hitbox is huge and fast, and it starts invincible: use it out of shield, after an auto-cancel up air under a platform to beat shield drops, and on reaction against recoveries.",
          es: "Su golpe es enorme y rápido, y empieza invencible: úsalo desde el escudo, tras un aéreo arriba autocancelado bajo una plataforma para ganar a quien suelta el escudo, y por reacción contra recuperaciones.",
          fr: "Sa hitbox est énorme et rapide, et il démarre invincible : utilise-le hors bouclier, après un haut aérien auto-cancel sous une plateforme pour battre les shield drops, et en réaction contre les retours.",
          ja: "判定が大きく速く、出始めは無敵。シールドから、台の下でオートキャンセル上空中の後にシールドドロップ狩り、復帰に反応して当てる。",
        },
        at: 126,
      },
      {
        when: { en: "They’re at kill percent", es: "Están en porcentaje para matar", fr: "Ils sont à pourcentage de kill", ja: "撃墜％" },
        then: {
          en: "Around 60%, cargo up throw into a punch is a confirm on many characters (Marth, Sheik, middleweights). Jumping before the throw puts them closer to the top and kills earlier.",
          es: "Sobre el 60 %, lanzamiento de carga arriba y puñetazo confirma contra muchos personajes (Marth, Sheik, pesos medios). Saltar antes del lanzamiento los acerca al techo y mata antes.",
          fr: "Vers 60 %, lancer cargo haut puis coup de poing est un kill confirm sur beaucoup de personnages (Marth, Sheik, poids moyens). Sauter avant le lancer les rapproche du haut et tue plus tôt.",
          ja: "60％前後で、担ぎ上投げからパンチが多くのキャラ（マルス、シーク、中量級）に確定。投げる前にジャンプすると上の撃墜ラインに近く、早く倒せる。",
        },
        at: 240,
      },
      {
        when: { en: "Recovering and edgeguarding", es: "Recuperación y edgeguard", fr: "Retour et edgeguard", ja: "復帰と崖狩り" },
        then: {
          en: "His recovery has lots of drift control and a low sweetspot. Throw them offstage and go out with up-B, or auto-cancel, low or retreating back airs.",
          es: "Su recuperación tiene mucho control de deriva y agarra el borde desde abajo. Lánzalos fuera y sal con arriba+B, o aéreos traseros autocancelados, bajos o retrocediendo.",
          fr: "Son retour a beaucoup de contrôle de dérive et un sweetspot bas. Lance-les hors du terrain et sors avec haut+B, ou des arrière aériens auto-cancel, bas ou en reculant.",
          ja: "復帰は空中制御が効き、低い位置から崖をつかめる。相手を外へ投げ、上Bか、オートキャンセル・低め・引きの後ろ空中で追う。",
        },
        at: 278,
      },
    ],
    routine: {
      name: { en: "Donkey Kong basics (Junebug)", es: "Bases de Donkey Kong (Junebug)", fr: "Bases de Donkey Kong (Junebug)", ja: "ドンキーの基礎（Junebug）" },
      blocks: [
        {
          title: { en: "Watch Junebug’s explanation", es: "Mira la explicación de Junebug", fr: "Regarde l’explication de Junebug", ja: "Junebugの解説を見る" },
          minutes: 6,
          note: { en: "From about 0:30 to 6:00. GG Melee, June 2023.", es: "Del 0:30 al 6:00 aprox. GG Melee, junio de 2023.", fr: "D’environ 0:30 à 6:00. GG Melee, juin 2023.", ja: "0:30〜6:00ごろ。GG Melee、2023年6月。" },
          link: JUNEBUG_DK,
        },
        {
          title: { en: "Cargo up throw without jumping", es: "Lanzamiento de carga arriba sin saltar", fr: "Lancer cargo haut sans sauter", ja: "ジャンプせずに担ぎ上投げ" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K jumped.", es: "J limpio, K saltaste.", fr: "J propre, K a sauté.", ja: "Jきれい、Kジャンプした。" },
        },
        {
          title: { en: "Up throw, auto-cancel up airs", es: "Lanzamiento arriba, aéreos arriba autocancelados", fr: "Lancer haut, haut aériens auto-cancel", ja: "上投げからオートキャンセル上空中" },
          minutes: 4,
          count: true,
          note: { en: "CPU Fox. J hit, K miss.", es: "CPU Fox. J acierto, K fallo.", fr: "Fox ordinateur. J réussi, K raté.", ja: "CPUフォックス。J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: back air and grab.", es: "Una pista: aéreo trasero y agarre.", fr: "Une consigne : arrière aérien et choppe.", ja: "意識すること：後ろ空中とつかみ。" },
        },
      ],
    },
  },
  {
    key: "m2k-sheik-salem",
    title: {
      en: "Sheik: Mew2King teaches the basics",
      es: "Sheik: Mew2King enseña lo básico",
      fr: "Sheik : Mew2King enseigne les bases",
      ja: "シーク：Mew2Kingが教える基本",
    },
    by: "Mew2King",
    url: M2K_SHEIK,
    posted: "2020-04-21",
    as: "sheik",
    vs: null,
    about: {
      en: "Mew2King, the best Sheik for about nine years, teaches Salem on Most Valuable Gaming: movement, her best moves, the boost grab, needles, combos by weight, and notes for spacies and Peach.",
      es: "Mew2King, el mejor Sheik durante unos nueve años, enseña a Salem en Most Valuable Gaming: movimiento, sus mejores ataques, el boost grab, agujas, combos según el peso y notas contra spacies y Peach.",
      fr: "Mew2King, le meilleur Sheik pendant environ neuf ans, enseigne à Salem sur Most Valuable Gaming : déplacement, ses meilleurs coups, le boost grab, les aiguilles, combos selon le poids, et des notes contre les spacies et Peach.",
      ja: "約9年間最強のシーク使いだったMew2KingがMost Valuable GamingでSalemに教える回：移動、主力技、ブーストつかみ、仕込針、重さ別のコンボ、スペーシーとピーチへのメモ。",
    },
    steps: [
      {
        when: { en: "Moving", es: "Moviéndote", fr: "Se déplacer", ja: "移動" },
        then: {
          en: "Her dash dance is fine, but she moves more with wavedashes: wavedash back, then forward tilt when they whiff. Hold down-forward while wavedashing so you crouch cancel if they hit you. Short hop forward air has a big arc over her head.",
          es: "Su dash dance está bien, pero se mueve más con wavedashes: wavedash atrás y tilt lateral cuando fallen. Mantén abajo-adelante al hacer wavedash para agacharte si te golpean. El aéreo delantero en salto corto cubre un gran arco sobre su cabeza.",
          fr: "Son dash dance est correct, mais elle se déplace plus en wavedash : wavedash arrière, puis tilt avant quand ils ratent. Tiens bas-avant pendant le wavedash pour crouch cancel s’ils te touchent. L’avant aérien en petit saut couvre un grand arc au-dessus de sa tête.",
          ja: "ダッシュダンスはそこそこだが、主にウェーブダッシュで動く。後ろにウェーブダッシュし、相手が空振りしたら横強。ウェーブダッシュ中は斜め下前を押してしゃがみキャンセルできるように。小ジャンプ前空中は頭上に大きな弧の判定。",
        },
        at: 16,
      },
      {
        when: { en: "Offstage and the ledge", es: "Fuera del escenario y el borde", fr: "Hors du terrain et le bord", ja: "ステージ外と崖" },
        then: {
          en: "Needle turnaround to face backwards: it threatens back air and lets you grab the ledge. Up-B with the stick only about halfway goes much shorter, which can trick them.",
          es: "Needle turnaround para mirar hacia atrás: amenaza con el aéreo trasero y te deja agarrar el borde. Arriba+B con el stick a la mitad recorre mucho menos, lo que puede engañarlos.",
          fr: "Needle turnaround pour regarder en arrière : ça menace l’arrière aérien et permet de prendre le bord. Haut+B avec le stick à moitié va beaucoup moins loin, ce qui peut les piéger.",
          ja: "仕込針振り向きで後ろを向く。後ろ空中で圧をかけつつ崖をつかめる。上Bはスティックを半分くらいにすると距離がかなり短くなり、相手を惑わせる。",
        },
        at: 188,
      },
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回り" },
        then: {
          en: "Forward tilt is probably her best move overall; crouch cancel or wavedash back after it. Down tilt’s front leg is invincible on its first active frame. Neutral air auto-cancels with very little landing lag, and you can vary its timing.",
          es: "El tilt lateral es probablemente su mejor ataque; agáchate o haz wavedash atrás después. La pierna delantera del tilt abajo es invencible en su primer fotograma activo. El aéreo neutro se autocancela con muy poco lag al aterrizar, y puedes variar su timing.",
          fr: "Le tilt avant est sans doute son meilleur coup ; crouch cancel ou wavedash arrière après. La jambe avant du tilt bas est invincible sur sa première frame active. Le neutre aérien s’auto-cancel avec très peu de lag à l’atterrissage, et tu peux varier son timing.",
          ja: "横強がおそらく最良の技。出した後はしゃがむか後ろにウェーブダッシュ。下強の前足は判定が出る最初のフレームで無敵。空Nはオートキャンセルで着地隙が小さく、タイミングも変えられる。",
        },
        at: 335,
      },
      {
        when: { en: "You want to grab them", es: "Quieres agarrarlos", fr: "Tu veux les chopper", ja: "つかみたい" },
        then: {
          en: "Boost grab: dash attack, then grab just before the hitbox comes out. It’s her fastest way in, because her dash attack hitbox is poor. Her grab game is very strong, so getting the grab matters.",
          es: "Boost grab: ataque en carrera y agarra justo antes de que salga el golpe. Es su forma más rápida de entrar, porque el golpe de su ataque en carrera es malo. Su juego de agarres es muy fuerte, así que conseguir el agarre importa.",
          fr: "Boost grab : attaque en course, puis choppe juste avant que la hitbox sorte. C’est son entrée la plus rapide, car la hitbox de son attaque en course est mauvaise. Son jeu de choppes est très fort, donc obtenir la choppe compte.",
          ja: "ブーストつかみ：ダッシュ攻撃を出し、判定が出る直前につかみに変える。ダッシュ攻撃の判定が弱いので、これが最速の攻め手。つかみからが非常に強いので、つかむことが大事。",
        },
        at: 405,
      },
      {
        when: { en: "Needles", es: "Agujas", fr: "Aiguilles", ja: "仕込針" },
        then: {
          en: "Charge up to six. Landing after throwing them has little lag. Use them in neutral and for edgeguarding; needles into grab is a combo if they hit.",
          es: "Carga hasta seis. Aterrizar tras lanzarlas tiene poco lag. Úsalas en neutral y para el edgeguard; agujas a agarre es combo si aciertan.",
          fr: "Charge jusqu’à six. L’atterrissage après les avoir lancées a peu de lag. Utilise-les en neutre et pour l’edgeguard ; aiguilles vers choppe est un combo si elles touchent.",
          ja: "最大6本までためられる。投げた後の着地隙は小さい。立ち回りと崖狩りに。当たれば針からつかみがつながる。",
        },
        at: 605,
      },
      {
        when: { en: "After the down throw", es: "Tras el lanzamiento abajo", fr: "Après le lancer bas", ja: "下投げの後" },
        then: {
          en: "Floaties: down throw then an aerial (forward air, up air, back air or neutral air; not down air), or up tilt if they DI up. Fast fallers: down throw, then tech chase and regrab.",
          es: "Flotantes: lanzamiento abajo y un aéreo (delantero, arriba, trasero o neutro; no el abajo), o tilt arriba si hacen DI hacia arriba. Los que caen rápido: lanzamiento abajo, luego persigue el tech y reagarra.",
          fr: "Flottants : lancer bas puis un aérien (avant, haut, arrière ou neutre ; pas le bas), ou tilt haut s’ils DI vers le haut. Fast fallers : lancer bas, puis tech chase et rechoppe.",
          ja: "ふわふわ系：下投げから空中攻撃（前・上・後ろ・空N、下空中以外）、上にDIされたら上強。落下の速いキャラ：下投げから受け身狩りで再つかみ。",
        },
        at: 887,
      },
      {
        when: { en: "Fox at low percent", es: "Fox con poco porcentaje", fr: "Fox à bas pourcentage", ja: "低％のフォックス" },
        then: {
          en: "Below about 20% he can crouch cancel and punish almost everything: use grabs, needles or careful spacing until your tilts start knocking him down.",
          es: "Por debajo del 20 % aprox. puede agacharse y castigar casi todo: usa agarres, agujas o buen espaciado hasta que tus tilts empiecen a derribarlo.",
          fr: "En dessous d’environ 20 %, il peut crouch cancel et punir presque tout : utilise choppes, aiguilles ou un espacement prudent jusqu’à ce que tes tilts le fassent tomber.",
          ja: "20％未満くらいでは、しゃがみキャンセルからほぼ何でも反撃される。強攻撃でダウンを取れる％になるまで、つかみ・仕込針・慎重な間合いで。",
        },
        at: 1175,
      },
      {
        when: { en: "Fox or Falco offstage", es: "Fox o Falco fuera del escenario", fr: "Fox ou Falco hors du terrain", ja: "フォックス・ファルコが場外" },
        then: {
          en: "Back throw them off, guess their recovery and pick the move that covers it; when you hear their side-B, press an aerial on reaction.",
          es: "Lánzalos hacia atrás fuera del escenario, adivina su recuperación y elige el ataque que la cubre; cuando oigas su lateral+B, pulsa un aéreo por reacción.",
          fr: "Lance-les en arrière hors du terrain, devine leur retour et choisis le coup qui le couvre ; quand tu entends leur côté+B, sors un aérien en réaction.",
          ja: "後ろ投げで外へ出し、復帰を読んでそれを潰す技を選ぶ。横Bの音が聞こえたら反応で空中攻撃。",
        },
        at: 1261,
      },
      {
        when: { en: "Against Peach", es: "Contra Peach", fr: "Contre Peach", ja: "ピーチ戦" },
        then: {
          en: "Stay out of her range and outspace her with aerials and needles. Don’t L-cancel forward air on her; let it auto-cancel, or she punishes the landing.",
          es: "Mantente fuera de su alcance y gánale el espacio con aéreos y agujas. No hagas L-cancel del aéreo delantero contra ella; deja que se autocancele, o castigará el aterrizaje.",
          fr: "Reste hors de sa portée et domine l’espacement avec aériens et aiguilles. Ne L-cancel pas l’avant aérien sur elle ; laisse-le s’auto-cancel, sinon elle punit l’atterrissage.",
          ja: "間合いの外にいて、空中攻撃と仕込針で外から攻める。前空中はLキャンセルせずオートキャンセルで。でないと着地を狩られる。",
        },
        at: 1422,
      },
    ],
    routine: {
      name: { en: "Sheik basics (Mew2King)", es: "Bases de Sheik (Mew2King)", fr: "Bases de Sheik (Mew2King)", ja: "シークの基礎（Mew2King）" },
      blocks: [
        {
          title: { en: "Watch the lesson", es: "Mira la lección", fr: "Regarde la leçon", ja: "レッスンを見る" },
          minutes: 25,
          note: { en: "Most Valuable Gaming, April 2020.", es: "Most Valuable Gaming, abril de 2020.", fr: "Most Valuable Gaming, avril 2020.", ja: "Most Valuable Gaming、2020年4月。" },
          link: M2K_SHEIK,
        },
        {
          title: { en: "Boost grab", es: "Boost grab", fr: "Boost grab", ja: "ブーストつかみ" },
          minutes: 3,
          count: true,
          note: { en: "J grabbed, K dash attacked or too early.", es: "J agarraste, K ataque en carrera o muy pronto.", fr: "J choppé, K attaque en course ou trop tôt.", ja: "Jつかめた、Kダッシュ攻撃が出た／早すぎ。" },
        },
        {
          title: { en: "Wavedash back, forward tilt", es: "Wavedash atrás y tilt lateral", fr: "Wavedash arrière, tilt avant", ja: "後ろウェーブダッシュから横強" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Down throw into an aerial", es: "Lanzamiento abajo a un aéreo", fr: "Lancer bas vers un aérien", ja: "下投げから空中攻撃" },
          minutes: 4,
          count: true,
          note: { en: "CPU Marth or Peach. J hit, K miss.", es: "CPU Marth o Peach. J acierto, K fallo.", fr: "Marth ou Peach ordinateur. J réussi, K raté.", ja: "CPUマルスかピーチ。J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: wavedash back, then punish the whiff.", es: "Una pista: wavedash atrás y castiga el fallo.", fr: "Une consigne : wavedash arrière, puis punis le coup raté.", ja: "意識すること：後ろにウェーブダッシュして空振りを狩る。" },
        },
      ],
    },
  },
  {
    key: "junebug-mewtwo-melee",
    title: {
      en: "Mewtwo: how he works (Junebug)",
      es: "Mewtwo: cómo funciona (Junebug)",
      fr: "Mewtwo : comment il fonctionne (Junebug)",
      ja: "ミュウツー：キャラの仕組み（Junebug）",
    },
    by: "Junebug",
    url: JUNEBUG_MEWTWO,
    posted: "2021-12-21",
    as: "mewtwo",
    vs: null,
    about: {
      en: "Junebug, a top-level player who has played Mewtwo, explains neutral, punish and offstage in Melee (about 1:00 to 10:00). The rest of the video is about Project M, so it’s left out here.",
      es: "Junebug, jugador de alto nivel que ha jugado Mewtwo, explica el neutral, el castigo y fuera del escenario en Melee (del 1:00 al 10:00 aprox.). El resto del vídeo trata de Project M, así que aquí se omite.",
      fr: "Junebug, joueur de haut niveau qui a joué Mewtwo, explique le neutre, le punish et le hors-terrain dans Melee (d’environ 1:00 à 10:00). La suite de la vidéo parle de Project M, donc elle est laissée de côté ici.",
      ja: "ミュウツーを使ってきたトップレベルのJunebugが、スマブラDXでの立ち回り・追撃・ステージ外を解説（1:00〜10:00ごろ）。残りはProject Mの話なのでここでは省略。",
    },
    steps: [
      {
        when: { en: "On the ground", es: "En el suelo", fr: "Au sol", ja: "地上" },
        then: {
          en: "His tail makes his hurtbox huge and limits dash dancing, but his dash and wavedash are good. His ground game is grab, crouch cancel and down tilt, which has good range and sets up combos.",
          es: "Su cola hace su zona vulnerable enorme y limita el dash dance, pero su carrera y su wavedash son buenos. Su juego en el suelo es agarre, agacharse y tilt abajo, que tiene buen alcance y prepara combos.",
          fr: "Sa queue rend sa hurtbox énorme et limite le dash dance, mais son dash et son wavedash sont bons. Son jeu au sol, c’est choppe, crouch cancel et tilt bas, qui a une bonne portée et lance des combos.",
          ja: "尻尾のせいで食らい判定が大きくダッシュダンスに制限があるが、ダッシュとウェーブダッシュは良い。地上はつかみ・しゃがみキャンセル・下強が中心。下強はリーチがありコンボの起点になる。",
        },
        at: 82,
      },
      {
        when: { en: "Aerials in neutral", es: "Aéreos en neutral", fr: "Aériens en neutre", ja: "立ち回りの空中攻撃" },
        then: {
          en: "Neutral air is his best: it auto-cancels on a full hop with a fast fall, and you can get two out of one full hop. Forward air is quick, a combo starter and a counter-hit tool. Don’t try to beat big aerials head on; counter-hit them with forward air or change your timing with a double jump.",
          es: "El aéreo neutro es el mejor: se autocancela en salto completo con caída rápida, y puedes sacar dos en un salto completo. El aéreo delantero es rápido, inicia combos y sirve para golpear a contratiempo. No intentes ganar de frente a aéreos grandes; golpéalos a contratiempo con el aéreo delantero o cambia el timing con un doble salto.",
          fr: "Le neutre aérien est son meilleur : il s’auto-cancel en grand saut avec fast fall, et tu peux en sortir deux sur un grand saut. L’avant aérien est rapide, lance des combos et sert à contrer. N’essaie pas de battre les gros aériens de face ; contre-les avec l’avant aérien ou change ton timing avec un double saut.",
          ja: "空Nが最良。大ジャンプ急降下でオートキャンセルし、大ジャンプ1回で2回出せる。前空中は速く、コンボ始動にも差し返しにも使える。大きな空中攻撃に正面から勝とうとせず、前空中で差し返すか2段ジャンプでタイミングをずらす。",
        },
        at: 125,
      },
      {
        when: { en: "Near their shield", es: "Cerca de su escudo", fr: "Près de leur bouclier", ja: "相手のシールド付近" },
        then: {
          en: "None of his aerials are safe on shield: space them well or cross up.",
          es: "Ninguno de sus aéreos es seguro en escudo: espacíalos bien o cruza al otro lado.",
          fr: "Aucun de ses aériens n’est safe sur bouclier : espace-les bien ou passe de l’autre côté.",
          ja: "どの空中攻撃もガードされると不利。間合いを取るかめくりで。",
        },
        at: 300,
      },
      {
        when: { en: "Specials", es: "Especiales", fr: "Spéciaux", ja: "必殺ワザ" },
        then: {
          en: "Shadow Ball: small ones for easy pressure, or fully charged as a finisher. Confusion is weak against people. Disable stuns grounded opponents for air combos, but only briefly.",
          es: "Shadow Ball: pequeñas para presión fácil, o cargada del todo para rematar. Confusión es débil contra personas. Anulación aturde a rivales en el suelo para combos aéreos, pero poco tiempo.",
          fr: "Ball’Ombre : des petites pour une pression facile, ou chargée à fond pour finir. Choc Mental est faible contre des humains. Entrave étourdit les adversaires au sol pour des combos aériens, mais brièvement.",
          ja: "シャドーボール：小さいのを気軽に撃って固めに、最大ためでフィニッシュに。ねんどうりきは対人では弱い。かなしばりは地上の相手を空中コンボ用に硬直させるが、短い。",
        },
        at: 222,
      },
      {
        when: { en: "You hit them", es: "Los golpeas", fr: "Tu les touches", ja: "当てた" },
        then: {
          en: "Down tilt is his main opener. On fast fallers at low percent, grab into forward air, double jump cancel forward air and regrab. Up air and up tilt extend combos at mid percent, and back air finishes them near the edge.",
          es: "El tilt abajo es su principal iniciador. Contra los que caen rápido con poco porcentaje, agarre a aéreo delantero, aéreo delantero con cancelación de doble salto y reagarra. El aéreo arriba y el tilt arriba alargan combos a porcentajes medios, y el aéreo trasero los remata cerca del borde.",
          fr: "Le tilt bas est son principal ouvreur. Sur les fast fallers à bas pourcentage, choppe vers avant aérien, avant aérien en double saut annulé, puis rechoppe. Haut aérien et tilt haut prolongent les combos à pourcentage moyen, et l’arrière aérien les finit près du bord.",
          ja: "下強がメインの起点。落下の速いキャラの低％には、つかみから前空中、2段ジャンプキャンセル前空中、再つかみ。中％は上空中と上強でコンボを伸ばし、端の近くで後ろ空中で締める。",
        },
        at: 330,
      },
      {
        when: { en: "They’re at kill percent", es: "Están en porcentaje para matar", fr: "Ils sont à pourcentage de kill", ja: "撃墜％" },
        then: {
          en: "Up throw kills fairly early on everyone except fast fallers. Back throw sets up edgeguards. Skip forward throw.",
          es: "El lanzamiento arriba mata bastante pronto a todos salvo a los que caen rápido. El lanzamiento trasero prepara el edgeguard. Evita el lanzamiento delantero.",
          fr: "Le lancer haut tue assez tôt tout le monde sauf les fast fallers. Le lancer arrière prépare l’edgeguard. Oublie le lancer avant.",
          ja: "上投げは落下の速いキャラ以外をかなり早く倒せる。後ろ投げは崖狩りの起点。前投げは使わない。",
        },
        at: 452,
      },
      {
        when: { en: "Recovering and edgeguarding", es: "Recuperación y edgeguard", fr: "Retour et edgeguard", ja: "復帰と崖狩り" },
        then: {
          en: "His recovery is one of the best: floaty, a very high double jump, and an up-B that goes any direction, snaps to the ledge and has little landing lag. So edgeguard boldly with back air at higher percent, and manage your resources.",
          es: "Su recuperación es de las mejores: flota, tiene un doble salto muy alto y un arriba+B que va en cualquier dirección, agarra el borde y tiene poco lag al aterrizar. Así que haz edgeguard sin miedo con el aéreo trasero a porcentajes altos y administra tus recursos.",
          fr: "Son retour est l’un des meilleurs : flottant, un double saut très haut, et un haut+B qui va dans toutes les directions, accroche le bord et a peu de lag à l’atterrissage. Donc edgeguard sans crainte avec l’arrière aérien à haut pourcentage, en gérant tes ressources.",
          ja: "復帰は最高クラス：ふわふわ、2段ジャンプが非常に高い、上Bは全方向で崖をつかめ着地隙も小さい。だから高％では後ろ空中で大胆に崖狩りし、自分の資源を管理する。",
        },
        at: 487,
      },
    ],
    routine: {
      name: { en: "Mewtwo basics (Junebug)", es: "Bases de Mewtwo (Junebug)", fr: "Bases de Mewtwo (Junebug)", ja: "ミュウツーの基礎（Junebug）" },
      blocks: [
        {
          title: { en: "Watch the Melee part", es: "Mira la parte de Melee", fr: "Regarde la partie Melee", ja: "DXの部分を見る" },
          minutes: 9,
          note: { en: "From about 1:00 to 10:00. Junebug, December 2021.", es: "Del 1:00 al 10:00 aprox. Junebug, diciembre de 2021.", fr: "D’environ 1:00 à 10:00. Junebug, décembre 2021.", ja: "1:00〜10:00ごろ。Junebug、2021年12月。" },
          link: JUNEBUG_MEWTWO,
        },
        {
          title: { en: "Two neutral airs in one full hop", es: "Dos aéreos neutros en un salto completo", fr: "Deux neutres aériens sur un grand saut", ja: "大ジャンプ1回で空N2回" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Down tilt into a follow-up", es: "Tilt abajo y continuación", fr: "Tilt bas puis suite", ja: "下強から追撃" },
          minutes: 4,
          count: true,
          note: { en: "CPU Fox. J hit, K miss.", es: "CPU Fox. J acierto, K fallo.", fr: "Fox ordinateur. J réussi, K raté.", ja: "CPUフォックス。J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: space your aerials or cross up.", es: "Una pista: espacia tus aéreos o cruza.", fr: "Une consigne : espace tes aériens ou passe de l’autre côté.", ja: "意識すること：空中攻撃は間合いかめくりで。" },
        },
      ],
    },
  },
  {
    key: "junebug-mario-melee",
    title: {
      en: "Mario: how he works (Junebug)",
      es: "Mario: cómo funciona (Junebug)",
      fr: "Mario : comment il fonctionne (Junebug)",
      ja: "マリオ：キャラの仕組み（Junebug）",
    },
    by: "Junebug",
    url: JUNEBUG_MARIO,
    posted: "2023-01-12",
    as: "mario",
    vs: null,
    about: {
      en: "Junebug played the Marios for most of a year. In the Melee part of this video (about 0:40 to 10:55) he compares Mario with Doc, then covers neutral, punishes and offstage. The Project M half is left out. Mario suits rushdown more than Doc.",
      es: "Junebug jugó con los Marios casi un año. En la parte de Melee de este vídeo (del 0:40 al 10:55 aprox.) compara a Mario con Doc y luego cubre neutral, castigo y fuera del escenario. Se omite la mitad sobre Project M. Mario va mejor que Doc para presionar.",
      fr: "Junebug a joué les Mario pendant presque un an. Dans la partie Melee de cette vidéo (d’environ 0:40 à 10:55), il compare Mario à Doc, puis couvre le neutre, le punish et le hors-terrain. La moitié sur Project M est laissée de côté. Mario convient plus au rushdown que Doc.",
      ja: "Junebugが約1年マリオ系を使い込んだ解説。DXの部分（0:40〜10:55ごろ）でマリオとドクターを比べ、立ち回り・追撃・ステージ外を扱う。Project Mの後半は省略。マリオはドクターより攻め向き。",
    },
    steps: [
      {
        when: { en: "On the ground", es: "En el suelo", fr: "Au sol", ja: "地上" },
        then: {
          en: "He’s a fundamentals character: wavedash, crouch cancel, down smash, dash dance grabs and some tilts. Forward tilt is a solid poke (not angled down).",
          es: "Es un personaje de fundamentos: wavedash, agacharse, smash abajo, agarres con dash dance y algunos tilts. El tilt lateral es un buen golpe de tanteo (no inclinado hacia abajo).",
          fr: "C’est un personnage de fondamentaux : wavedash, crouch cancel, smash bas, choppes au dash dance et quelques tilts. Le tilt avant est un bon coup de pression (pas incliné vers le bas).",
          ja: "基礎で戦うキャラ：ウェーブダッシュ、しゃがみキャンセル、下スマ、ダッシュダンスからのつかみ、時々強攻撃。横強は牽制に使える（下向きにはしない）。",
        },
        at: 197,
      },
      {
        when: { en: "Aerials in neutral", es: "Aéreos en neutral", fr: "Aériens en neutre", ja: "立ち回りの空中攻撃" },
        then: {
          en: "Space forward, back and neutral air to keep them out. Forward air can overshoot to pressure and often leads to a combo. Up air auto-cancels, so use it to pressure shields on platforms.",
          es: "Espacia los aéreos delantero, trasero y neutro para mantenerlos lejos. El aéreo delantero puede pasarse de largo para presionar y suele llevar a combo. El aéreo arriba se autocancela, así que úsalo para presionar escudos en plataformas.",
          fr: "Espace avant, arrière et neutre aérien pour les tenir à distance. L’avant aérien peut passer par-dessus pour mettre la pression et mène souvent à un combo. Le haut aérien s’auto-cancel, donc utilise-le pour presser les boucliers sur les plateformes.",
          ja: "前・後ろ・空Nを間合いで置いて近づけさせない。前空中はめくり気味に当てて固めに使え、コンボにつながりやすい。上空中はオートキャンセルするので台上のシールドを固めるのに使う。",
        },
        at: 235,
      },
      {
        when: { en: "They outrange you", es: "Te superan en alcance", fr: "Ils ont plus de portée", ja: "リーチで負けている" },
        then: {
          en: "His speed and range are only average, so pick your timings and crouch cancel to find a way in for a punish.",
          es: "Su velocidad y alcance son solo normales, así que elige bien los tiempos y agáchate para encontrar la entrada a un castigo.",
          fr: "Sa vitesse et sa portée sont moyennes, donc choisis tes timings et crouch cancel pour trouver une ouverture vers un punish.",
          ja: "速さもリーチも平均的。タイミングを選び、しゃがみキャンセルで反撃のきっかけを作る。",
        },
        at: 325,
      },
      {
        when: { en: "You grab them", es: "Los agarras", fr: "Tu les choppes", ja: "つかんだ" },
        then: {
          en: "Low percent: up throw into a regrab, tech chase, aerial or tilt; on Fox, up throw regrab into up smash. Mid percent on spacies: chain down throws and up throws. Mario has no reliable kill confirm, so chain until a smash attack kills.",
          es: "Poco porcentaje: lanzamiento arriba a reagarre, persecución del tech, aéreo o tilt; contra Fox, lanzamiento arriba, reagarre y smash arriba. Porcentaje medio contra spacies: encadena lanzamientos abajo y arriba. Mario no tiene un remate fiable, así que encadena hasta que un smash mate.",
          fr: "Bas pourcentage : lancer haut vers rechoppe, tech chase, aérien ou tilt ; sur Fox, lancer haut, rechoppe puis smash haut. Pourcentage moyen sur les spacies : enchaîne lancers bas et lancers haut. Mario n’a pas de kill confirm fiable, donc enchaîne jusqu’à ce qu’un smash tue.",
          ja: "低％：上投げから再つかみ、受け身狩り、空中攻撃か強攻撃。フォックスには上投げ再つかみから上スマ。中％のスペーシーには下投げと上投げをつなげる。マリオは確定撃墜がないので、スマッシュで倒せるまでつなぐ。",
        },
        at: 360,
      },
      {
        when: { en: "Juggling", es: "Haciendo malabares", fr: "En jonglant", ja: "お手玉" },
        then: {
          en: "Mario’s up air puts them in tumble, so you can chain up airs and end with neutral or forward air. Up tilt extends combos too.",
          es: "El aéreo arriba de Mario los pone en caída descontrolada, así que puedes encadenar aéreos arriba y terminar con aéreo neutro o delantero. El tilt arriba también alarga combos.",
          fr: "Le haut aérien de Mario les met en tumble, donc tu peux enchaîner des haut aériens et finir par neutre ou avant aérien. Le tilt haut prolonge aussi les combos.",
          ja: "マリオの上空中は相手をきりもみにするので、上空中を重ねて空Nか前空中で締められる。上強もコンボを伸ばす。",
        },
        at: 420,
      },
      {
        when: { en: "Recovering", es: "Recuperándote", fr: "Revenir sur le terrain", ja: "復帰" },
        then: {
          en: "He grabs the ledge from lower than most. Mash B during down-B for height, and cape once to stall your sideways momentum. Up-B starts slightly invincible, which beats shine spikes. Mario can wall jump, even after up-B.",
          es: "Agarra el borde desde más abajo que la mayoría. Pulsa B repetidamente durante abajo+B para ganar altura, y usa la capa una vez para frenar el impulso lateral. Arriba+B empieza algo invencible, lo que gana a los shine spikes. Mario puede saltar en la pared, incluso tras arriba+B.",
          fr: "Il prend le bord de plus bas que la plupart. Martèle B pendant bas+B pour gagner de la hauteur, et utilise la cape une fois pour freiner l’élan horizontal. Haut+B démarre un peu invincible, ce qui bat les shine spikes. Mario peut faire un wall jump, même après haut+B.",
          ja: "ほとんどのキャラより低い位置から崖をつかめる。下Bでボタン連打すると上昇、マントを1回使うと横の勢いを止められる。上Bの出始めは少し無敵でシャインメテオに勝てる。マリオは壁ジャンプでき、上Bの後でも可能。",
        },
        at: 500,
      },
      {
        when: { en: "Edgeguarding", es: "Edgeguard", fr: "Edgeguard", ja: "崖狩り" },
        then: {
          en: "Cape turns them around: it covers spacies’ up-B angles, and stops Marth, Sheik and Falcon facing the ledge. Don’t cape Peach or Donkey Kong during up-B, because it gives them height. Back air walls them out too.",
          es: "La capa les da la vuelta: cubre los ángulos del arriba+B de los spacies e impide que Marth, Sheik y Falcon miren al borde. No uses la capa contra Peach o Donkey Kong durante su arriba+B, porque les da altura. El aéreo trasero también los frena.",
          fr: "La cape les retourne : elle couvre les angles du haut+B des spacies et empêche Marth, Sheik et Falcon de faire face au bord. Ne cape pas Peach ou Donkey Kong pendant leur haut+B, ça leur donne de la hauteur. L’arrière aérien fait aussi mur.",
          ja: "マントは相手の向きを反転させる。スペーシーの上Bの角度を潰し、マルス・シーク・ファルコンが崖に向けなくなる。ピーチやドンキーの上B中には使わない、高さを与えてしまう。後ろ空中でも壁を作れる。",
        },
        at: 522,
      },
    ],
    routine: {
      name: { en: "Mario basics (Junebug)", es: "Bases de Mario (Junebug)", fr: "Bases de Mario (Junebug)", ja: "マリオの基礎（Junebug）" },
      blocks: [
        {
          title: { en: "Watch the Melee part", es: "Mira la parte de Melee", fr: "Regarde la partie Melee", ja: "DXの部分を見る" },
          minutes: 10,
          note: { en: "From about 0:40 to 10:55. Junebug, January 2023.", es: "Del 0:40 al 10:55 aprox. Junebug, enero de 2023.", fr: "D’environ 0:40 à 10:55. Junebug, janvier 2023.", ja: "0:40〜10:55ごろ。Junebug、2023年1月。" },
          link: JUNEBUG_MARIO,
        },
        {
          title: { en: "Up throw, regrab", es: "Lanzamiento arriba y reagarre", fr: "Lancer haut, rechoppe", ja: "上投げから再つかみ" },
          minutes: 4,
          count: true,
          note: { en: "CPU Fox at low percent. J hit, K miss.", es: "CPU Fox con poco porcentaje. J acierto, K fallo.", fr: "Fox ordinateur à bas pourcentage. J réussi, K raté.", ja: "低％のCPUフォックス。J成功、K失敗。" },
        },
        {
          title: { en: "Cape a recovering CPU", es: "Capa a una CPU que se recupera", fr: "Cape sur un ordinateur qui revient", ja: "復帰中のCPUにマント" },
          minutes: 3,
          count: true,
          note: { en: "J turned around, K missed.", es: "J se giró, K fallaste.", fr: "J retourné, K raté.", ja: "J反転させた、K外した。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: crouch cancel, then punish.", es: "Una pista: agáchate y castiga.", fr: "Une consigne : crouch cancel, puis punis.", ja: "意識すること：しゃがみキャンセルから反撃。" },
        },
      ],
    },
  },
  {
    key: "junebug-roy-melee",
    title: {
      en: "Roy: how he works (Junebug)",
      es: "Roy: cómo funciona (Junebug)",
      fr: "Roy : comment il fonctionne (Junebug)",
      ja: "ロイ：キャラの仕組み（Junebug）",
    },
    by: "Junebug",
    url: JUNEBUG_ROY,
    posted: "2020-10-02",
    as: "roy",
    vs: null,
    about: {
      en: "Junebug breaks down Melee Roy’s neutral, punish and recovery (about 0:34 to 12:20; the Project M part after that is left out). Roy wins up close on the ground, so he wants grounded scraps, not air fights.",
      es: "Junebug analiza el neutral, el castigo y la recuperación de Roy en Melee (del 0:34 al 12:20 aprox.; la parte de Project M después se omite). Roy gana de cerca en el suelo, así que busca peleas en el suelo, no en el aire.",
      fr: "Junebug décortique le neutre, le punish et le retour de Roy dans Melee (d’environ 0:34 à 12:20 ; la partie Project M ensuite est laissée de côté). Roy gagne de près au sol, donc il cherche les échanges au sol, pas en l’air.",
      ja: "JunebugがDXのロイの立ち回り・追撃・復帰を解説（0:34〜12:20ごろ。その後のProject Mの部分は省略）。ロイは地上の近距離で勝つキャラなので、空中戦より地上の差し合いを狙う。",
    },
    steps: [
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回り" },
        then: {
          en: "His dash dance and low profile give him a Marth-like ground game: dash dance, then punish with a dash grab or dash down tilt.",
          es: "Su dash dance y su perfil bajo le dan un juego en el suelo parecido al de Marth: dash dance y castiga con agarre en carrera o tilt abajo en carrera.",
          fr: "Son dash dance et sa silhouette basse lui donnent un jeu au sol proche de Marth : dash dance, puis punis avec une choppe en course ou un tilt bas en course.",
          ja: "ダッシュダンスと低い姿勢でマルスに近い地上戦ができる。ダッシュダンスから、ダッシュつかみかダッシュ下強で差し返す。",
        },
        at: 53,
      },
      {
        when: { en: "Up close", es: "De cerca", fr: "De près", ja: "近距離" },
        then: {
          en: "This is his best area. His crouch goes very low, so crouch cancel is strong. Down tilt is quick and disjointed and sets up a grab. Side-B can link into its third hit for edgeguards and kills; forward smash is high risk, high reward.",
          es: "Es su mejor zona. Se agacha muy bajo, así que agacharse es fuerte. El tilt abajo es rápido, con alcance separado del cuerpo, y prepara el agarre. El lateral+B puede enlazar hasta su tercer golpe para edgeguard y matar; el smash lateral es alto riesgo y alta recompensa.",
          fr: "C’est sa meilleure zone. Il s’accroupit très bas, donc le crouch cancel est fort. Le tilt bas est rapide et disjoint, et prépare une choppe. Le côté+B peut enchaîner jusqu’au troisième coup pour edgeguard et tuer ; le smash avant est à haut risque, haute récompense.",
          ja: "ここが一番強い。しゃがみが非常に低いので、しゃがみキャンセルが強力。下強は速くて判定が離れており、つかみにつながる。横Bは3段目までつながり崖狩りや撃墜に。横スマはハイリスク・ハイリターン。",
        },
        at: 68,
      },
      {
        when: { en: "They camp platforms or the air", es: "Se quedan en plataformas o en el aire", fr: "Ils campent les plateformes ou l’air", ja: "台や空中で待たれる" },
        then: {
          en: "His aerials can’t be spaced well and are unsafe on shield and crouch cancel. Wait for them to come into a grounded scrap, and mix up their landing with dash dance grabs and down tilt. Full hop neutral air and side-B can threaten platforms, but reward little.",
          es: "Sus aéreos no se espacían bien y no son seguros contra escudo ni contra quien se agacha. Espera a que entren en una pelea en el suelo y mezcla su aterrizaje con agarres con dash dance y tilt abajo. El aéreo neutro en salto completo y el lateral+B amenazan las plataformas, pero dan poco.",
          fr: "Ses aériens s’espacent mal et ne sont pas safe sur bouclier ni sur crouch cancel. Attends qu’ils viennent au sol, et mixe leur atterrissage avec choppes au dash dance et tilt bas. Neutre aérien en grand saut et côté+B peuvent menacer les plateformes, mais rapportent peu.",
          ja: "空中攻撃は間合いで置きにくく、シールドにもしゃがみキャンセルにも不利。地上戦に来るのを待ち、着地をダッシュダンスからのつかみや下強で狩る。大ジャンプ空Nや横Bで台を脅かせるがリターンは小さい。",
        },
        at: 132,
      },
      {
        when: { en: "You land a down tilt or grab", es: "Aciertas un tilt abajo o un agarre", fr: "Tu touches un tilt bas ou une choppe", ja: "下強かつかみが当たった" },
        then: {
          en: "Fast fallers: down tilt into grab, up throw chain grabs and tech chases on platforms. Middleweights: forward or down throw tech chases. Forward smash is a mix-up when they DI badly.",
          es: "Los que caen rápido: tilt abajo a agarre, cadenas de lanzamiento arriba y persecución del tech en plataformas. Pesos medios: persecución tras lanzamiento delantero o abajo. El smash lateral es una mezcla cuando hacen mal DI.",
          fr: "Fast fallers : tilt bas vers choppe, chain grabs au lancer haut et tech chase sur les plateformes. Poids moyens : tech chase après lancer avant ou bas. Le smash avant est un mix-up quand ils DI mal.",
          ja: "落下の速いキャラ：下強からつかみ、上投げのつかみ連と台上での受け身狩り。中量級：前投げか下投げから受け身狩り。DIが甘ければ横スマで択。",
        },
        at: 281,
      },
      {
        when: { en: "Juggling", es: "Haciendo malabares", fr: "En jonglant", ja: "お手玉" },
        then: {
          en: "His aerials don’t keep people juggled like Marth’s; neutral air is the most useful at low percent. Read what they do on the way down: jump, aerial or air dodge.",
          es: "Sus aéreos no mantienen a los rivales en el aire como los de Marth; el aéreo neutro es el más útil con poco porcentaje. Lee lo que hacen al bajar: saltar, aéreo o esquive aéreo.",
          fr: "Ses aériens ne gardent pas les gens en l’air comme ceux de Marth ; le neutre aérien est le plus utile à bas pourcentage. Lis ce qu’ils font en descendant : saut, aérien ou esquive aérienne.",
          ja: "マルスのように空中攻撃でお手玉を続けられない。低％では空Nが最も使える。降りてくる時の行動（ジャンプ・空中攻撃・空中回避）を読む。",
        },
        at: 384,
      },
      {
        when: { en: "Recovering", es: "Recuperándote", fr: "Revenir sur le terrain", ja: "復帰" },
        then: {
          en: "He falls fast, so you get only one or two mix-ups before committing. If they hit his up-B, you usually get sent high rather than killed.",
          es: "Cae rápido, así que solo tienes una o dos opciones antes de comprometerte. Si golpean su arriba+B, normalmente sales disparado hacia arriba en vez de morir.",
          fr: "Il tombe vite, donc tu n’as qu’un ou deux mix-ups avant de t’engager. S’ils touchent son haut+B, tu es généralement envoyé haut plutôt que tué.",
          ja: "落下が速いので、決める前に揺さぶれるのは1〜2回だけ。上Bを潰されても、たいてい倒されずに上へ飛ばされるだけ。",
        },
        at: 541,
      },
      {
        when: { en: "They’re offstage", es: "Están fuera del escenario", fr: "Ils sont hors du terrain", ja: "相手が場外" },
        then: {
          en: "Counter, a charged neutral B or forward smash can send them too far to recover. Otherwise hold the stage and trap the ledge rather than going out.",
          es: "El contraataque, un B neutro cargado o el smash lateral pueden mandarlos demasiado lejos para volver. Si no, quédate en el escenario y atrapa el borde en vez de salir.",
          fr: "Le contre, un B neutre chargé ou le smash avant peuvent les envoyer trop loin pour revenir. Sinon, reste sur le terrain et piège le bord au lieu de sortir.",
          ja: "カウンター、ため通常B、横スマで復帰できない距離まで飛ばせる。それ以外はステージ外に出ず、ステージに残って崖を狩る。",
        },
        at: 597,
      },
    ],
    routine: {
      name: { en: "Roy basics (Junebug)", es: "Bases de Roy (Junebug)", fr: "Bases de Roy (Junebug)", ja: "ロイの基礎（Junebug）" },
      blocks: [
        {
          title: { en: "Watch the Melee part", es: "Mira la parte de Melee", fr: "Regarde la partie Melee", ja: "DXの部分を見る" },
          minutes: 12,
          note: { en: "From about 0:34 to 12:20. Junebug, October 2020.", es: "Del 0:34 al 12:20 aprox. Junebug, octubre de 2020.", fr: "D’environ 0:34 à 12:20. Junebug, octobre 2020.", ja: "0:34〜12:20ごろ。Junebug、2020年10月。" },
          link: JUNEBUG_ROY,
        },
        {
          title: { en: "Dash dance into dash down tilt", es: "Dash dance a tilt abajo en carrera", fr: "Dash dance vers tilt bas en course", ja: "ダッシュダンスからダッシュ下強" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Down tilt into grab", es: "Tilt abajo a agarre", fr: "Tilt bas vers choppe", ja: "下強からつかみ" },
          minutes: 4,
          count: true,
          note: { en: "CPU Fox. J hit, K miss.", es: "CPU Fox. J acierto, K fallo.", fr: "Fox ordinateur. J réussi, K raté.", ja: "CPUフォックス。J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: fight on the ground, up close.", es: "Una pista: pelea en el suelo, de cerca.", fr: "Une consigne : bats-toi au sol, de près.", ja: "意識すること：地上の近距離で戦う。" },
        },
      ],
    },
  },
  {
    key: "ssbmt-kirby-overview",
    title: {
      en: "Kirby: an overview (SSBM Tutorials)",
      es: "Kirby: un resumen (SSBM Tutorials)",
      fr: "Kirby : un aperçu (SSBM Tutorials)",
      ja: "カービィ：概要（SSBM Tutorials）",
    },
    by: "SSBM Tutorials",
    url: SSBMT_KIRBY,
    posted: "2017-02-23",
    as: "kirby",
    vs: null,
    about: {
      en: "A community tutorial channel’s short overview of Melee Kirby. His smashes and throws are weak, so he plays on fundamentals: quick tilts, a tiny crouch, back air and edgeguards.",
      es: "Un breve resumen de Kirby en Melee de un canal de tutoriales de la comunidad. Sus smashes y lanzamientos son débiles, así que juega con fundamentos: tilts rápidos, un agachado diminuto, aéreo trasero y edgeguard.",
      fr: "Un court aperçu de Kirby dans Melee par une chaîne de tutoriels de la communauté. Ses smashs et lancers sont faibles, donc il joue sur les fondamentaux : tilts rapides, accroupi minuscule, arrière aérien et edgeguards.",
      ja: "コミュニティのチュートリアルチャンネルによるDXカービィの短い概要。スマッシュと投げが弱いので、基礎で戦う：速い強攻撃、小さなしゃがみ、後ろ空中、崖狩り。",
    },
    steps: [
      {
        when: { en: "On the ground", es: "En el suelo", fr: "Au sol", ja: "地上" },
        then: {
          en: "Skip the stone-from-the-top trick against good players. Use his quick tilts, which have decent range, and crouch: he’s so low he ducks under many grabs. Rolling is a fair way to get close enough for tilts.",
          es: "Olvida el truco de la piedra desde arriba contra buenos jugadores. Usa sus tilts rápidos, con alcance decente, y agáchate: es tan bajo que esquiva muchos agarres. Rodar es una forma razonable de acercarte para usar los tilts.",
          fr: "Oublie le coup de la pierre depuis le haut contre de bons joueurs. Utilise ses tilts rapides, qui ont une portée correcte, et accroupis-toi : il est si bas qu’il passe sous beaucoup de choppes. Rouler est une bonne façon de s’approcher pour les tilts.",
          ja: "上から石で落ちる戦法は上手い相手には通じない。リーチのある速い強攻撃としゃがみを使う。低すぎて多くのつかみをくぐれる。転がり回避は強攻撃の間合いに入る手として悪くない。",
        },
        at: 145,
      },
      {
        when: { en: "In the air", es: "En el aire", fr: "En l’air", ja: "空中" },
        then: {
          en: "Back air is one of his best moves: fast and lingering. When you’re facing them, forward air is the weaker alternative.",
          es: "El aéreo trasero es de sus mejores ataques: rápido y duradero. Cuando los miras de frente, el aéreo delantero es la alternativa más débil.",
          fr: "L’arrière aérien est l’un de ses meilleurs coups : rapide et persistant. Quand tu leur fais face, l’avant aérien est l’alternative plus faible.",
          ja: "後ろ空中が最良の技の一つ：速く持続が長い。相手の方を向いている時は前空中で代用（弱め）。",
        },
        at: 184,
      },
      {
        when: { en: "Going for the kill", es: "Buscando matar", fr: "Pour tuer", ja: "撃墜を狙う" },
        then: {
          en: "His smashes barely kill, so get them offstage and edgeguard with back air, down air and inhale.",
          es: "Sus smashes apenas matan, así que sácalos del escenario y haz edgeguard con aéreo trasero, aéreo abajo y la inhalación.",
          fr: "Ses smashs tuent à peine, donc sors-les du terrain et edgeguard avec arrière aérien, bas aérien et l’aspiration.",
          ja: "スマッシュではほとんど倒せないので、相手を場外へ出し、後ろ空中・下空中・すいこみで崖狩り。",
        },
        at: 200,
      },
      {
        when: { en: "Defending and recovering", es: "Defendiendo y recuperándote", fr: "Défendre et revenir", ja: "守りと復帰" },
        then: {
          en: "He’s light, slow, drifts poorly and his up-B can be interrupted the whole way, so use his multiple jumps carefully. His out-of-shield options are slow, so lean on crouching instead.",
          es: "Es ligero, lento, con poca deriva, y su arriba+B se puede interrumpir todo el rato, así que usa sus saltos múltiples con cuidado. Sus opciones desde el escudo son lentas, así que apóyate más en agacharte.",
          fr: "Il est léger, lent, dérive mal et son haut+B peut être interrompu du début à la fin, donc utilise ses sauts multiples avec prudence. Ses options hors bouclier sont lentes, donc compte plutôt sur l’accroupi.",
          ja: "軽く遅く空中制御も悪く、上Bはずっと潰されうるので、多段ジャンプは慎重に。ガーキャン行動が遅いので、しゃがみに頼る。",
        },
        at: 338,
      },
    ],
    routine: {
      name: { en: "Kirby basics (SSBM Tutorials)", es: "Bases de Kirby (SSBM Tutorials)", fr: "Bases de Kirby (SSBM Tutorials)", ja: "カービィの基礎（SSBM Tutorials）" },
      blocks: [
        {
          title: { en: "Watch the overview", es: "Mira el resumen", fr: "Regarde l’aperçu", ja: "概要を見る" },
          minutes: 7,
          note: { en: "SSBM Tutorials, February 2017.", es: "SSBM Tutorials, febrero de 2017.", fr: "SSBM Tutorials, février 2017.", ja: "SSBM Tutorials、2017年2月。" },
          link: SSBMT_KIRBY,
        },
        {
          title: { en: "Short hop back air, land, back air again", es: "Aéreo trasero en salto corto, aterriza y repite", fr: "Arrière aérien en petit saut, atterris, recommence", ja: "小ジャンプ後ろ空中を着地して繰り返す" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Back air a recovering CPU", es: "Aéreo trasero a una CPU que se recupera", fr: "Arrière aérien sur un ordinateur qui revient", ja: "復帰中のCPUに後ろ空中" },
          minutes: 4,
          count: true,
          note: { en: "J hit, K miss.", es: "J acierto, K fallo.", fr: "J réussi, K raté.", ja: "J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: crouch, then tilt.", es: "Una pista: agáchate y luego tilt.", fr: "Une consigne : accroupis-toi, puis tilt.", ja: "意識すること：しゃがんでから強攻撃。" },
        },
      ],
    },
  },
  {
    key: "chudat-pichu-guide",
    title: {
      en: "Pichu: ChuDat’s guide",
      es: "Pichu: la guía de ChuDat",
      fr: "Pichu : le guide de ChuDat",
      ja: "ピチュー：ChuDatのガイド",
    },
    by: "ChuDat",
    url: CHUDAT_PICHU,
    posted: "2017-02-22",
    as: "pichu",
    vs: null,
    about: {
      en: "Top player ChuDat walks through Pichu on stream: neutral options, the chain grab on spacies and Falcon, a recovery trick and a forward throw mix-up.",
      es: "El jugador de élite ChuDat explica a Pichu en directo: opciones en neutral, el agarre en cadena contra spacies y Falcon, un truco de recuperación y una mezcla con el lanzamiento delantero.",
      fr: "Le joueur de haut niveau ChuDat présente Pichu en stream : options en neutre, le chain grab sur les spacies et Falcon, une astuce de retour et un mix-up au lancer avant.",
      ja: "トッププレイヤーChuDatが配信でピチューを解説：立ち回りの選択肢、スペーシーとファルコンへのつかみ連、復帰のコツ、前投げの択。",
    },
    steps: [
      {
        when: { en: "Defending in neutral", es: "Defendiendo en neutral", fr: "Défendre en neutre", ja: "立ち回りの守り" },
        then: {
          en: "Dash dance back and forth like a Fox. Run in and dash back, and wait for a mistake: if Fox full hops a down air, meet it with a full hop neutral air, up air, up tilt or up smash.",
          es: "Dash dance de un lado a otro como un Fox. Corre hacia ellos, vuelve atrás y espera un error: si Fox hace un salto completo con aéreo abajo, recíbelo con aéreo neutro en salto completo, aéreo arriba, tilt arriba o smash arriba.",
          fr: "Dash dance d’avant en arrière comme un Fox. Avance puis recule, et attends une erreur : si Fox fait un grand saut bas aérien, intercepte avec neutre aérien en grand saut, haut aérien, tilt haut ou smash haut.",
          ja: "フォックスのように前後にダッシュダンス。走って近づき引いて、ミスを待つ。フォックスが大ジャンプ下空中をしてきたら、大ジャンプ空N・上空中・上強・上スマで迎え撃つ。",
        },
        at: 35,
      },
      {
        when: { en: "Attacking in neutral", es: "Atacando en neutral", fr: "Attaquer en neutre", ja: "立ち回りの攻め" },
        then: {
          en: "His main approach: run, short hop neutral air, L-cancel. Or run in and down tilt their shield; when they try to grab, down tilt again or grab them (a trick he picked up from Axe).",
          es: "Su aproximación principal: correr, aéreo neutro en salto corto, L-cancel. O corre y haz tilt abajo a su escudo; cuando intenten agarrarte, otro tilt abajo o agárralos (un truco que aprendió de Axe).",
          fr: "Son approche principale : courir, neutre aérien en petit saut, L-cancel. Ou cours et tilt bas sur leur bouclier ; quand ils essaient de te chopper, refais un tilt bas ou choppe-les (une astuce prise à Axe).",
          ja: "主な攻め：走って小ジャンプ空N、Lキャンセル。または走ってシールドに下強。つかもうとしてきたらもう一度下強かつかみ（Axeから学んだ技）。",
        },
        at: 60,
      },
      {
        when: { en: "Landing aerials", es: "Aterrizando con aéreos", fr: "Atterrir avec des aériens", ja: "空中攻撃の着地" },
        then: {
          en: "Land behind them, not in front, so they can’t shield grab you. A risky full hop over them into up air leads to big damage.",
          es: "Aterriza detrás de ellos, no delante, para que no puedan agarrarte desde el escudo. Un salto completo arriesgado por encima con aéreo arriba lleva a mucho daño.",
          fr: "Atterris derrière eux, pas devant, pour qu’ils ne puissent pas te chopper hors bouclier. Un grand saut risqué par-dessus vers haut aérien mène à beaucoup de dégâts.",
          ja: "相手の前でなく後ろに着地して、ガーキャンつかみをさせない。大ジャンプで飛び越えての上空中はリスキーだが大ダメージにつながる。",
        },
        at: 319,
      },
      {
        when: { en: "You grab Fox, Falco or Falcon", es: "Agarras a Fox, Falco o Falcon", fr: "Tu choppes Fox, Falco ou Falcon", ja: "フォックス・ファルコ・ファルコンをつかんだ" },
        then: {
          en: "From about 30% you can chain grab them to death with jump-cancel grabs (run, jump, then Z at once). If they DI straight up, up smash; if they DI out offstage, up throw and go out with neutral air.",
          es: "Desde el 30 % aprox. puedes agarrarlos en cadena hasta matar con agarres cancelando el salto (correr, saltar y Z enseguida). Si hacen DI recto hacia arriba, smash arriba; si hacen DI hacia fuera del escenario, lanzamiento arriba y sal con aéreo neutro.",
          fr: "Dès environ 30 %, tu peux les chain grab jusqu’à la mort avec des choppes en saut annulé (courir, sauter, puis Z tout de suite). S’ils DI tout droit vers le haut, smash haut ; s’ils DI vers l’extérieur, lancer haut et sors avec un neutre aérien.",
          ja: "30％前後から、ジャンプキャンセルつかみ（走ってジャンプ、すぐZ）でつかみ連から撃墜まで。真上にDIされたら上スマ、外にDIされたら上投げから空Nで追う。",
        },
        at: 328,
      },
      {
        when: { en: "Recovering", es: "Recuperándote", fr: "Revenir sur le terrain", ja: "復帰" },
        then: {
          en: "A Pichu trick: up-B toward the stage for the first part, then up for the second. Pichu hugs the stage into the ledge, which is hard to edgeguard.",
          es: "Un truco de Pichu: arriba+B hacia el escenario en la primera parte y arriba en la segunda. Pichu se pega al escenario hasta el borde, lo que es difícil de cortar.",
          fr: "Une astuce de Pichu : haut+B vers le terrain pour la première partie, puis vers le haut pour la seconde. Pichu longe le terrain jusqu’au bord, ce qui est dur à edgeguard.",
          ja: "ピチューならではのコツ：上Bの1回目をステージ方向、2回目を上に。ステージに沿って崖をつかめ、崖狩りされにくい。",
        },
        at: 708,
      },
      {
        when: { en: "After a forward throw", es: "Tras un lanzamiento delantero", fr: "Après un lancer avant", ja: "前投げの後" },
        then: {
          en: "They barely move, so it’s a mix-up: if they shield, regrab; if they jump next time, catch the jump with neutral air.",
          es: "Apenas se mueven, así que es una mezcla: si ponen escudo, reagarra; si la siguiente vez saltan, atrapa el salto con aéreo neutro.",
          fr: "Ils bougent à peine, donc c’est un mix-up : s’ils mettent le bouclier, rechoppe ; si la fois suivante ils sautent, attrape le saut avec un neutre aérien.",
          ja: "相手はほとんど飛ばないので択になる。シールドなら再つかみ、次にジャンプしてきたら空Nで捕まえる。",
        },
        at: 951,
      },
      {
        when: { en: "They pressure your shield", es: "Presionan tu escudo", fr: "Ils pressent ton bouclier", ja: "シールドを固められる" },
        then: {
          en: "Up air out of shield catches their full hops, then continue with up smash or up airs into neutral air.",
          es: "El aéreo arriba desde el escudo atrapa sus saltos completos; luego sigue con smash arriba o aéreos arriba hasta un aéreo neutro.",
          fr: "Le haut aérien hors bouclier attrape leurs grands sauts, puis continue avec smash haut ou haut aériens jusqu’à un neutre aérien.",
          ja: "シールドから上空中で相手の大ジャンプを捕まえ、上スマか上空中から空Nへつなぐ。",
        },
        at: 1317,
      },
    ],
    routine: {
      name: { en: "Pichu basics (ChuDat)", es: "Bases de Pichu (ChuDat)", fr: "Bases de Pichu (ChuDat)", ja: "ピチューの基礎（ChuDat）" },
      blocks: [
        {
          title: { en: "Watch the guide", es: "Mira la guía", fr: "Regarde le guide", ja: "ガイドを見る" },
          minutes: 23,
          note: { en: "ChuDat, February 2017.", es: "ChuDat, febrero de 2017.", fr: "ChuDat, février 2017.", ja: "ChuDat、2017年2月。" },
          link: CHUDAT_PICHU,
        },
        {
          title: { en: "Jump-cancel grab", es: "Agarre cancelando el salto", fr: "Choppe en saut annulé", ja: "ジャンプキャンセルつかみ" },
          minutes: 3,
          count: true,
          note: { en: "J fast grab, K slow grab or jumped.", es: "J agarre rápido, K agarre lento o saltaste.", fr: "J choppe rapide, K choppe lente ou saut.", ja: "J速いつかみ、K遅いつかみかジャンプした。" },
        },
        {
          title: { en: "Run, short hop neutral air, L-cancel", es: "Correr, aéreo neutro en salto corto, L-cancel", fr: "Courir, neutre aérien en petit saut, L-cancel", ja: "走って小ジャンプ空N、Lキャンセル" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Up-B into the stage, then up", es: "Arriba+B hacia el escenario y luego arriba", fr: "Haut+B vers le terrain, puis haut", ja: "上Bをステージ方向、次に上" },
          minutes: 3,
          count: true,
          note: { en: "J grabbed the ledge, K missed.", es: "J agarraste el borde, K fallaste.", fr: "J bord attrapé, K raté.", ja: "J崖をつかめた、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: land behind them.", es: "Una pista: aterriza detrás de ellos.", fr: "Une consigne : atterris derrière eux.", ja: "意識すること：相手の後ろに着地。" },
        },
      ],
    },
  },
  {
    key: "skeleton-bowser-side-b",
    title: {
      en: "Bowser: using side-B (SkeletonSSBM)",
      es: "Bowser: cómo usar el lateral+B (SkeletonSSBM)",
      fr: "Bowser : utiliser le côté+B (SkeletonSSBM)",
      ja: "クッパ：横Bの使い方（SkeletonSSBM）",
    },
    by: "SkeletonSSBM",
    url: SKELETON_BOWSER,
    posted: "2021-02-01",
    as: "bowser",
    vs: null,
    about: {
      en: "A Bowser player’s short guide to his side-B, a command grab that goes through shields: how to land it (shark through platforms) and what to do after.",
      es: "La guía breve de un jugador de Bowser sobre su lateral+B, un agarre especial que atraviesa escudos: cómo conectarlo (desde debajo de las plataformas) y qué hacer después.",
      fr: "Le court guide d’un joueur de Bowser sur son côté+B, une choppe spéciale qui traverse les boucliers : comment la placer (à travers les plateformes) et quoi faire ensuite.",
      ja: "クッパ使いによる横B（シールドを貫通するコマンド投げ）の短いガイド：当て方（台の下から狙う）と、その後の行動。",
    },
    steps: [
      {
        when: { en: "What side-B does", es: "Qué hace el lateral+B", fr: "Ce que fait le côté+B", ja: "横Bとは" },
        then: {
          en: "It grabs through shields. Forward throw combos; back throw kills. It’s slow, so it takes work to land.",
          es: "Agarra a través del escudo. El lanzamiento delantero hace combo; el trasero mata. Es lento, así que cuesta conectarlo.",
          fr: "Il choppe à travers le bouclier. Le lancer avant combote ; le lancer arrière tue. Il est lent, donc il faut travailler pour le placer.",
          ja: "シールドの上からつかめる。前投げはコンボ、後ろ投げは撃墜用。遅いので当てるには工夫が要る。",
        },
        at: 18,
      },
      {
        when: { en: "Landing it", es: "Conectarlo", fr: "Le placer", ja: "当て方" },
        then: {
          en: "On grounded opponents it’s hard: they can jump, and the outer part only hits instead of grabbing. Instead, hit them through a platform from below.",
          es: "Contra rivales en el suelo es difícil: pueden saltar, y la parte exterior solo golpea en vez de agarrar. Mejor golpéalos a través de una plataforma desde abajo.",
          fr: "Sur un adversaire au sol c’est dur : il peut sauter, et la partie extérieure frappe au lieu de chopper. Frappe-le plutôt à travers une plateforme, par en dessous.",
          ja: "地上の相手には難しい。ジャンプで避けられ、外側はつかまずに打撃になる。台の下から台越しに狙う。",
        },
        at: 64,
      },
      {
        when: { en: "Getting them onto a platform", es: "Subirlos a una plataforma", fr: "Les mettre sur une plateforme", ja: "相手を台に乗せる" },
        then: {
          en: "Up tilt and up-B are the easiest (the strong hits of up-B at low percent, the weak hit at high percent). Up throw works too.",
          es: "El tilt arriba y el arriba+B son lo más fácil (los golpes fuertes del arriba+B con poco porcentaje, el débil con mucho). El lanzamiento arriba también sirve.",
          fr: "Tilt haut et haut+B sont le plus simple (les coups forts du haut+B à bas pourcentage, le coup faible à haut pourcentage). Le lancer haut marche aussi.",
          ja: "上強と上Bが一番簡単（低％は上Bの強い部分、高％は弱い部分）。上投げでも乗せられる。",
        },
        at: 125,
      },
      {
        when: { en: "You land it", es: "Lo conectas", fr: "Tu le places", ja: "当てた" },
        then: {
          en: "High percent: back throw to kill. Lower: forward throw into forward air (or the harder up air), which kills very early on top platforms.",
          es: "Mucho porcentaje: lanzamiento trasero para matar. Menos: lanzamiento delantero a aéreo delantero (o el aéreo arriba, más difícil), que mata muy pronto en las plataformas altas.",
          fr: "Haut pourcentage : lancer arrière pour tuer. Plus bas : lancer avant vers avant aérien (ou le haut aérien, plus dur), qui tue très tôt sur les plateformes du haut.",
          ja: "高％：後ろ投げで撃墜。それより低い時：前投げから前空中（難しいが上空中も）、上の台ではかなり早く倒せる。",
        },
        at: 172,
      },
    ],
    routine: {
      name: { en: "Bowser side-B practice", es: "Práctica del lateral+B de Bowser", fr: "Entraînement côté+B de Bowser", ja: "クッパの横B練習" },
      blocks: [
        {
          title: { en: "Watch the guide", es: "Mira la guía", fr: "Regarde le guide", ja: "ガイドを見る" },
          minutes: 4,
          note: { en: "SkeletonSSBM, February 2021.", es: "SkeletonSSBM, febrero de 2021.", fr: "SkeletonSSBM, février 2021.", ja: "SkeletonSSBM、2021年2月。" },
          link: SKELETON_BOWSER,
        },
        {
          title: { en: "Up tilt onto a platform, side-B through it", es: "Tilt arriba a la plataforma y lateral+B a través", fr: "Tilt haut vers la plateforme, côté+B à travers", ja: "上強で台に乗せ、台越しに横B" },
          minutes: 4,
          count: true,
          note: { en: "CPU on Battlefield. J grabbed, K missed.", es: "CPU en Battlefield. J agarraste, K fallaste.", fr: "Ordinateur sur Battlefield. J choppé, K raté.", ja: "戦場でCPU相手に。Jつかめた、K外した。" },
        },
        {
          title: { en: "Side-B forward throw into forward air", es: "Lateral+B, lanzamiento delantero y aéreo delantero", fr: "Côté+B, lancer avant vers avant aérien", ja: "横B前投げから前空中" },
          minutes: 3,
          count: true,
          note: { en: "J hit, K miss.", es: "J acierto, K fallo.", fr: "J réussi, K raté.", ja: "J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: side-B them through platforms.", es: "Una pista: lateral+B a través de plataformas.", fr: "Une consigne : côté+B à travers les plateformes.", ja: "意識すること：台越しに横B。" },
        },
      ],
    },
  },
  {
    key: "rambler-zelda-moves",
    title: {
      en: "Zelda: what each move is for (Rambler)",
      es: "Zelda: para qué sirve cada ataque (Rambler)",
      fr: "Zelda : à quoi sert chaque coup (Rambler)",
      ja: "ゼルダ：各技の使いどころ（Rambler）",
    },
    by: "Rambler",
    url: RAMBLER_ZELDA,
    posted: "2026-01-30",
    as: "zelda",
    vs: null,
    about: {
      en: "A Melee Zelda player goes through her whole moveset on stream and explains how he uses each move. It’s a long stream; the points below are the practical parts, with his rankings left out.",
      es: "Un jugador de Zelda en Melee repasa todos sus ataques en directo y explica cómo usa cada uno. Es un directo largo; los puntos de abajo son las partes prácticas, sin su clasificación.",
      fr: "Un joueur de Zelda sur Melee passe en revue tous ses coups en stream et explique comment il utilise chacun. C’est un long stream ; les points ci-dessous en sont les parties pratiques, sans son classement.",
      ja: "DXのゼルダ使いが配信で全技を解説し、それぞれの使い方を話す。長い配信なので、下は実用的な部分のみ（本人のランク付けは省略）。",
    },
    steps: [
      {
        when: { en: "In neutral", es: "En neutral", fr: "En neutre", ja: "立ち回り" },
        then: {
          en: "Jab is slow but very disjointed; he uses run-canceled jabs. Down-angled forward tilt breaks crouch cancel on low crouchers like Jigglypuff, Kirby and Sheik.",
          es: "El jab es lento pero con mucho alcance separado del cuerpo; él usa jabs cancelando la carrera. El tilt lateral inclinado hacia abajo rompe el agachado de quienes se agachan muy bajo, como Jigglypuff, Kirby y Sheik.",
          fr: "Le jab est lent mais très disjoint ; il utilise des jabs en annulant la course. Le tilt avant incliné vers le bas casse le crouch cancel des personnages qui s’accroupissent bas, comme Rondoudou, Kirby et Sheik.",
          ja: "弱は遅いが判定が体から離れている。走りをキャンセルして弱を出す。下向き横強はプリン・カービィ・シークなどしゃがみが低い相手のしゃがみキャンセルを崩せる。",
        },
        at: 186,
      },
      {
        when: { en: "Smash attacks", es: "Ataques smash", fr: "Attaques smash", ja: "スマッシュ攻撃" },
        then: {
          en: "Forward smash starts fast and has little end lag, so it’s hard to punish. Down smash comes out on frame 4, hits both sides and sends at a nasty angle: great for edgeguarding and getting people off you.",
          es: "El smash lateral sale rápido y tiene poco lag final, así que es difícil de castigar. El smash abajo sale en el fotograma 4, golpea a ambos lados y lanza con un ángulo muy malo para el rival: ideal para el edgeguard y para quitarte a la gente de encima.",
          fr: "Le smash avant démarre vite et a peu de lag de fin, donc il est dur à punir. Le smash bas sort à la frame 4, touche des deux côtés et envoie sous un angle vicieux : parfait pour l’edgeguard et pour te dégager.",
          ja: "横スマは発生が速く後隙が少ないので反撃されにくい。下スマは4フレーム発生で両側に当たり、嫌な角度に飛ばす。崖狩りにも、張り付かれた時の脱出にも。",
        },
        at: 837,
      },
      {
        when: { en: "Lightning kicks", es: "Patadas relámpago", fr: "Coups de pied éclair", ja: "稲妻キック" },
        then: {
          en: "Forward air and back air do 20% on the sweet spot. Back air is usually better because it’s 3 frames faster. Forward air hits slightly lower (better against Marth’s up-B at the ledge) and is the one for aerial interrupts on ledges and platforms.",
          es: "El aéreo delantero y el trasero hacen un 20 % en el punto dulce. El trasero suele ser mejor porque sale 3 fotogramas antes. El delantero golpea algo más bajo (mejor contra el arriba+B de Marth en el borde) y es el que se usa para interrumpir aéreos en bordes y plataformas.",
          fr: "Avant et arrière aérien font 20 % au sweet spot. L’arrière est généralement meilleur car il sort 3 frames plus tôt. L’avant touche un peu plus bas (mieux contre le haut+B de Marth au bord) et c’est celui des aerial interrupts sur bords et plateformes.",
          ja: "前空中と後ろ空中は芯で20％。後ろ空中は3フレーム速いので基本こちらが上。前空中はやや低くまで当たり（崖でのマルスの上Bに有効）、崖や台での空中攻撃キャンセル（エアリアルインタラプト）に使う。",
        },
        at: 1242,
      },
      {
        when: { en: "Edgeguarding spacies", es: "Edgeguard contra spacies", fr: "Edgeguard contre les spacies", ja: "スペーシーの崖狩り" },
        then: {
          en: "If Fox or Falco side-B low enough to dodge down smash, down tilt hits lower and catches them; follow it up, since it doesn’t kill by itself. Down tilt into up tilt is also a kill confirm on floaties.",
          es: "Si Fox o Falco hacen lateral+B tan bajo que esquivan el smash abajo, el tilt abajo golpea más bajo y los atrapa; sigue el ataque, porque por sí solo no mata. Tilt abajo a tilt arriba también es un remate contra flotantes.",
          fr: "Si Fox ou Falco font côté+B assez bas pour éviter le smash bas, le tilt bas touche plus bas et les attrape ; enchaîne, car il ne tue pas seul. Tilt bas vers tilt haut est aussi un kill confirm sur les flottants.",
          ja: "フォックスやファルコが下スマを避けるほど低く横Bしてきたら、より低く当たる下強で捕まえる。単体では倒せないので追撃を。下強から上強はふわふわ系への撃墜コンボにもなる。",
        },
        at: 633,
      },
    ],
    routine: {
      name: { en: "Zelda basics (Rambler)", es: "Bases de Zelda (Rambler)", fr: "Bases de Zelda (Rambler)", ja: "ゼルダの基礎（Rambler）" },
      blocks: [
        {
          title: { en: "Watch the lightning kick part", es: "Mira la parte de las patadas relámpago", fr: "Regarde la partie sur les coups de pied éclair", ja: "稲妻キックの部分を見る" },
          minutes: 5,
          note: { en: "From about 20:40. Rambler, January 2026.", es: "Desde el 20:40 aprox. Rambler, enero de 2026.", fr: "À partir d’environ 20:40. Rambler, janvier 2026.", ja: "20:40ごろから。Rambler、2026年1月。" },
          link: RAMBLER_ZELDA,
        },
        {
          title: { en: "Sweet-spot back air on a CPU", es: "Aéreo trasero en el punto dulce contra una CPU", fr: "Arrière aérien au sweet spot sur un ordinateur", ja: "CPUに後ろ空中を芯で当てる" },
          minutes: 4,
          count: true,
          note: { en: "J lightning kick, K weak hit or miss.", es: "J patada relámpago, K golpe débil o fallo.", fr: "J coup éclair, K coup faible ou raté.", ja: "J稲妻キック、K弱ヒットか空振り。" },
        },
        {
          title: { en: "Down smash a CPU coming to the ledge", es: "Smash abajo a una CPU que llega al borde", fr: "Smash bas sur un ordinateur qui revient au bord", ja: "崖に戻るCPUに下スマ" },
          minutes: 3,
          count: true,
          note: { en: "J hit, K miss.", es: "J acierto, K fallo.", fr: "J réussi, K raté.", ja: "J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: back air over forward air.", es: "Una pista: aéreo trasero antes que delantero.", fr: "Une consigne : arrière aérien plutôt qu’avant.", ja: "意識すること：前空中より後ろ空中。" },
        },
      ],
    },
  },
  {
    key: "biohazard-ness-guide",
    title: {
      en: "Ness: a Melee guide (BiohaZard)",
      es: "Ness: una guía de Melee (BiohaZard)",
      fr: "Ness : un guide Melee (BiohaZard)",
      ja: "ネス：DXガイド（BiohaZard）",
    },
    by: "BiohaZard",
    url: BIOHAZARD_NESS,
    posted: "2016-03-16",
    as: "ness",
    vs: null,
    about: {
      en: "A community player’s short Melee Ness guide: movement, the double jump cancel that drives his combos, edgeguards and his recovery. His matchup and stage opinions are left out.",
      es: "La breve guía de Ness en Melee de un jugador de la comunidad: movimiento, la cancelación del doble salto que mueve sus combos, edgeguard y su recuperación. Se omiten sus opiniones sobre enfrentamientos y escenarios.",
      fr: "Le court guide Ness sur Melee d’un joueur de la communauté : déplacement, l’annulation du double saut qui porte ses combos, edgeguards et son retour. Ses avis sur les matchups et les stages sont laissés de côté.",
      ja: "コミュニティのプレイヤーによるDXネスの短いガイド：移動、コンボの要となる2段ジャンプキャンセル、崖狩り、復帰。キャラ相性やステージの意見は省略。",
    },
    steps: [
      {
        when: { en: "Moving", es: "Moviéndote", fr: "Se déplacer", ja: "移動" },
        then: {
          en: "His dash dance is good for zoning and faking direction, and his wavedash goes a long way, into grabs or smash attacks.",
          es: "Su dash dance sirve para controlar el espacio y fingir dirección, y su wavedash recorre mucha distancia, hacia agarres o smashes.",
          fr: "Son dash dance est bon pour zoner et feinter la direction, et son wavedash va loin, vers des choppes ou des smashs.",
          ja: "ダッシュダンスは間合い管理や方向のフェイントに良く、ウェーブダッシュは距離が長くつかみやスマッシュにつなげやすい。",
        },
        at: 33,
      },
      {
        when: { en: "Double jump cancel", es: "Cancelación del doble salto", fr: "Annulation du double saut", ja: "2段ジャンプキャンセル" },
        then: {
          en: "Double jump, then do an aerial right away to cancel the rising jump. A double jump canceled up air pressures up close and starts combos; you can L-cancel it. Tapping up lightly as you wavedash adds a little distance too.",
          es: "Doble salto y haz un aéreo enseguida para cancelar el ascenso. El aéreo arriba con doble salto cancelado presiona de cerca y empieza combos; puedes hacerle L-cancel. Tocar arriba suavemente al hacer wavedash también da algo más de distancia.",
          fr: "Double saut, puis un aérien tout de suite pour annuler la montée. Le haut aérien en double saut annulé met la pression de près et lance des combos ; tu peux le L-cancel. Effleurer le haut pendant le wavedash ajoute aussi un peu de distance.",
          ja: "2段ジャンプしてすぐ空中攻撃を出し、上昇をキャンセル。2段ジャンプキャンセル上空中は近距離の固めとコンボ始動に使え、Lキャンセルも可能。ウェーブダッシュ時にスティックを軽く上に入れると少し距離が伸びる。",
        },
        at: 72,
      },
      {
        when: { en: "Edgeguarding", es: "Edgeguard", fr: "Edgeguard", ja: "崖狩り" },
        then: {
          en: "Double jump canceled up air and neutral air start edgeguards, and forward air offstage can be deadly. Down tilt at the ledge is a 50/50.",
          es: "El aéreo arriba y el aéreo neutro con doble salto cancelado empiezan el edgeguard, y el aéreo delantero fuera del escenario puede ser letal. El tilt abajo en el borde es un 50/50.",
          fr: "Le haut aérien et le neutre aérien en double saut annulé lancent les edgeguards, et l’avant aérien hors du terrain peut être mortel. Le tilt bas au bord est un 50/50.",
          ja: "2段ジャンプキャンセルの上空中や空Nで崖狩りを始め、場外での前空中は強力。崖での下強は五分五分の読み合い。",
        },
        at: 164,
      },
      {
        when: { en: "You grab them", es: "Los agarras", fr: "Tu les choppes", ja: "つかんだ" },
        then: {
          en: "Down throw at low percent links into follow-ups.",
          es: "El lanzamiento abajo con poco porcentaje enlaza con continuaciones.",
          fr: "Le lancer bas à bas pourcentage mène à des suites.",
          ja: "低％では下投げから追撃につながる。",
        },
        at: 230,
      },
      {
        when: { en: "Recovering", es: "Recuperándote", fr: "Revenir sur le terrain", ja: "復帰" },
        then: {
          en: "His recovery is one of the hardest in the game, so practice it. If it doesn’t work the first time, don’t give up on it.",
          es: "Su recuperación es de las más difíciles del juego, así que practícala. Si no sale la primera vez, no te rindas.",
          fr: "Son retour est parmi les plus durs du jeu, donc entraîne-le. Si ça ne marche pas la première fois, n’abandonne pas.",
          ja: "復帰はゲーム屈指の難しさなので練習する。一度でうまくいかなくても諦めない。",
        },
        at: 262,
      },
    ],
    routine: {
      name: { en: "Ness basics (BiohaZard)", es: "Bases de Ness (BiohaZard)", fr: "Bases de Ness (BiohaZard)", ja: "ネスの基礎（BiohaZard）" },
      blocks: [
        {
          title: { en: "Watch the guide", es: "Mira la guía", fr: "Regarde le guide", ja: "ガイドを見る" },
          minutes: 7,
          note: { en: "BiohaZard, March 2016.", es: "BiohaZard, marzo de 2016.", fr: "BiohaZard, mars 2016.", ja: "BiohaZard、2016年3月。" },
          link: BIOHAZARD_NESS,
        },
        {
          title: { en: "Recover from offstage", es: "Recupérate desde fuera del escenario", fr: "Reviens depuis le hors-terrain", ja: "場外から復帰" },
          minutes: 4,
          count: true,
          note: { en: "J made it back, K fell.", es: "J volviste, K caíste.", fr: "J revenu, K tombé.", ja: "J戻れた、K落ちた。" },
        },
        {
          title: { en: "Double jump canceled up air, L-canceled", es: "Aéreo arriba con doble salto cancelado y L-cancel", fr: "Haut aérien en double saut annulé, L-cancel", ja: "2段ジャンプキャンセル上空中＋Lキャンセル" },
          minutes: 3,
          count: true,
          note: { en: "J clean, K messed up.", es: "J limpio, K fallado.", fr: "J propre, K raté.", ja: "Jきれい、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: recover with a plan, not in a panic.", es: "Una pista: recupérate con un plan, sin pánico.", fr: "Une consigne : reviens avec un plan, pas dans la panique.", ja: "意識すること：慌てず計画的に復帰する。" },
        },
      ],
    },
  },
  {
    key: "rishi-young-link-major",
    title: {
      en: "Young Link: bombs, boomerang and rushdown (Rishi)",
      es: "Joven Link: bombas, bumerán y ataque directo (Rishi)",
      fr: "Link enfant : bombes, boomerang et rushdown (Rishi)",
      ja: "こどもリンク：爆弾・ブーメラン・攻め（Rishi）",
    },
    by: "Rishi",
    url: RISHI_YOUNG_LINK,
    posted: "2020-05-22",
    as: "young-link",
    vs: null,
    about: {
      en: "Rishi breaks down how Young Link’s three projectiles control space so he can play as a rushdown character, not just keep away. His tier opinions are left out.",
      es: "Rishi explica cómo los tres proyectiles de Joven Link controlan el espacio para que juegue como personaje de ataque directo, no solo a distancia. Se omiten sus opiniones de tier.",
      fr: "Rishi explique comment les trois projectiles de Link enfant contrôlent l’espace pour qu’il joue en rushdown, pas seulement à distance. Ses avis de tier sont laissés de côté.",
      ja: "Rishiが、こどもリンクの3つの飛び道具で場を制し、逃げだけでなく攻めのキャラとして戦う方法を解説。ティアの意見は省略。",
    },
    steps: [
      {
        when: { en: "Holding a bomb", es: "Con una bomba en la mano", fr: "Avec une bombe en main", ja: "爆弾を持っている" },
        then: {
          en: "The bomb is the center of his neutral: if they jump into it you get a free follow-up, and if they stay grounded and crouch cancel they eat the damage. Pull a new one at the ledge or on a platform when you need it.",
          es: "La bomba es el centro de su neutral: si saltan hacia ella tienes una continuación gratis, y si se quedan en el suelo agachados se comen el daño. Saca otra en el borde o en una plataforma cuando la necesites.",
          fr: "La bombe est le cœur de son neutre : s’ils sautent dedans tu as une suite gratuite, et s’ils restent au sol en crouch cancel ils prennent les dégâts. Ressors-en une au bord ou sur une plateforme quand il le faut.",
          ja: "爆弾が立ち回りの中心。跳んで当たれば追撃確定、地上でしゃがみキャンセルしてもダメージは入る。必要なら崖や台で新しく取り出す。",
        },
        at: 89,
      },
      {
        when: { en: "Dash dancing with a bomb", es: "Haciendo dash dance con bomba", fr: "En dash dance avec une bombe", ja: "爆弾を持ってダッシュダンス" },
        then: {
          en: "Pivot toss: flick the stick back during the initial dash to pivot, then throw. Also practice jump tosses (more distance) and run-cancel tosses (chase or retreat while covering yourself).",
          es: "Lanzamiento en pivote: mueve el stick hacia atrás durante el inicio de la carrera para pivotar y luego lanza. Practica también lanzamientos con salto (más distancia) y cancelando la carrera (perseguir o retirarte cubriéndote).",
          fr: "Lancer en pivot : donne un coup de stick en arrière pendant le début du dash pour pivoter, puis lance. Entraîne aussi les lancers en saut (plus de distance) et en annulant la course (poursuivre ou reculer en te couvrant).",
          ja: "ピボット投げ：ダッシュ初動でスティックを後ろに弾いて振り向き、そこで投げる。ジャンプ投げ（飛距離）と走りキャンセル投げ（追う・下がりながら援護）も練習。",
        },
        at: 170,
      },
      {
        when: { en: "Boomerang and fire arrow", es: "Bumerán y flecha de fuego", fr: "Boomerang et flèche de feu", ja: "ブーメランと炎の矢" },
        then: {
          en: "Vary boomerang distance and angle it steeply up to punish jumps away from bombs. Fox and Falco can kick through it, so mix in bombs, which beat aerials.",
          es: "Varía la distancia del bumerán y lánzalo muy hacia arriba para castigar saltos que huyen de las bombas. Fox y Falco pueden atravesarlo con patadas, así que mezcla bombas, que ganan a los aéreos.",
          fr: "Varie la distance du boomerang et oriente-le très haut pour punir les sauts qui fuient les bombes. Fox et Falco peuvent le traverser au coup de pied, donc mélange avec des bombes, qui battent les aériens.",
          ja: "ブーメランは距離を変え、急角度で上に投げて爆弾から跳んで逃げる相手を狩る。フォックスやファルコは蹴りで潰せるので、空中攻撃に勝つ爆弾を混ぜる。",
        },
        at: 259,
      },
      {
        when: { en: "Getting in", es: "Entrando", fr: "Rentrer dedans", ja: "攻め込む" },
        then: {
          en: "Projectiles open a lane to approach. Forward air is +0 on shield and late neutral air −2, and his grounded moves are hard to punish up close. Short hop back air, then double jump to threaten another aerial or pull a bomb.",
          es: "Los proyectiles abren un camino para acercarte. El aéreo delantero es +0 en escudo y el aéreo neutro tardío −2, y sus ataques en suelo son difíciles de castigar de cerca. Salto corto con aéreo trasero y luego doble salto para amenazar otro aéreo o sacar una bomba.",
          fr: "Les projectiles ouvrent la voie pour approcher. L’avant aérien est +0 sur bouclier et le neutre aérien tardif −2, et ses coups au sol sont durs à punir de près. Petit saut arrière aérien, puis double saut pour menacer un autre aérien ou sortir une bombe.",
          ja: "飛び道具で接近の道を作る。前空中はガード+0、遅め空Nは−2で、地上技も密着で反撃されにくい。小ジャンプ後ろ空中から2段ジャンプで次の空中攻撃を見せるか爆弾を取る。",
        },
        at: 360,
      },
      {
        when: { en: "On the back foot", es: "A la defensiva", fr: "Sur la défensive", ja: "押し込まれた" },
        then: {
          en: "Neutral air is the fast out-of-shield option; with a bomb, toss it out of shield. Against Marth or Falcon, take the top platform and rain bombs down, or go to the ledge and get back on with a ledgedash.",
          es: "El aéreo neutro es la opción rápida desde escudo; con bomba, lánzala desde el escudo. Contra Marth o Falcon, sube a la plataforma superior y lanza bombas, o ve al borde y vuelve con un ledgedash.",
          fr: "Le neutre aérien est l’option rapide hors bouclier ; avec une bombe, lance-la hors bouclier. Contre Marth ou Falcon, prends la plateforme du haut et fais pleuvoir les bombes, ou va au bord et reviens en ledgedash.",
          ja: "ガードからは素早い空Nが基本。爆弾があればガードから投げる。マルスやファルコン相手には上の台から爆弾を落とすか、崖に降りて崖ダッシュで戻る。",
        },
        at: 457,
      },
    ],
    routine: {
      name: { en: "Young Link bombs (Rishi)", es: "Bombas de Joven Link (Rishi)", fr: "Bombes de Link enfant (Rishi)", ja: "こどもリンクの爆弾（Rishi）" },
      blocks: [
        {
          title: { en: "Watch Rishi’s breakdown", es: "Mira el análisis de Rishi", fr: "Regarde l’analyse de Rishi", ja: "Rishiの解説を見る" },
          minutes: 10,
          note: { en: "Rishi, May 2020.", es: "Rishi, mayo de 2020.", fr: "Rishi, mai 2020.", ja: "Rishi、2020年5月。" },
          link: RISHI_YOUNG_LINK,
        },
        {
          title: { en: "Pivot bomb toss from a dash dance", es: "Lanzamiento de bomba en pivote desde dash dance", fr: "Lancer de bombe en pivot depuis un dash dance", ja: "ダッシュダンスからピボット爆弾投げ" },
          minutes: 4,
          count: true,
          note: { en: "J clean toss, K ran or dropped it.", es: "J lanzamiento limpio, K corriste o la soltaste.", fr: "J lancer propre, K couru ou lâchée.", ja: "Jきれいに投げた、K走った・落とした。" },
        },
        {
          title: { en: "Ledgedash and pull a bomb", es: "Ledgedash y saca una bomba", fr: "Ledgedash et sors une bombe", ja: "崖ダッシュして爆弾を取る" },
          minutes: 3,
          count: true,
          note: { en: "J made it, K missed.", es: "J salió, K fallo.", fr: "J réussi, K raté.", ja: "J成功、K失敗。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: always have a bomb out.", es: "Una pista: ten siempre una bomba fuera.", fr: "Une consigne : aie toujours une bombe en main.", ja: "意識すること：常に爆弾を持つ。" },
        },
      ],
    },
  },
  {
    key: "walt-aklo-link",
    title: {
      en: "Link: bombs, stale up-B and patience (turndownforwalt with Aklo)",
      es: "Link: bombas, arriba+B gastado y paciencia (turndownforwalt con Aklo)",
      fr: "Link : bombes, haut+B usé et patience (turndownforwalt avec Aklo)",
      ja: "リンク：爆弾・ワンパ上B・忍耐（turndownforwalt＆Aklo）",
    },
    by: "turndownforwalt",
    url: WALT_LINK,
    posted: "2024-09-21",
    as: "link",
    vs: null,
    about: {
      en: "A video essay on Melee Link built around Aklo, the top active Link, and his sets against Marth. It explains how bombs work, why landing up-B can cost you the bomb jump, and how Aklo plays. Tier talk is left out.",
      es: "Un vídeo ensayo sobre Link en Melee centrado en Aklo, el mejor Link en activo, y sus sets contra Marth. Explica cómo funcionan las bombas, por qué acertar el arriba+B puede costarte el salto bomba y cómo juega Aklo. Se omite la charla de tiers.",
      fr: "Un essai vidéo sur Link dans Melee autour d’Aklo, le meilleur Link en activité, et de ses sets contre Marth. Il explique le fonctionnement des bombes, pourquoi toucher avec haut+B peut te coûter le bomb jump, et comment Aklo joue. Les discussions de tier sont laissées de côté.",
      ja: "現役トップのリンク使いAkloとマルス戦を軸にしたDXリンクの解説動画。爆弾の仕組み、上Bを当てると爆弾ジャンプが使えなくなる理由、Akloの戦い方。ティアの話は省略。",
    },
    steps: [
      {
        when: { en: "Throwing bombs", es: "Lanzando bombas", fr: "Lancer des bombes", ja: "爆弾を投げる" },
        then: {
          en: "A bomb explodes when it touches a character, hits a surface fast enough, or is hit by an attack doing 6% or more; otherwise it blows up after about 5 seconds. Crouching puts Link’s shield up and blocks projectiles, including a bomb sent back at you.",
          es: "Una bomba explota al tocar a un personaje, al chocar con una superficie con suficiente velocidad o al recibir un ataque de un 6 % o más; si no, explota a los 5 segundos aprox. Agacharte pone el escudo de Link y bloquea proyectiles, incluida una bomba que te devuelvan.",
          fr: "Une bombe explose au contact d’un personnage, en touchant une surface assez vite, ou sous une attaque de 6 % ou plus ; sinon elle saute au bout d’environ 5 secondes. S’accroupir lève le bouclier de Link et bloque les projectiles, y compris une bombe renvoyée.",
          ja: "爆弾はキャラに触れる、一定以上の速さで地形に当たる、6％以上の攻撃を受けると爆発し、それ以外は約5秒で爆発。しゃがむとリンクの盾が飛び道具を防ぎ、跳ね返された爆弾も止められる。",
        },
        at: 396,
      },
      {
        when: { en: "Planning a bomb jump", es: "Preparando un salto bomba", fr: "Préparer un bomb jump", ja: "爆弾ジャンプを考える" },
        then: {
          en: "The bomb jump needs up-B’s last hit to do 6%, which it only does fresh. If up-B has hit someone this stock it’s stale and the bomb won’t explode, so Aklo avoids using up-B when he may need the bomb jump. Without it, Z-drop the bomb and back air it (7% per hit).",
          es: "El salto bomba necesita que el último golpe del arriba+B haga un 6 %, cosa que solo hace sin gastar. Si el arriba+B ya golpeó a alguien en esta vida, está gastado y la bomba no explota, así que Aklo evita usarlo cuando puede necesitar el salto bomba. Sin él, suelta la bomba con Z y golpéala con aéreo trasero (7 % por golpe).",
          fr: "Le bomb jump exige que le dernier coup de haut+B fasse 6 %, ce qu’il ne fait que frais. Si haut+B a touché quelqu’un pendant ce stock, il est usé et la bombe n’explose pas, donc Aklo évite haut+B quand il pourrait avoir besoin du bomb jump. Sinon, lâche la bombe avec Z et frappe-la en arrière aérien (7 % par coup).",
          ja: "爆弾ジャンプには上Bの最終段で6％必要で、それはワンパ補正がない時だけ。このストックで上Bを誰かに当てていると爆弾が爆発しないので、Akloは爆弾ジャンプが要りそうな時は上Bを使わない。使えない時はZで爆弾を落とし、後ろ空中（1段7％）で爆発させる。",
        },
        at: 442,
      },
      {
        when: { en: "They go for a grab", es: "Van a por un agarre", fr: "Ils tentent une choppe", ja: "相手がつかみに来る" },
        then: {
          en: "Link’s spot dodge is tied for the fastest in the game (22 frames). Against a Marth grab on the same frame you get 8 frames of advantage, enough for jab (frame 6) but not up-B (frame 8).",
          es: "La esquiva en el sitio de Link empata como la más rápida del juego (22 fotogramas). Contra un agarre de Marth en el mismo fotograma tienes 8 de ventaja, suficiente para el jab (fotograma 6) pero no para el arriba+B (fotograma 8).",
          fr: "L’esquive sur place de Link est à égalité la plus rapide du jeu (22 frames). Contre une choppe de Marth à la même frame tu as 8 frames d’avance, assez pour le jab (frame 6) mais pas haut+B (frame 8).",
          ja: "リンクのその場回避はゲーム最速タイ（22F）。同じフレームのマルスのつかみに対して8F有利で、弱（6F）は間に合うが上B（8F）は相打ち。",
        },
        at: 827,
      },
      {
        when: { en: "Neutral air", es: "Aéreo neutro", fr: "Neutre aérien", ja: "空N" },
        then: {
          en: "His fastest move, and its hitbox stays out longer than the animation shows, but it’s weak: use it to connect (neutral air to neutral air) or as a falling edgeguard, knowing that deep offstage is a hard commitment.",
          es: "Su ataque más rápido, y su hitbox dura más de lo que muestra la animación, pero es débil: úsalo para enlazar (aéreo neutro a aéreo neutro) o como edgeguard cayendo, sabiendo que ir muy fuera es comprometerte mucho.",
          fr: "Son coup le plus rapide, et sa hitbox reste plus longtemps que l’animation, mais il est faible : utilise-le pour enchaîner (neutre aérien vers neutre aérien) ou en edgeguard en chute, sachant qu’aller loin hors du terrain engage beaucoup.",
          ja: "最速の技で、判定はモーションより長く残るが威力は低い。つなぎ（空N→空N）や落下しながらの崖狩りに。深い場外まで行くのは大きなリスク。",
        },
        at: 805,
      },
      {
        when: { en: "Ahead, or even", es: "Ganando o igualados", fr: "Devant ou à égalité", ja: "リード中・五分" },
        then: {
          en: "Aklo’s approach against Marth: hold center stage and win neutral again and again. If something isn’t guaranteed and could lose you a stock, don’t take it; comebacks are hard with Link.",
          es: "El enfoque de Aklo contra Marth: mantén el centro y gana el neutral una y otra vez. Si algo no está garantizado y puede costarte una vida, no lo hagas; remontar con Link es difícil.",
          fr: "L’approche d’Aklo contre Marth : garde le centre et gagne le neutre encore et encore. Si quelque chose n’est pas garanti et peut te coûter un stock, ne le tente pas ; les remontées sont dures avec Link.",
          ja: "Akloのマルス戦の考え方：中央を保ち、立ち回りで何度も勝つ。確定でなくストックを失いうる行動はしない。リンクは逆転が難しい。",
        },
        at: 880,
      },
    ],
    routine: {
      name: { en: "Link bombs and recovery (Aklo)", es: "Bombas y recuperación de Link (Aklo)", fr: "Bombes et retour de Link (Aklo)", ja: "リンクの爆弾と復帰（Aklo）" },
      blocks: [
        {
          title: { en: "Watch the bomb and up-B part", es: "Mira la parte de bombas y arriba+B", fr: "Regarde la partie bombes et haut+B", ja: "爆弾と上Bの部分を見る" },
          minutes: 5,
          note: { en: "From about 6:20. turndownforwalt, September 2024.", es: "Desde el 6:20 aprox. turndownforwalt, septiembre de 2024.", fr: "À partir d’environ 6:20. turndownforwalt, septembre 2024.", ja: "6:20ごろから。turndownforwalt、2024年9月。" },
          link: WALT_LINK,
        },
        {
          title: { en: "Bomb jump from offstage", es: "Salto bomba desde fuera", fr: "Bomb jump depuis le vide", ja: "場外から爆弾ジャンプ" },
          minutes: 4,
          count: true,
          note: { en: "J exploded, K didn’t.", es: "J explotó, K no.", fr: "J explosé, K non.", ja: "J爆発した、Kしなかった。" },
        },
        {
          title: { en: "Spot dodge a CPU grab, then jab", es: "Esquiva en el sitio un agarre de la CPU y jab", fr: "Esquive sur place une choppe de l’ordinateur, puis jab", ja: "CPUのつかみをその場回避→弱" },
          minutes: 3,
          count: true,
          note: { en: "J punished, K too late.", es: "J castigado, K tarde.", fr: "J puni, K trop tard.", ja: "J反撃成功、K遅れた。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: no up-B on the ground if you might need the bomb jump.", es: "Una pista: nada de arriba+B en el suelo si puedes necesitar el salto bomba.", fr: "Une consigne : pas de haut+B au sol si tu peux avoir besoin du bomb jump.", ja: "意識すること：爆弾ジャンプが要りそうなら地上で上Bを当てない。" },
        },
      ],
    },
  },
  {
    key: "bigyellow-game-and-watch",
    title: {
      en: "Mr. Game & Watch: his kit, move by move (Big Yellow)",
      es: "Mr. Game & Watch: su kit, ataque por ataque (Big Yellow)",
      fr: "Mr. Game & Watch : son kit, coup par coup (Big Yellow)",
      ja: "Mr.ゲーム＆ウォッチ：技を一つずつ（Big Yellow）",
    },
    by: "Big Yellow",
    url: BIGYELLOW_GNW,
    posted: "2021-12-29",
    as: "mr-game-and-watch",
    vs: null,
    about: {
      en: "A long breakdown of Melee Mr. Game & Watch’s moves with frame data: what’s strong, what’s weak and the odd quirks. The points below are the parts you can practice; his tier talk is left out.",
      es: "Un análisis largo de los ataques de Mr. Game & Watch en Melee con datos de fotogramas: lo fuerte, lo débil y sus rarezas. Los puntos de abajo son lo que puedes practicar; se omite su charla de tiers.",
      fr: "Une longue analyse des coups de Mr. Game & Watch dans Melee avec les frames : le fort, le faible et les bizarreries. Les points ci-dessous sont ce que tu peux entraîner ; ses avis de tier sont laissés de côté.",
      ja: "DXのMr.ゲーム＆ウォッチの技をフレームデータ付きで詳しく解説：強い技、弱い技、妙な仕様。下は練習できる部分のみ（ティアの話は省略）。",
    },
    steps: [
      {
        when: { en: "Up close", es: "De cerca", fr: "Au contact", ja: "近距離" },
        then: {
          en: "Jab is frame 4 with good range and fairly safe on shield: a strong pressure tool. Down tilt (frame 6, disjointed) is a combo starter and kills floaties early.",
          es: "El jab sale en el fotograma 4 con buen alcance y es bastante seguro en escudo: una gran herramienta de presión. El tilt abajo (fotograma 6, separado del cuerpo) empieza combos y mata pronto a los flotantes.",
          fr: "Le jab sort frame 4 avec une bonne portée et est assez sûr sur bouclier : un excellent outil de pression. Le tilt bas (frame 6, disjoint) lance des combos et tue tôt les flottants.",
          ja: "弱は4F発生でリーチがありガードされても比較的安全。固めの主力。下強（6F、判定が離れている）はコンボ始動で、ふわふわ系を早く撃墜できる。",
        },
        at: 161,
      },
      {
        when: { en: "Aerials and L-canceling", es: "Aéreos y L-cancel", fr: "Aériens et L-cancel", ja: "空中攻撃とLキャンセル" },
        then: {
          en: "Only forward air and down air can be L-canceled; neutral, back and up air count as specials. Forward air is disjointed and can be as safe as −3. Down air lasts frames 12–38 and has a landing hit, so it’s safe even on a high shield hit.",
          es: "Solo el aéreo delantero y el aéreo abajo admiten L-cancel; el neutro, el trasero y el de arriba cuentan como especiales. El delantero tiene alcance separado y puede ser tan seguro como −3. El aéreo abajo dura del fotograma 12 al 38 y tiene golpe al aterrizar, así que es seguro incluso si golpea alto en el escudo.",
          fr: "Seuls l’avant aérien et le bas aérien se L-cancel ; neutre, arrière et haut aérien comptent comme des spéciales. L’avant aérien est disjoint et peut être aussi sûr que −3. Le bas aérien dure des frames 12 à 38 et a un coup à l’atterrissage, donc il est sûr même touché haut sur le bouclier.",
          ja: "Lキャンセルできるのは前空中と下空中だけ（空N・後ろ空中・上空中は必殺技扱い）。前空中は判定が離れていて−3まで安全にできる。下空中は12〜38Fと長く着地攻撃もあるので、ガードの高い位置に当てても安全。",
        },
        at: 513,
      },
      {
        when: { en: "Opponent on a platform or crouching", es: "Rival en plataforma o agachado", fr: "Adversaire sur plateforme ou accroupi", ja: "相手が台上・しゃがみ" },
        then: {
          en: "Neutral air is his strongest aerial with a huge disjointed hitbox that stays strong all 9 active frames, so it covers platforms well. Back air is one of his best answers to crouch canceling.",
          es: "El aéreo neutro es su aéreo más fuerte, con un hitbox enorme y separado que mantiene la fuerza los 9 fotogramas activos, así que cubre bien las plataformas. El aéreo trasero es una de sus mejores respuestas al agachado.",
          fr: "Le neutre aérien est son aérien le plus fort, avec une énorme hitbox disjointe qui garde sa force sur les 9 frames actives, donc il couvre bien les plateformes. L’arrière aérien est l’une de ses meilleures réponses au crouch cancel.",
          ja: "空Nは最強の空中攻撃で、判定が大きく離れ9Fの持続中ずっと強いので台の上を制しやすい。後ろ空中はしゃがみキャンセル対策の有力な手段。",
        },
        at: 705,
      },
      {
        when: { en: "Grabbing", es: "Agarrando", fr: "Choppes", ja: "つかみ" },
        then: {
          en: "Use jump-canceled grabs: standing grab is frame 6, dash grab is slower with more end lag. Against spacies and Falcon, up throw chains at very low percent and down throw at mid percent, but reacting to their DI is hard, so a combo can be the better choice.",
          es: "Usa agarres cancelando el salto: el agarre normal sale en el fotograma 6; el agarre en carrera es más lento y con más lag. Contra spacies y Falcon, el lanzamiento arriba encadena con muy poco porcentaje y el lanzamiento abajo con porcentaje medio, pero reaccionar a su DI es difícil, así que un combo puede ser mejor.",
          fr: "Utilise des choppes en annulant le saut : la choppe debout sort frame 6, la choppe en course est plus lente et plus lourde. Contre les spacies et Falcon, le lancer haut enchaîne à très bas pourcentage et le lancer bas à pourcentage moyen, mais réagir à leur DI est dur, donc un combo peut être plus rentable.",
          ja: "ジャンプキャンセルつかみを使う（その場つかみ6F、ダッシュつかみは遅く後隙も大きい）。スペーシーとファルコンには極低％で上投げ、中％で下投げのつかみ連があるが、ずらしへの反応は難しいのでコンボを選ぶのも手。",
        },
        at: 875,
      },
    ],
    routine: {
      name: { en: "Game & Watch basics (Big Yellow)", es: "Bases de Game & Watch (Big Yellow)", fr: "Bases de Game & Watch (Big Yellow)", ja: "ゲーム＆ウォッチの基礎（Big Yellow）" },
      blocks: [
        {
          title: { en: "Watch the aerials part", es: "Mira la parte de los aéreos", fr: "Regarde la partie sur les aériens", ja: "空中攻撃の部分を見る" },
          minutes: 6,
          note: { en: "From about 8:30. Big Yellow, December 2021.", es: "Desde el 8:30 aprox. Big Yellow, diciembre de 2021.", fr: "À partir d’environ 8:30. Big Yellow, décembre 2021.", ja: "8:30ごろから。Big Yellow、2021年12月。" },
          link: BIGYELLOW_GNW,
        },
        {
          title: { en: "Full hop down air, L-canceled", es: "Salto completo con aéreo abajo y L-cancel", fr: "Grand saut bas aérien, L-cancel", ja: "大ジャンプ下空中＋Lキャンセル" },
          minutes: 3,
          count: true,
          note: { en: "J actionable before landing, K not.", es: "J actuaste antes de aterrizar, K no.", fr: "J actionnable avant l’atterrissage, K non.", ja: "J着地前に動けた、K動けなかった。" },
        },
        {
          title: { en: "Jump-canceled grab", es: "Agarre cancelando el salto", fr: "Choppe en annulant le saut", ja: "ジャンプキャンセルつかみ" },
          minutes: 3,
          count: true,
          note: { en: "J standing-grab animation, K jumped or dash-grabbed.", es: "J animación de agarre normal, K saltaste o agarraste en carrera.", fr: "J animation de choppe debout, K sauté ou choppe en course.", ja: "Jその場つかみの動き、Kジャンプした・ダッシュつかみ。" },
        },
        {
          title: { en: "Play", es: "Juega", fr: "Joue", ja: "対戦" },
          minutes: 0,
          link: "/play",
          note: { en: "One cue: jab and down tilt up close.", es: "Una pista: jab y tilt abajo de cerca.", fr: "Une consigne : jab et tilt bas au contact.", ja: "意識すること：近距離は弱と下強。" },
        },
      ],
    },
  },
];

/** A guide's routine as the player's own (in their language), ready to save. */
export function guideRoutine(g: Guide, lang: Lang, id: () => string): { id: string; name: string; blocks: Block[] } {
  return {
    id: id(),
    name: g.routine.name[lang],
    blocks: g.routine.blocks.map((b) => ({ id: id(), title: b.title[lang], minutes: b.minutes, note: b.note[lang], link: b.link ?? "", count: b.count === true })),
  };
}
