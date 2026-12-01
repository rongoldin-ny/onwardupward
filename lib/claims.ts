import { timingSafeEqual } from "crypto";
import { isOperator } from "./auth";
import { syncCoachIdentity } from "./coaches-db";
import type { Profile } from "./db";
import { emailShell, sendEmail } from "./email";
import { LET_IN } from "./let-in";
import { supabaseAdmin } from "./supabase/server";

/**
 * Handing a curated listing to the person it describes.
 *
 * A listing is only handed over automatically when the account's email matches
 * the email already on the listing — that match is the same evidence the admin
 * review looks for, so when we have it the review adds nothing. Without it the
 * claim still goes to review, because otherwise anyone holding a share link
 * could take over any unclaimed listing.
 */

/**
 * Claim intent rides in a cookie rather than a `next` param: a brand-new
 * account is routed to /role by the auth callback, which drops `next`, so the
 * claim would be lost exactly in the case this flow exists for.
 */
export const COACH_CLAIM_COOKIE = "pending_coach_claim";

/**
 * A claim someone is partway through: the listing, plus the invite token
 * when they came in on a personal invite link (/claim/<id>?t=<token>).
 */
export type PendingClaim = { coachId: string; token?: string };

const UUID = /^[0-9a-f-]{36}$/i;
const TOKEN = /^[0-9a-f]{64}$/;

/** The cookie value: `<coachId>` or `<coachId>.<token>`. */
export function encodeClaim({ coachId, token }: PendingClaim): string {
  return token ? `${coachId}.${token}` : coachId;
}

export function decodeClaim(value: string | null | undefined): PendingClaim | undefined {
  if (!value) return undefined;
  const [coachId, token] = value.split(".");
  if (!UUID.test(coachId)) return undefined;
  return { coachId, token: token && TOKEN.test(token) ? token : undefined };
}

/**
 * How long a browser remembers a claim. A personal invite (with its token)
 * keeps a week: coaches open one and come back to sign up days later, and the
 * token already proves it's them. A tokenless "This you?" only files a claim
 * for review, so it lasts an hour, enough for the sign-up or sign-in it was
 * for. Left for days, it filed a claim on whatever listing that browser last
 * tapped the next time anyone signed in there. (Email confirmation doesn't
 * need the cookie: sign-up carries the claim in the account's metadata.)
 */
export function claimCookieOptions(secure: boolean, claim: PendingClaim) {
  const maxAge = claim.token ? 60 * 60 * 24 * 7 : 60 * 60;
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge };
}

/**
 * Invite tokens live in coach_invites (service role only), never on the coach
 * row, which is sent to browsers. Compared in constant time.
 */
export async function inviteTokenValid(coachId: string, token: string | undefined): Promise<boolean> {
  if (!token || !TOKEN.test(token)) return false;
  const { data } = await supabaseAdmin()
    .from("coach_invites")
    .select("token")
    .eq("coach_id", coachId)
    .maybeSingle();
  if (!data?.token) return false;
  const a = Buffer.from(data.token);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Password sign-ups carry their pending claim in the account's metadata too
 * (see signUp), because the confirmation link may be opened in another
 * browser, or after the cookie has gone. Read once on arrival, then cleared.
 */
export async function takeClaimFromMetadata(profileId: string): Promise<PendingClaim | undefined> {
  const admin = supabaseAdmin();
  const { data } = await admin.auth.admin.getUserById(profileId);
  const meta = data.user?.user_metadata ?? {};
  const claim = decodeClaim(
    typeof meta.claim_coach_id === "string"
      ? encodeClaim({ coachId: meta.claim_coach_id, token: meta.claim_token })
      : undefined,
  );
  if (meta.claim_coach_id || meta.claim_token) {
    await admin.auth.admin
      .updateUserById(profileId, { user_metadata: { claim_coach_id: null, claim_token: null } })
      .catch(() => {});
  }
  return claim;
}

/**
 * Someone who arrived to claim a listing has already answered the only two
 * questions signup asks: they coach, and their listing is their profile.
 * Asking them anyway — "looking to coach or be coached?", then the whole
 * member wizard — reads as a form standing between them and work they can see
 * is already done, so claiming settles both here.
 *
 * `becomesCoach` is false while a claim is still in review: the role waits for
 * the approval that hands them the listing, but they still skip the wizard.
 * An account that has already picked a role keeps it — claiming a listing
 * shouldn't quietly turn a member into a coach.
 */
export async function adoptClaimant(
  profile: Profile,
  { becomesCoach }: { becomesCoach: boolean },
): Promise<Profile> {
  if (profile.role_chosen) return profile;
  const patch = {
    ...(becomesCoach ? { role: "coach" as const } : {}),
    role_chosen: true,
    onboarding_complete: true,
  };
  await supabaseAdmin().from("profiles").update(patch).eq("id", profile.id);
  return { ...profile, ...patch };
}

export type ClaimOutcome =
  /** Linked to the account there and then. */
  | "claimed"
  /** Recorded for review; the admin was emailed. */
  | "pending"
  /** Already claimed, or no such listing. */
  | "unavailable";

type Claimant = { id: string; name: string | null; email: string | null };

export function sameEmail(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export async function claimListing(
  coachId: string,
  user: Claimant,
  token?: string,
): Promise<ClaimOutcome> {
  const admin = supabaseAdmin();
  const { data: coach } = await admin.from("coaches").select("*").eq("id", coachId).maybeSingle();
  if (!coach || coach.status !== "unclaimed" || coach.profile_id) return "unavailable";

  // A listing goes to the coach it was made for, never to whoever happens to
  // open their link while signed in. Operators open invite links to check
  // them, and an account that already runs a listing isn't that coach either:
  // both used to take the listing over and copy their own name and photo onto it.
  const [{ data: claimant }, { count: owned }] = await Promise.all([
    admin.from("profiles").select("role, email").eq("id", user.id).maybeSingle(),
    admin.from("coaches").select("id", { count: "exact", head: true }).eq("profile_id", user.id),
  ]);
  if (claimant && isOperator(claimant as Pick<Profile, "role" | "email">)) return "unavailable";
  if ((owned ?? 0) > 0) return "unavailable";

  // Either proves it's them: the email already on the listing, or the
  // personal invite link we sent them.
  if (sameEmail(coach.email, user.email) || (await inviteTokenValid(coachId, token))) {
    // Only if it's still unclaimed: two people racing for one listing can't
    // both win it.
    const { data: won } = await admin
      .from("coaches")
      .update({ profile_id: user.id, status: "approved" })
      .eq("id", coachId)
      .eq("status", "unclaimed")
      .is("profile_id", null)
      .select("id");
    if (!won?.length) return "unavailable";
    await syncCoachIdentity(user.id);
    // We invited them (or listed them by hand), so they skip the waitlist.
    await admin.from("profiles").update(LET_IN).eq("id", user.id);
    // Only one person owns a slot — settle any requests others had open on it.
    await admin
      .from("coach_claims")
      .update({ status: "rejected" })
      .eq("coach_id", coachId)
      .eq("status", "pending");

    if (user.email) {
      const firstName = (user.name ?? "there").split(" ")[0];
      await sendEmail({
        to: user.email,
        subject: "Your coach listing is now yours on onward/upward",
        html: emailShell(
          `${firstName}, it's official.`,
          `<p>Your listing is now linked to your account. Edit it any time from
           your profile's Coach card.</p>`,
          { label: "View your listing", url: "https://onwardupward.io/profile?side=coach" },
        ),
      });
    }
    return "claimed";
  }

  const { data: existing } = await admin
    .from("coach_claims")
    .select("id")
    .eq("coach_id", coachId)
    .eq("profile_id", user.id)
    .eq("status", "pending")
    .maybeSingle();
  if (existing) return "pending";

  await admin.from("coach_claims").insert({ coach_id: coachId, profile_id: user.id });
  await sendEmail({
    to: "r@rongoldin.com",
    subject: `Claim request: ${coach.full_name}`,
    html: emailShell(
      "Someone wants to claim a coach slot.",
      `<p><strong style="color:#efe9dd">${user.name ?? "A member"}</strong> (${user.email ?? "no email"})
       says they're <strong style="color:#efe9dd">${coach.full_name}</strong> (listing email on file:
       ${coach.email ?? "none"}).</p>
       <p style="margin-top:12px">Their email doesn't match the listing, so this needs a look before
       approving.</p>`,
      { label: "Review the claim", url: "https://onwardupward.io/admin/waitlist" },
    ),
  });
  return "pending";
}
