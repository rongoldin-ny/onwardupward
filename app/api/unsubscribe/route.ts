import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { verifyUnsubscribe } from "@/lib/unsubscribe";

/**
 * Turns one broadcast mail type off for one account. POST only: mail apps send
 * the RFC 8058 one-click POST here, and the /unsubscribe page's button posts
 * here too. A GET never unsubscribes anyone, since link scanners open every
 * URL in an email.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = request.nextUrl;
  const target = verifyUnsubscribe({
    u: searchParams.get("u"),
    k: searchParams.get("k"),
    s: searchParams.get("s"),
  });
  if (!target) return NextResponse.json({ error: "Invalid link" }, { status: 400 });

  const admin = supabaseAdmin();
  const { data } = await admin
    .from("profiles")
    .select("notification_prefs")
    .eq("id", target.profileId)
    .maybeSingle();
  if (data) {
    const prefs = { ...((data.notification_prefs as Record<string, boolean> | null) ?? {}), [target.kind]: false };
    await admin.from("profiles").update({ notification_prefs: prefs }).eq("id", target.profileId);
  }

  // The page's form wants to land on its "done" state; a mail app ignores the body.
  if (searchParams.get("from") === "page") {
    const done = new URL("/unsubscribe", origin);
    done.searchParams.set("done", target.kind);
    return NextResponse.redirect(done, 303);
  }
  return NextResponse.json({ ok: true });
}
