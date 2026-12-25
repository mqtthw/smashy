// actionError (actionErrors.ts) for a button's answer, in the visitor's language. Server only.
import { actionError, GENERIC_ACTION_ERROR, GONE_ERROR, type ActionResult } from "./actionErrors";
import { getT } from "./i18n/server";

/** actionError's own two messages in the visitor's language (the database's rule messages pass as they are). */
export async function actionProblem(error: { code?: string; message: string } | null): Promise<ActionResult> {
  const res = actionError(error);
  if (res.error !== GENERIC_ACTION_ERROR && res.error !== GONE_ERROR) return res;
  const t = await getT();
  return { error: res.error === GONE_ERROR ? t("play.err.goneDeleted") : t("common.tryAgain") };
}
