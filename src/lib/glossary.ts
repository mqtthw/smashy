// Smash terms & tech (round 914, Matthew: "a whole expanded page for smash terms & tech"). The words stay
// as players say them, in every language; the meanings are translated (people.gl.<id>, and people.new.w.*
// for the tournament words that started on the New players page). Plain facts about the games and how
// tournaments work, not advice.
//
// `id` is also the term's hashtag: a short clip posted with it (e.g. #wavedash) can become the looping
// clip beside the term (see clipCards.ts).
//
// Round 1182 (Matthew, after a player's post that Melee knowledge is scattered: "expand the melee glossary"): the
// Melee side grew from 9 terms to 63, in five more groups. Each new meaning was written from the opening of the
// term's SmashWiki page (read through its API, nothing from memory); `wiki` is that page's title and the page links
// to it. To add a term: read its page, add it here with the page's title, and add people.gl.<id> in all four languages.
import type { MessageKey } from "./i18n/core";

/** `label`: only for Smashy's own words, which the site translates (the Smash words stay as players say them). */
export type Term = { id: string; term: string; key: MessageKey; wiki?: string; label?: MessageKey };
export type TermGroup = { id: "tournament" | "basics" | "smash64" | "melee" | "meleemove" | "meleedefence" | "meleeledge" | "meleepressure" | "meleechars" | "brawl" | "smash4" | "ultimate" | "smashy"; title: MessageKey; terms: Term[] };

const gl = (id: string, term: string, wiki?: string): Term => ({ id, term, key: `people.gl.${id}` as MessageKey, ...(wiki ? { wiki } : {}) });
/** A term's SmashWiki page, where its meaning was read. */
export const wikiUrl = (page: string) => `https://www.ssbwiki.com/${encodeURIComponent(page.replace(/ /g, "_"))}`;
const w = (id: string, term: string, key: string): Term => ({ id, term, key: `people.new.w.${key}` as MessageKey });

export const GLOSSARY: TermGroup[] = [
  {
    id: "tournament",
    title: "people.gl.g.tournament",
    terms: [
      w("local", "Local", "local"),
      w("major", "Major", "major"),
      w("bracket", "Bracket", "bracket"),
      w("doubleelim", "Double elimination", "double"),
      w("set", "Set", "set"),
      w("seed", "Seed", "seed"),
      w("pools", "Pools", "pools"),
      w("friendlies", "Friendlies", "friendlies"),
      w("main", "Main", "main"),
      w("to", "TO", "to"),
      w("dq", "DQ", "dq"),
      w("netplay", "Netplay", "netplay"),
      gl("ruleset", "Ruleset"),
      gl("stagestrike", "Stage striking"),
      gl("counterpick", "Counterpick"),
      gl("ditto", "Ditto"),
      gl("johns", "Johns"),
    ],
  },
  {
    id: "basics",
    title: "people.gl.g.basics",
    terms: [
      w("stock", "Stock", "stock"),
      gl("percent", "Percent"),
      gl("knockback", "Knockback"),
      gl("blastzone", "Blast zone"),
      gl("sd", "SD"),
      gl("recovery", "Recovery"),
      gl("ledge", "Ledge"),
      gl("edgeguard", "Edgeguard"),
      gl("gimp", "Gimp"),
      gl("shield", "Shield"),
      gl("grab", "Grab"),
      gl("tilt", "Tilt"),
      gl("smashattack", "Smash attack"),
      gl("aerial", "Aerial"),
      gl("special", "Special"),
      gl("shorthop", "Short hop"),
      gl("fastfall", "Fast fall"),
      gl("airdodge", "Air dodge"),
      gl("spotdodge", "Spot dodge"),
      gl("tech", "Tech"),
      gl("di", "DI"),
      gl("neutral", "Neutral"),
      gl("spacing", "Spacing"),
      gl("combo", "Combo"),
      gl("punish", "Punish"),
      gl("outofshield", "Out of shield"),
      gl("hitbox", "Hitbox"),
      gl("framedata", "Frame data"),
      gl("armor", "Armor", "Armor"),
      gl("counter", "Counter", "Counterattack"),
      gl("reflect", "Reflect", "Reflection"),
      gl("stagehazard", "Stage hazard", "Stage hazard"),
      gl("suddendeath", "Sudden Death", "Sudden Death"),
    ],
  },
  {
    // Round 1190: each meaning from the opening of its SmashWiki page, as round 1182 did for Melee.
    id: "smash64",
    title: "people.gl.g.smash64",
    terms: [
      gl("zcancel", "Z-cancel", "L-canceling"),
      gl("jabgrab", "Jab grab", "Jab grab"),
      gl("sbj", "SBJ", "Shield break jump"),
      gl("djcc", "DJCC", "Double jump cancel counter"),
      gl("itt", "ITT", "Infinite throw trap"),
      gl("tauntcancel", "Taunt cancel", "Taunt canceling"),
      gl("onepgame", "1P Game", "1P Game"),
      gl("masterhand", "Master Hand", "Master Hand"),
      gl("polygonteam", "Fighting Polygon Team", "Fighting Polygon Team"),
      gl("breaktargets", "Break the Targets", "Target Smash!"),
      gl("boardplatforms", "Board the Platforms", "Board the Platforms"),
      gl("hyrulecastle", "Hyrule Castle", "Hyrule Castle"),
      gl("dreamland", "Dream Land", "Dream Land"),
      gl("smashremix", "Smash Remix", "Smash Remix"),
      gl("nineteenxx", "19XXTE", "19XXTE"),
    ],
  },
  {
    id: "melee",
    title: "people.gl.g.melee",
    terms: [
      gl("lcancel", "L-cancel", "L-canceling"),
      gl("shffl", "SHFFL", "Short hop fast fall L-cancel"),
      gl("wavedash", "Wavedash", "Wavedash"),
      gl("dashdance", "Dash dance", "Dashdance"),
      gl("crouchcancel", "Crouch cancel", "Crouch cancel"),
      gl("shielddrop", "Shield drop", "Shield drop"),
      gl("ledgedash", "Ledgedash", "Ledgedash"),
      gl("techchase", "Tech chase", "Tech-chasing"),
      gl("chaingrab", "Chaingrab", "Chain grab"),
    ],
  },
  {
    id: "meleemove",
    title: "people.gl.g.meleemove",
    terms: [
      gl("waveland", "Waveland", "Wavedash"),
      gl("moonwalk", "Moonwalk", "Moonwalk"),
      gl("pivot", "Pivot", "Pivoting"),
      gl("foxtrot", "Foxtrot", "Fox-trotting"),
      gl("jumpcancel", "Jump cancel", "Jump-canceling"),
      gl("jcgrab", "JC grab", "Jump-canceled grab"),
      gl("boostgrab", "Boost grab", "Boost grab"),
      gl("edgecancel", "Edge cancel", "Ledge-canceling"),
      gl("walljump", "Wall jump", "Wall jump"),
      gl("autocancel", "Auto-cancel", "Auto-canceling"),
      gl("iasa", "IASA", "Interruptibility"),
    ],
  },
  {
    id: "meleedefence",
    title: "people.gl.g.meleedefence",
    terms: [
      gl("powershield", "Powershield", "Perfect shield"),
      gl("lightshield", "Light shield", "Shield"),
      gl("shieldgrab", "Shield grab", "Shield grab"),
      gl("shieldpoke", "Shield poke", "Shield poke"),
      gl("shieldstun", "Shieldstun", "Shieldstun"),
      gl("hitstun", "Hitstun", "Hitstun"),
      gl("hitlag", "Hitlag", "Hitlag"),
      gl("sdi", "SDI", "Smash directional influence"),
      gl("asdi", "ASDI", "Smash directional influence"),
      gl("amsahtech", "Amsah tech", "Tech"),
      gl("meteorcancel", "Meteor cancel", "Meteor smash"),
      gl("intangible", "Intangible", "Intangibility"),
      gl("invincible", "Invincible", "Invincibility"),
      gl("tumble", "Tumble", "Tumbling"),
      gl("stalemoves", "Stale moves", "Stale Moves"),
      gl("portpriority", "Port priority", "Port priority"),
      gl("phantomhit", "Phantom hit", "Glancing blow"),
      gl("clank", "Clank", "Priority"),
    ],
  },
  {
    id: "meleeledge",
    title: "people.gl.g.meleeledge",
    terms: [
      gl("edgehog", "Edgehog", "Edgehogging"),
      gl("ledgestall", "Ledgestall", "Ledgestall"),
      gl("planking", "Planking", "Planking"),
      gl("meteorsmash", "Meteor smash", "Meteor smash"),
      gl("spike", "Spike", "Spike"),
      gl("semispike", "Semi-spike", "Semi-spike"),
      gl("sharking", "Sharking", "Sharking"),
    ],
  },
  {
    id: "meleepressure",
    title: "people.gl.g.meleepressure",
    terms: [
      gl("sweetspot", "Sweet spot", "Sweet spot (hitbox)"),
      gl("sexkick", "Sex kick", "Sex kick"),
      gl("infinite", "Infinite", "Infinite"),
      gl("zerotodeath", "Zero-to-death", "Zero-to-death combo"),
      gl("camping", "Camping", "Camping"),
    ],
  },
  {
    id: "meleechars",
    title: "people.gl.g.meleechars",
    terms: [
      gl("spacie", "Spacie", "Spacie"),
      gl("waveshine", "Waveshine", "Waveshine"),
      gl("multishine", "Multishine", "Reflector (Fox)"),
      gl("pillaring", "Pillaring", "Pillaring"),
      gl("shl", "SHL", "Short hop laser"),
      gl("shinespike", "Shine spike", "Shine spike"),
      gl("wobbling", "Wobbling", "Wobbling"),
      gl("desync", "Desync", "Desyncing"),
      gl("wallofpain", "Wall of pain", "Wall of pain"),
      gl("djc", "DJC", "Double jump cancel"),
      gl("gentleman", "Gentleman", "Gentleman"),
      gl("kencombo", "Ken Combo", "Ken Combo"),
      gl("superwavedash", "Super wavedash", "Super wavedash"),
    ],
  },
  {
    // Round 1189: each meaning from the opening of its SmashWiki page, as round 1182 did for Melee.
    id: "brawl",
    title: "people.gl.g.brawl",
    terms: [
      gl("tripping", "Tripping", "Tripping"),
      gl("glidetoss", "Glide toss", "Glide toss"),
      gl("dacus", "DACUS", "Dash attack canceled up smash"),
      gl("hitstuncancel", "Hitstun cancel", "Hitstun canceling"),
      gl("momentumcancel", "Momentum cancel", "Momentum canceling"),
      gl("idc", "IDC", "Infinite Dimensional Cape"),
      gl("glide", "Glide", "Glide"),
      gl("crawl", "Crawl", "Crawling"),
      gl("tether", "Tether recovery", "Tether recovery"),
      gl("finalsmash", "Final Smash", "Final Smash"),
      gl("smashball", "Smash Ball", "Smash Ball"),
      gl("jabcancel", "Jab cancel", "Jab cancel"),
      gl("grabrelease", "Grab release", "Grab release"),
      gl("platformcancel", "Platform cancel", "Platform cancel"),
      gl("projectm", "Project M", "Project M"),
      gl("subspace", "Subspace Emissary", "Adventure Mode: The Subspace Emissary"),
    ],
  },
  {
    // Round 1189: each meaning from the opening of its SmashWiki page, as round 1182 did for Melee.
    id: "smash4",
    title: "people.gl.g.smash4",
    terms: [
      gl("custommoves", "Custom moves", "Character customization"),
      gl("equipment", "Equipment", "Equipment"),
      gl("bidou", "Bidou", "Bidou"),
      gl("framecancel", "Frame cancel", "Frame canceling"),
      gl("forglory", "For Glory", "For Glory"),
      gl("omega", "Ω form", "Ω form"),
      gl("eightplayer", "8-Player Smash", "8-Player Smash"),
      gl("amiibo", "amiibo", "Amiibo"),
    ],
  },
  {
    // Round 1188: grown from 4 terms the way round 1182 grew Melee's: each meaning from the opening of its SmashWiki page.
    id: "ultimate",
    title: "people.gl.g.ultimate",
    terms: [
      gl("buffer", "Buffer", "Buffer"),
      gl("parry", "Parry", "Perfect shield"),
      gl("rar", "RAR", "Reverse aerial rush"),
      gl("ledgetrap", "Ledge trap"),
      gl("footstool", "Footstool", "Footstool Jump"),
      gl("jablock", "Lock (jab lock)", "Lock"),
      gl("breverse", "B-reverse", "B-reversing"),
      gl("dashcancel", "Dash cancel", "Dash-canceling"),
      gl("attackcancel", "Attack cancel", "Attack cancel short hop aerial"),
      gl("killconfirm", "Kill confirm", "Kill confirm"),
      gl("idj", "IDJ", "Instant double jump"),
      gl("rage", "Rage", "Rage"),
      gl("crossup", "Cross-up", "Cross-up"),
      gl("slingshot", "Slingshot", "Slingshot"),
      gl("juggle", "Juggling", "Juggling"),
      gl("pivotgrab", "Pivot grab", "Pivot grab"),
      gl("ledgetrump", "Ledge trump", "Edgeguarding"),
      gl("echofighter", "Echo Fighter", "Clone"),
      gl("gsp", "GSP", "Global Smash Power"),
      gl("elitesmash", "Elite Smash", "Elite Smash"),
    ],
  },
  // Smashy's own words (round 1305, docs/ui-ux-overhaul-plan.md), so a page can use <Term> for them instead of
  // explaining them each time. Three reuse the line their own page already opens with. Not hashtags: see TERM_IDS.
  {
    id: "smashy",
    title: "people.gl.g.smashy",
    terms: [
      { id: "pickem", term: "Pick'em", key: "people.gl.pickem", label: "browse.majors.pickem" },
      { id: "ladder", term: "Ladder", key: "play.ladder.intro", label: "play.ladder.title" },
      { id: "season", term: "Seasons", key: "season.intro", label: "season.title" },
      { id: "league", term: "Leagues", key: "league.intro", label: "league.title" },
      { id: "scene", term: "Scene", key: "people.gl.scene", label: "people.gl.n.scene" },
      { id: "reels", term: "Reels", key: "people.gl.reels", label: "ui.keys.reels" },
    ],
  },
];

/** Every Smash term's hashtag, for finding the clips posted with one. Smashy's own words are left out: a clip
 *  tagged #ladder or #reels is not a clip that shows what the word means. */
export const TERM_IDS: string[] = GLOSSARY.filter((g) => g.id !== "smashy").flatMap((g) => g.terms.map((t) => t.id));

const BY_ID = new Map(GLOSSARY.flatMap((g) => g.terms.map((t) => [t.id, t] as const)));
/** One term by its id (the same id as its place on the page: /glossary#wavedash). */
export const findTerm = (id: string): Term | undefined => BY_ID.get(id);
