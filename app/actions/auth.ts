"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { arrivalFor } from "@/lib/arrival";
import { currentUser, homeFor } from "@/lib/auth";
import { COACH_CLAIM_COOKIE, decodeClaim } from "@/lib/claims";
import { discardCoachDraft, startCoachDraft } from "@/lib/coaches-db";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { recordTermsAcceptance } from "@/lib/terms";

// Two ways in. Google OAuth: app/auth/google/route.ts (start) and
// app/auth/callback/route.ts (return). Email and password: the actions below,
// with app/auth/confirm/route.ts landing the emailed links.

export type AuthState = { error?: string; notice?: string };

const MIN_PASSWORD = 8;

function validEmail(email: string): boolean {
  return /^\S+@\S+\.\S+$/.test(email);
}

/**
 * The Turnstile token the form's widget added (components/Turnstile.tsx).
 * Supabase checks it when captcha protection is on and ignores it when off.
 */
function captchaToken(formData: FormData): string | undefined {
  return String(formData.get("cf-turnstile-response") ?? "") || undefined;
}

const CAPTCHA_FAILED =
  "We couldn't confirm you're a person. Wait a moment, tick the box if one appears, and try again.";

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: { captchaToken: captchaToken(formData) },
  });
  if (error?.code === "captcha_failed") return { error: CAPTCHA_FAILED };
  if (error?.code === "email_not_confirmed") {
    return { error: "Confirm your email first — check your inbox for the link we sent." };
  }
  if (error) {
    return { error: "That email and password don't match. If you joined with Google, use the button above." };
  }

  const user = await currentUser();
  if (!user) return { error: "Something went wrong — try again." };

  const cookieStore = await cookies();
  const claimCookie = cookieStore.get(COACH_CLAIM_COOKIE)?.value;
  const destination = await arrivalFor(user, {
    claim: decodeClaim(claimCookie),
    next: String(formData.get("next") ?? ""),
  });
  if (claimCookie) cookieStore.delete(COACH_CLAIM_COOKIE);
  redirect(destination);
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!name) return { error: "Enter your name." };
  if (!validEmail(email)) return { error: "Enter a valid email address." };
  if (password.length < MIN_PASSWORD) return { error: "Passwords need at least 8 characters." };

  const origin = (await headers()).get("origin") ?? "";
  // A listing they're claiming rides in the account itself as well as the
  // cookie: the confirmation link may open in another browser, or next week.
  // Safe to trust only as far as the cookie: claimListing re-checks the token.
  const claim = decodeClaim((await cookies()).get(COACH_CLAIM_COOKIE)?.value);
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // full_name is the claim Google sends, so handle_new_user seeds it alike.
      data: {
        full_name: name,
        ...(claim ? { claim_coach_id: claim.coachId, claim_token: claim.token ?? null } : {}),
      },
      emailRedirectTo: `${origin}/auth/confirm`,
      captchaToken: captchaToken(formData),
    },
  });
  if (error?.code === "captcha_failed") return { error: CAPTCHA_FAILED };
  if (error) {
    return {
      error: error.code === "weak_password" ? error.message : "We couldn't sign you up just now. Try again in a minute.",
    };
  }

  // An email that already has an account comes back as a look-alike user with
  // no identities and no email is sent. The notice stays the same either way,
  // so this form can't be used to find out who has an account.
  if (data.user?.identities?.length) {
    // Clicking through the notice is the agreement. Stamped now, not on the
    // confirmation link: that may be opened on another device.
    await recordTermsAcceptance({ id: data.user.id, terms_accepted_at: null }).catch(() => {});
  }
  return {
    notice: "Check your email — we sent you a link to confirm your address. Already have an account? Sign in instead.",
  };
}

export async function requestPasswordReset(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!validEmail(email)) return { error: "Enter a valid email address." };
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=/reset-password`,
    captchaToken: captchaToken(formData),
  });
  // The one failure worth showing: it says nothing about the account.
  if (error?.code === "captcha_failed") return { error: CAPTCHA_FAILED };
  // Same response either way — don't reveal whether the email has an account.
  return { notice: "If that email has an account, a reset link is on its way." };
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return { error: "Passwords need at least 8 characters." };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.code === "same_password" || error.code === "weak_password" ? error.message : "That link has expired — request a new one." };
  }
  const user = await currentUser();
  redirect(user ? homeFor(user) : "/signin");
}

export async function chooseRoles(picked: ("candidate" | "coach")[]) {
  const user = await currentUser();
  if (!user) redirect("/signin");
  if (user.onboarding_complete) redirect(homeFor(user));
  const seeking = picked.includes("candidate");
  const coaching = picked.includes("coach");
  if (!seeking && !coaching) redirect("/role");
  // Someone doing both is a member with a coaching card, the same as a member
  // who adds one later: only members get matched with coaches, and an approved
  // card already lets them work as a coach (see lib/viewer-access.ts).
  // role_chosen is what the OAuth callback reads to tell a brand-new account
  // from someone who picked 'candidate' on purpose — `role` alone can't say,
  // since that's also the column default. The admin client because the
  // privilege trigger doesn't allow self-serve moves to or from coach.
  await supabaseAdmin()
    .from("profiles")
    .update({ role: seeking ? "candidate" : "coach", role_chosen: true })
    .eq("id", user.id);
  if (seeking && coaching) await startCoachDraft(user);
  else if (seeking) await discardCoachDraft(user.id);
  redirect("/onboarding");
}

/**
 * Step 1's back arrow: back to the role picker to choose again. A server
 * redirect, like the picker's own Continue, rather than a client-side push.
 */
export async function backToRoles() {
  const user = await currentUser();
  if (!user) redirect("/signin");
  if (user.onboarding_complete) redirect(homeFor(user));
  redirect("/role");
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}
