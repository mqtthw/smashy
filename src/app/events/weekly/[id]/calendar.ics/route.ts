// Add to calendar: a .ics file for the next expected edition of a weekly.
import { getExpectedWeekly, getPostedEdition } from "@/lib/events";
import { calendarFile } from "@/lib/rsvps";
import { onHoliday } from "@/lib/weeklies";

export async function GET(request: Request, { params }: RouteContext<"/events/weekly/[id]/calendar.ics">) {
  const { id } = await params;
  const { origin } = new URL(request.url);
  // Once its sign-up page is posted, this address leads to that event's file, as the weekly's page does.
  const w = await getExpectedWeekly(id).catch(() => undefined);
  const posted = w === null ? await getPostedEdition(id).catch(() => undefined) : null;
  // A failed read isn't "no such weekly".
  if (w === undefined || posted === undefined) return new Response("Couldn't load this weekly right now", { status: 503, headers: { "Retry-After": "60" } });
  if (posted) return Response.redirect(`${origin}/events/${posted}/calendar.ics`, 307);
  if (!w) return new Response("Weekly not found", { status: 404 });
  const body = calendarFile({
    uid: `weekly-${w.id}-${w.startAt}`,
    name: w.name,
    startAt: w.startAt,
    endAt: null,
    location: w.venueAddress ?? w.venueName ?? w.city,
    url: `${origin}/events/weekly/${w.id}`,
    description: onHoliday(w.startAt, w.timezone)
      ? "This date is a holiday, so it may not run. Check with the organizer first."
      : "Expected date, based on past events. Double-check with the organizer.",
  });
  return new Response(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="weekly.ics"` },
  });
}
