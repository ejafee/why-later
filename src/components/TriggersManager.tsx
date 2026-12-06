"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { loadRules, saveRules } from "@/lib/storage";
import { formatActionAfterIWill } from "@/lib/triggers";
import type { WhenThenRule } from "@/lib/types";

const TRIGGER_MAX_CHARS = 120;
const ACTION_MAX_CHARS = 160;

const QUICK_EXAMPLES: readonly { trigger: string; action: string }[] = [
  {
    trigger: "I open TikTok in bed",
    action: "Write 3 ugly bullets",
  },
  {
    trigger: "I feel bored after lunch",
    action: "Reply to one pending email",
  },
  {
    trigger: "Blank brain at my desk",
    action: "Type the ugliest first line",
  },
];

function makeRuleId(): string {
  return `rule-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Personal "When [trigger], I will [action]" implementation-intention
 * cards (Gollwitzer & Sheeran, 2006): pre-decided cues boost
 * follow-through by removing in-the-moment negotiation.
 *
 * Everything stays private in localStorage; each card links straight into
 * a 5-minute solo sprint via `/?task=<action>`.
 */
export default function TriggersManager() {
  const [rules, setRules] = useState<WhenThenRule[]>([]);
  const [triggerText, setTriggerText] = useState("");
  const [actionText, setActionText] = useState("");

  // Hydration-safe: read localStorage only after mount, never during SSR.
  useEffect(() => {
    setRules(loadRules());
  }, []);

  const canAdd = triggerText.trim().length > 0 && actionText.trim().length > 0;

  function addRule(trigger: string, action: string): void {
    const triggerTrimmed = trigger.trim();
    const actionTrimmed = action.trim();
    if (!triggerTrimmed || !actionTrimmed) return;
    const rule: WhenThenRule = {
      id: makeRuleId(),
      trigger: triggerTrimmed,
      action: actionTrimmed,
      createdAt: new Date().toISOString(),
    };
    const next = [...loadRules(), rule];
    saveRules(next);
    setRules(next);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    addRule(triggerText, actionText);
    setTriggerText("");
    setActionText("");
  }

  function deleteRule(id: string): void {
    const next = loadRules().filter((rule) => rule.id !== id);
    saveRules(next);
    setRules(next);
  }

  return (
    <section
      id="when-then"
      aria-labelledby="when-then-title"
      className="flex scroll-mt-6 flex-col gap-5"
    >
      <header className="flex flex-col gap-1">
        <h2 id="when-then-title" className="section-title">
          <span className="mr-1.5 font-display text-2xl text-marker">1</span>When-Then cards
        </h2>
        <p className="text-sm leading-relaxed text-ink-soft">
          Decide now, while you&apos;re calm, what you&apos;ll do when the urge
          hits. Then there&apos;s nothing to argue about later.
        </p>
      </header>

      {rules.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {rules.map((rule, index) => {
            // Keep the composed sentence clean: "…, I will open the file",
            // never "…, I will I open the file".
            const action = formatActionAfterIWill(rule.action);
            return (
              <li
                key={rule.id}
                className="sheet flex flex-col gap-3 px-4 pb-3 pt-3.5"
                style={{ rotate: `${index % 2 === 0 ? -0.4 : 0.4}deg` }}
              >
                <p className="text-base leading-relaxed text-ink">
                  <span className="text-ink-soft">When </span>
                  <span className="font-bold">{rule.trigger}</span>
                  <span className="text-ink-soft">, I will </span>
                  <span className="font-bold">{action}</span>
                </p>
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={`/?task=${encodeURIComponent(action)}`}
                    className="btn btn-sm"
                  >
                    Start a rescue with this
                  </Link>
                  <button
                    type="button"
                    onClick={() => deleteRule(rule.id)}
                    aria-label={`Delete rule: ${rule.trigger}`}
                    className="flex min-h-11 min-w-11 items-center justify-center rounded-[3px] font-mono text-lg text-ink-soft transition-colors hover:bg-paper hover:text-ink"
                  >
                    <span aria-hidden="true">✕</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="note -rotate-1 text-lg">
          No cards yet. Steal an example below, or write your own.
        </p>
      )}

      <form
        className="sheet flex flex-col gap-2 px-4 pb-4 pt-3"
        onSubmit={handleSubmit}
      >
        <p className="typed">Write a new card</p>
        <div className="flex items-baseline gap-2">
          <label
            htmlFor="rule-trigger"
            className="shrink-0 font-display text-lg text-ink"
          >
            When…
          </label>
          <input
            id="rule-trigger"
            name="rule-trigger"
            type="text"
            value={triggerText}
            maxLength={TRIGGER_MAX_CHARS}
            placeholder="I open TikTok in bed"
            onChange={(event) => setTriggerText(event.target.value)}
            className="min-h-11 w-full border-b-2 border-ink bg-transparent px-1 text-base text-ink placeholder:text-ink-faint focus:border-pen focus:outline-none"
          />
        </div>
        <div className="flex items-baseline gap-2">
          <label
            htmlFor="rule-action"
            className="shrink-0 font-display text-lg text-ink"
          >
            I will…
            <span className="sr-only"> (5-minute action)</span>
          </label>
          <input
            id="rule-action"
            name="rule-action"
            type="text"
            value={actionText}
            maxLength={ACTION_MAX_CHARS}
            placeholder="write 3 ugly bullets"
            onChange={(event) => setActionText(event.target.value)}
            className="min-h-11 w-full border-b-2 border-ink bg-transparent px-1 text-base text-ink placeholder:text-ink-faint focus:border-pen focus:outline-none"
          />
        </div>
        <p className="note text-base">keep the action tiny: 5 minutes, max.</p>
        <button
          type="submit"
          disabled={!canAdd}
          className="btn btn-primary mt-2 w-full text-base"
        >
          Add When-Then rule
        </button>
      </form>

      <div className="flex flex-col gap-2">
        <p className="note text-lg">or steal one (tap to fill in):</p>
        <div className="flex flex-col gap-2">
          {QUICK_EXAMPLES.map((example) => (
            <button
              key={example.trigger}
              type="button"
              onClick={() => {
                setTriggerText(example.trigger);
                setActionText(example.action);
              }}
              className="min-h-11 rounded-[3px] border-[1.5px] border-dashed border-ink-faint bg-sheet px-3 py-2 text-left text-sm text-ink transition-colors hover:border-ink"
            >
              {`When ${example.trigger} → ${example.action}`}
            </button>
          ))}
        </div>
      </div>

      <p className="typed">
        Why this works: implementation intentions (Gollwitzer &amp; Sheeran,
        2006).
      </p>
    </section>
  );
}
