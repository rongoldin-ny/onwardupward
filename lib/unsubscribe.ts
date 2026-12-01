import { createHmac, timingSafeEqual } from "crypto";

/**
 * One-click unsubscribe for the broadcast emails (weekly digest, product
 * updates). Each link names the account and the mail type and carries an HMAC
 * of both, so it works without signing in and can't be pointed at anyone else.
 *
 * Keyed off the service-role key: server-only, already set everywhere the app
 * runs, and rotating it (which would void old links) is rare.
 */

export type MailKind = "weekly_digest" | "product_updates";

const KINDS: MailKind[] = ["weekly_digest", "product_updates"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sign(profileId: string, kind: MailKind): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createHmac("sha256", `unsubscribe:${key}`).update(`${profileId}:${kind}`).digest("hex").slice(0, 32);
}

function query(profileId: string, kind: MailKind): string {
  return new URLSearchParams({ u: profileId, k: kind, s: sign(profileId, kind) }).toString();
}

/** The page a person lands on from the email's footer link. */
export function unsubscribePageUrl(profileId: string, kind: MailKind): string {
  return `https://onwardupward.io/unsubscribe?${query(profileId, kind)}`;
}

/** Headers that give mail apps their own "Unsubscribe" button (RFC 8058 one-click). */
export function unsubscribeHeaders(profileId: string, kind: MailKind): Record<string, string> {
  return {
    "List-Unsubscribe": `<https://onwardupward.io/api/unsubscribe?${query(profileId, kind)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/** The account and mail type a link names, or null if it was altered. */
export function verifyUnsubscribe(params: {
  u?: string | null;
  k?: string | null;
  s?: string | null;
}): { profileId: string; kind: MailKind } | null {
  const { u, k, s } = params;
  if (!u || !k || !s || !UUID.test(u) || !KINDS.includes(k as MailKind)) return null;
  const expected = Buffer.from(sign(u, k as MailKind));
  const given = Buffer.from(s);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return { profileId: u, kind: k as MailKind };
}

export const MAIL_KIND_LABEL: Record<MailKind, string> = {
  weekly_digest: "the weekly digest",
  product_updates: "product updates",
};
