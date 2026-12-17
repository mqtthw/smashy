// A community video for a glossary term (round 1183, Matthew: "Yes, add links", after a player's post that Melee
// knowledge is scattered across old threads and long lesson videos). Smashy gives the one-line meaning; the video
// is where the community teaches it.
//
// How these were picked: the video list of the SSBM Tutorials YouTube channel (already on Smashy's Melee resources
// pages) was read in a browser, and a term got a video only when the video's title names the term, or its
// description says it covers it (the two ledge videos, the shields video, the grabs video). Each one was then checked
// with YouTube's public oEmbed answer: still there, and by that channel. The titles are the videos' own.
//
// Round 1184 (Matthew: "You pick more"): a second batch, found through the Melee Library (meleelibrary.com, the
// community's own list of guides, already on Smashy's resources pages). Its links were searched for each term still
// without a video, and the channels behind the matches were read the same way: Melee Mechanics by Kadano, Kurtis
// Trainor's Metagain series, 20GX, chudatzz, Practical TAS. Same rule (the title names the term) and the same check.
// One is a written guide, not a video: it has `url` instead of `id` (checked: the page answers).
// Round 1187 (Matthew: "Find videos for the last 10 terms"): a third batch, from YouTube's own search for each term
// still without anything to watch. Same rule (the title names the term and the video is about Melee) and the same
// check. Two are narrow fits kept under their own titles (one move's IASA frames, one shield poke); nothing fit
// sharking or camping, and candidates that didn't say they were about Melee were left out.
// Round 1188 (Matthew: "Do the same for the ultimate terms"): the Ultimate terms and five general ones, from YouTube's
// own search, same rule and check; the videos are about Ultimate (the Sudden Death one covers the earlier games).
// Round 1189 (Matthew: "Do the same for Brawl and smash 4"): the Brawl and Smash 4 terms, same search, rule and
// check. Where a term carried on into later games (crawling, tether recoveries) the video may be about Ultimate.
// Round 1190 (Matthew: "Do the same for smash 64"): the Smash 64 terms, same search, rule and check.
// The single-player modes and stages get a playthrough that shows them, not an explanation.
// To add one: any term id from glossary.ts, the YouTube id (or a guide's address), the title and who made it.
export type TermVideo = { id?: string; url?: string; title: string; by: string };
export const TERM_VIDEOS: Partial<Record<string, TermVideo>> = {
  ledge: { id: "IyC8DX_v3QY", title: "EVERYTHING You Need To Know About The Ledge - Part 1: Basics", by: "SSBM Tutorials" },
  shield: { id: "MfSygwj1n8k", title: "All About Shields", by: "SSBM Tutorials" },
  grab: { id: "jkPgYehKVY8", title: "3 Types of Grabs in Smash Bros. Melee", by: "SSBM Tutorials" },
  aerial: { id: "I6kSiiKUtZU", title: "How to Aerial Attack - Competitive Melee For Beginners Part 3", by: "SSBM Tutorials" },
  shorthop: { id: "QF66L9UFvPo", title: "How to Short Hop - Competitive Melee For Beginners Part 1", by: "SSBM Tutorials" },
  fastfall: { id: "VfMV4POaOI0", title: "How to Fast Fall - Competitive Melee For Beginners Part 2", by: "SSBM Tutorials" },
  di: { id: "8pticpQ9o-g", title: "What is DI?", by: "SSBM Tutorials" },
  neutral: { id: "MCPC202uwR4", title: "What Is The Neutral Game?", by: "SSBM Tutorials" },
  outofshield: { id: "E6PagsL9_hU", title: "How to Act Out of Shield Frame Perfectly (ft. Spark)", by: "SSBM Tutorials" },
  lcancel: { id: "WNuYq7_nwzY", title: "L-Canceling", by: "SSBM Tutorials" },
  wavedash: { id: "_EcPgWGiEhk", title: "Wavedashing", by: "SSBM Tutorials" },
  dashdance: { id: "vG3hIEI-oAk", title: "Dash Dancing", by: "SSBM Tutorials" },
  crouchcancel: { id: "72aidPrzScA", title: "Crouch Canceling", by: "SSBM Tutorials" },
  shielddrop: { id: "_IQFgGm49aI", title: "How to Shield Drop", by: "SSBM Tutorials" },
  ledgedash: { id: "UYbnDq85wIk", title: "EVERYTHING You Need To Know About The Ledge - Part 2: Advanced Mechanics", by: "SSBM Tutorials" },
  techchase: { id: "ZmRZd_CrBS0", title: "Watch this if you think Reaction Tech Chasing is impossible", by: "SSBM Tutorials" },
  chaingrab: { id: "HSEcRDiOSqk", title: "Marth Chaingrab Guide", by: "SSBM Tutorials" },
  moonwalk: { id: "D_xDJM3jOYg", title: "How to Moonwalk With Every Character", by: "SSBM Tutorials" },
  edgecancel: { id: "TMNUaJDu1us", title: "Edge Cancels Part 1", by: "SSBM Tutorials" },
  sdi: { id: "CO7YD9KqNhY", title: "How To Smash DI", by: "SSBM Tutorials" },
  amsahtech: { id: "LBTDLV_DUXI", title: "How to Amsah Tech", by: "SSBM Tutorials" },
  meteorcancel: { id: "7g_plfbXasE", title: "Spikes and Meteor Smashes", by: "SSBM Tutorials" },
  portpriority: { id: "kTNl03-1fOM", title: "How Port Priority Can Affect Your Game", by: "SSBM Tutorials" },
  ledgestall: { id: "UYbnDq85wIk", title: "EVERYTHING You Need To Know About The Ledge - Part 2: Advanced Mechanics", by: "SSBM Tutorials" },
  meteorsmash: { id: "7g_plfbXasE", title: "Spikes and Meteor Smashes", by: "SSBM Tutorials" },
  spike: { id: "7g_plfbXasE", title: "Spikes and Meteor Smashes", by: "SSBM Tutorials" },
  waveshine: { id: "DaA-NkpALFo", title: "How to Waveshine", by: "SSBM Tutorials" },
  multishine: { id: "mM_SnqTWHsI", title: "How to Multi Shine ft. Squid", by: "SSBM Tutorials" },
  pillaring: { id: "GRkQwrpBQZw", title: "How to Shield Pressure as Falco Part 1", by: "SSBM Tutorials" },
  shl: { id: "YNLlAGhulRA", title: "How to Short Hop Double Laser with Fox ft. CDK", by: "SSBM Tutorials" },
  desync: { id: "59UMYKRMhws", title: "How to Desync with Ice Climbers", by: "SSBM Tutorials" },
  autocancel: { id: "es_Ot2T3cnM", title: "Metagain: Autocancels", by: "Kurtis Trainor" },
  sweetspot: { id: "-0MUDrXnhkI", title: "Metagain: Sweetspots", by: "Kurtis Trainor" },
  pivot: { id: "MtRPjZ37cO0", title: "The different ways to pivot", by: "20GX" },
  waveland: { id: "HwVwbBEHCGg", title: "Improving falcons wavelands for beginners", by: "20GX" },
  walljump: { id: "Ut-D3c4HfIg", title: "Doraki Instant Walljump Tutorial ft. CDK", by: "SSBM Tutorials" },
  hitstun: { id: "c93Fwem-ngw", title: "Knockback and hitstun", by: "Melee Mechanics by Kadano" },
  hitlag: { id: "7RP3sbS7Dm0", title: "Hitlag and directional influence (Trajectory DI, Smash DI, Automatic Smash DI)", by: "Melee Mechanics by Kadano" },
  asdi: { id: "7RP3sbS7Dm0", title: "Hitlag and directional influence (Trajectory DI, Smash DI, Automatic Smash DI)", by: "Melee Mechanics by Kadano" },
  tumble: { id: "03qCJ_Ikbho", title: "Tumble and jump buffering", by: "Melee Mechanics by Kadano" },
  clank: { id: "MOlQv-9S1zE", title: "Priority, spacing, clanging and rebound | Hitbox interaction in Super Smash Bros. Melee", by: "Melee Mechanics by Kadano" },
  wobbling: { id: "28C6Kn44uKs", title: "A ChuDat Ice Climber Guide Episode 1: Wobbling", by: "chudatzz" },
  stalemoves: { id: "6paKgDA1tQI", title: "Melee Mechanics: Reflected Projectiles and the Stale Move Queue", by: "Practical TAS 2: Melee Mechanics" },
  foxtrot: { id: "cHdGq9n7euM", title: "PewPewUniversity: a lesson on Fox Trot", by: "PewPewU" },
  powershield: { id: "3RwqAL_Fc3c", title: "Powershielding EXPLAINED", by: "SsbmGinger" },
  iasa: { id: "zbfQvdOaRQs", title: "Ippo's SSBM Training Tips - Marth IASA Dtilt", by: "Chess Drills" },
  shieldpoke: { id: "I2ayMMFw9jE", title: "Melee Nibbles #1 - Fox SH uair shield poke", by: "Fiction52" },
  phantomhit: { id: "jMEuXX73l-w", title: "Phantom Hits Explained - Super Smash Bros Melee", by: "Minute Melee" },
  superwavedash: { id: "l4QtRNs60jc", title: "How To Super Wavedash - Super Smash Bros Melee Tips", by: "Akshon" },
  infinite: { id: "UFNbrNqMu9s", title: "Melee's Infinite Combos", by: "AsumSaus" },
  spacie: { id: "tFTAohqK6TU", title: "The Art of Spacies Shield Pressure in SSBM", by: "Aziz Al-Yami" },
  buffer: { id: "1MTJBBGtPyw", title: "Buffer System - Smash Ultimate (why you probably drop combos)", by: "Squash corner" },
  parry: { id: "8UVniPRRa98", title: "Smash Ultimate: How Perfect Shield/Parry works exactly", by: "IzAwSmash" },
  rar: { id: "WomJdf346po", title: "Smash Ultimate Advanced Tech: Reverse Aerial Rush (RAR) Tutorial", by: "Juggleboy" },
  ledgetrap: { id: "58TmXhbfYso", title: "Smash Ultimate Ledge Trapping Guide", by: "LarryLurr" },
  footstool: { id: "Kt50teISkPY", title: "Footstool Jumps | Smash Ultimate Guide", by: "BlueSirius Gaming" },
  jablock: { id: "vPKP2v9QtOo", title: "Smash Ultimate - Everything About Jab Locks", by: "Beefy Smash Doods" },
  breverse: { id: "U0NmIDi--fM", title: "B-Reverse, Turnaround-B, Wavebounce, C-Bounce | Smash Ultimate Guide", by: "BlueSirius Gaming" },
  dashcancel: { id: "Yc7agkRRf50", title: "How to Dash Cancel in Smash Bros Ultimate | Mechanic Tips", by: "BltzZ" },
  attackcancel: { id: "v1kjQtMaPkE", title: "Attack Cancel (Smash Ultimate)", by: "My Smash Corner" },
  killconfirm: { id: "HkzGg0PduM0", title: "Kill Confirms and How They Work | Smash Ultimate Guide", by: "BlueSirius Gaming" },
  idj: { id: "kTUC2AF01Og", title: "[SSBU] Instant Double Jump", by: "BlueSirius Gaming" },
  rage: { id: "F44h5Ew5qgI", title: "How Rage Works | KO Opponents Earlier | Smash Ultimate Guide", by: "BlueSirius Gaming" },
  crossup: { id: "mSMfrcrTcLI", title: "Cross-Ups | Smash Ultimate Guide", by: "BlueSirius Gaming" },
  slingshot: { id: "Rw1UURVYaN0", title: "Everything you need to know about the Slingshot", by: "GimR's Lab" },
  pivotgrab: { id: "WVQ66fQnoaQ", title: "DASH PIVOT GRAB - New Game-Changing Smash Ultimate Tech!!", by: "Game5 Smash" },
  ledgetrump: { id: "V6B0g3a0KpU", title: "How To Ledge Trump Like A Pro! Super Smash Bros Ultimate", by: "J Alpha Smash" },
  echofighter: { id: "_b5nFR_0rgE", title: "What are Smash Ultimate Echo Fighters? (Analysis) w/ tooterppp", by: "Game Domain" },
  gsp: { id: "bbwtkxMme1M", title: "Smash Ultimate - Unlock Elite Smash : How Does GSP Work", by: "Jules Trades" },
  elitesmash: { id: "n_4xayZ1Ev8", title: "How to get into Elite Smash with any character in Smash Ultimate", by: "New2You" },
  counter: { id: "RWl-FB6IX1E", title: "Ranking EVERY Counter in Smash Ultimate", by: "MockRockTalk" },
  reflect: { id: "lcLBh0-QuLo", title: "Who Has The Strongest Reflector in Super Smash Bros. Ultimate?", by: "Nintendo Unity" },
  stagehazard: { id: "ursModE4ph0", title: "What Does Hazards Off Do To EVERY Stage?! - Super Smash Bros Ultimate", by: "Smashx" },
  suddendeath: { id: "JRFXL5wEiis", title: "Evolution of SUDDEN DEATH in Super Smash Bros", by: "Master0fHyrule" },
  tripping: { id: "WAwG9spk124", title: "Fighting Game Garbage: Tripping (Brawl)", by: "Big Yellow" },
  glidetoss: { id: "GdDUR1_OsuE", title: "Super Smash Bros Brawl - 101 - Glide Toss", by: "NinBuzz" },
  dacus: { id: "ghHDx3BYf7M", title: "Super Smash Bros. Brawl - 101 - Dacus", by: "NinBuzz" },
  momentumcancel: { id: "Guz9lSTHJ4o", title: "The Smash Lab Presents - DI Part 2: Momentum Canceling - SSBB", by: "VGBootCamp" },
  idc: { id: "jn181fKAgec", title: "Trying the Meta Knight Infinite Dimensional Cape in SSBB", by: "ZETA" },
  glide: { id: "oyGS6BVV3Ro", title: "SSBB - How to glide (with Pit, Meta Knight and Charizard)", by: "pavlos2094" },
  crawl: { id: "udhROeN_SEI", title: "Super Smash Bros. Ultimate - Who Can Crawl? (All Crawling Animations & Crouch Idle Animations)", by: "Master0fHyrule" },
  tether: { id: "hSrg8Cju2Qc", title: "Tether Recoveries | Smash Ultimate Guide", by: "BlueSirius Gaming" },
  finalsmash: { id: "v0J9qZdVb-8", title: "Super Smash Bros Brawl - All Final Smashes", by: "ProsafiaGaming" },
  grabrelease: { id: "hPP4thH7CGw", title: "SSBB Grab Release Stuff", by: "MetaSerge" },
  platformcancel: { id: "us9ehoL-R84", title: "Brawl - A guide to platform cancelling", by: "Blackout987" },
  projectm: { id: "TD0YbTsjpfU", title: "What is Project M?", by: "Linklight Too" },
  subspace: { id: "kfrbRCCUvzw", title: "Subspace Emissary | That One Super Ambitious Smash Mode", by: "AntDude" },
  custommoves: { id: "PotBOtJLxJw", title: "Super Smash Bros. Wii U - Every Custom Move (with comparisons)", by: "fabry90" },
  bidou: { id: "mH528Pdh1Rk", title: "Bidou Tech! (Smash Wii U)", by: "My Smash Corner" },
  forglory: { id: "F_V_Kc-Z5mM", title: "Smash Wii U - For Glory Mode w/ Mario", by: "Slimecicle" },
  omega: { id: "A0EQlVG2cmA", title: "Smash 4 Omega Stages VS Smash Ultimate Omega Stages | Ω Stages", by: "Awesome Boss" },
  eightplayer: { id: "G5DTLnSIqfc", title: "Super Smash Bros. Wii U: First Impressions - 8 Player Smash!", by: "WiiLikeToPlay" },
  amiibo: { id: "KXMzYOuO7NA", title: "amiibo with Super Smash Bros. for Wii U | @playnintendo", by: "Play Nintendo" },
  zcancel: { id: "sTukLWHjChM", title: "How to: Z-Cancel | Super Smash Bros. 64", by: "Funday Freak" },
  djcc: { id: "Bg4FHI3YJi4", title: "SSB64: How to parry/block counter with Yoshi", by: "JPleal10" },
  tauntcancel: { id: "mEKzQDqziDA", title: "Smash 64 || All Taunt Cancels (Dream Land)", by: "TheBowserChannel" },
  onepgame: { id: "Dtfm33F-99M", title: "Super Smash Bros. Classic Mode (1P Game) – Fox Longplay (N64)", by: "Sr. Cocodrilo" },
  masterhand: { id: "_ybscQO8ybE", title: "Super Smash Bros 64. 1P Mode Master Hand", by: "Mizu" },
  polygonteam: { id: "HgosNwF25gM", title: "Super Smash Bros 64. 1P Mode Fighting Polygon Team", by: "Mizu" },
  breaktargets: { id: "SLuf6-HQp3M", title: "Super Smash Bros. - Break the Targets! with All Characters", by: "NintendoMovies" },
  boardplatforms: { id: "hxn3lcdLTNI", title: "Super Smash Bros. - Board the Platforms! with All Characters", by: "NintendoMovies" },
  dreamland: { id: "NGDImi8RpEI", title: "Smash Stages: Dream Land (64)", by: "EliMakerDash" },
  smashremix: { id: "nohPNPCWJN4", title: "What is Smash Remix?", by: "Maafia" },
  nineteenxx: { id: "cQlL9l2FKKA", title: "Supersmash bros mod? 19XX rom hack for supersmash bros 64 check it out!!!!!!", by: "Shaden_Xa" },
  planking: { url: "https://alexspuffstuff.blogspot.com/2017/06/how-to-combat-puff-planking-and-save.html", title: "How to Combat Puff Planking", by: "Alex's Puff Stuff" },
};
export const videoUrl = (v: TermVideo) => (v.id ? `https://www.youtube.com/watch?v=${v.id}` : (v.url ?? ""));
