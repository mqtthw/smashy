const page = () => {
  const app = process.env.DISCORD_APP_ID?.trim();
  return app && /^\d{5,25}$/.test(app) ? `https://discord.com/oauth2/authorize?client_id=${app}` : null;
};
/** Adds the Smashy bot to a server or to the person's own account: Discord asks which (round 1691). Null when it isn't set up. Answering commands is all it may do. */
export const discordInvite = (): string | null => page();
/** Adds it to a server, for a TO linking theirs. */
export function discordServerInvite(): string | null {
  const url = page();
  return url && `${url}&scope=applications.commands&integration_type=0`;
}
