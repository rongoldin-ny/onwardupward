import { NextResponse, type NextRequest } from "next/server";
import { arrivalFor } from "@/lib/arrival";
import { isOperator } from "@/lib/auth";
import {
  claimCookieOptions,
  COACH_CLAIM_COOKIE,
  decodeClaim,
  encodeClaim,
  type PendingClaim,
} from "@/lib/claims";
import type { Profile } from "@/lib/db";
import { supabaseRoute } from "@/lib/supabase/server";

/**
 * Entry point for claiming a coach listing, in three shapes:
 *
 * - `/claim/<id>?t=<token>`: the personal invite link from the admin coaches
 *   tab. Lands the coach on their own listing, with the claim remembered.
 * - `/claim/<id>`: "This you? Claim your listing" on that page. Goes on to
 *   sign-up, keeping any invite token already remembered for this listing.
 * - `/claim/<id>?to=signin`: the same for someone who already has an account.
 *
 * Someone already signed in has the claim settled right here, rather than
 * being bounced off the sign-up page with the claim forgotten.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const { origin, searchParams } = request.nextUrl;

  const remembered = decodeClaim(request.cookies.get(COACH_CLAIM_COOKIE)?.value);
  const claim: PendingClaim | undefined = decodeClaim(
    encodeClaim({
      coachId: id,
      token: searchParams.get("t") ?? (remembered?.coachId === id ? remembered.token : undefined),
    }),
  );
  if (!claim) return NextResponse.redirect(new URL("/signup", origin));

  const { supabase, applyCookies } = supabaseRoute(request);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
    // Operators open invite links to check them: show the listing as the
    // coach would see it, and claim nothing.
    if (data && isOperator(data as Profile)) {
      return NextResponse.redirect(new URL(`/coaches/${id}?invite=1`, origin));
    }
    if (data) {
      const destination = await arrivalFor(data as Profile, { claim });
      const response = NextResponse.redirect(new URL(destination, origin));
      applyCookies(response);
      response.cookies.delete(COACH_CLAIM_COOKIE);
      return response;
    }
  }

  const to =
    searchParams.get("t") ? `/coaches/${id}?invite=1`
    : searchParams.get("to") === "signin" ? "/signin"
    : "/signup";
  const response = NextResponse.redirect(new URL(to, origin));
  response.cookies.set(COACH_CLAIM_COOKIE, encodeClaim(claim), claimCookieOptions(origin.startsWith("https://"), claim));
  return response;
}
