import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Pencil, Search, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { coachMissing } from "@/lib/coach-shared";
import { getCoachByProfileId } from "@/lib/coaches-db";
import { coachAnalytics } from "@/lib/coach-analytics";
import { getCoachRequests } from "@/lib/coach-requests";
import { getReferences, getWorkHistory, type Profile } from "@/lib/db";
import { signOut } from "@/app/actions/auth";
import CoachAnalyticsTiles, { BookingLinkNudge } from "@/components/CoachAnalyticsTiles";
import CoachRequests from "@/components/CoachRequests";
import FlashToast from "@/components/FlashToast";
import { Card, Eyebrow, Logo, PageFrame } from "@/components/ui";

export const metadata = { title: "Coach — onward/upward" };

/**
 * Coach home: what to do next on one side, how the listing is doing on the
 * other (stacked on mobile, actions first). Editing lives on the profile.
 */
export default async function CoachHubPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { welcome } = await searchParams;
  const user = await requireUser();
  if (user.role !== "coach") redirect("/");
  const listing = await getCoachByProfileId(user.id);
  if (!listing) redirect("/profile?side=coach");

  const [analytics, requests, work, refs] = await Promise.all([
    coachAnalytics(listing.id),
    getCoachRequests(listing.id),
    getWorkHistory(user.id),
    getReferences(user.id),
  ]);
  const profileTabEmpty = isProfileTabEmpty(user, work.length + refs.length);
  const missing = coachMissing(listing);

  return (
    <PageFrame size="wide">
      <div className="flex flex-1 flex-col px-7 pt-8 pb-10 lg:px-10">
        <header className="flex items-center justify-between">
          <span className="md:hidden"><Logo full /></span>
          {/* Mobile signs out from the site menu, whose button sits here. */}
          <form action={signOut} className="ml-auto hidden md:block">
            <button type="submit" className="text-[13px] text-muted">
              Sign out
            </button>
          </form>
        </header>

        <main className="mt-10">
          {/* Landing here straight from a claim — no role picker, no wizard. */}
          {welcome === "coach" && (
            <div className="mb-7">
              <FlashToast message="You're in! Check your coaching profile and refine it as you like." />
            </div>
          )}
          <Eyebrow>Coaching on onward/upward</Eyebrow>
          <h1 className="mt-4 text-[32px] leading-[1.1] font-black tracking-[-0.02em] text-cream">
            {listing.status === "draft"
              ? "Finish your coaching card."
              : listing.status === "pending"
                ? "Under review."
                : "Your listing is live."}
          </h1>
          <p className="mt-3 text-[15px] leading-[1.5] text-secondary">
            {listing.status === "draft"
              ? "Your coaching card is saved as a draft. Submit it for review from your profile when it's ready."
              : listing.status === "pending"
                ? "We're reviewing your listing — you'll get an email the moment it's approved. Edits on your profile are saved to your application."
                : "Members can find you in the coaches directory and book sessions through your link. Edits on your profile go live immediately."}
          </p>

          <div className="mt-9 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
            <section>
              <Eyebrow>Next steps</Eyebrow>
              <div className="mt-4 space-y-3">
                {/* The one thing to do first: a listing missing these is a
                    listing members can't be matched to. */}
                {missing.length > 0 && (
                  <Link
                    href="/profile?side=coach"
                    className="gold-gradient cta-glow block rounded-[20px] p-5 text-on-gold"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-[18px] font-black tracking-[-0.02em]">
                        Complete your coaching profile
                      </h2>
                      <ArrowRight size={18} strokeWidth={2} className="shrink-0" />
                    </div>
                    <p className="mt-1.5 text-[13px] font-medium text-on-gold/75">
                      {`Add ${missing.map((m) => m.toLowerCase()).join(", ")} so members can be matched to you.`}
                    </p>
                  </Link>
                )}
                {/* Stays until they've put anything at all on the Profile tab. */}
                {profileTabEmpty && (
                  <Link href="/profile" className="block">
                    <Card className="card-hover flex items-center justify-between gap-4 border-gold-active p-5">
                      <div className="flex items-start gap-3">
                        <UserRound size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-gold" />
                        <div>
                          <p className="text-[15px] font-bold text-cream">Add to your profile</p>
                          <p className="mt-1 text-[13px] leading-[1.5] text-secondary">
                            Tell users about your background outside of coaching under the Profile
                            tab to build trust and credibility.
                          </p>
                        </div>
                      </div>
                      <ArrowRight size={18} strokeWidth={1.5} className="shrink-0 text-gold" />
                    </Card>
                  </Link>
                )}
                {!listing.booking_url && <BookingLinkNudge />}
                <ActionRow href="/profile?side=coach" icon={<Pencil size={16} strokeWidth={1.75} />}>
                  Edit your profile
                </ActionRow>
                <ActionRow href="/coaches" icon={<Search size={16} strokeWidth={1.75} />}>
                  Browse the coach directory
                </ActionRow>
              </div>
            </section>

            <div className="mt-10 lg:mt-0">
              <section>
                <Eyebrow>Messages from members</Eyebrow>
                <div className="mt-4">
                  <CoachRequests requests={requests} />
                </div>
              </section>
              <section className="mt-10">
                <Eyebrow>Your stats</Eyebrow>
                <div className="mt-4">
                  <CoachAnalyticsTiles analytics={analytics} />
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>
    </PageFrame>
  );
}

function ActionRow({
  href,
  icon,
  children,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className="block">
      <Card className="card-hover flex items-center gap-3 p-5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold-border text-gold">
          {icon}
        </span>
        <span className="flex-1 text-[15px] font-bold text-cream">{children}</span>
        <ArrowRight size={18} strokeWidth={1.5} className="shrink-0 text-gold" />
      </Card>
    </Link>
  );
}

/**
 * Nothing on the Profile tab yet: the same fields the profile card treats as
 * empty (PlayerCard), plus work history and references counted by the caller.
 */
function isProfileTabEmpty(p: Profile, rows: number): boolean {
  return (
    rows === 0 &&
    !p.role_type &&
    !p.career_stage &&
    !p.dream_job &&
    !p.growth_goal &&
    !p.last_role_text &&
    (p.brags ?? []).length === 0 &&
    (p.industries ?? []).length === 0 &&
    (p.ai_superpowers ?? []).length === 0 &&
    (p.portfolio_images ?? []).length === 0
  );
}
