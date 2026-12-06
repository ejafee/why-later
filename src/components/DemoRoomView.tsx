"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import BottomNav from "./BottomNav";
import RescueFlow from "./RescueFlow";
import SprintTimer from "./SprintTimer";
import { NudgeChips, NudgeToast, SprintersCard, WinsFeed } from "./RoomParts";
import {
  DEMO_SANDBOX_CODE,
  createInitialDemoState,
  type DemoRoomState,
} from "@/lib/demo-sandbox";
import { PRESET_NUDGES, computeRemainingSeconds } from "@/lib/rooms";
import type { EmotionId } from "@/lib/types";

/** The judge's own sandbox identity — clearly not a real user. */
const JUDGE_NICKNAME = "You (Sandbox)";

type DemoMode = "room" | "rescue" | "sprint";

interface DemoToast {
  from: string;
  message: string;
}

/**
 * The isolated Judge Demo Sandbox behind `/room/DEMO26`.
 *
 * Everything here is React state initialized from `createInitialDemoState()`:
 * no fetch, no Supabase, no persistence — so judges can try the full rescue
 * flow while real-user hackathon proof stays strictly separate.
 */
export default function DemoRoomView() {
  const [demoState, setDemoState] = useState<DemoRoomState>(() =>
    createInitialDemoState(),
  );
  const [mode, setMode] = useState<DemoMode>("room");
  const [toast, setToast] = useState<DemoToast | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const toastTimer = useRef<number | null>(null);

  // Live 1-second ticking while the sandbox room view is resting.
  useEffect(() => {
    if (mode !== "room") return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  // Clear any pending toast timer on unmount.
  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = useCallback((from: string, message: string) => {
    setToast({ from, message });
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const activeSprints = demoState.sprints.filter(
    (sprint) =>
      sprint.status !== "completed" &&
      computeRemainingSeconds(sprint.started_at, sprint.duration_sec, nowMs) > 0,
  );

  const resetDemo = useCallback(() => {
    setDemoState(createInitialDemoState());
    setToast(null);
    setMode("room");
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  const sendDemoNudge = useCallback(
    (message: string) => {
      showToast(JUDGE_NICKNAME, message);
      setDemoState((prev) => ({
        ...prev,
        nudges: [
          {
            id: `demo-nudge-you-${Date.now()}`,
            room_code: DEMO_SANDBOX_CODE,
            from_nickname: JUDGE_NICKNAME,
            to_nickname: null,
            message,
            created_at: new Date().toISOString(),
          },
          ...prev.nudges,
        ],
      }));
    },
    [showToast],
  );

  // --- Sandbox-wired rescue flow callbacks (local state only) ---------------

  const handleDemoSprintStart = useCallback(
    async (payload: {
      emotion: EmotionId;
      taskLabel: string;
      microStep: string;
      durationSec: number;
    }): Promise<string | null> => {
      const id = `demo-sprint-you-${Date.now()}`;
      setDemoState((prev) => ({
        ...prev,
        sprints: [
          {
            id,
            room_code: DEMO_SANDBOX_CODE,
            nickname: JUDGE_NICKNAME,
            emotion: payload.emotion,
            task_label: payload.taskLabel,
            micro_step: payload.microStep,
            duration_sec: payload.durationSec,
            status: "active",
            started_at: new Date().toISOString(),
            completed_at: null,
          },
          ...prev.sprints,
        ],
      }));
      return id;
    },
    [],
  );

  const handleDemoSprintComplete = useCallback(
    async (
      sprintId: string,
      status: "completed" | "extended",
      note?: string,
      minutesSaved?: number,
    ): Promise<void> => {
      setDemoState((prev) => {
        const sprints = prev.sprints.map((sprint) =>
          sprint.id === sprintId
            ? status === "extended"
              ? {
                  ...sprint,
                  status,
                  // A clean fresh 10:00 block — matches SprintTimer's
                  // extension, never bolted onto the expired started_at.
                  started_at: new Date().toISOString(),
                  duration_sec: 600,
                }
              : {
                  ...sprint,
                  status,
                  completed_at: new Date().toISOString(),
                }
            : sprint,
        );
        const cleanNote = (note ?? "").trim();
        const wins =
          status === "completed" && cleanNote
            ? [
                {
                  id: `demo-win-you-${Date.now()}`,
                  room_code: DEMO_SANDBOX_CODE,
                  nickname: JUDGE_NICKNAME,
                  concrete_note: cleanNote,
                  minutes_saved: minutesSaved ?? 15,
                  created_at: new Date().toISOString(),
                },
                ...prev.wins,
              ]
            : prev.wins;
        return { ...prev, sprints, wins };
      });
    },
    [],
  );

  // --- Instant 5:00 sprint alongside the sample friends -----------------------

  const logInstantWin = useCallback((note: string, minutesSaved: number) => {
    setDemoState((prev) => ({
      ...prev,
      wins: [
        {
          id: `demo-win-you-${Date.now()}`,
          room_code: DEMO_SANDBOX_CODE,
          nickname: JUDGE_NICKNAME,
          concrete_note: note.trim() || "5 minutes beside the demo crew",
          minutes_saved: minutesSaved,
          created_at: new Date().toISOString(),
        },
        ...prev.wins,
      ],
    }));
  }, []);

  // --- Active rescue flow (full 5-4-3-2-1 walk-through) -----------------------

  if (mode === "rescue") {
    return (
      <main className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 border-b-2 border-dashed border-pen pb-1">
          <p className="font-hand text-base text-pen">
            Demo rescue. Everything here is pretend.
          </p>
          <button
            type="button"
            onClick={() => setMode("room")}
            className="link-pencil shrink-0"
          >
            Leave demo rescue
          </button>
        </div>
        <RescueFlow
          initialRescueSource="tiktok"
          roomCodeOverride={DEMO_SANDBOX_CODE}
          persistSoloWin={false}
          onRoomSprintStart={handleDemoSprintStart}
          onRoomSprintComplete={handleDemoSprintComplete}
          onExit={() => setMode("room")}
          exitLabel="Back to demo room"
        />
      </main>
    );
  }

  // --- Instant independent 5:00 sprint ------------------------------------------

  if (mode === "sprint") {
    return (
      <main className="flex flex-col gap-4 pt-2">
        <SprintTimer
          taskLabel="Sprint together with the demo crew"
          microStep="Your own tiny step. Ugly counts as done."
          initialMinutes={5}
          emotion="bored"
          hasProfile={false}
          sharedRoomCode={DEMO_SANDBOX_CODE}
          onExtend={() => {
            // Local sandbox sprint — nothing to sync, the fresh timer keeps running.
          }}
          onLogWin={(note, minutesSaved) => logInstantWin(note, minutesSaved)}
          onDone={() => setMode("room")}
          doneLabel="Back to demo room"
          suggestNext={false}
        />
      </main>
    );
  }

  // --- Resting sandbox room view -------------------------------------------------

  return (
    <main className="flex flex-col gap-8">
      {toast ? <NudgeToast from={toast.from} message={toast.message} /> : null}

      <section
        aria-label="Demo sandbox banner"
        className="relative flex flex-col gap-1.5 border-2 border-dashed border-pen px-4 py-3 pr-24"
      >
        <span
          aria-hidden="true"
          className="stamp absolute right-3 top-1/2 h-16 w-16 -translate-y-1/2 border-pen text-[10px] text-pen"
        >
          pretend
        </span>
        <h1 className="font-display text-lg leading-tight text-ink">
          Demo Sandbox (Simulated Data)
        </h1>
        <p className="text-sm leading-snug text-ink-soft">
          Every friend, sprint and win here is made up and stays in your
          browser. Real users&apos; data never mixes in.
        </p>
      </section>

      <header className="flex flex-col gap-1">
        <h2 className="text-[2rem] leading-[1.05] text-ink">
          {demoState.roomName}
        </h2>
        <p className="typed">
          Room code{" "}
          <span className="font-bold tracking-widest text-ink">
            {demoState.roomCode}
          </span>
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setMode("rescue")}
          className="btn btn-primary min-h-14 w-full text-lg"
        >
          1-Tap Launch Demo Rescue Flow
        </button>
        <p className="text-center text-sm text-ink-soft">
          The full thing: breathe, name it, shrink it, sprint. About a minute.
        </p>
        <button
          type="button"
          onClick={() => setMode("sprint")}
          className="btn w-full"
        >
          Instant 5-Min Sprint Together
        </button>
      </div>

      <SprintersCard
        sprints={activeSprints}
        nowMs={nowMs}
        emptyText="Nobody's sprinting. Start one and you'll pop up here."
      />

      <NudgeChips messages={PRESET_NUDGES} onSend={sendDemoNudge}>
        {demoState.nudges.length > 0 ? (
          <ul className="flex flex-col gap-1 pt-1">
            {demoState.nudges.slice(0, 3).map((nudge) => (
              <li key={nudge.id} className="text-sm leading-relaxed text-ink-soft">
                <span className="font-bold text-ink">{nudge.from_nickname}</span>
                {": "}
                <span className="font-hand text-base">{nudge.message}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </NudgeChips>

      <WinsFeed wins={demoState.wins} emptyText="No wins yet." />

      <button type="button" onClick={resetDemo} className="link-pencil mx-auto">
        Reset Demo
      </button>

      <BottomNav />
    </main>
  );
}
