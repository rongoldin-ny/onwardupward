"use client";

import { useState } from "react";
import { FileText, Sparkles } from "lucide-react";
import { fillProfileWithAI } from "@/app/actions/settings";
import Modal from "@/components/Modal";
import { TextField } from "@/components/fields";
import { Cta } from "@/components/ui";
import type { AiFillResult } from "@/lib/ai-fill";

export type AiFillOutcome = {
  fill: AiFillResult;
  portfolioUrl: string | null;
  resumeUrl: string | null;
};

/**
 * "Fill out with AI": asks for a personal website or portfolio and/or a
 * résumé, reads both, and hands the proposal back to the editor. When a
 * résumé is on file afterwards, a second step asks whether coaches and hiring
 * managers may see it.
 */
export default function AiFillModal({
  open,
  onClose,
  initialUrl,
  hasResume,
  resumePublic,
  onFilled,
  onResumePublic,
}: {
  open: boolean;
  onClose: () => void;
  initialUrl: string;
  hasResume: boolean;
  resumePublic: boolean;
  onFilled: (outcome: AiFillOutcome) => void;
  onResumePublic: (value: boolean) => void;
}) {
  const [step, setStep] = useState<"ask" | "done">("ask");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [shareResume, setShareResume] = useState(resumePublic);
  const [resumeOnFile, setResumeOnFile] = useState(hasResume);

  function close() {
    if (pending) return;
    if (step === "done" && resumeOnFile) onResumePublic(shareResume);
    setStep("ask");
    setError(null);
    setFileName(null);
    onClose();
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const formData = new FormData(e.currentTarget);
    const url = String(formData.get("portfolio_url") ?? "").trim();
    const file = formData.get("resume");
    const hasFile = file instanceof File && file.size > 0;
    if (!url && !hasFile && !hasResume) {
      setError("Add your website or portfolio, or upload your résumé.");
      return;
    }
    setError(null);
    setPending(true);
    const result = await fillProfileWithAI(formData);
    setPending(false);
    if (result.error || !result.fill) {
      setError(result.error ?? "AI fill came back empty — please try again.");
      return;
    }
    onFilled({
      fill: result.fill,
      portfolioUrl: result.portfolioUrl ?? null,
      resumeUrl: result.resumeUrl ?? null,
    });
    setResumeOnFile(!!result.resumeUrl);
    setStep("done");
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={step === "ask" ? "Fill out your profile with AI" : "Your profile is filled in"}
    >
      {step === "ask" ? (
        <form onSubmit={submit} className="space-y-5">
          <p className="text-[14px] leading-[1.55] text-secondary">
            Share your website or portfolio, your résumé, or both. We&rsquo;ll read them and draft
            your profile for you to review.
          </p>
          <div>
            <p className="eyebrow mb-2 text-secondary">Personal website / portfolio</p>
            <TextField
              name="portfolio_url"
              placeholder="yourname.com"
              defaultValue={initialUrl}
              inputMode="url"
              autoComplete="url"
              className="!bg-surface-1"
            />
          </div>
          <div>
            <p className="eyebrow mb-2 text-secondary">Résumé</p>
            <label className="flex h-[58px] cursor-pointer items-center gap-3 rounded-full border border-dashed border-border-2 bg-surface-1 px-6 text-[15px]">
              <FileText size={16} strokeWidth={1.75} className="shrink-0 text-gold" />
              <span className={`min-w-0 truncate ${fileName ? "text-cream" : "text-muted"}`}>
                {fileName ?? (hasResume ? "Use the résumé on file, or upload a new PDF" : "Upload a PDF")}
              </span>
              <input
                type="file"
                name="resume"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => setFileName(e.currentTarget.files?.[0]?.name ?? null)}
              />
            </label>
          </div>
          {error && <p className="text-[14px] text-gold">{error}</p>}
          <Cta type="submit" disabled={pending} className="flex items-center justify-center gap-2 disabled:opacity-60">
            <Sparkles size={15} strokeWidth={1.75} />
            {pending ? "Reading…" : "Fill out my profile"}
          </Cta>
          <p className="text-center text-[12px] text-muted">
            You get one AI fill. Nothing is shown to anyone until you review it.
          </p>
        </form>
      ) : (
        <div className="space-y-5">
          <p className="text-[14px] leading-[1.55] text-secondary">
            Check what we drafted and change anything that&rsquo;s off. Edits save as you go.
          </p>
          {resumeOnFile && (
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={shareResume}
                onChange={(e) => setShareResume(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#E8C987]"
              />
              <span className="text-[14px] leading-[1.5] text-body-2">
                Make my resume available to coaches and hiring managers.
              </span>
            </label>
          )}
          <Cta type="button" onClick={close}>
            Review my profile
          </Cta>
        </div>
      )}
    </Modal>
  );
}
