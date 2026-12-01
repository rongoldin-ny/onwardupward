import { adoptClaimant, claimListing, takeClaimFromMetadata, type PendingClaim } from "./claims";
import type { Profile } from "./db";
import { homeFor } from "./auth";

/** Only paths on this site: `//evil.com` and `/\evil.com` both leave it. */
export function safeNext(next: string | null | undefined): string | undefined {
  return next && /^\/(?![/\\])/.test(next) ? next : undefined;
}

/**
 * Where someone goes the moment they're signed in, however they got there —
 * Google, a confirmation link, or a password. Brand-new accounts pick a role,
 * everyone else lands on their usual home.
 *
 * `claim` settles a listing claim here because this runs exactly once per
 * sign-in and the account definitely exists — /role and the wizard can both
 * be abandoned. Only ever call this with a confirmed email: claimListing
 * hands a listing over on an email match.
 *
 * With no claim cookie, a brand-new account still gets its claim from the
 * sign-up metadata: the confirmation link may open in another browser.
 */
export async function arrivalFor(
  signedIn: Profile,
  { claim: fromCookie, next }: { claim?: PendingClaim; next?: string | null },
): Promise<string> {
  let profile = signedIn;
  // Always read (and so clear) the metadata copy for a new account, even when
  // the cookie wins: left behind, it would re-run the claim on every sign-in.
  const fromMetadata = profile.role_chosen
    ? undefined
    : await takeClaimFromMetadata(profile.id).catch(() => undefined);
  const claim = fromCookie ?? fromMetadata;
  const claimCoachId = claim?.coachId;
  if (claim && claimCoachId) {
    const outcome = await claimListing(claimCoachId, profile, claim.token).catch(
      () => "unavailable" as const,
    );
    // Only a claim that landed skips the role picker and the wizard: the email
    // matched the listing or the invite token checked out, so we know who they
    // are. One still in review, or a listing that's gone (or never existed),
    // earns nothing. They sign up like anyone else and wait to be let in, or a
    // made-up claim link would be a way around the waitlist.
    if (outcome === "claimed") {
      profile = await adoptClaimant(profile, { becomesCoach: true });
      return `${homeFor(profile)}?welcome=coach`;
    }
    // In review: show them the listing with its "claim pending" note. Anywhere
    // they go from there sends an unfinished account on to sign-up.
    if (outcome === "pending") return `/coaches/${claimCoachId}?welcome=claim`;
  }

  // Everyone else who has never picked a role goes to /role. Keying that off
  // onboarding_complete would send anyone who abandoned the wizard back to
  // the picker on every single sign-in.
  if (!profile.role_chosen) return "/role";
  return safeNext(next) ?? homeFor(profile);
}
