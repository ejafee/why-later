"use client";

import { useEffect, useRef, useState } from "react";
import RescueProgress from "./RescueProgress";

interface ScrollBreakerProps {
  seconds: 5 | 10;
  sourceApp?: string | null;
  onComplete: () => void;
  onCancel?: () => void;
}

const SUBTITLE =
  "Autopilot interrupted. Nobody is grading this, just breathe with the circle.";

/** Friendly display names for common scroll apps. */
const APP_LABELS: Record<string, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  reels: "Instagram Reels",
  youtube: "YouTube",
  shorts: "YouTube Shorts",
  twitter: "Twitter",
  x: "X",
  facebook: "Facebook",
  threads: "Threads",
};

function appLabel(sourceApp: string): string {
  const normalized = sourceApp.trim().toLowerCase();
  if (APP_LABELS[normalized]) return APP_LABELS[normalized];
  return sourceApp.trim().charAt(0).toUpperCase() + sourceApp.trim().slice(1);
}

const RING_SIZE = 220;
const RING_RADIUS = 100;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Step 1 — the Scroll Breaker.
 *
 * A calm full-focus countdown (5 or 10 seconds) computed from an end
 * timestamp so it stays accurate even when the phone screen sleeps.
 * The user is never trapped: "I'm ready — continue" works at any time.
 */
export default function ScrollBreaker({
  seconds,
  sourceApp,
  onComplete,
  onCancel,
}: ScrollBreakerProps) {
  const [endTimeMs] = useState(() => Date.now() + seconds * 1000);
  const [remaining, setRemaining] = useState<number>(seconds);
  const [mounted, setMounted] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    // Start the swell on the next frame so the first inhale animates.
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const complete = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    };
    const id = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
      setRemaining(next);
      if (next <= 0) {
        window.clearInterval(id);
        complete();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [endTimeMs]);

  const handleContinue = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  const progress = seconds > 0 ? remaining / seconds : 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  // One slow breath across the whole countdown: in for the first half,
  // out for the second. The circle swells and settles with it.
  const inhaling = remaining > seconds / 2;
  const breathCue = inhaling ? "Breathe in…" : "…and slowly out.";
  const halfBreathMs = (seconds / 2) * 1000;

  return (
    <section
      aria-label="Scroll breaker"
      className="flex min-h-[calc(100dvh-4rem)] flex-col gap-6 pt-1"
    >
      <RescueProgress step={1} />

      {onCancel ? (
        <button type="button" onClick={onCancel} className="btn-back">
          <span aria-hidden="true">←</span> Exit
        </button>
      ) : null}

      {sourceApp ? (
        <p className="reveal note -rotate-1 text-lg">
          Caught a {appLabel(sourceApp)} scroll. Good catch.
        </p>
      ) : null}

      <div className="flex flex-1 flex-col items-center justify-center gap-8">
        <div
          className="relative flex items-center justify-center"
          style={{ width: RING_SIZE, height: RING_SIZE }}
        >
          {/* Pencil-drawn circle that erases itself as time runs out */}
          <svg
            width={RING_SIZE}
            height={RING_SIZE}
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              transform: `rotate(-90deg) scale(${mounted ? (inhaling ? 1.05 : 0.88) : 0.88})`,
              transition: `transform ${halfBreathMs}ms ease-in-out`,
            }}
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="var(--color-sheet)"
              stroke="var(--color-rule)"
              strokeWidth={1.5}
              strokeDasharray="3 5"
            />
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="var(--color-marker)"
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              style={{ transition: "stroke-dashoffset 300ms ease" }}
            />
          </svg>
          <span className="relative font-mono text-7xl font-bold text-ink">
            {remaining}
          </span>
        </div>

        <div className="flex flex-col items-center gap-3 text-center">
          <p
            key={breathCue}
            className="reveal font-display text-3xl text-ink"
            aria-live="polite"
          >
            {breathCue}
          </p>
          <p className="max-w-[17rem] text-sm leading-relaxed text-ink-soft">
            {SUBTITLE}
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={handleContinue}
          className="btn btn-primary w-full text-base"
        >
          I&apos;m ready — continue
        </button>
      </div>
    </section>
  );
}
