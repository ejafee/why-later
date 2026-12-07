"use client";

import { useEffect, useRef } from "react";
import RescueProgress from "./RescueProgress";
import { EMOTIONS, getEmotionMeta } from "@/lib/emotions";
import type { EmotionId, TonePreference } from "@/lib/types";

interface EmotionTriageProps {
  selected: EmotionId | null;
  defaultEmotion?: EmotionId | null;
  tone: TonePreference;
  onSelect: (id: EmotionId) => void;
  onContinue: () => void;
  onBack: () => void;
}

/**
 * Step 2 — Emotion Triage.
 *
 * The user names what is actually happening (not what they "should" feel),
 * then sees a tone-aware, zero-guilt reframe before shrinking the task.
 */
export default function EmotionTriage({
  selected,
  defaultEmotion,
  tone,
  onSelect,
  onContinue,
  onBack,
}: EmotionTriageProps) {
  const reframe = selected ? getEmotionMeta(selected, tone).reframe : null;
  const reframeRef = useRef<HTMLElement>(null);

  // On a phone the sticky note + Next button land below the fold: bring
  // them up so ticking a feeling visibly does something.
  useEffect(() => {
    if (!selected) return;
    reframeRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  }, [selected]);

  return (
    <section aria-label="Emotion triage" className="flex flex-col gap-6 pt-1">
      <RescueProgress step={2} />
      <header className="flex flex-col gap-2">
        <button type="button" onClick={onBack} className="btn-back">
          <span aria-hidden="true">←</span> Back
        </button>
        <h2 className="text-[1.9rem] leading-tight text-ink">
          What is really going on right now?
        </h2>
        <p className="text-sm leading-relaxed text-ink-soft">
          Tick the one that is true, not the one you think you should feel.
          Naming it is already half the work.
        </p>
      </header>

      <ul className="sheet flex flex-col divide-y divide-rule">
        {EMOTIONS.map((emotion, index) => {
          const isSelected = selected === emotion.id;
          const isUsual = defaultEmotion === emotion.id;
          return (
            <li
              key={emotion.id}
              className="reveal"
              style={{ "--i": index } as React.CSSProperties}
            >
              <button
                type="button"
                onClick={() => onSelect(emotion.id)}
                aria-pressed={isSelected}
                className={`flex w-full items-start gap-3.5 border-l-[6px] px-4 py-3.5 text-left transition-colors focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-pen ${
                  isSelected ? "bg-hl/25" : "hover:bg-paper/70"
                }`}
                style={{ borderLeftColor: emotion.colorToken }}
              >
                <span
                  aria-hidden="true"
                  className="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border-2 border-ink bg-sheet"
                >
                  {isSelected ? (
                    <svg
                      viewBox="0 0 24 24"
                      className="absolute -left-1 -top-2 h-8 w-8 overflow-visible"
                    >
                      <path
                        d="M4 13 L10 19 L22 2"
                        fill="none"
                        stroke="var(--color-marker)"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray="40"
                        style={
                          {
                            "--len": 40,
                            animation: "draw-line 260ms ease-out both",
                          } as React.CSSProperties
                        }
                      />
                    </svg>
                  ) : null}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="flex flex-wrap items-baseline gap-2">
                    <span className="text-lg font-bold text-ink">
                      {emotion.label}
                    </span>
                    {isUsual ? (
                      <span className="note text-base">your usual</span>
                    ) : null}
                  </span>
                  <span className="text-sm leading-relaxed text-ink-soft">
                    {emotion.shortDescription}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {reframe ? (
        <aside
          ref={reframeRef}
          key={selected}
          aria-label="Zero-guilt reframe"
          className="reveal tape relative rotate-[0.8deg] bg-hl/60 px-5 pb-5 pt-6 shadow-[2px_3px_0_rgb(27_35_64/0.15)]"
        >
          <p className="note text-lg">Read this first:</p>
          <p className="mt-1 text-base leading-relaxed text-ink">{reframe}</p>
        </aside>
      ) : null}

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onContinue}
          disabled={!selected}
          className="btn btn-primary w-full text-base"
        >
          Next: shrink the task
        </button>
        {!selected ? (
          <p className="text-center text-sm text-ink-soft">
            Pick one above to continue.
          </p>
        ) : null}
      </div>
    </section>
  );
}
