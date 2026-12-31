// The Smashy bot's slash commands. The site's daily job registers them with Discord (lib/discordRegister.ts);
// scripts/discord-commands.mjs does it right away.
// Kept in step with the commands src/lib/discordBot.ts answers. Each description is also given in
// Spanish, Japanese and French: Discord shows the one for the person's own Discord language.

/** A description in English plus Discord's per-language versions (Spanish for Spain and Latin America). */
const d = (en, es, ja, fr) => ({
  description: en,
  description_localizations: { "es-ES": es, "es-419": es, ja, fr },
});

// Where a command shows up (round 1691). A server's own (its bracket, its results) only where the bot was added to the
// server; the ones about players and moves also for someone who added the bot to their own account, in any server or DM.
// Said for every command: left out, Discord gives it everything the app allows, and the app allows both.
const IN_SERVER = { integration_types: [0], contexts: [0] };
const ANYWHERE = { integration_types: [0, 1], contexts: [0, 1, 2] };

const MANAGE_GUILD = String(1 << 5);

const MOVE = d("Like: fox up smash, falcon knee, puff rest", "Por ejemplo: fox up smash, falcon knee, puff rest", "例：fox up smash、falcon knee、puff rest", "Par exemple : fox up smash, falcon knee, puff rest");

export const COMMANDS = [
  {
    name: "smashy",
    ...d("Link this server to Smashy, or unlink it", "Vincula este servidor a Smashy o desvincúlalo", "このサーバーをSmashyに連携、または解除", "Lier ce serveur à Smashy, ou le délier"),
    default_member_permissions: MANAGE_GUILD,
    ...IN_SERVER,
    options: [
      {
        type: 1,
        name: "connect",
        ...d("Link this server to a TO's Smashy events", "Vincula este servidor a los eventos de un TO en Smashy", "このサーバーをTOのSmashyイベントに連携", "Lier ce serveur aux tournois Smashy d'un TO"),
        options: [
          {
            type: 3,
            name: "code",
            ...d("The code from smashy.gg/host/discord", "El código de smashy.gg/host/discord", "smashy.gg/host/discord のコード", "Le code de smashy.gg/host/discord"),
            required: true,
          },
        ],
      },
      { type: 1, name: "disconnect", ...d("Unlink this server from Smashy", "Desvincula este servidor de Smashy", "このサーバーとSmashyの連携を解除", "Délier ce serveur de Smashy") },
    ],
  },
  {
    name: "bracket",
    ...d("The live bracket, the next sign-up, or the last results", "El bracket en vivo, la próxima inscripción o los últimos resultados", "進行中のブラケット、次のエントリー、または前回の結果", "Le bracket en cours, la prochaine inscription ou les derniers résultats"),
    ...IN_SERVER,
  },
  { name: "upcoming", ...d("This scene's next events on Smashy", "Los próximos eventos de esta escena en Smashy", "このシーンのSmashyでの次のイベント", "Les prochains tournois de cette scène sur Smashy"), ...IN_SERVER },
  { name: "results", ...d("The top 8 of the last event", "El top 8 del último evento", "前回のイベントのトップ8", "Le top 8 du dernier tournoi"), ...IN_SERVER },
  {
    name: "player",
    ...d("Look up a Smashy player by tag", "Busca a un jugador de Smashy por su tag", "タグでSmashyプレイヤーを検索", "Chercher un joueur Smashy par son pseudo"),
    ...ANYWHERE,
    options: [{ type: 3, name: "tag", ...d("Their tag or @handle", "Su tag o @usuario", "タグまたは@ハンドル", "Son pseudo ou @identifiant"), required: true }],
  },
  {
    name: "h2h",
    ...ANYWHERE,
    ...d(
      "Two players' head-to-head at majors",
      "El cara a cara de dos jugadores en los majors",
      "2人のプレイヤーのメジャーでの対戦成績",
      "Le face-à-face de deux joueurs en major",
    ),
    options: [
      { type: 3, name: "player1", ...d("A tag, exactly as on start.gg", "Un tag, tal como aparece en start.gg", "start.ggの表記どおりのタグ", "Un pseudo, tel qu'il est sur start.gg"), required: true },
      { type: 3, name: "player2", ...d("The other tag", "El otro tag", "もう一方のタグ", "L'autre pseudo"), required: true },
    ],
  },
  {
    name: "season",
    ...d(
      "This scene's season standings (top 10), or one player's rank",
      "La clasificación de la temporada de esta escena (top 10), o el puesto de un jugador",
      "このシーンのシーズン順位表（トップ10）、または1人の順位",
      "Le classement de la saison de cette scène (top 10), ou le rang d'un joueur",
    ),
    ...IN_SERVER,
    options: [
      {
        type: 3,
        name: "player",
        ...d("A player's tag, to see just their rank", "El tag de un jugador, para ver solo su puesto", "プレイヤーのタグ（その人の順位だけ表示）", "Le pseudo d'un joueur, pour voir juste son rang"),
        required: false,
      },
    ],
  },
  { name: "next", ...ANYWHERE, ...d("Your next set (only you see the answer)", "Tu próximo set (solo tú ves la respuesta)", "あなたの次の試合（あなたにだけ表示）", "Ton prochain set (toi seul vois la réponse)") },
  // Melee frame data (round 1690, lib/discordFrames.ts). Discord asks Smashy for suggestions as people type.
  {
    name: "move",
    ...d("A Melee move's frame data and hitboxes", "Frame data y hitboxes de un movimiento de Melee", "DXの技のフレームデータと攻撃判定", "La frame data et les hitboxes d'un coup de Melee"),
    ...ANYWHERE,
    options: [{ type: 3, name: "move", ...MOVE, required: true, autocomplete: true, max_length: 60 }],
  },
  {
    name: "crouchcancel",
    ...d("From what percent a Melee move knocks down through a crouch cancel", "Desde qué porcentaje un movimiento de Melee derriba pese al crouch cancel", "DXの技がしゃがみキャンセルを崩して転ばせる%", "À partir de quel pourcentage un coup de Melee fait tomber malgré le crouch cancel"),
    ...ANYWHERE,
    options: [
      { type: 3, name: "move", ...MOVE, required: true, autocomplete: true, max_length: 60 },
      { type: 3, name: "target", ...d("Who gets hit", "Quién recibe el golpe", "攻撃を受けるキャラ", "Qui se fait toucher"), required: true, autocomplete: true, max_length: 60 },
    ],
  },
  {
    name: "character",
    ...d("A Melee character's weight and speeds", "El peso y las velocidades de un personaje de Melee", "DXのキャラの重さと速さ", "Le poids et les vitesses d'un personnage de Melee"),
    ...ANYWHERE,
    options: [{ type: 3, name: "name", ...d("The character", "El personaje", "キャラ名", "Le personnage"), required: true, autocomplete: true, max_length: 60 }],
  },
  // Smashy the assistant's kill switch and log (docs/persona/). Hidden from everyone but server admins, and the
  // site answers only Matthew's Discord account (PERSONA_OWNER_DISCORD_ID).
  {
    name: "assistant",
    ...d("Smashy the assistant: stop, start, status, log or reply", "Smashy, el asistente: parar, reanudar, estado, registro o responder", "アシスタントのSmashy：停止・再開・状態・記録・返信", "Smashy l'assistant : arrêter, reprendre, état, journal ou répondre"),
    default_member_permissions: "0",
    ...IN_SERVER,
    options: [
      { type: 1, name: "stop", ...d("Stop all sending and posting now", "Detener ya todos los envíos y publicaciones", "すべての送信と投稿を今すぐ停止", "Arrêter tout envoi et toute publication maintenant") },
      { type: 1, name: "start", ...d("Let Smashy send again", "Dejar que Smashy vuelva a enviar", "Smashyの送信を再開", "Laisser Smashy envoyer à nouveau") },
      { type: 1, name: "status", ...d("Paused or running, and how many drafts are waiting", "En pausa o activo, y cuántos borradores esperan", "停止中か稼働中か、待っている下書きの数", "En pause ou actif, et combien de brouillons attendent") },
      { type: 1, name: "log", ...d("The latest things Smashy did", "Lo último que hizo Smashy", "Smashyの最近の動作", "Les dernières actions de Smashy") },
      {
        type: 1,
        name: "reply",
        ...d("Ask Smashy to draft a reply to a tweet", "Pedir a Smashy un borrador de respuesta a un tuit", "ツイートへの返信の下書きをSmashyに頼む", "Demander à Smashy un brouillon de réponse à un tweet"),
        options: [{ type: 3, name: "link", required: true, max_length: 300, ...d("The tweet's link", "El enlace del tuit", "ツイートのリンク", "Le lien du tweet") }],
      },
    ],
  },
];
