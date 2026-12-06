"use client";

import { useEffect, useRef, useState } from "react";
import RescueProgress from "./RescueProgress";

import { formatActionAfterIWill } from "@/lib/triggers";
import type {
  AdaptiveProfile,
  EmotionId,
  MicroStepResponse,
  WhenThenRule,
} from "@/lib/types";

interface MicroStepCardProps {
  emotion: EmotionId;
  initialTask?: string;
  profile: AdaptiveProfile | null;
  savedRules: WhenThenRule[];
  joinedRoomCode: string | null;
  shareWithRoom: boolean;
  onToggleShare: (next: boolean) => void;
  onStartSprint: (payload: {
    taskLabel: string;
    microStep: string;
    estimatedMinutes: number;
  }) => void;
  onBack: () => void;
}

type MicroStepResult = MicroStepResponse & { source: string };

const TASK_MAX_CHARS = 300;

const STUDENT_PRESETS = [
  "Finish assignment intro",
  "Reply to lecturer email",
  "Siapkan slides esok, malas gila",
] as const;

const PLACEHOLDER =
  "English, BM or Manglish pun boleh. Be honest, nobody else sees this.";

const GENERIC_ERROR =
  "Could not shrink that just now. Nothing is lost, try again in a moment.";

/**
 * Step 3 — Micro-Step card.
 *
 * The user vents the avoided task (or taps a preset / saved When-Then rule),
 * then POST /api/micro-step shrinks it to a 5-minute (or 2-minute) step.
 * Room sharing is a strict opt-in that only ever applies to Step 4.
 */
export default function MicroStepCard({
  emotion,
  initialTask,
  profile,
  savedRules,
  joinedRoomCode,
  shareWithRoom,
  onToggleShare,
  onStartSprint,
  onBack,
}: MicroStepCardProps) {
  const [task, setTask] = useState(initialTask ?? "");
  const [result, setResult] = useState<MicroStepResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resultRef = useRef<HTMLElement>(null);

  // The generated step lands below the fold on a phone: bring it up.
  useEffect(() => {
    if (!result) return;
    resultRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [result]);

  const trimmedTask = task.trim();
  const canSubmit = trimmedTask.length >= 1 && !loading;

  async function fetchMicroStep(shrinkLevel: 1 | 2): Promise<void> {
    setLoading(true);
    setError(null);
    // When set, the server answered with a friendly HTTP error message.
    let httpMessage: string | null = null;
    try {
      const response = await fetch("/api/micro-step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: trimmedTask,
          emotion,
          shrinkLevel,
          profile,
        }),
      });
      if (!response.ok) {
        httpMessage = GENERIC_ERROR;
        try {
          const data = (await response.json()) as { error?: unknown };
          if (
            typeof data?.error === "string" &&
            data.error.trim().length > 0
          ) {
            httpMessage = data.error.trim();
          }
        } catch {
          // Non-JSON error body — keep the generic message.
        }
        throw new Error(httpMessage);
      }
      const data = (await response.json()) as MicroStepResult;
      setResult(data);
    } catch {
      // A failed level-2 shrink keeps the existing level-1 step visible.
      if (shrinkLevel !== 2) {
        setResult(null);
      }
      setError(httpMessage ?? GENERIC_ERROR);
    } finally {
      setLoading(false);
    }
  }

  const estimatedMinutes = result?.estimatedMinutes ?? 5;

  return (
    <section aria-label="Micro step" className="flex flex-col gap-6 pt-1">
      <RescueProgress step={3} />
      <header className="flex flex-col gap-2">
        <button type="button" onClick={onBack} className="link-pencil -mt-2 w-fit">
          <span aria-hidden="true">←</span> Back
        </button>
        <h2 className="text-[1.9rem] leading-tight text-ink">
          Shrink it until it feels silly
        </h2>
        <p className="text-sm leading-relaxed text-ink-soft">
          Ugly, tiny and done in minutes beats impressive and untouched.
        </p>
      </header>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <label htmlFor="microstep-task" className="font-bold text-ink">
            What are you avoiding?
          </label>
          <span className="typed">
            {task.length}/{TASK_MAX_CHARS}
          </span>
        </div>
        <textarea
          id="microstep-task"
          value={task}
          maxLength={TASK_MAX_CHARS}
          rows={3}
          placeholder={PLACEHOLDER}
          onChange={(event) => setTask(event.target.value)}
          className="field ruled resize-none py-0 text-base"
        />
      </div>

      <div className="flex flex-col gap-2">
        <p className="note text-lg">or steal one of these:</p>
        <div className="flex flex-wrap gap-2">
          {STUDENT_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setTask(preset)}
              className={`min-h-11 rounded-[3px] border-[1.5px] border-dashed px-3 text-sm transition-colors ${
                task === preset
                  ? "border-ink bg-hl/50 text-ink"
                  : "border-ink-faint bg-sheet text-ink hover:border-ink"
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {savedRules.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="typed">Your When-Then cards</p>
          <div className="flex flex-col gap-2">
            {savedRules.map((rule) => {
              // Keep the composed sentence clean: "…, I will open the file",
              // never "…, I will I open the file".
              const action = formatActionAfterIWill(rule.action);
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => setTask(action)}
                  className="sheet min-h-12 px-4 py-2.5 text-left text-sm leading-relaxed text-ink transition-transform hover:-translate-y-0.5"
                >
                  <span className="text-ink-soft">When </span>
                  {rule.trigger}
                  <span className="text-ink-soft">, I will </span>
                  <span className="font-bold">{action}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => void fetchMicroStep(1)}
        disabled={!canSubmit}
        className={`btn w-full text-base ${result ? "" : "btn-primary"}`}
      >
        {loading ? (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : null}
        Shrink to 5-min step
      </button>

      {error ? (
        <p role="alert" className="callout">
          {error}
        </p>
      ) : null}

      {result ? (
        <article
          ref={resultRef}
          aria-label="Your micro step"
          className="reveal sheet tape -rotate-[0.5deg] scroll-mt-6 px-5 pb-5 pt-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="typed">Your {estimatedMinutes}-minute step</p>
            <p className="typed">
              {result.source === "ilmu" ? "via ILMU AI" : "instant mode"}
            </p>
          </div>

          <p className="mt-3 font-display text-2xl leading-snug text-ink">
            <span className="hl">{result.microStep}</span>
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink-soft">
            {result.rationale}
          </p>
          <p className="note mt-4 text-lg">{result.reframe}</p>

          <button
            type="button"
            onClick={() => void fetchMicroStep(2)}
            disabled={loading}
            className="link-pencil mt-2"
          >
            Too big? Shrink more (2-min version)
          </button>
        </article>
      ) : null}

      {joinedRoomCode ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onToggleShare(!shareWithRoom)}
            aria-pressed={shareWithRoom}
            className="flex min-h-12 items-center gap-3 text-left text-sm font-bold text-ink"
          >
            <span
              aria-hidden="true"
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border-2 border-ink font-mono text-base leading-none ${
                shareWithRoom ? "bg-ink text-sheet" : "bg-sheet"
              }`}
            >
              {shareWithRoom ? "✓" : ""}
            </span>
            <span>
              {shareWithRoom
                ? `Share sprint with Room ${joinedRoomCode}`
                : "Solo only"}
            </span>
          </button>
          <p className="pl-9 text-xs leading-relaxed text-ink-soft">
            Steps 1 to 3 never leave your phone. Only the sprint timer can be
            shared, and only while this is ticked.
          </p>
        </div>
      ) : null}

      {result ? (
        <button
          type="button"
          onClick={() =>
            onStartSprint({
              taskLabel: trimmedTask,
              microStep: result.microStep,
              estimatedMinutes: result.estimatedMinutes,
            })
          }
          className="btn btn-primary w-full text-base"
        >
          Start {estimatedMinutes}-min sprint
        </button>
      ) : null}
    </section>
  );
}
