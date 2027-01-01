// The "stop" link in Smashy's emails (round 1697). Mail apps send a POST here when someone presses their own Unsubscribe
// button (List-Unsubscribe-Post, one click). Opening the link only shows a page with a button, because mail scanners open
// every link in a message. Under /api/v1, which Vercel's Bot Protection lets through: a mail service isn't a browser.
import { NextResponse, type NextRequest } from "next/server";
import { isStopToken, stopEmails } from "@/lib/emailReminders";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t");
  return NextResponse.redirect(new URL(isStopToken(token) ? `/email/stop?t=${token}` : "/email/stop", request.nextUrl), 302);
}

export async function POST(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t");
  if (!isStopToken(token)) return new Response("Missing key", { status: 400 });
  try {
    await stopEmails({ token });
  } catch (e) {
    console.error("Stopping emails failed", e instanceof Error ? e.message : e);
    return new Response("Try again in a minute", { status: 503 });
  }
  return new Response(null, { status: 204 }); // the same answer for a key that's already gone
}
