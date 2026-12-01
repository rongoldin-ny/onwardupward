"use client";

import { useEffect, useState } from "react";
import { GraduationCap, Star } from "lucide-react";
import { claimCoach } from "@/app/actions/claims";
import CoachBookLink from "@/components/CoachBookLink";
import CoachRequestForm from "@/components/CoachRequestForm";
import { MatchReason } from "@/components/MatchReason";
import {
  CertificationChips,
  FormatChips,
  MenteeChips,
  SpecialtyChips,
} from "@/components/CoachFormFields";
import CertificationInfo from "@/components/CertificationInfo";
import { TextArea, TextField } from "@/components/fields";
import { Cta, Tag } from "@/components/ui";
import {
  certificationLabels,
  pricingNotes,
  coachFormats,
  coachSpecialtyLabels,
  coachLevels,
  coachMissing,
} from "@/lib/coach-shared";
import type { CoachMatch } from "@/lib/coach-match";
import type { CoachReview } from "@/lib/coach-reviews-db";
import type { ProfileView } from "@/lib/profile-view";
import { labelForSpecialty } from "@/lib/taxonomy";
import { CardSection as Section, Labeled, useEdit, type Viewer } from "./edit-context";
import CoachReviews from "./CoachReviews";

/** The back of the card — coaching attributes. */
export default function CoachCard({
  view,
  coachingEnabled,
  onStartCoaching,
  onSubmitApplication,
  submitting = false,
  topMatch = null,
  hasPendingClaim = false,
  reviews = [],
  ownReview = null,
}: {
  view: ProfileView;
  coachingEnabled: boolean;
  onStartCoaching: () => void;
  onSubmitApplication?: () => void;
  submitting?: boolean;
  /** Streams in from the server for members; resolves null when this coach isn't one of their matches. */
  topMatch?: Promise<CoachMatch | null> | null;
  hasPendingClaim?: boolean;
  reviews?: CoachReview[];
  ownReview?: CoachReview | null;
}) {
  const { editing, viewer, scheduleSave } = useEdit();
  const coach = view.coach;
  const [mentees, setMentees] = useState<string[]>(coach?.target_mentees ?? []);
  const [specialties, setSpecialties] = useState<string[]>(coach?.specialties ?? []);
  const [certifications, setCertifications] = useState<string[]>(coach?.certifications ?? []);
  const [certOther, setCertOther] = useState(coach?.certification_other ?? "");
  const [formats, setFormats] = useState<string[]>(coach?.formats ?? []);
  const [formatOther, setFormatOther] = useState(coach?.format_other ?? "");
  const [freeIntro, setFreeIntro] = useState(!!coach?.free_intro_call);
  const [pricingOnCall, setPricingOnCall] = useState(!!coach?.pricing_on_call);
  const [match, setMatch] = useState<CoachMatch | null>(null);
  useEffect(() => {
    let live = true;
    topMatch?.then((m) => {
      if (live) setMatch(m);
    });
    return () => {
      live = false;
    };
  }, [topMatch]);

  // Darker while editing, so the fields (surface-2) stand out from the card.
  const shell = `overflow-hidden rounded-[24px] border border-border-1 p-6 ${
    editing ? "bg-page" : "bg-surface-2"
  }`;

  if (!coach && !coachingEnabled) {
    return (
      <div className={`${shell} flex min-h-[320px] flex-col items-center justify-center text-center`}>
        <span className="flex h-14 w-14 items-center justify-center rounded-full border border-gold-border text-gold">
          <GraduationCap size={22} strokeWidth={1.5} />
        </span>
        {viewer === "owner" ? (
          <>
            <h2 className="mt-5 text-[22px] font-black tracking-[-0.02em] text-cream">
              Open to coaching?
            </h2>
            <p className="mt-2 max-w-[320px] text-[14px] leading-[1.5] text-secondary">
              Join the coach bench — share what you know with designers and PMs
              from the network, on your terms.
            </p>
            <Cta type="button" onClick={onStartCoaching} className="mt-6 max-w-[240px]">
              Start coaching
            </Cta>
          </>
        ) : (
          <p className="mt-5 text-[15px] text-secondary">
            {`${view.firstName} isn't coaching (yet).`}
          </p>
        )}
      </div>
    );
  }

  const status = coach?.status ?? "draft";
  const approved = status === "approved";
  const isDraft = status === "draft";
  const missing = coach ? coachMissing(coach) : [];
  const canSubmit = missing.length === 0;
  const levels = coach ? coachLevels(coach) : [];
  // Saying the number comes on the call and then printing one is two answers
  // to the same question. The text is kept, just not shown.
  const shownPrice = coach?.pricing_on_call ? null : coach?.pricing;
  const autoSubtitle = coach
    ? [coach.company, coachSpecialtyLabels(coach)[0]].filter(Boolean).join(" · ")
    : "";
  const subtitle = coach?.title || autoSubtitle;
  const bookingDisplay = (coach?.booking_url ?? "").replace(/^mailto:/, "");

  return (
    <div className={shell}>
      {(() => {
        const badge = (
          <span
            className={`eyebrow shrink-0 rounded-full border px-3 py-1.5 ${
              approved ? "border-success/35 text-success" : "border-border-2 text-muted"
            }`}
          >
            {isDraft
              ? "Draft"
              : status === "pending"
                ? "Under review"
                : approved
                  ? "Claimed"
                  : "Unclaimed"}
          </span>
        );
        // Editing: practice first, then the headline under it. The practice
        // starts as their own name, which is what most solo coaches trade
        // under. The badge rides on the label line so the field keeps its width.
        return editing ? (
          <div>
            <div className="mb-2 flex items-center justify-between gap-4">
              <p className="eyebrow text-secondary">Practice or company name</p>
              {badge}
            </div>
            <TextField
              name="company"
              placeholder="Practice or company name"
              defaultValue={coach?.company || view.name || ""}
            />
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <h2 className="min-w-0 flex-1 text-[22px] leading-[1.15] font-black tracking-[-0.02em] text-cream">
              {subtitle || `Coaching with ${view.firstName}`}
            </h2>
            {badge}
          </div>
        );
      })()}

      {!editing && status === "unclaimed" && viewer !== "owner" && (
        <p className="mt-2 text-[12.5px] leading-[1.5] text-muted">
          This profile is hidden until claimed.
        </p>
      )}

      {editing && (
        <div className="mt-5">
          <Labeled label="Your headline">
            <TextField
              name="title"
              placeholder="e.g. Design leadership coach"
              defaultValue={coach?.title ?? ""}
            />
          </Labeled>
        </div>
      )}

      {/* Unclaimed listings: "This you?" is the page's main call to action,
          so it leads the card instead of trailing the whole listing. */}
      {!editing && coach && status === "unclaimed" && viewer !== "owner" && (
        <div className="mt-5">
          <CoachClaimCta
            coach={coach}
            viewer={viewer}
            hasPendingClaim={hasPendingClaim}
            label="This you? Claim your profile"
          />
        </div>
      )}

      {viewer === "owner" && (
        <p className="mt-3 text-[12.5px] leading-[1.5] text-secondary">
          {isDraft
            ? "Saved as a draft as you type — nobody sees it until you submit it for review."
            : status === "pending"
              ? "Under review — you'll get an email the moment you're approved. Edits save to your application."
              : "Edits go live immediately."}
        </p>
      )}

      <div className="mt-6 space-y-6">
        {editing ? (
          <>
            <Section
              title="Booking or contact link"
              pill={
                <Star size={13} strokeWidth={0} fill="currentColor" className="text-gold" aria-label="Key field" />
              }
            >
              <div className="space-y-3">
                <TextField
                  name="booking_url"
                  placeholder="Calendly, website, or email"
                  defaultValue={bookingDisplay}
                />
                <p className="px-1 text-[12px] text-muted">
                  Links, ex. Calendly or your website — or just an email address to book you.
                </p>
              </div>
            </Section>
            <Section title="Who you coach, and how">
              <div className="space-y-5">
                <SpecialtyChips
                  value={specialties}
                  onChange={(s) => {
                    setSpecialties(s);
                    scheduleSave();
                  }}
                />
                <MenteeChips
                  value={mentees}
                  onChange={(m) => {
                    setMentees(m);
                    scheduleSave();
                  }}
                />
                <FormatChips
                  value={formats}
                  other={formatOther}
                  onChange={(f) => {
                    setFormats(f);
                    scheduleSave();
                  }}
                  onOther={(o) => {
                    setFormatOther(o);
                    scheduleSave();
                  }}
                />
              </div>
            </Section>
            <Section title="The offering">
              <TextArea
                name="offering"
                rows={4}
                placeholder="What a session with you covers"
                defaultValue={coach?.offering ?? ""}
              />
            </Section>
            <Section title="Best for">
              <TextField
                name="best_for"
                placeholder="One line on who gets the most from you"
                defaultValue={coach?.best_for ?? ""}
              />
            </Section>
            <Section title="Newsletter">
              <div className="space-y-3">
                <TextField
                  name="substack_url"
                  placeholder="Your Substack or newsletter link (optional)"
                  defaultValue={coach?.substack_url ?? ""}
                />
                <p className="px-1 text-[12px] text-muted">
                  Your articles may be featured in our Reads section.
                </p>
              </div>
            </Section>
            <Section title="Coaching credentials">
              <div className="space-y-5">
                <CertificationChips
                  value={certifications}
                  other={certOther}
                  onChange={(c) => {
                    setCertifications(c);
                    scheduleSave();
                  }}
                  onOther={(o) => {
                    setCertOther(o);
                    scheduleSave();
                  }}
                />
                <TextArea
                  name="credentials"
                  rows={3}
                  placeholder="Any additional credentials or training (optional)"
                  defaultValue={coach?.credentials ?? ""}
                />
              </div>
            </Section>
            <Section title="Pricing">
              <div className="space-y-3">
                <TextField
                  name="pricing"
                  placeholder={
                    pricingOnCall ? "Discussed on the call" : "Pricing — a number or a range is fine"
                  }
                  defaultValue={coach?.pricing ?? ""}
                  readOnly={pricingOnCall}
                  aria-disabled={pricingOnCall}
                  className={pricingOnCall ? "opacity-40" : ""}
                />
                <PricingCheck
                  name="pricing_on_call"
                  label="Pricing discussed on the call"
                  checked={pricingOnCall}
                  onChange={(v) => {
                    setPricingOnCall(v);
                    scheduleSave();
                  }}
                />
                <PricingCheck
                  name="free_intro_call"
                  label="Free introductory call"
                  checked={freeIntro}
                  onChange={(v) => {
                    setFreeIntro(v);
                    scheduleSave();
                  }}
                />
              </div>
            </Section>
          </>
        ) : (
          <>
            {/* Each claim gets its own titled row: what they're certified as,
                what they specialize in, who they take, and how they work.
                Stacked as one row of chips they read as a single list. */}
            {coach && certificationLabels(coach).length > 0 && (
              <Section title="Certification" pill={<CertificationInfo />}>
                <ChipRow items={certificationLabels(coach)} />
              </Section>
            )}
            {coach && coach.specialties.length > 0 && (
              <Section title="Specializes in">
                <ChipRow items={coach.specialties.map(labelForSpecialty)} />
              </Section>
            )}
            {levels.length > 0 && (
              <Section title="Works with">
                <ChipRow items={levels} />
              </Section>
            )}
            {coach && coachFormats(coach).length > 0 && (
              <Section title="Format">
                <ChipRow items={coachFormats(coach)} />
              </Section>
            )}
            {coach?.credentials && (
              <Section title="Coaching credentials" pill={<CertificationInfo />}>
                <p className="text-[15px] leading-[1.6] text-body">{coach.credentials}</p>
              </Section>
            )}
            {coach?.offering && (
              <Section title="The offering">
                <p className="text-[15px] leading-[1.6] text-body">{coach.offering}</p>
              </Section>
            )}
            {coach?.best_for && (
              <Section title="Best for">
                <p className="text-[15px] leading-[1.6] text-body">{coach.best_for}</p>
              </Section>
            )}
            {coach && (shownPrice || pricingNotes(coach).length > 0) && (
              <Section title="Pricing">
                {shownPrice && <p className="text-[15px] leading-[1.6] text-body">{shownPrice}</p>}
                {pricingNotes(coach).length > 0 && (
                  <div className={`flex flex-wrap gap-2.5 ${shownPrice ? "mt-3" : ""}`}>
                    <ChipRow items={pricingNotes(coach)} />
                  </div>
                )}
              </Section>
            )}
            {coach?.substack_url && (
              <Section title="Newsletter">
                <a
                  href={coach.substack_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[15px] leading-[1.6] text-gold underline"
                >
                  {coach.substack_url.replace(/^https?:\/\//, "")}
                </a>
              </Section>
            )}
            {!coach?.offering && !coach?.best_for && viewer === "owner" && (
              <p className="text-[14px] text-secondary">
                Tap Edit to describe your offering and how to book you.
              </p>
            )}
            {viewer !== "owner" && match && (
              <MatchReason match={match} textClassName="text-[13px]" />
            )}
          </>
        )}
      </div>

      {!editing && coach && (
        <div className="mt-8">
          <CoachReviews
            coachId={coach.id}
            reviews={reviews}
            ownReview={ownReview}
            canReview={viewer === "member"}
            signInHref={
              viewer === "public" ? `/signin?next=${encodeURIComponent(`/coaches/${coach.id}`)}` : undefined
            }
          />
        </div>
      )}

      {viewer === "owner" && isDraft && (
        <div className="mt-8">
          <Cta
            type="button"
            onClick={onSubmitApplication}
            disabled={!canSubmit || submitting}
            className="disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit for review"}
          </Cta>
          {!canSubmit && (
            <p className="mt-3 text-center text-[12.5px] text-secondary">
              {`Add ${missing.map((m) => m.toLowerCase()).join(", ")} to submit.`}
            </p>
          )}
        </div>
      )}

    </div>
  );
}

/** A labelled checkbox that posts nothing when unticked, like any checkbox. */
function PricingCheck({
  name,
  label,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 px-1">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-[#E8C987]"
      />
      <span className="text-[13px] leading-[1.5] text-body-2">{label}</span>
    </label>
  );
}

/** A row of neutral chips — the read-mode counterpart of the chip pickers. */
function ChipRow({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {items.map((item) => (
        <Tag key={item} variant="neutral">
          {item}
        </Tag>
      ))}
    </div>
  );
}

/**
 * How to reach a live listing, shown under the profile links. Members see a
 * claimed coach's own booking link first, with a message through the platform
 * as the fallback (or the only way in, without a link). Signed-out visitors
 * sign in first. Curated seeds only have their own booking link.
 */
export function CoachConnect({
  coach,
  viewer,
}: {
  coach: NonNullable<ProfileView["coach"]>;
  viewer: Viewer;
}) {
  if (viewer === "owner" || coach.status !== "approved") return null;
  const first = (coach.full_name || "this coach").split(" ")[0];
  const label = `Connect with ${first}`;
  const book = coach.booking_url
    ? (
        <CoachBookLink
          coachId={coach.id}
          coachName={coach.full_name}
          href={coach.booking_url}
          className={claimButtonClass}
        >
          {coach.booking_url.startsWith("mailto:") ? `Email ${first}` : `Book with ${first}`}
        </CoachBookLink>
      )
    : null;
  // A claimed coach's own booking link leads (it's what they asked members to
  // use, and the click counts as a request); messaging through the platform
  // stays one tap away. Without a link, the message is the way in.
  if (coach.profile_id && viewer === "member") {
    if (!book) return <CoachRequestForm coachId={coach.id} coachName={coach.full_name} label={label} />;
    return (
      <div className="space-y-3">
        {book}
        <CoachRequestForm
          coachId={coach.id}
          coachName={coach.full_name}
          label={`Or send ${first} a message`}
          quiet
        />
      </div>
    );
  }
  if (coach.profile_id && viewer === "public") {
    return (
      <a href={`/signin?next=${encodeURIComponent(`/coaches/${coach.id}`)}`} className={claimButtonClass}>
        {label}
      </a>
    );
  }
  if (book) return book;
  return null;
}

/** Every "This you?" claim button: solid gold, dark on-gold text. */
const claimButtonClass =
  "gold-gradient cta-glow block w-full rounded-full px-6 py-4 text-center text-[15px] font-bold text-on-gold";

/**
 * "This you?" for unclaimed listings — a pending notice, a member claim
 * button, or a sign-up link for signed-out visitors. Null for anything else.
 */
export function CoachClaimCta({
  coach,
  viewer,
  hasPendingClaim,
  label,
}: {
  coach: NonNullable<ProfileView["coach"]>;
  viewer: Viewer;
  hasPendingClaim: boolean;
  /** Overrides the default per-viewer CTA copy. */
  label?: string;
}) {
  if (coach.status !== "unclaimed" || viewer === "owner") return null;
  if (hasPendingClaim) {
    return (
      <p className="rounded-full border border-border-2 px-6 py-4 text-center text-[15px] font-bold text-secondary">
        Claim pending review
      </p>
    );
  }
  if (viewer === "member") {
    return (
      // A <form> here would nest inside ProfilePage's own outer <form>
      // (the autosave form) — browsers don't allow nested forms and
      // reassociate the submit button with the outer one instead, so
      // this calls the server action directly from a plain button.
      <>
        <button
          type="button"
          onClick={() => void claimCoach(coach.id)}
          className={claimButtonClass}
        >
          {label ?? "This you? Claim your slot"}
        </button>
        <ForCoachesLink />
      </>
    );
  }
  return (
    <>
      <a
        href={`/claim/${coach.id}`}
        className={claimButtonClass}
      >
        {label ?? "This you? Claim your listing"}
      </a>
      <p className="mt-3 text-center text-[12.5px] leading-[1.5] text-secondary">
        Create an account and this page becomes yours to edit.{" "}
        {/* Through /claim so the claim survives signing in, rather than landing
            them back here signed in, where an unclaimed listing is hidden. */}
        <a href={`/claim/${coach.id}?to=signin`}>Already a member?</a>
      </p>
      <ForCoachesLink />
    </>
  );
}

/** For a coach deciding whether to claim: what the platform does for them. */
function ForCoachesLink() {
  return (
    <p className="mt-3 text-center text-[12.5px] leading-[1.5]">
      <a href="/for-coaches" target="_blank" rel="noopener" className="font-bold text-gold">
        {/* Shorter on phones, where the full line wraps. */}
        <span className="md:hidden">About onward/upward for coaches →</span>
        <span className="hidden md:inline">Learn more about onward/upward for coaches →</span>
      </a>
    </p>
  );
}
