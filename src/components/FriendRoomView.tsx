"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import BottomNav from "./BottomNav";
import SprintTimer from "./SprintTimer";
import { NameTag, NudgeChips, NudgeToast, SprintersCard, WinsFeed } from "./RoomParts";
import {
  PRESET_NUDGES,
  completeRoomSprint,
  computeRemainingSeconds,
  fetchRoomSnapshot,
  isRecentNudge,
  sendRoomNudge,
  startRoomSprint,
  subscribeToRoom,
} from "@/lib/rooms";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  appendSoloWin,
  clearJoinedRoom,
  loadJoinedRoom,
  loadNickname,
  loadProfile,
  saveJoinedRoom,
  saveNickname,
} from "@/lib/storage";
import type { RoomSnapshot } from "@/lib/rooms";
import type { RoomNudge } from "@/lib/types";

interface FriendRoomViewProps {
  /** Already-normalized uppercase room code, guaranteed !== DEMO26. */
  roomCode: string;
}

type RoomMode = "room" | "sprint";

/**
 * A real Friend Body-Double room (Supabase Postgres + Realtime).
 *
 * Degrades calmly: when Supabase env vars are missing it shows a helpful
 * setup notice instead of crashing, and the demo sandbox stays one tap away.
 */
export default function FriendRoomView({ roomCode }: FriendRoomViewProps) {
  const configured = isSupabaseConfigured();
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [nickname, setNickname] = useState<string | null>(null);
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [left, setLeft] = useState(false);
  const [mode, setMode] = useState<RoomMode>("room");
  const [mySprintId, setMySprintId] = useState<string | null>(null);
  const [toast, setToast] = useState<RoomNudge | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);
  const [nudgeRecipient, setNudgeRecipient] = useState("everyone");
  const [nudgeNotice, setNudgeNotice] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const loadSnapshot = useCallback(async () => {
    const result = await fetchRoomSnapshot(roomCode);
    if (result.ok) {
      setSnapshot({
        roomName: result.roomName,
        sprints: result.sprints,
        wins: result.wins,
        nudges: result.nudges,
      });
      setLoadError(null);
      setNotFound(false);
    } else {
      setNotFound(Boolean(result.notFound));
      setLoadError(result.error);
    }
  }, [roomCode]);

  // Join the room: remember it locally, load it once, then go live.
  useEffect(() => {
    if (!configured) return;
    setNickname(loadNickname());
    if (loadJoinedRoom()?.code !== roomCode) {
      saveJoinedRoom({ code: roomCode });
    }
    setLeft(false);
    void loadSnapshot();
    const unsubscribe = subscribeToRoom(roomCode, {
      onSprintChange: () => {
        void loadSnapshot();
      },
      onWinInsert: (win) => {
        setSnapshot((prev) =>
          prev ? { ...prev, wins: [win, ...prev.wins] } : prev,
        );
      },
      onNudgeInsert: (nudge) => {
        setToast(nudge);
        if (toastTimer.current !== null) {
          window.clearTimeout(toastTimer.current);
        }
        toastTimer.current = window.setTimeout(() => setToast(null), 6000);
        setSnapshot((prev) =>
          prev ? { ...prev, nudges: [nudge, ...prev.nudges] } : prev,
        );
      },
    });
    return () => {
      unsubscribe();
      if (toastTimer.current !== null) {
        window.clearTimeout(toastTimer.current);
      }
    };
  }, [configured, roomCode, loadSnapshot]);

  // Live 1-second ticking while the room view is resting.
  useEffect(() => {
    if (mode !== "room") return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  // Personalization loads after mount (no SSR reads) so the sprint's
  // confirmed screen knows whether to suggest /profile.
  useEffect(() => {
    setHasProfile(loadProfile() !== null);
  }, []);

  const saveNicknameAndJoin = useCallback(() => {
    const clean = nicknameDraft.trim();
    if (!clean) return;
    saveNickname(clean);
    setNickname(clean);
    setNicknameDraft("");
  }, [nicknameDraft]);

  const leaveRoom = useCallback(() => {
    clearJoinedRoom();
    setLeft(true);
  }, []);

  const rejoinRoom = useCallback(() => {
    saveJoinedRoom({ code: roomCode });
    setLeft(false);
  }, [roomCode]);

  const copyInviteLink = useCallback(async () => {
    const link = `${window.location.origin}/room/${roomCode}`;
    try {
      await navigator.clipboard.writeText(link);
      // Only claim success after a confirmed clipboard write — a blocked
      // clipboard must never say "Invite link copied".
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked — the code badge is still visible to share aloud.
    }
  }, [roomCode]);

  // --- Sprint Together: always the user's OWN fresh 5:00 timer -----------------

  const startSprintTogether = useCallback(async () => {
    setMode("sprint");
    const sprintId = await startRoomSprint({
      roomCode,
      nickname: nickname ?? "Friend",
      emotion: "bored",
      taskLabel: "Sprint together (5:00)",
      microStep: "Your own tiny step — ugly counts as done",
      durationSec: 300,
    });
    setMySprintId(sprintId);
  }, [roomCode, nickname]);

  const finishSharedSprint = useCallback(
    (
      status: "completed" | "extended",
      options?: { addedSeconds?: number; note?: string; minutesSaved?: number },
    ) => {
      const sprintId = mySprintId;
      if (!sprintId) return;
      void completeRoomSprint({
        sprintId,
        roomCode,
        nickname: nickname ?? "Friend",
        status,
        addedSeconds: options?.addedSeconds,
        concreteNote: options?.note,
        minutesSaved: options?.minutesSaved,
      });
    },
    [mySprintId, roomCode, nickname],
  );

  // --- Gentle nudges ---------------------------------------------------------------

  const activeSprinters =
    snapshot?.sprints.filter(
      (sprint) =>
        sprint.status !== "completed" &&
        computeRemainingSeconds(sprint.started_at, sprint.duration_sec, nowMs) >
          0,
    ) ?? [];

  const sendPresetNudge = useCallback(
    async (message: string) => {
      setNudgeNotice(null);
      const result = await sendRoomNudge({
        roomCode,
        fromNickname: nickname ?? "Friend",
        toNickname:
          nudgeRecipient === "everyone" ? null : nudgeRecipient,
        message,
      });
      setNudgeNotice(
        result.ok
          ? "Nudge sent. Zero guilt, full support."
          : (result.error ?? "Could not send that just now."),
      );
    },
    [roomCode, nickname, nudgeRecipient],
  );

  const recentNudges =
    snapshot?.nudges.filter((nudge) => isRecentNudge(nudge.created_at, nowMs)) ??
    [];

  // --- Calm failure states (after all hooks) --------------------------------------

  if (!configured) {
    return (
      <main className="flex flex-col gap-7">
        <section
          aria-label="Supabase setup needed"
          className="flex flex-col gap-4 pt-2"
        >
          <p className="typed border-b border-dashed border-ink-faint pb-2">
            Room {roomCode}
          </p>
          <h1 className="text-[2rem] leading-[1.05] text-ink">
            Friend rooms aren&apos;t switched on here yet
          </h1>
          <p className="text-base leading-relaxed text-ink-soft">
            Nothing is broken. Your solo rescues, triggers and profile all
            work. Meanwhile, the demo room shows exactly how rooms feel, with
            pretend friends.
          </p>
          <div className="flex flex-col gap-3">
            <Link href="/room/DEMO26" className="btn btn-primary w-full">
              Explore the Judge Demo Sandbox
            </Link>
            <Link href="/" className="btn w-full">
              Back to solo rescue
            </Link>
          </div>
          <details className="sheet px-4 py-3 text-sm text-ink">
            <summary className="cursor-pointer font-bold">
              For whoever runs this app
            </summary>
            <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5 leading-relaxed text-ink-soft">
              <li>
                Create a free project at{" "}
                <span className="font-bold text-ink">supabase.com</span>.
              </li>
              <li>
                Run <span className="font-mono text-ink">supabase/schema.sql</span>{" "}
                in its SQL Editor.
              </li>
              <li>
                Set{" "}
                <code className="font-mono text-xs text-ink">
                  NEXT_PUBLIC_SUPABASE_URL
                </code>{" "}
                and{" "}
                <code className="font-mono text-xs text-ink">
                  NEXT_PUBLIC_SUPABASE_ANON_KEY
                </code>
                , then restart.
              </li>
            </ol>
          </details>
        </section>
        <BottomNav />
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="flex flex-col gap-7">
        <section
          aria-label="Room not found"
          className="flex flex-col gap-4 pt-2"
        >
          <p className="typed border-b border-dashed border-ink-faint pb-2">
            Room {roomCode}
          </p>
          <h1 className="text-[2rem] leading-[1.05] text-ink">
            Hmm, no room with that code
          </h1>
          <p className="note -rotate-1 text-lg">
            maybe a typo? O and 0 look alike.
          </p>
          <p className="text-base leading-relaxed text-ink-soft">
            Ask your friend to send the code again, or start a fresh room
            yourself.
          </p>
          <Link href="/room" className="btn btn-primary w-full">
            Create or join a room
          </Link>
        </section>
        <BottomNav />
      </main>
    );
  }

  if (mode === "sprint") {
    return (
      <main className="flex flex-col gap-4 pt-2">
        <SprintTimer
          taskLabel="Sprint together (5:00)"
          microStep="Your own tiny step. Ugly counts as done."
          initialMinutes={5}
          emotion="bored"
          hasProfile={hasProfile}
          sharedRoomCode={roomCode}
          onExtend={(addedSeconds) =>
            finishSharedSprint("extended", { addedSeconds })
          }
          onLogWin={(note, minutesSaved) => {
            // Persist the personal win too, so Recent Wins and the
            // confirmed screen display the newly logged win immediately.
            appendSoloWin({
              id: `win-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              note,
              minutesSaved,
              emotion: "bored",
              taskLabel: "Sprint together (5:00)",
              createdAt: new Date().toISOString(),
            });
            finishSharedSprint("completed", {
              note,
              minutesSaved,
            });
          }}
          onDone={() => {
            setMode("room");
            setMySprintId(null);
          }}
          doneLabel="Back to the room"
        />
      </main>
    );
  }

  // --- Resting room view -----------------------------------------------------------

  return (
    <main className="flex flex-col gap-8">
      {toast ? (
        <NudgeToast
          from={toast.from_nickname}
          to={toast.to_nickname}
          message={toast.message}
        />
      ) : null}

      <header className="flex flex-col gap-3 pt-2">
        <p className="typed flex items-center justify-between border-b border-dashed border-ink-faint pb-2">
          <span>
            Room code{" "}
            <span className="font-bold tracking-widest text-ink">{roomCode}</span>
          </span>
          {left ? (
            <button type="button" onClick={rejoinRoom} className="link-pencil min-h-0">
              Rejoin room
            </button>
          ) : (
            <button type="button" onClick={leaveRoom} className="link-pencil min-h-0">
              Leave room
            </button>
          )}
        </p>
        <h1 className="text-[2.1rem] leading-[1.05] text-ink">
          {snapshot ? snapshot.roomName : `Room ${roomCode}`}
        </h1>
        {left ? (
          <p className="callout">
            You left this room. Solo rescues stay fully private again.
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => void copyInviteLink()}
          className="btn btn-sm w-fit"
        >
          {copied ? "Invite link copied ✓" : "Copy invite link"}
        </button>
      </header>

      {nickname === null ? (
        <section aria-label="Set your nickname" className="flex flex-col gap-2">
          <p className="note text-lg">First, what should the room call you?</p>
          <div className="mx-auto w-full max-w-[17rem] -rotate-1">
            <NameTag
              inputId="room-nickname"
              value={nicknameDraft}
              onChange={setNicknameDraft}
              onSubmit={saveNicknameAndJoin}
              submitDisabled={nicknameDraft.trim() === ""}
              submitLabel={`Join as ${nicknameDraft.trim() || "…"}`}
            />
          </div>
          <p className="text-center text-xs text-ink-soft">
            A nickname is all we ever ask for. No email, no password.
          </p>
        </section>
      ) : (
        <p className="-mt-4 text-sm text-ink-soft">
          You&apos;re in as{" "}
          <span className="font-hand text-lg text-marker">{nickname}</span>
        </p>
      )}

      {!snapshot && loadError ? (
        <p role="alert" className="callout">
          {loadError}
        </p>
      ) : null}

      {recentNudges.length > 0 ? (
        <section aria-label="Recent nudges" className="flex flex-col gap-1">
          <p className="typed">Support in the last 15 minutes</p>
          <ul className="flex flex-col gap-1">
            {recentNudges.slice(0, 2).map((nudge) => (
              <li key={nudge.id} className="text-sm leading-relaxed text-ink-soft">
                <span className="font-bold text-ink">{nudge.from_nickname}</span>
                {": "}
                <span className="font-hand text-base text-ink">{nudge.message}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => void startSprintTogether()}
          className="btn btn-primary min-h-14 w-full text-lg"
        >
          Sprint Together (5:00)
        </button>
        <p className="text-center text-sm text-ink-soft">
          Your own fresh 5:00 timer, beside whoever is already going.
        </p>
      </div>

      <SprintersCard
        sprints={activeSprinters}
        nowMs={nowMs}
        emptyText="Nobody's sprinting yet. Go first, they'll see you live."
      />

      <NudgeChips
        messages={PRESET_NUDGES}
        onSend={(message) => void sendPresetNudge(message)}
        extra={
          <label className="flex items-center gap-2 text-sm text-ink-soft">
            To
            <select
              value={nudgeRecipient}
              onChange={(event) => setNudgeRecipient(event.target.value)}
              className="field min-h-11 w-auto pr-2 text-sm"
            >
              <option value="everyone">Everyone</option>
              {activeSprinters.map((sprint) => (
                <option key={sprint.id} value={sprint.nickname}>
                  {sprint.nickname}
                </option>
              ))}
            </select>
          </label>
        }
      >
        {nudgeNotice ? <p className="note text-base">{nudgeNotice}</p> : null}
      </NudgeChips>

      <WinsFeed
        wins={snapshot?.wins ?? []}
        emptyText={
          snapshot ? (
            "No wins yet. The first tiny one sets the tone."
          ) : (
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
              />
              Setting the room up…
            </span>
          )
        }
      />

      <BottomNav />
    </main>
  );
}
