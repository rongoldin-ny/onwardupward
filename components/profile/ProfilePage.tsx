"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Link2, Pencil, X } from "lucide-react";
import { submitCoachApplication } from "@/app/actions/coaches";
import { trackElementClick } from "@/app/actions/engage";
import { saveProfilePage } from "@/app/actions/profile";
import { reenrichProfile } from "@/app/actions/settings";
import FlashToast from "@/components/FlashToast";
import { CtaLink, PageFrame } from "@/components/ui";
import { closeTarget } from "@/lib/route-history";
import type { CoachMatch } from "@/lib/coach-match";
import type { CoachReview } from "@/lib/coach-reviews-db";
import type { Profile } from "@/lib/db";
import { coachFromForm, coachMissing } from "@/lib/coach-shared";
import type { ProfileView } from "@/lib/profile-view";
import AiFillModal, { type AiFillOutcome } from "./AiFillModal";
import CoachCard from "./CoachCard";
import CompletionCard from "./CompletionCard";
import { EditContext, type TrackedElement, type Viewer } from "./edit-context";
import FlipCard, { type CardSide } from "./FlipCard";
import IdentityPanel from "./IdentityPanel";
import PlayerCard, { type PlayerCardHandle } from "./PlayerCard";

/** Set once a coach has seen the "tell users about your background" tip. */
const PROFILE_TIP_KEY = "ou.tip.profile-tab";

/** Owner header actions: share a row evenly on mobile, natural width on desktop. */
const actionClass =
  "flex h-11 flex-auto items-center justify-center gap-2 rounded-full px-4 text-[14px] font-bold whitespace-nowrap md:flex-none md:px-5";

/**
 * One profile for every user type. The owner edits in place — every field
 * lives in a single form that autosaves; visitors get the same layout
 * read-only.
 */
export default function ProfilePage({
  view,
  viewer,
  initialSide,
  communitySkills = [],
  topMatch = null,
  hasPendingClaim = false,
  reviews = [],
  ownReview = null,
  notice,
}: {
  view: ProfileView;
  viewer: Viewer;
  initialSide: CardSide;
  communitySkills?: string[];
  topMatch?: Promise<CoachMatch | null> | null;
  hasPendingClaim?: boolean;
  reviews?: CoachReview[];
  ownReview?: CoachReview | null;
  /** One-shot confirmation for people arriving from a redirect (e.g. a claim). */
  notice?: string;
}) {
  const router = useRouter();
  const [v, setV] = useState(view);
  useEffect(() => setV(view), [view]);

  const [editing, setEditing] = useState(false);
  const [side, setSide] = useState<CardSide>(initialSide);
  const [coachingEnabled, setCoachingEnabled] = useState(!!view.coach);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [profileTip, setProfileTip] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ver, setVer] = useState(0);
  // What the open form says is still missing, recomputed on every edit so the
  // Coach tab's dot clears the moment the gap is filled rather than after the
  // save that follows a second and a half later.
  const [liveListingMissing, setLiveListingMissing] = useState<string[] | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const playerRef = useRef<PlayerCardHandle>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // ------------------------------------------------------------- autosave
  // The form only carries every field while editing; a save that ran after
  // the inputs unmounted would null them out, so saves are gated on this ref.
  const editingRef = useRef(false);
  editingRef.current = editing;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enrichTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<Promise<void> | null>(null);
  const dirtyRef = useRef(false);

  const runSave = useCallback(async () => {
    if (!formRef.current || !editingRef.current) return;
    if (inflight.current) {
      dirtyRef.current = true;
      return inflight.current;
    }
    dirtyRef.current = false;
    setSaveState("saving");
    const formData = new FormData(formRef.current);
    formData.set("autosave", "1");
    const run = (async () => {
      const result = await saveProfilePage(formData);
      if (result.error) {
        setError(result.error);
        setToast(result.error);
        setSaveState("idle");
        return;
      }
      setError(null);
      setSaveState("saved");
      if (result.images && !dirtyRef.current) playerRef.current?.commitSavedImages(result.images);
      setV((cur) => ({
        ...cur,
        photoUrl: result.photoUrl ?? cur.photoUrl,
        missingRequired: result.missingRequired ?? cur.missingRequired,
        coach: result.coach ?? cur.coach,
      }));
      // The saved row is the better answer now.
      setLiveListingMissing(null);
      if (enrichTimer.current) clearTimeout(enrichTimer.current);
      enrichTimer.current = setTimeout(() => void reenrichProfile(), 20_000);
    })();
    inflight.current = run;
    await run;
    inflight.current = null;
    if (dirtyRef.current && editingRef.current) await runSave();
  }, []);

  const scheduleSave = useCallback(() => {
    // Answer "what's still missing" from the open form, so the Coach tab's dot
    // clears as the gap is filled rather than after the save a second and a
    // half later. The saved row takes over again when that save returns.
    const listing = v.coach;
    if (formRef.current && listing) {
      setLiveListingMissing(coachMissing(coachFromForm(new FormData(formRef.current), listing)));
    }
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void runSave(), 1500);
  }, [runSave, v.coach]);

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (enrichTimer.current) clearTimeout(enrichTimer.current);
    },
    [],
  );

  async function flushSave() {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (inflight.current) await inflight.current;
    await runSave();
  }

  async function finishEditing() {
    await flushSave();
    setEditing(false);
    router.refresh();
  }

  /** Close: save anything pending, then return to the last in-app page (or home). */
  async function close() {
    if (editing) await flushSave();
    router.push(closeTarget(window.location.pathname));
  }

  async function handleSubmitApplication() {
    if (submitting) return;
    setSubmitting(true);
    if (editing) await flushSave();
    const result = await submitCoachApplication();
    setSubmitting(false);
    if (result.error) {
      setToast(result.error);
      return;
    }
    if (result.coach) setV((cur) => ({ ...cur, coach: result.coach ?? cur.coach }));
    setToast("Application sent ✓ — we'll email you when you're approved.");
  }

  // --------------------------------------------------------- profile tip
  // Coaches see a one-time tip over the Profile tab, so the Coach tab isn't
  // the only side they fill in. "Once" lives in this browser: it's marked seen
  // the first time it shows.
  const tipEligible = viewer === "owner" && !!view.coach && !!view.player;
  useEffect(() => {
    if (!tipEligible) return;
    const t = setTimeout(() => {
      try {
        if (localStorage.getItem(PROFILE_TIP_KEY)) return;
        localStorage.setItem(PROFILE_TIP_KEY, "1");
      } catch {
        return; // no storage (private mode etc.): skip the tip rather than show it every time
      }
      setProfileTip(true);
    }, 600);
    return () => clearTimeout(t);
  }, [tipEligible]);

  // ------------------------------------------------------------- AI fill
  /** The modal's proposal lands in the editor for review; autosave keeps it. */
  function applyAiFill({ fill: f, portfolioUrl, resumeUrl }: AiFillOutcome) {
    setError(null);
    setV((cur) => {
      const p = cur.raw.profile;
      if (!p) return cur;
      const profile: Profile = {
        ...p,
        name: f.name ?? p.name,
        role_type: f.role_type ?? p.role_type,
        career_stage: f.career_stage ?? p.career_stage,
        location_country: f.location_country ?? p.location_country,
        location_state: f.location_state ?? p.location_state,
        location_city: f.location_city ?? p.location_city,
        bio: f.bio ?? p.bio,
        last_role_text: f.last_role_text ?? p.last_role_text,
        portfolio_url: portfolioUrl ?? p.portfolio_url,
        resume_url: resumeUrl ?? p.resume_url,
        // dream_job is deliberately never AI-filled — that one stays theirs.
        brags: f.brags.length > 0 ? f.brags : p.brags,
      };
      const work =
        f.work.length > 0
          ? f.work.map((w, i) => ({ ...(cur.raw.work[i] ?? {}), title: w.title, company: w.company }))
          : cur.raw.work;
      const references = [...cur.raw.references];
      for (const candidate of f.references) {
        if (references.length >= 3) break;
        if (references.some((r) => r?.full_name === candidate.full_name)) continue;
        references.push({
          full_name: candidate.full_name,
          current_title: candidate.current_title ?? "",
          linkedin_url: candidate.linkedin_url ?? "",
        } as (typeof references)[number]);
      }
      return {
        ...cur,
        raw: { profile, work: work as typeof cur.raw.work, references },
      };
    });
    playerRef.current?.applyFill(f);
    setVer((n) => n + 1);
    setEditing(true);
    setSide("player");
    scheduleSave();
  }

  /** The modal's last step; the box lives in the open editor, so tick it there. */
  function applyResumePublic(value: boolean) {
    const box = formRef.current?.querySelector<HTMLInputElement>('input[name="resume_public"]');
    if (box) box.checked = value;
    setV((cur) =>
      cur.raw.profile ? { ...cur, raw: { ...cur.raw, profile: { ...cur.raw.profile, resume_public: value } } } : cur,
    );
    scheduleSave();
  }

  async function share() {
    const url = `${window.location.origin}/p/${v.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast("Public link copied ✓");
    } catch {
      setToast(url);
    }
  }

  const track = useCallback(
    (element: TrackedElement) => {
      if (viewer === "member" && v.raw.profile) void trackElementClick(v.id, element);
    },
    [viewer, v.id, v.raw.profile],
  );

  const isOwner = viewer === "owner";
  // New profiles (no background yet) get "Fill out with AI" up top; anyone
  // editing can still reach it there.
  const showAiFill = isOwner && !!v.raw.profile && (editing || !v.raw.profile.bio);
  // Unclaimed coach listings lead with "This you? Claim your profile" (in
  // CoachCard), so the generic sign-up buttons step aside.
  const claimable = v.coach?.status === "unclaimed";
  const hasPlayer = !!v.player;
  // Visitors only get the Profile/Coach tabs when there's a live coach listing
  // to show. Owners always see both — their Coach side invites them to start.
  const showCoachSide = isOwner || v.coach?.status === "approved";
  // What each side still needs, shown on its own tab's card. No dots on the
  // tabs themselves: they read as errors on a profile that's just new.
  const profileMissing = v.missingRequired;
  const listingMissing = liveListingMissing ?? (v.coach ? coachMissing(v.coach) : []);

  // The card belongs to its side, so it rides inside the flip face rather
  // than under the whole scene: the two faces share one grid cell sized to the
  // taller of them, and anything after the scene sits below that dead space.
  // It leads the face rather than trailing it — what's left to fill in is a
  // reminder, and a reminder below a screenful of content is a footnote.
  const profileCard = isOwner && !editing && v.raw.profile && (
    <CompletionCard
      heading="A few things left before your profile goes live"
      missing={profileMissing.map((m) => m.charAt(0).toUpperCase() + m.slice(1))}
      ctaLabel="Finish your profile"
      ctaLabelShort="Finish"
      onEdit={() => setEditing(true)}
    />
  );
  const listingCard = isOwner && !editing && v.coach && (
    <CompletionCard
      heading="A few things left before members can be matched to you"
      missing={listingMissing}
      ctaLabel="Finish your listing"
      ctaLabelShort="Add more"
      onEdit={() => setEditing(true)}
    />
  );

  const player = (
    <>
      {profileCard}
      <PlayerCard ref={playerRef} view={v} ver={ver} communitySkills={communitySkills} />
    </>
  );

  const card = hasPlayer && !showCoachSide ? (
    player
  ) : hasPlayer ? (
    <FlipCard
      side={side}
      onSide={setSide}
      hint={
        profileTip && !editing
          ? {
              side: "player",
              text: "Tell users about your background outside of coaching.",
              onDismiss: () => setProfileTip(false),
            }
          : undefined
      }
      front={player}
      back={
        <>
          {listingCard}
          <CoachCard
            view={v}
            coachingEnabled={coachingEnabled}
            onStartCoaching={() => {
              setCoachingEnabled(true);
              setEditing(true);
            }}
            onSubmitApplication={handleSubmitApplication}
            submitting={submitting}
            topMatch={topMatch}
            hasPendingClaim={hasPendingClaim}
            reviews={reviews}
            ownReview={ownReview}
          />
        </>
      }
    />
  ) : (
    <>
      {listingCard}
      <CoachCard
        view={v}
        coachingEnabled={!!v.coach}
        onStartCoaching={() => {}}
        topMatch={topMatch}
        hasPendingClaim={hasPendingClaim}
        reviews={reviews}
        ownReview={ownReview}
      />
    </>
  );

  return (
    <PageFrame size="modal">
      <div className="flex flex-1 flex-col">
        {viewer === "public" && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-gold-border bg-gold-tint px-6 py-4">
            <p className="text-[14px] font-bold text-gold">
              onward/upward — a growth network for people in tech.
            </p>
            <div className="flex shrink-0 items-center gap-5">
              <a
                href="https://onwardupward.io"
                target="_blank"
                rel="noreferrer"
                className="text-[14px] font-bold whitespace-nowrap text-gold"
              >
                Learn more →
              </a>
              {!claimable && (
                <Link
                  href="/signup"
                  className="gold-gradient cta-glow shrink-0 rounded-full px-5 py-2.5 text-[14px] font-bold text-on-gold"
                >
                  Join the waitlist
                </Link>
              )}
            </div>
          </div>
        )}

        <form
          ref={formRef}
          onSubmit={(e) => e.preventDefault()}
          onInput={editing ? scheduleSave : undefined}
          className="flex flex-1 flex-col px-6 pt-6 pb-8 lg:px-10 lg:pb-10"
        >
          <div className="hero-glow" />
          <header className="flex flex-wrap items-center justify-end gap-3">
            {isOwner && (
              <>
                {/* Mobile: close + save status on one row, actions on their own
                    row below. The site's hamburger menu is hidden on profile
                    pages (SiteNavClient), so this X is the way back out. */}
                <div className="flex w-full items-center gap-3 md:mr-auto md:w-auto">
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={close}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border-2 md:hidden"
                  >
                    <X size={16} strokeWidth={1.5} className="text-secondary" />
                  </button>
                  <span className="text-[12px] text-secondary" aria-live="polite">
                    {saveState === "saving"
                      ? "Saving…"
                      : saveState === "saved"
                        ? "Saved ✓ — autosaves as you type"
                        : editing
                          ? "Autosaves as you type"
                          : ""}
                  </span>
                </div>
                <div className="flex w-full gap-2 md:w-auto md:gap-3">
                  <button
                    type="button"
                    onClick={share}
                    className={`${actionClass} border border-border-2 text-cream`}
                  >
                    <Link2 size={15} strokeWidth={1.75} />
                    Share
                  </button>
                  {editing ? (
                    <button
                      type="button"
                      onClick={finishEditing}
                      className={`${actionClass} gold-gradient cta-glow text-on-gold`}
                    >
                      <Check size={15} strokeWidth={2.25} />
                      Done<span className="hidden md:inline"> editing</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className={`${actionClass} border border-gold-border text-gold`}
                    >
                      <Pencil size={14} strokeWidth={1.75} />
                      Edit
                    </button>
                  )}
                </div>
              </>
            )}
            {viewer === "member" && (
              <button
                type="button"
                aria-label="Close"
                onClick={close}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-border-2"
              >
                <X size={16} strokeWidth={1.5} className="text-secondary" />
              </button>
            )}
          </header>

          {error && <p className="mt-4 text-[14px] text-gold">{error}</p>}

          {notice && (
            <div className="mt-5">
              <FlashToast message={notice} />
            </div>
          )}

          <EditContext.Provider value={{ editing: isOwner && editing, viewer, scheduleSave, track }}>
            <main className="mt-4 lg:mt-6 lg:grid lg:grid-cols-[300px_1fr] lg:items-start lg:gap-12">
              <IdentityPanel view={v} ver={ver} onAiFill={showAiFill ? () => setAiOpen(true) : undefined} />
              <div className="mt-9 lg:mt-0">{card}</div>
            </main>
          </EditContext.Provider>

          <input type="hidden" name="coaching_enabled" value={coachingEnabled ? "1" : ""} />

          {viewer === "public" && !claimable && (
            <footer className="mt-10">
              <CtaLink href="/signup">Join the waitlist</CtaLink>
            </footer>
          )}
        </form>

        {isOwner && v.raw.profile && (
          <AiFillModal
            open={aiOpen}
            onClose={() => setAiOpen(false)}
            initialUrl={v.raw.profile.portfolio_url ?? v.raw.profile.website_url ?? ""}
            hasResume={!!v.raw.profile.resume_url}
            resumePublic={v.raw.profile.resume_public}
            onFilled={applyAiFill}
            onResumePublic={applyResumePublic}
          />
        )}

        <div
          className={`fixed top-6 left-1/2 z-30 w-[calc(100%-48px)] max-w-[382px] -translate-x-1/2 rounded-full border border-gold-border bg-surface-2 px-6 py-4 text-center text-[15px] font-medium text-cream transition-opacity duration-300 ${
            toast ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        >
          {toast}
        </div>
      </div>
    </PageFrame>
  );
}
