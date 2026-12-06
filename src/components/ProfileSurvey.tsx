"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { EMOTIONS } from "@/lib/emotions";
import {
  clearProfile,
  loadProfile,
  loadRules,
  saveProfile,
  saveRules,
} from "@/lib/storage";
import { formatActionAfterIWill } from "@/lib/triggers";
import type {
  AdaptiveProfile,
  TonePreference,
  WhenThenRule,
} from "@/lib/types";

type SurveyPhase = "loading" | "survey" | "analyzing" | "card";

interface SurveyAnswers {
  trap: string | null;
  blocker: string | null;
}

type ProfileSource = "ilmu" | "saved";

const TAP_1_OPTIONS: readonly string[] = [
  "TikTok / Reels / Shorts",
  "YouTube / X rabbit holes",
  "Jumping between apps every 2 mins",
];

const TAP_2_OPTIONS: readonly string[] = [
  "Task feels too huge (overwhelmed)",
  "Scared it won't be good enough (perfectionist)",
  "Just bored / zero dopamine",
  "Blank brain — don't know step 1",
];

const TONE_OPTIONS: readonly {
  value: TonePreference;
  label: string;
  hint: string;
}[] = [
  {
    value: "calm",
    label: "Calm & gentle",
    hint: "Warm, zero-pressure nudges",
  },
  {
    value: "direct",
    label: "Direct & firm",
    hint: "Cut to the chase, no fluff",
  },
  {
    value: "manglish",
    label: "Chill Manglish / BM",
    hint: "Rojak, macam kawan",
  },
];

const TONE_CARD_LABELS: Record<TonePreference, string> = {
  calm: "Calm & gentle",
  direct: "Direct & firm",
  manglish: "Chill Manglish / BM",
};

const MICRO_STEP_STYLE_LABELS: Record<string, string> = {
  "ugly-first-draft": "Ugly first drafts",
  "tiny-checklist": "Tiny checklists (do piece #1 only)",
  "novelty-challenge": "Timer races (beat the clock)",
  "first-line-only": "First line only",
};

function formatMicroStepStyle(style: string): string {
  return (
    MICRO_STEP_STYLE_LABELS[style] ??
    style
      .split(/[-_]+/)
      .filter(Boolean)
      .join(" ")
  );
}

function emotionLabel(id: string): string {
  return EMOTIONS.find((emotion) => emotion.id === id)?.label ?? id;
}

function makeRuleId(): string {
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** True when the profile's starter When-Then rule is already saved (case-insensitive trim match). */
function isStarterRuleSaved(profile: AdaptiveProfile): boolean {
  const starter = profile.starterIntention;
  if (!starter) return false;
  const trigger = starter.trigger.trim().toLowerCase();
  const action = starter.action.trim().toLowerCase();
  return loadRules().some(
    (rule) =>
      rule.trigger.trim().toLowerCase() === trigger &&
      rule.action.trim().toLowerCase() === action,
  );
}

const ANALYZE_ERROR =
  "That check-in did not go through. Nothing is lost, tap your tone again to retry.";

/**
 * The optional 30-second, 3-tap adaptive check-in behind /profile.
 *
 * Three taps (scroll trap, blocker, tone) -> POST /api/profile-analyze ->
 * an ILMU AI (or fallback) archetype card showing exactly how Why Later?
 * is tuned. Nothing here is required: `/?rescue=<app>` never touches it.
 */
export default function ProfileSurvey() {
  const [phase, setPhase] = useState<SurveyPhase>("loading");
  const [answers, setAnswers] = useState<SurveyAnswers>({
    trap: null,
    blocker: null,
  });
  const [profile, setProfile] = useState<AdaptiveProfile | null>(null);
  const [source, setSource] = useState<ProfileSource>("saved");
  const [starterAdded, setStarterAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hydration-safe: read localStorage only after mount, never during SSR.
  useEffect(() => {
    const saved = loadProfile();
    if (saved) {
      setProfile(saved);
      setSource("saved");
      // A returning user may have already added the starter rule earlier —
      // reflect that so the button never offers a duplicate add.
      setStarterAdded(isStarterRuleSaved(saved));
      setPhase("card");
    } else {
      setPhase("survey");
    }
  }, []);

  const tap = !answers.trap ? 1 : !answers.blocker ? 2 : 3;

  const retake = useCallback(() => {
    setAnswers({ trap: null, blocker: null });
    setStarterAdded(false);
    setError(null);
    setPhase("survey");
  }, []);

  /** Abandon a retake and return to the saved profile card — nothing is overwritten or cleared. */
  const cancelRetake = useCallback(() => {
    setAnswers({ trap: null, blocker: null });
    setError(null);
    setStarterAdded(profile ? isStarterRuleSaved(profile) : false);
    setPhase("card");
  }, [profile]);

  const resetProfile = useCallback(() => {
    clearProfile();
    setProfile(null);
    setSource("saved");
    setStarterAdded(false);
    setError(null);
    setAnswers({ trap: null, blocker: null });
    setPhase("survey");
  }, []);

  const submitTone = useCallback(
    async (tone: TonePreference) => {
      const trap = answers.trap?.trim();
      const blocker = answers.blocker?.trim();
      if (!trap || !blocker) return;
      setPhase("analyzing");
      setError(null);
      try {
        const response = await fetch("/api/profile-analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trap, blocker, tone }),
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const data = (await response.json()) as AdaptiveProfile & {
          source?: unknown;
        };
        // Save the clean profile (source is badge-only UI state).
        const next: AdaptiveProfile = {
          archetype: data.archetype,
          insight: data.insight,
          scrollBreakerSeconds:
            data.scrollBreakerSeconds === 10 ? 10 : 5,
          defaultEmotion: data.defaultEmotion,
          tone: data.tone,
          microStepStyle: data.microStepStyle,
          starterIntention: data.starterIntention,
        };
        saveProfile(next);
        setProfile(next);
        setSource(data.source === "ilmu" ? "ilmu" : "saved");
        setStarterAdded(false);
        setPhase("card");
      } catch {
        // Back at tap 3 — one more tap retries. The app never crashes.
        setPhase("survey");
        setError(ANALYZE_ERROR);
      }
    },
    [answers.trap, answers.blocker],
  );

  const addStarterRule = useCallback(() => {
    if (!profile?.starterIntention) return;
    const { trigger, action } = profile.starterIntention;
    const trimmedTrigger = trigger.trim();
    const trimmedAction = action.trim();
    const duplicate = loadRules().some(
      (rule) =>
        rule.trigger.trim().toLowerCase() ===
          trimmedTrigger.toLowerCase() &&
        rule.action.trim().toLowerCase() === trimmedAction.toLowerCase(),
    );
    if (!duplicate) {
      const rule: WhenThenRule = {
        id: makeRuleId(),
        trigger: trimmedTrigger,
        action: trimmedAction,
        createdAt: new Date().toISOString(),
      };
      saveRules([...loadRules(), rule]);
    }
    setStarterAdded(true);
  }, [profile]);

  const goBackOneTap = () => {
    if (tap === 2) {
      setAnswers({ trap: null, blocker: null });
    } else if (tap === 3) {
      setAnswers({ trap: answers.trap, blocker: null });
    }
  };

  if (phase === "loading") {
    return null;
  }

  if (phase === "analyzing") {
    return (
      <section
        aria-label="Analyzing your answers"
        className="flex flex-col items-center gap-5 pt-20 text-center"
      >
        <span
          aria-hidden="true"
          className="h-14 w-14 animate-spin rounded-full border-[3px] border-dashed border-ink [animation-duration:2.4s]"
        />
        <h1 className="text-[1.9rem] leading-tight text-ink">
          Reading your answers…
        </h1>
        <p className="note text-lg">sharpening a pencil, one sec</p>
      </section>
    );
  }

  if (phase === "card" && profile) {
    const starter = profile.starterIntention;
    const tuning = [
      {
        label: "Scroll breaker",
        value:
          profile.scrollBreakerSeconds === 10 ? "10s calm breath" : "5s snappy",
      },
      {
        label: "Feeling ticked first",
        value: emotionLabel(profile.defaultEmotion),
      },
      {
        label: "Tone",
        value: TONE_CARD_LABELS[profile.tone] ?? profile.tone,
      },
      {
        label: "Micro-steps",
        value: formatMicroStepStyle(profile.microStepStyle),
      },
    ];
    return (
      <section aria-label="Your adaptive profile" className="flex flex-col gap-7">
        <article className="reveal sheet tape px-5 pb-6 pt-7">
          <div className="flex items-start justify-between gap-3">
            <p className="typed">Your scroll type</p>
            <p className="typed">
              {source === "ilmu" ? "read by ILMU AI" : "saved on this phone"}
            </p>
          </div>
          <h1 className="mt-2 text-[2.1rem] leading-[1.05] text-ink">
            <span className="hl">{profile.archetype}</span>
          </h1>
          <p className="mt-3 text-base leading-relaxed text-ink-soft">
            {profile.insight}
          </p>

          <h2 className="note mt-6 text-lg">So the app now does this:</h2>
          <dl className="mt-1 flex flex-col">
            {tuning.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline gap-2 border-b border-rule py-2"
              >
                <dt className="text-sm text-ink-soft">{row.label}</dt>
                <span
                  aria-hidden="true"
                  className="min-w-3 flex-1 translate-y-[-3px] border-b-2 border-dotted border-ink-faint"
                />
                <dd className="text-right text-sm font-bold text-ink">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </article>

        {starter ? (
          <div className="reveal flex flex-col gap-3 rotate-[0.6deg] bg-hl/45 px-5 pb-5 pt-4 shadow-[2px_3px_0_rgb(27_35_64/0.15)]">
            <p className="note text-lg">A When-Then card made for you:</p>
            <p className="text-base leading-relaxed text-ink">
              <span className="text-ink-soft">When </span>
              <span className="font-bold">{starter.trigger}</span>
              <span className="text-ink-soft">, I will </span>
              {formatActionAfterIWill(starter.action)}
            </p>
            {starterAdded ? (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <span className="font-hand text-lg text-marker">
                  <span aria-hidden="true">✓ </span>
                  <span>Added!</span>
                </span>
                <Link href="/triggers" className="link-pencil min-h-0">
                  See it in Triggers
                </Link>
              </p>
            ) : (
              <button
                type="button"
                onClick={addStarterRule}
                className="btn btn-sm w-fit"
              >
                Add starter rule to Triggers
              </button>
            )}
          </div>
        ) : null}

        <div className="flex flex-col items-center gap-2">
          <Link href="/" className="btn btn-primary w-full text-base">
            Start a rescue now
          </Link>
          <div className="flex flex-wrap justify-center gap-x-5">
            <button type="button" onClick={retake} className="link-pencil">
              Retake the 3 taps
            </button>
            <button type="button" onClick={resetProfile} className="link-pencil">
              Reset profile
            </button>
          </div>
        </div>
      </section>
    );
  }

  // --- 3-tap survey -------------------------------------------------------------
  const question =
    tap === 1
      ? "Where do you lose time most?"
      : tap === 2
        ? "What usually stops you from starting?"
        : "What tone actually moves you?";

  const rowClass =
    "group flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-hl/25 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-pen";
  const box = (
    <span
      aria-hidden="true"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border-2 border-ink bg-sheet font-hand text-lg leading-none text-marker [&>span]:opacity-0 group-hover:[&>span]:opacity-60"
    >
      <span>✓</span>
    </span>
  );

  return (
    <section aria-label="Adaptive profile survey" className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 pt-1">
        <div className="flex items-center justify-between border-b border-dashed border-ink-faint pb-2">
          <p aria-live="polite" className="typed">
            {tap} of 3
          </p>
          <span aria-hidden="true" className="flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2.5 w-6 rounded-[2px] border-[1.5px] border-ink ${
                  n < tap ? "bg-ink" : n === tap ? "bg-hl" : "bg-sheet"
                }`}
              />
            ))}
          </span>
        </div>
        <h1 className="text-[2.1rem] leading-[1.05] text-ink">
          Personalize in 30 seconds
        </h1>
        <p className="text-sm leading-relaxed text-ink-soft">
          Three taps about how your brain actually works. No essay, no
          judging.
        </p>
      </header>

      {error ? (
        <p role="alert" className="callout">
          {error}
        </p>
      ) : null}

      {answers.trap ? (
        <div className="flex flex-col gap-0.5 text-sm text-ink-soft">
          <p>
            <span className="typed">You lose time on </span>
            <span className="font-hand text-base text-marker">
              {answers.trap}
            </span>
          </p>
          {answers.blocker ? (
            <p>
              <span className="typed">What stops you: </span>
              <span className="font-hand text-base text-marker">
                {answers.blocker}
              </span>
            </p>
          ) : null}
        </div>
      ) : null}

      <div key={tap} className="reveal flex flex-col gap-3">
        <h2 className="text-[1.45rem] leading-tight text-ink">{question}</h2>
        <ul className="sheet flex flex-col divide-y divide-rule">
          {tap === 1
            ? TAP_1_OPTIONS.map((option) => (
                <li key={option}>
                  <button
                    type="button"
                    onClick={() => setAnswers({ trap: option, blocker: null })}
                    className={rowClass}
                  >
                    {box}
                    <span className="text-base font-bold text-ink">{option}</span>
                  </button>
                </li>
              ))
            : tap === 2
              ? TAP_2_OPTIONS.map((option) => (
                  <li key={option}>
                    <button
                      type="button"
                      onClick={() =>
                        setAnswers({ trap: answers.trap, blocker: option })
                      }
                      className={rowClass}
                    >
                      {box}
                      <span className="text-base font-bold text-ink">
                        {option}
                      </span>
                    </button>
                  </li>
                ))
              : TONE_OPTIONS.map((option) => (
                  <li key={option.value}>
                    <button
                      type="button"
                      onClick={() => void submitTone(option.value)}
                      className={rowClass}
                    >
                      {box}
                      <span className="flex flex-col">
                        <span className="text-base font-bold text-ink">
                          {option.label}
                        </span>
                        <span className="text-sm text-ink-soft">
                          {option.hint}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
        </ul>
        {tap === 3 ? (
          <p className="note text-base">
            Picking a tone finishes it. You can retake anytime.
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-5">
        {tap > 1 ? (
          <button type="button" onClick={goBackOneTap} className="link-pencil">
            <span aria-hidden="true">←</span> Back
          </button>
        ) : null}
        {profile ? (
          <button type="button" onClick={cancelRetake} className="link-pencil">
            Cancel, keep my saved profile
          </button>
        ) : null}
      </div>
    </section>
  );
}
