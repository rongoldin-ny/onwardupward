"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { aiFillFromSources, type AiFillResult } from "@/lib/ai-fill";
import { triggerEnrichment } from "@/lib/enrich";
import { normalizeUrl } from "@/lib/extract";
import { resumeTextFromBytes, resumeTextFromUrl } from "@/lib/resume";
import { saveImageFromUrl, saveResume } from "@/lib/uploads";

/** Deferred enrichment kick for autosaved edits — called when editing settles. */
export async function reenrichProfile(): Promise<void> {
  const user = await requireUser();
  triggerEnrichment(user.id);
}

/** Unlimited AI fills for the house account; everyone else gets exactly one. */
const AI_FILL_UNLIMITED = new Set(["r@rongoldin.com"]);

/**
 * "Fill out with AI" on the profile editor. Takes the person's website or
 * portfolio and/or a résumé PDF (from the modal), keeps both on the profile,
 * then reads them (plus LinkedIn when it's on file) and asks Claude to propose
 * values for every profile field. The proposal comes back for review; the
 * editor's autosave is what persists it. Usage is logged as an analytics event
 * via the admin client, which is also how the once-per-user cap is enforced
 * (events can't be deleted by users, so the cap sticks).
 */
export async function fillProfileWithAI(formData: FormData): Promise<{
  fill?: AiFillResult;
  portfolioUrl?: string | null;
  resumeUrl?: string | null;
  error?: string;
}> {
  const user = await requireUser();

  const admin = supabaseAdmin();
  if (!AI_FILL_UNLIMITED.has((user.email ?? "").toLowerCase())) {
    const { count } = await admin
      .from("analytics_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("event_type", "element_click")
      .contains("metadata", { element: "ai_fill" });
    if ((count ?? 0) >= 1) {
      return { error: "You've already used your one AI fill — edits are manual from here." };
    }
  }

  const portfolioRaw = String(formData.get("portfolio_url") ?? "").trim();
  const portfolio = portfolioRaw ? normalizeUrl(portfolioRaw) : user.portfolio_url;
  if (portfolioRaw && !portfolio) return { error: "That website link doesn't look right." };
  const linkedin = user.linkedin_url ? normalizeUrl(user.linkedin_url) : null;

  // A new résumé is kept on the profile as well as read, so "make it
  // available to coaches" has something to share.
  const resume = formData.get("resume");
  let resumeUrl = user.resume_url;
  let resumeText: string | null = null;
  if (resume instanceof File && resume.size > 0) {
    if (resume.type !== "application/pdf") return { error: "The résumé needs to be a PDF." };
    const bytes = await resume.arrayBuffer();
    resumeUrl = (await saveResume(resume, user.id)) ?? resumeUrl;
    resumeText = await resumeTextFromBytes(bytes);
  } else if (user.resume_url) {
    resumeText = await resumeTextFromUrl(user.resume_url);
  }

  if (!portfolio && !linkedin && !resumeText) {
    return { error: "Add your website or portfolio, or upload your résumé." };
  }

  const patch: { portfolio_url?: string | null; resume_url?: string | null } = {};
  if (portfolio !== user.portfolio_url) patch.portfolio_url = portfolio;
  if (resumeUrl !== user.resume_url) patch.resume_url = resumeUrl;
  if (Object.keys(patch).length > 0) {
    await admin.from("profiles").update(patch).eq("id", user.id);
  }

  try {
    const result = await aiFillFromSources({
      linkedinUrl: linkedin,
      portfolioUrl: portfolio,
      portfolioPassword: user.portfolio_password,
      resumeText,
    });
    if (result.fill) {
      // Count the use only on success — a bad URL or gated site shouldn't
      // burn a user's single attempt. Logged via admin so it can't be undone.
      await admin.from("analytics_events").insert({
        user_id: user.id,
        event_type: "element_click",
        metadata: { element: "ai_fill" },
      });
      // Found a headshot and they don't have one yet? Mirror and set it.
      if (result.fill.photo_url && !user.photo_url) {
        const mirrored = await saveImageFromUrl(result.fill.photo_url, user.id);
        if (mirrored) {
          await admin.from("profiles").update({ photo_url: mirrored }).eq("id", user.id);
        }
      }
    }
    return { ...result, portfolioUrl: portfolio, resumeUrl };
  } catch (e) {
    console.error("AI fill failed:", e);
    return { error: "AI fill hit a snag — please try again in a minute." };
  }
}

/**
 * /profile-test: run the AI fill pipeline against arbitrary links and return
 * the raw proposal — no cap, no logging, nothing saved. Allowlisted only.
 */
export async function testProfileFill(formData: FormData): Promise<{
  fill?: AiFillResult;
  error?: string;
}> {
  const user = await requireUser();
  const allowed =
    AI_FILL_UNLIMITED.has((user.email ?? "").toLowerCase()) ||
    process.env.NODE_ENV !== "production";
  if (!allowed) return { error: "Not available." };
  const linkedin = String(formData.get("linkedin_url") ?? "").trim();
  const portfolio = String(formData.get("portfolio_url") ?? "").trim();
  const password = String(formData.get("portfolio_password") ?? "").trim() || null;
  const resume = formData.get("resume");
  const resumeText =
    resume instanceof File && resume.size > 0
      ? await resumeTextFromBytes(await resume.arrayBuffer())
      : null;
  if (!linkedin && !portfolio && !resumeText) {
    return { error: "Add a portfolio URL, LinkedIn, or a résumé." };
  }
  try {
    return await aiFillFromSources({
      linkedinUrl: linkedin ? normalizeUrl(linkedin) : null,
      portfolioUrl: portfolio ? normalizeUrl(portfolio) : null,
      portfolioPassword: password,
      resumeText,
    });
  } catch (e) {
    console.error("test fill failed:", e);
    return { error: "Fill hit a snag — try again in a minute." };
  }
}

/** Set the growth goal inline from the dashboard, for members who skipped it. */
export async function saveGrowthGoal(text: string): Promise<{ error?: string }> {
  const user = await requireUser();
  const goal = text.trim().slice(0, 500);
  if (!goal) return { error: "Write a line or two first." };

  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("profiles")
    .update({ growth_goal: goal })
    .eq("id", user.id);
  if (error) return { error: "Couldn't save — try again." };

  triggerEnrichment(user.id);
  revalidatePath("/dashboard");
  return {};
}

/** Persist the three notification toggles. */
export async function saveNotificationPrefs(prefs: {
  messages: boolean;
  weekly_digest: boolean;
  product_updates: boolean;
}): Promise<{ error?: string }> {
  const user = await requireUser();
  const clean = {
    messages: !!prefs.messages,
    weekly_digest: !!prefs.weekly_digest,
    product_updates: !!prefs.product_updates,
  };
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("profiles")
    .update({ notification_prefs: clean })
    .eq("id", user.id);
  return error ? { error: "Couldn't save — try again." } : {};
}

/** "Allow coaches to contact me" — see app/actions/member-contact.ts. */
export async function saveCoachContact(allowed: boolean): Promise<{ error?: string }> {
  const user = await requireUser();
  const supabase = await supabaseServer();
  const { error } = await supabase
    .from("profiles")
    .update({ allow_coach_contact: !!allowed })
    .eq("id", user.id);
  return error ? { error: "Couldn't save — try again." } : {};
}
