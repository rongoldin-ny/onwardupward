"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

export type CardSide = "player" | "coach";

/** Player / Coach faces on one 3D card, switched by a segmented control. */
export default function FlipCard({
  side,
  onSide,
  front,
  back,
  hint,
}: {
  side: CardSide;
  onSide: (side: CardSide) => void;
  front: ReactNode;
  back: ReactNode;
  /** A one-off tip in a bubble above one tab; the owner decides when it shows. */
  hint?: { side: CardSide; text: string; onDismiss: () => void };
}) {
  return (
    <div>
      <div
        role="tablist"
        aria-label="Card side"
        className="mx-auto flex w-fit gap-1 rounded-full border border-border-1 bg-surface-2 p-1"
      >
        {(["player", "coach"] as const).map((s) => (
          <div key={s} className="relative">
            {hint?.side === s && (
              <div
                role="status"
                className="absolute bottom-full left-1/2 z-10 mb-3 w-[240px] -translate-x-1/2 rounded-[16px] border border-gold-border bg-surface-2 py-3 pr-9 pl-4 text-left text-[13px] leading-[1.45] text-cream shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
              >
                {hint.text}
                <button
                  type="button"
                  aria-label="Dismiss tip"
                  onClick={hint.onDismiss}
                  className="absolute top-2 right-2 p-1 text-secondary"
                >
                  <X size={14} strokeWidth={1.75} />
                </button>
                {/* The arrow, pointing down at the tab. */}
                <span
                  aria-hidden
                  className="absolute top-full left-1/2 -mt-[5px] h-[10px] w-[10px] -translate-x-1/2 rotate-45 border-r border-b border-gold-border bg-surface-2"
                />
              </div>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={side === s}
              onClick={() => {
                if (hint?.side === s) hint.onDismiss();
                onSide(s);
              }}
              className={`rounded-full px-5 py-2 text-[13px] font-bold transition-colors ${
                side === s ? "gold-gradient text-on-gold" : "text-secondary"
              }`}
            >
              {s === "player" ? "Profile" : "Coach"}
            </button>
          </div>
        ))}
      </div>
      <div className={`flip-scene mt-4 ${side === "coach" ? "is-flipped" : ""}`}>
        <div className="flip-inner">
          <div className="flip-face" inert={side !== "player"}>
            {front}
          </div>
          <div className="flip-face flip-back" inert={side !== "coach"}>
            {back}
          </div>
        </div>
      </div>
    </div>
  );
}
