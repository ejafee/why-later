"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BottomNav from "./BottomNav";
import EmotionTriage from "./EmotionTriage";
import MicroStepCard from "./MicroStepCard";
import ScrollBreaker from "./ScrollBreaker";
import SprintTimer from "./SprintTimer";
import {
  appendSoloWin,
  loadJoinedRoom,
  loadNickname,
  loadProfile,
  loadRules,
  loadSoloWins,
} from "@/lib/storage";
import {
  DEMO_ROOM_CODE,
  completeRoomSprint,
  startRoomSprint,
} from "@/lib/rooms";
import type {
  AdaptiveProfile,
  EmotionId,
  SoloWinRecord,
  TonePreference,
  WhenThenRule,
} from "@/lib/types";

export interface RescueFlowProps {
  initialRescueSource?: string | null;
  initialTask?: string | null;
  /**
   * Overrides `joinedRoom?.code` for the Step 3 share toggle and Step 4
   * broadcast. Used by the Judge Demo sandbox so `/room/DEMO26` works even
   * for a fresh judge with empty `localStorage`.
   */
  roomCodeOverride?: string | null;
  /**
   * When `false` (used by `DemoRoomView`), logging a win does NOT write to
   * the user's real `localStorage` solo wins. Defaults to `true`.
   */
  persistSoloWin?: boolean;
  /**
   * When provided, canceling or finishing the flow invokes `onExit()`
   * instead of rendering the nested home screen (so a demo rescue returns
   * straight back to its host view, e.g. `/room/DEMO26`).
   */
  onExit?: () => void;
  /** Label for the final button when `onExit` hosts the flow. */
  exitLabel?: string;
  onRoomSprintStart?: (payload: {
    emotion: EmotionId;
    taskLabel: string;
    microStep: string;
    durationSec: number;
  }) => Promise<string | null>;
  onRoomSprintComplete?: (
    sprintId: string,
    status: "completed" | "extended",
    note?: string,
    minutesSaved?: number,
  ) => Promise<void>;
}

type RescueStep = "home" | "breaker" | "emotion" | "microstep" | "sprint";

interface SprintState {
  taskLabel: string;
  microStep: string;
  minutes: number;
}

const QUOTE =
  "You're not a procrastinator, you have a HABIT of procrastinating.";
const QUOTE_AUTHOR = "Mel Robbins";

/** The four pages of a rescue, shown to first-timers before they commit. */
const HOW_IT_WORKS = [
  { title: "Breathe", body: "A few seconds to switch autopilot off." },
  { title: "Name it", body: "Tick how you actually feel. No wrong answer." },
  { title: "Shrink it", body: "Your task, cut down to a silly 5-minute step." },
  { title: "Sprint", body: "Do only that step. Then log the win." },
] as const;

function formatToday(): string {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

const TONE_LABELS: Record<TonePreference, string> = {
  calm: "Calm",
  direct: "Direct",
  manglish: "Manglish",
};

function makeWinId(): string {
  return `win-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * The full Scroll-to-Action rescue flow.
 *
 * Home -> (1) Scroll Breaker -> (2) Emotion Triage -> (3) Micro-Step ->
 * (4) Sprint Timer -> win logged.
 *
 * `/?rescue=<app>` (initialRescueSource) enters directly at the breaker with
 * no survey or login, and Steps 1–3 never broadcast to any room — only an
 * explicitly shared Step 4 sprint can reach a room.
 */
export default function RescueFlow({
  initialRescueSource,
  initialTask,
  roomCodeOverride,
  persistSoloWin = true,
  onExit,
  exitLabel,
  onRoomSprintStart,
  onRoomSprintComplete,
}: RescueFlowProps) {
  const [step, setStep] = useState<RescueStep>(() => {
    if (initialRescueSource) return "breaker";
    if (initialTask) return "emotion";
    return "home";
  });
  const [loaded, setLoaded] = useState(false);
  const [profile, setProfile] = useState<AdaptiveProfile | null>(null);
  const [savedRules, setSavedRules] = useState<WhenThenRule[]>([]);
  const [soloWins, setSoloWins] = useState<SoloWinRecord[]>([]);
  const [joinedRoom, setJoinedRoom] = useState<{ code: string } | null>(null);
  const [selectedEmotion, setSelectedEmotion] = useState<EmotionId | null>(
    null,
  );
  const [task, setTask] = useState(initialTask ?? "");
  const [shareWithRoom, setShareWithRoom] = useState(true);
  const [sprint, setSprint] = useState<SprintState | null>(null);
  const [roomSprintId, setRoomSprintId] = useState<string | null>(null);

  // Every step is a fresh page: don't open it half-scrolled.
  useEffect(() => {
    window.scrollTo?.({ top: 0 });
  }, [step]);

  // Load private local data after mount (no hydration mismatch, no SSR reads).
  useEffect(() => {
    setProfile(loadProfile());
    setSavedRules(loadRules());
    setSoloWins(loadSoloWins());
    setJoinedRoom(loadJoinedRoom());
    if (initialTask) setTask(initialTask);
    setLoaded(true);
  }, [initialTask]);

  const goHome = useCallback(() => {
    setSprint(null);
    setRoomSprintId(null);
    // Next rescue starts fresh — no stale emotion from the previous flow.
    setSelectedEmotion(null);
    if (onExit) {
      // Hosted contexts (e.g. the Judge Demo sandbox) return to their own
      // view instead of rendering a nested Home screen + BottomNav.
      onExit();
      return;
    }
    setStep("home");
    // Drop ?rescue= / ?task= so a refresh on Home doesn't restart a rescue.
    if (window.location.search) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    setSoloWins(loadSoloWins());
  }, [onExit]);

  const handleStartSprint = useCallback(
    async (payload: {
      taskLabel: string;
      microStep: string;
      estimatedMinutes: number;
    }) => {
      setTask(payload.taskLabel);
      setSprint({
        taskLabel: payload.taskLabel,
        microStep: payload.microStep,
        minutes: payload.estimatedMinutes,
      });
      setStep("sprint");
      setRoomSprintId(null);

      // Strictly opt-in room broadcast: only Step 4, only when a room is
      // joined AND the share toggle is ON. Steps 1–3 stay private always.
      // An explicit callback prop always wins (and may host the demo
      // sandbox itself); otherwise the real room is synced directly — and
      // the demo code can NEVER touch Supabase via the default sync.
      const activeRoomCode = roomCodeOverride ?? joinedRoom?.code ?? null;
      if (activeRoomCode && shareWithRoom && selectedEmotion) {
        try {
          const sprintId = onRoomSprintStart
            ? await onRoomSprintStart({
                emotion: selectedEmotion,
                taskLabel: payload.taskLabel,
                microStep: payload.microStep,
                durationSec: payload.estimatedMinutes * 60,
              })
            : activeRoomCode !== DEMO_ROOM_CODE
              ? await startRoomSprint({
                  roomCode: activeRoomCode,
                  nickname: loadNickname() || "Friend",
                  emotion: selectedEmotion,
                  taskLabel: payload.taskLabel,
                  microStep: payload.microStep,
                  durationSec: payload.estimatedMinutes * 60,
                })
              : null;
          setRoomSprintId(sprintId ?? null);
        } catch {
          setRoomSprintId(null);
        }
      }
    },
    [
      joinedRoom,
      roomCodeOverride,
      shareWithRoom,
      onRoomSprintStart,
      selectedEmotion,
    ],
  );

  const handleExtend = useCallback(
    (addedSeconds: number) => {
      const activeRoomCode = roomCodeOverride ?? joinedRoom?.code ?? null;
      // An explicit callback host (e.g. the demo sandbox) handles its own
      // state — including DEMO26, which must never reach Supabase.
      if (onRoomSprintComplete) {
        if (roomSprintId) {
          void onRoomSprintComplete(roomSprintId, "extended").catch(() => {
            // Room sync is best-effort; the solo sprint continues regardless.
          });
        }
        return;
      }
      // Default Supabase sync stays strictly blocked for the demo code.
      if (
        roomSprintId &&
        activeRoomCode &&
        activeRoomCode !== DEMO_ROOM_CODE
      ) {
        void completeRoomSprint({
          sprintId: roomSprintId,
          roomCode: activeRoomCode,
          nickname: loadNickname() || "Friend",
          status: "extended",
          addedSeconds,
        });
      }
    },
    [roomSprintId, roomCodeOverride, onRoomSprintComplete, joinedRoom],
  );

  const handleLogWin = useCallback(
    async (note: string, minutesSaved: number) => {
      const win: SoloWinRecord = {
        id: makeWinId(),
        note,
        minutesSaved,
        emotion: selectedEmotion ?? undefined,
        taskLabel: sprint?.taskLabel,
        createdAt: new Date().toISOString(),
      };
      // The demo sandbox (persistSoloWin === false) never pollutes the
      // user's real localStorage solo-win history.
      if (persistSoloWin !== false) {
        setSoloWins(appendSoloWin(win));
      }
      const sprintId = roomSprintId;
      if (!sprintId) return;
      if (onRoomSprintComplete) {
        try {
          await onRoomSprintComplete(
            sprintId,
            "completed",
            note,
            minutesSaved,
          );
        } catch {
          // The solo win is already saved — room sync is best-effort.
        }
        return;
      }
      const activeRoomCode = roomCodeOverride ?? joinedRoom?.code ?? null;
      if (activeRoomCode && activeRoomCode !== DEMO_ROOM_CODE) {
        try {
          await completeRoomSprint({
            sprintId,
            roomCode: activeRoomCode,
            nickname: loadNickname() || "Friend",
            status: "completed",
            concreteNote: note,
            minutesSaved,
          });
        } catch {
          // The solo win is already saved — room sync is best-effort.
        }
      }
    },
    [
      persistSoloWin,
      selectedEmotion,
      sprint,
      roomSprintId,
      roomCodeOverride,
      onRoomSprintComplete,
      joinedRoom,
    ],
  );

  // --- Step 1: Scroll Breaker (auto-entry from /?rescue=<app>) -------------
  if (step === "breaker") {
    return loaded ? (
      <ScrollBreaker
        seconds={profile?.scrollBreakerSeconds ?? 5}
        sourceApp={initialRescueSource}
        onComplete={() => setStep("emotion")}
        onCancel={goHome}
      />
    ) : null;
  }

  // --- Step 2: Emotion Triage ------------------------------------------------
  if (step === "emotion") {
    return (
      <EmotionTriage
        selected={selectedEmotion}
        defaultEmotion={profile?.defaultEmotion ?? null}
        tone={profile?.tone ?? "calm"}
        onSelect={(id) => setSelectedEmotion(id)}
        onContinue={() => setStep("microstep")}
        onBack={goHome}
      />
    );
  }

  // --- Step 3: Micro-Step -----------------------------------------------------
  if (step === "microstep") {
    const shareRoomCode = roomCodeOverride ?? joinedRoom?.code ?? null;
    return (
      <MicroStepCard
        emotion={selectedEmotion ?? "blank"}
        initialTask={task}
        profile={profile}
        savedRules={savedRules}
        joinedRoomCode={shareRoomCode}
        shareWithRoom={shareWithRoom}
        onToggleShare={(next) => setShareWithRoom(next)}
        onStartSprint={handleStartSprint}
        onBack={() => setStep("emotion")}
      />
    );
  }

  // --- Step 4: Sprint Timer ---------------------------------------------------
  if (step === "sprint" && sprint) {
    const activeRoomCode = roomCodeOverride ?? joinedRoom?.code ?? null;
    return (
      <SprintTimer
        taskLabel={sprint.taskLabel}
        microStep={sprint.microStep}
        initialMinutes={sprint.minutes}
        emotion={selectedEmotion ?? "blank"}
        hasProfile={profile !== null}
        sharedRoomCode={
          activeRoomCode && shareWithRoom ? activeRoomCode : null
        }
        onExtend={handleExtend}
        onLogWin={(note, minutesSaved) => {
          void handleLogWin(note, minutesSaved);
        }}
        onDone={goHome}
        inRescue
        doneLabel={exitLabel}
        suggestNext={!onExit}
      />
    );
  }

  // --- Home view ----------------------------------------------------------------
  const recentWins = soloWins.slice(0, 3);
  const totalMinutesReclaimed = soloWins.reduce(
    (total, win) => total + (Number.isFinite(win.minutesSaved) ? win.minutesSaved : 0),
    0,
  );


  const isFirstVisit = loaded && soloWins.length === 0;

  const contents = [
    {
      href: "/profile",
      title: "Personalize in 30s",
      hint: profile
        ? "Retake it whenever your habits change."
        : "3 taps, then every rescue fits you better.",
    },
    {
      href: "/triggers",
      title: "Phone Hooks",
      hint: "Make TikTok open this app first. Takes a minute.",
    },
    {
      href: joinedRoom ? `/room/${joinedRoom.code}` : "/room",
      title: "Friend Room",
      hint: joinedRoom
        ? `You're in Room ${joinedRoom.code}. Jump back in.`
        : "Sprint beside friends. Just a nickname, no login.",
    },
    {
      href: "/room/DEMO26",
      title: "Try Judge Demo",
      hint: "Fake friends, real flow. Nothing gets saved.",
    },
  ];

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 pt-2">
        <div
          className="reveal typed flex items-center justify-between border-b border-dashed border-ink-faint pb-2"
          style={{ "--i": 0 } as React.CSSProperties}
        >
          <span>Date: {loaded ? formatToday() : " "}</span>
          <span>No. {String(soloWins.length + 1).padStart(3, "0")}</span>
        </div>

        <div className="reveal" style={{ "--i": 1 } as React.CSSProperties}>
          <h1 className="relative w-fit text-[3.25rem] leading-[0.95] tracking-tight text-ink">
            Why
            <br />
            Later?
            <svg
              aria-hidden="true"
              viewBox="0 0 220 18"
              className="absolute -bottom-3 left-0 h-4 w-[105%] overflow-visible"
            >
              <path
                d="M3 11 C 40 4, 80 15, 120 8 S 190 6, 216 10"
                fill="none"
                stroke="var(--color-marker)"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="240"
                style={
                  {
                    "--len": 240,
                    animation:
                      "draw-line 700ms 350ms cubic-bezier(.6,0,.3,1) both",
                  } as React.CSSProperties
                }
              />
            </svg>
          </h1>
        </div>

        <blockquote
          className="reveal mt-2 flex flex-col gap-1"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          <p className="note -rotate-1 text-xl">{QUOTE}</p>
          <footer className="typed">— {QUOTE_AUTHOR}</footer>
        </blockquote>
      </header>

      <div
        className="reveal flex flex-col gap-3"
        style={{ "--i": 3 } as React.CSSProperties}
      >
        <button
          type="button"
          onClick={() => setStep("breaker")}
          className="btn btn-primary min-h-16 w-full text-xl"
        >
          Rescue Me Now
        </button>
        <p className="flex items-start gap-2 text-sm text-ink-soft">
          <span aria-hidden="true" className="note text-lg leading-none">
            ↑
          </span>
          {isFirstVisit
            ? "About a minute from scrolling to started. Here is the whole thing:"
            : "One tap breaks the scroll and hands you one tiny next step."}
        </p>
        {isFirstVisit ? (
          <ol aria-label="How a rescue works" className="grid grid-cols-2 gap-3 pt-1">
            {HOW_IT_WORKS.map((panel, index) => (
              <li
                key={panel.title}
                className="sheet px-3 pb-3 pt-2"
                style={{ rotate: `${index % 2 === 0 ? -0.8 : 0.7}deg` }}
              >
                <p className="flex items-baseline gap-1.5">
                  <span aria-hidden="true" className="font-display text-2xl leading-none text-marker">
                    {index + 1}
                  </span>
                  <span className="font-display text-base text-ink">
                    {panel.title}
                  </span>
                </p>
                <p className="mt-1 text-[13px] leading-snug text-ink-soft">
                  {panel.body}
                </p>
              </li>
            ))}
          </ol>
        ) : null}
        {loaded && profile ? (
          <Link href="/profile" className="link-pencil w-fit">
            Tuned for {profile.archetype}, {TONE_LABELS[profile.tone]} tone.
            Adjust
          </Link>
        ) : null}
      </div>

      <nav
        aria-label="Contents"
        className="reveal flex flex-col"
        style={{ "--i": 4 } as React.CSSProperties}
      >
        <h2 className="mb-1 text-xl text-ink">Contents</h2>
        <ul className="flex flex-col">
          {contents.map((item, index) => (
            <li key={item.title} className="border-b border-rule">
              <Link
                href={item.href}
                aria-label={item.title}
                aria-describedby={`contents-hint-${index}`}
                className="group flex min-h-14 flex-col justify-center py-2"
              >
                <span className="flex items-baseline gap-2">
                  <span className="font-bold text-ink decoration-marker decoration-2 underline-offset-4 group-hover:underline">
                    {item.title}
                  </span>
                  <span
                    aria-hidden="true"
                    className="min-w-4 flex-1 translate-y-[-3px] border-b-2 border-dotted border-ink-faint"
                  />
                  <span
                    aria-hidden="true"
                    className="font-mono text-ink-soft transition-transform group-hover:translate-x-1"
                  >
                    →
                  </span>
                </span>
                <span
                  id={`contents-hint-${index}`}
                  className="text-sm text-ink-soft"
                >
                  {item.hint}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {loaded && recentWins.length > 0 ? (
        <section
          aria-label="Recent wins"
          className="reveal sheet tape mt-2 -rotate-[0.6deg] px-4 pb-4 pt-5"
          style={{ "--i": 5 } as React.CSSProperties}
        >
          <h2 className="text-lg text-ink">Done list</h2>
          <ul className="ruled mt-1">
            {recentWins.map((win) => (
              <li key={win.id} className="flex items-baseline gap-2 text-sm">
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
          <p className="note mt-3 text-right text-lg">
            {totalMinutesReclaimed} minutes taken back from the scroll
          </p>
        </section>
      ) : null}

      <BottomNav />
    </main>
  );
}
