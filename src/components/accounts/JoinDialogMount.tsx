// Puts the join window (JoinDialog.tsx) on every page with what it needs to know from the server: whether
// Google sign-in is switched on and whether joining needs an invite. Both are kept answers about the site,
// never about the visitor, so this stays cheap and fits in a page's static shell. In the layout inside
// Suspense: until it arrives, "Join" links simply open the /signin page as before.
import JoinDialog from "./JoinDialog";
import { getAuthProviders } from "@/lib/authProviders";
import { isInviteOnly } from "@/lib/invites";

export default async function JoinDialogMount() {
  const [providers, inviteOnly] = await Promise.all([getAuthProviders(), isInviteOnly()]);
  return <JoinDialog google={providers.google} inviteOnly={inviteOnly} emailReady={process.env.NEXT_PUBLIC_EMAIL_SIGNIN_READY === "1"} />;
}
