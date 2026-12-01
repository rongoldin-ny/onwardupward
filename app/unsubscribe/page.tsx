import Link from "next/link";
import { Eyebrow, PageFrame } from "@/components/ui";
import { MAIL_KIND_LABEL, verifyUnsubscribe, type MailKind } from "@/lib/unsubscribe";

export const metadata = { title: "Unsubscribe — onward/upward" };

/**
 * Where an email's "Unsubscribe" link lands. Asks for one tap rather than
 * unsubscribing on open: link scanners open every URL in an email.
 */
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const done = params.done && params.done in MAIL_KIND_LABEL ? (params.done as MailKind) : null;
  const target = done ? null : verifyUnsubscribe(params);

  return (
    <PageFrame size="narrow" centered>
      <div className="flex flex-1 flex-col px-7 pt-10 pb-10">
        <Eyebrow>Email preferences</Eyebrow>
        {done ? (
          <>
            <h1 className="mt-4 text-[30px] leading-[1.1] font-black tracking-[-0.02em] text-cream">
              You&rsquo;re unsubscribed.
            </h1>
            <p className="mt-3 text-[15px] leading-[1.5] text-secondary">
              We won&rsquo;t send you {MAIL_KIND_LABEL[done]} any more. You can turn it back on in
              Settings → Notifications.
            </p>
          </>
        ) : target ? (
          <>
            <h1 className="mt-4 text-[30px] leading-[1.1] font-black tracking-[-0.02em] text-cream">
              Stop {MAIL_KIND_LABEL[target.kind]}?
            </h1>
            <p className="mt-3 text-[15px] leading-[1.5] text-secondary">
              You&rsquo;ll still get messages from coaches and members, and account emails.
            </p>
            <form
              method="post"
              action={`/api/unsubscribe?${new URLSearchParams({
                u: target.profileId,
                k: target.kind,
                s: params.s ?? "",
                from: "page",
              }).toString()}`}
              className="mt-8"
            >
              <button
                type="submit"
                className="gold-gradient cta-glow block h-[52px] w-full rounded-full text-[15px] font-bold text-on-gold"
              >
                Unsubscribe
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-[30px] leading-[1.1] font-black tracking-[-0.02em] text-cream">
              That link didn&rsquo;t work.
            </h1>
            <p className="mt-3 text-[15px] leading-[1.5] text-secondary">
              You can turn emails off in Settings → Notifications.
            </p>
          </>
        )}
        <Link href="/settings/notifications" className="mt-8 text-center text-[14px] font-bold text-gold">
          All email settings →
        </Link>
      </div>
    </PageFrame>
  );
}
