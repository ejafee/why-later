"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import RescueProgress from "./RescueProgress";
import { loadSoloWins } from "@/lib/storage";
import type { EmotionId, SoloWinRecord } from "@/lib/types";

interface SprintTimerProps {
  taskLabel: string;
  microStep: string;
  initialMinutes: number;
  emotion: EmotionId;
  hasProfile: boolean;
  sharedRoomCode: string | null;
  onExtend: (addedSeconds: number) => void;
  onLogWin: (note: string, minutesSaved: number) => void;
  onDone: () => void;
  /** Show the 4-step rescue progress strip (solo rescue flow only). */
  inRescue?: boolean;
  /** Leave mid-sprint without logging anything. Defaults to `onDone`. */
  onStop?: () => void;
  /** Label for the final button on the confirmed screen. */
  doneLabel?: string;
  /** Offer phone-hook / profile next steps after a win. */
  suggestNext?: boolean;
}

function formatClock(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

type SprintView = "timer" | "celebrate" | "logwin" | "confirmed";

/**
 * Step 4 — the Sprint Timer.
 *
 * Countdown is driven by `endTimeMs` (Date.now() math), so it stays accurate
 * even if the phone screen sleeps mid-sprint. At 00:00 — or when finishing
 * early — the user can extend +10 minutes (the 80% continuation effect) or
 * log a concrete micro-win.
 */
export default function SprintTimer({
  taskLabel,
  microStep,
  initialMinutes,
  emotion,
  hasProfile,
  sharedRoomCode,
  onExtend,
  onLogWin,
  onDone,
  inRescue = false,
  onStop,
  doneLabel = "Back to home",
  suggestNext = true,
}: SprintTimerProps) {
  const durationMs = initialMinutes * 60 * 1000;
  const [totalMs, setTotalMs] = useState(durationMs);
  const [endTimeMs, setEndTimeMs] = useState(() => Date.now() + durationMs);
  const [remainingMs, setRemainingMs] = useState(durationMs);
  const [running, setRunning] = useState(true);
  const [view, setView] = useState<SprintView>("timer");
  const [recentWins, setRecentWins] = useState<SoloWinRecord[]>([]);

  useEffect(() => {
    if (!running || view !== "timer") return;
    const id = window.setInterval(() => {
      const next = Math.max(0, endTimeMs - Date.now());
      setRemainingMs(next);
      if (next <= 0) {
        setRunning(false);
        setView("celebrate");
        // The screen says "phone face down": a buzz is how you find out.
        navigator.vibrate?.([180, 90, 180]);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [running, view, endTimeMs]);

  // Count down in the browser tab too, then put the title back.
  const originalTitle = useRef<string | null>(null);
  useEffect(() => {
    if (originalTitle.current === null) originalTitle.current = document.title;
    document.title =
      view === "timer"
        ? `${formatClock(remainingMs)} ${running ? "·" : "(paused) ·"} Why Later?`
        : originalTitle.current;
  }, [view, remainingMs, running]);
  useEffect(() => {
    return () => {
      if (originalTitle.current !== null) document.title = originalTitle.current;
    };
  }, []);

  useEffect(() => {
    if (view === "confirmed") {
      setRecentWins(loadSoloWins().slice(0, 3));
    }
    // Each sprint view is a new page of the notebook: start at the top.
    window.scrollTo?.({ top: 0 });
  }, [view]);

  const pause = () => {
    setRemainingMs(Math.max(0, endTimeMs - Date.now()));
    setRunning(false);
  };

  const resume = () => {
    setEndTimeMs(Date.now() + Math.max(0, remainingMs));
    setRunning(true);
  };

  const finishEarly = () => {
    setRemainingMs(Math.max(0, endTimeMs - Date.now()));
    setRunning(false);
    setView("celebrate");
  };

  const extend = (addedSeconds: number) => {
    // Extending from the celebration view always starts a clean fresh
    // block — never bolted onto stale background clock time, so
    // "I finished early" + extend shows exactly the added duration.
    const addedMs = Math.max(0, addedSeconds * 1000);
    setRemainingMs(addedMs);
    setEndTimeMs(Date.now() + addedMs);
    setTotalMs(addedMs);
    setRunning(true);
    setView("timer");
    onExtend(addedSeconds);
  };

  const logWin = (note: string, minutesSaved: number) => {
    onLogWin(note, minutesSaved);
    setView("confirmed");
  };

  if (view === "timer") {
    const progress = totalMs > 0 ? Math.max(0, remainingMs) / totalMs : 0;
    const elapsedPct = (1 - Math.min(1, progress)) * 100;
    const totalMinutes = Math.max(1, Math.round(totalMs / 60000));

    return (
      <section aria-label="Sprint timer" className="flex flex-col gap-7 pt-1">
        {inRescue ? <RescueProgress step={4} /> : null}
        <p
          className={`typed flex items-center justify-between ${
            inRescue ? "-mt-4" : "border-b border-dashed border-ink-faint pb-2"
          }`}
        >
          <span>{inRescue ? "" : "Room sprint"}</span>
          <span>
            {sharedRoomCode ? `Shared with Room ${sharedRoomCode}` : "Just you"}
          </span>
        </p>

        <div className="flex flex-col items-center gap-1 pt-4">
          <span
            role="timer"
            aria-live="off"
            className={`font-mono text-[5.5rem] font-bold leading-none tracking-tight text-ink tabular-nums ${
              running ? "" : "opacity-50"
            }`}
          >
            {formatClock(remainingMs)}
          </span>
          <span className="note text-lg">
            {running ? "remaining. phone face down." : "paused"}
          </span>
        </div>

        {/* A school ruler: one big tick per minute, red pencil fills it in */}
        <div aria-hidden="true" className="flex flex-col gap-1">
          <div
            className="relative h-9 overflow-hidden rounded-[3px] border-[1.5px] border-ink bg-sheet"
            style={{
              backgroundImage: `repeating-linear-gradient(to right, var(--color-ink) 0 1.5px, transparent 1.5px calc(100% / ${totalMinutes})), repeating-linear-gradient(to right, var(--color-ink-faint) 0 1px, transparent 1px calc(100% / ${totalMinutes * 4}))`,
              backgroundSize: "100% 55%, 100% 30%",
              backgroundRepeat: "no-repeat",
            }}
          >
            <div
              className="absolute inset-y-0 left-0 bg-marker/80 mix-blend-multiply"
              style={{
                width: `${elapsedPct}%`,
                transition: "width 300ms linear",
              }}
            />
          </div>
          <div className="typed flex justify-between">
            <span>0</span>
            <span>{totalMinutes} min</span>
          </div>
        </div>

        <article className="sheet tape px-5 pb-5 pt-6">
          <p className="typed">Big task, parked for now</p>
          <p className="mt-1 text-sm text-ink-soft">
            {taskLabel}
          </p>
          <p className="note mt-4 text-lg">Do only this:</p>
          <p className="mt-1 font-display text-2xl leading-snug text-ink">
            <span className="hl">{microStep}</span>
          </p>
          <p className="typed mt-4">
            Feeling {emotion}. No perfection allowed in this window.
          </p>
        </article>

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={finishEarly}
            className="btn btn-primary w-full text-base"
          >
            I finished early
          </button>
          <button
            type="button"
            onClick={running ? pause : resume}
            className="btn w-full text-base"
          >
            {running ? "Pause" : "Resume"}
          </button>
          <button
            type="button"
            onClick={onStop ?? onDone}
            className="link-pencil mx-auto"
          >
            Stop for now (nothing gets logged)
          </button>
        </div>
      </section>
    );
  }

  if (view === "celebrate") {
    return (
      <section
        aria-label="Sprint complete"
        className="flex flex-col items-center gap-7 pt-10 text-center"
      >
        <span aria-hidden="true" className="stamp-in">
          <span className="stamp h-36 w-36 text-xl leading-tight">
            Showed
            <br />
            up
          </span>
        </span>
        <div className="flex flex-col gap-2">
          <h2 className="text-[1.9rem] leading-tight text-ink">
            You showed up. That is the whole win.
          </h2>
          <p className="text-sm leading-relaxed text-ink-soft">
            The scroll lost this round. Momentum is on your side now.
          </p>
        </div>
        <div className="flex w-full flex-col gap-3">
          <button
            type="button"
            onClick={() => extend(600)}
            className="btn btn-primary w-full text-base"
          >
            Keep going (+10 min)
          </button>
          <button
            type="button"
            onClick={() => setView("logwin")}
            className="btn w-full text-base"
          >
            Done! Log this micro-win
          </button>
        </div>
      </section>
    );
  }

  if (view === "logwin") {
    return (
      <section aria-label="Log your win" className="flex flex-col gap-6 pt-1">
        <header className="flex flex-col gap-2">
          <p className="typed">Done list, new entry</p>
          <h2 className="text-[1.9rem] leading-tight text-ink">
            Log this micro-win
          </h2>
          <p className="text-sm leading-relaxed text-ink-soft">
            Be concrete. What exists now that did not exist five minutes ago?
          </p>
        </header>
        <form
          className="sheet flex flex-col gap-5 px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const note =
              (form.elements.namedItem("win-note") as HTMLInputElement)
                ?.value
                .trim() || microStep;
            const rawMinutes =
              (
                form.elements.namedItem("win-minutes") as HTMLInputElement
              )?.value.trim() ?? "";
            // A cleared field means "no estimate" — default to 15, never 0.
            const minutesSaved =
              rawMinutes === ""
                ? 15
                : Number.isFinite(Number(rawMinutes))
                  ? Math.max(
                      0,
                      Math.min(600, Math.round(Number(rawMinutes))),
                    )
                  : 15;
            logWin(note, minutesSaved);
          }}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor="win-note" className="font-bold text-ink">
              What did you actually do?
            </label>
            <input
              id="win-note"
              name="win-note"
              type="text"
              maxLength={200}
              defaultValue={microStep}
              className="field min-h-12"
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="win-minutes" className="font-bold text-ink">
              Estimated scroll minutes saved
            </label>
            <div className="flex items-center gap-3">
              <input
                id="win-minutes"
                name="win-minutes"
                type="number"
                min={0}
                max={600}
                defaultValue={15}
                className="field min-h-12 w-28 font-mono text-lg"
              />
              <span className="note text-lg">min, roughly. guess is fine.</span>
            </div>
          </div>
          <button type="submit" className="btn btn-primary w-full text-base">
            Save this micro-win
          </button>
        </form>
      </section>
    );
  }

  return (
    <section
      aria-label="Win confirmed"
      className="flex flex-col gap-7 pt-8"
    >
      <div className="flex flex-col items-center gap-5 text-center">
        <span aria-hidden="true" className="stamp-in">
          <span className="stamp h-32 w-32 text-2xl">Logged</span>
        </span>
        <h2 className="text-[1.9rem] leading-tight text-ink">
          Micro-win logged. It counts.
        </h2>
      </div>

      {recentWins.length > 0 ? (
        <div className="sheet tape -rotate-[0.6deg] px-4 pb-4 pt-5">
          <p className="font-display text-lg text-ink">Done list</p>
          <ul className="ruled mt-1">
            {recentWins.map((win, index) => (
              <li
                key={win.id}
                className="reveal flex items-baseline gap-2 text-sm"
                style={{ "--i": index + 3 } as React.CSSProperties}
              >
                <span aria-hidden="true" className="note text-lg">
                  ✓
                </span>
                <span className="flex-1 text-ink">{win.note}</span>
                <span className="typed whitespace-nowrap">
                  +{win.minutesSaved} min
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="note text-center text-lg">
          Your first win is on the board.
        </p>
      )}

      {suggestNext ? (
        <nav aria-label="What next" className="flex flex-col gap-1">
          <p className="note text-xl">What next?</p>
          <ul className="flex flex-col">
            <li className="border-b border-rule">
              <Link
                href="/triggers#phone-hook"
                className="group flex min-h-14 items-center justify-between gap-3 py-2"
              >
                <span className="flex flex-col">
                  <span className="font-bold text-ink group-hover:underline">
                    Let your phone catch you next time
                  </span>
                  <span className="text-sm text-ink-soft">
                    A 1-minute phone hook opens this when you tap TikTok.
                  </span>
                </span>
                <span aria-hidden="true" className="font-mono text-ink-soft">
                  →
                </span>
              </Link>
            </li>
            {!hasProfile ? (
              <li className="border-b border-rule">
                <Link
                  href="/profile"
                  className="group flex min-h-14 items-center justify-between gap-3 py-2"
                >
                  <span className="flex flex-col">
                    <span className="font-bold text-ink group-hover:underline">
                      Personalize my mode in 30s
                    </span>
                    <span className="text-sm text-ink-soft">
                      3 taps, and every rescue fits you better.
                    </span>
                  </span>
                  <span aria-hidden="true" className="font-mono text-ink-soft">
                    →
                  </span>
                </Link>
              </li>
            ) : null}
          </ul>
        </nav>
      ) : null}

      <button
        type="button"
        onClick={onDone}
        className="btn btn-primary w-full text-base"
      >
        {doneLabel}
      </button>
    </section>
  );
}
