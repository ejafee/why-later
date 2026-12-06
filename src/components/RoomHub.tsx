"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BottomNav from "./BottomNav";
import { NameTag } from "./RoomParts";
import { createRoom, normalizeRoomCode } from "@/lib/rooms";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  clearJoinedRoom,
  loadJoinedRoom,
  loadNickname,
  saveNickname,
  type JoinedRoom,
} from "@/lib/storage";

/**
 * The Create-or-Join hub behind /room.
 *
 * Nickname lives in localStorage only (zero email/password). Joining needs
 * just a 4–8 char code; creating needs Supabase — and when it is not
 * configured, the Judge Demo Sandbox stays one tap away.
 */
export default function RoomHub() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [nickname, setNickname] = useState<string | null>(null);
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [roomName, setRoomName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [joinedRoom, setJoinedRoom] = useState<JoinedRoom | null>(null);

  // Hydration-safe: read localStorage only after mount, never during SSR.
  useEffect(() => {
    setNickname(loadNickname());
    setNicknameDraft(loadNickname() ?? "");
    setJoinedRoom(loadJoinedRoom());
  }, []);

  const saveNicknameDraft = useCallback(() => {
    const clean = nicknameDraft.trim();
    if (!clean) return;
    saveNickname(clean);
    setNickname(clean);
  }, [nicknameDraft]);

  const joinByCode = useCallback(() => {
    const normalized = normalizeRoomCode(joinCode);
    if (!normalized) {
      setJoinError(
        "Room codes are 4 to 8 letters and numbers, like JOM402. No symbols or spaces.",
      );
      return;
    }
    setJoinError(null);
    router.push(`/room/${normalized}`);
  }, [joinCode, router]);

  const createNewRoom = useCallback(async () => {
    const cleanName = roomName.trim();
    if (!cleanName || creating) return;
    setCreating(true);
    setCreateError(null);
    const result = await createRoom(cleanName);
    setCreating(false);
    if (!result.ok) {
      setCreateError(result.error);
      return;
    }
    if (nickname) saveNickname(nickname);
    router.push(`/room/${result.code}`);
  }, [roomName, creating, nickname, router]);

  const leaveCurrentRoom = useCallback(() => {
    clearJoinedRoom();
    setJoinedRoom(null);
  }, []);

  const nicknameSaved = nickname !== null && nickname === nicknameDraft.trim();

  return (
    <main className="flex flex-col gap-9">
      <header className="flex flex-col gap-3 pt-2">
        <p className="typed border-b border-dashed border-ink-faint pb-2">
          Tab 03: rooms
        </p>
        <h1 className="text-[2.4rem] leading-[1.02] text-ink">
          Study beside
          <br />
          your friends
        </h1>
        <p className="text-sm leading-relaxed text-ink-soft">
          Everyone runs their own 5-minute sprint, side by side. Seeing a
          friend start makes starting easier. Just a nickname, no login.
        </p>
      </header>

      {joinedRoom ? (
        <section
          aria-label="Resume current room"
          className="tape relative flex flex-col gap-3 rotate-[0.6deg] bg-hl/50 px-5 pb-4 pt-5 shadow-[2px_3px_0_rgb(27_35_64/0.15)]"
        >
          <p className="font-bold text-ink">
            You&apos;re in Room{" "}
            <span className="font-mono tracking-widest">{joinedRoom.code}</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href={`/room/${joinedRoom.code}`}
              className="btn btn-primary btn-sm"
            >
              Resume Room {joinedRoom.code}
            </Link>
            <button
              type="button"
              onClick={leaveCurrentRoom}
              className="link-pencil"
            >
              Leave
            </button>
          </div>
        </section>
      ) : null}

      {/* Nickname — the only identity we ever ask for. */}
      <section aria-label="Your display nickname" className="flex flex-col gap-2">
        <div className="mx-auto w-full max-w-[17rem] -rotate-1">
          <NameTag
            inputId="hub-nickname"
            value={nicknameDraft}
            onChange={setNicknameDraft}
            onSubmit={saveNicknameDraft}
            submitDisabled={nicknameDraft.trim() === "" || nicknameSaved}
            submitLabel={nicknameSaved ? "Saved ✓" : "Save nickname"}
          />
        </div>
        <p className="text-center text-xs text-ink-soft">
          Stays on this phone. No email, no password, ever.
        </p>
      </section>

      {/* Join a room by code. */}
      <section aria-label="Join a room" className="flex flex-col gap-2.5">
        <h2 className="section-title">Got a code from a friend?</h2>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            joinByCode();
          }}
        >
          <label htmlFor="hub-join-code" className="sr-only">
            Room code
          </label>
          <input
            id="hub-join-code"
            name="hub-join-code"
            type="text"
            value={joinCode}
            maxLength={10}
            autoCapitalize="characters"
            placeholder="JOM402"
            autoComplete="off"
            onChange={(event) => setJoinCode(event.target.value)}
            className="field min-h-12 min-w-0 flex-1 font-mono text-lg uppercase tracking-[0.25em] placeholder:tracking-[0.25em]"
          />
          <button
            type="submit"
            disabled={joinCode.trim() === ""}
            className="btn btn-primary shrink-0"
          >
            Join room
          </button>
        </form>
        {joinError ? (
          <p role="alert" className="callout">
            {joinError}
          </p>
        ) : null}
      </section>

      {/* Create a new room. */}
      <section aria-label="Create a new room" className="flex flex-col gap-2.5">
        <h2 className="section-title">Or start your own room</h2>
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void createNewRoom();
          }}
        >
          <label htmlFor="hub-room-name" className="text-sm text-ink-soft">
            Give it a name your friends will recognise
          </label>
          <input
            id="hub-room-name"
            name="hub-room-name"
            type="text"
            value={roomName}
            maxLength={60}
            placeholder="CS assignment night"
            autoComplete="off"
            onChange={(event) => setRoomName(event.target.value)}
            className="field min-h-12"
          />
          <button
            type="submit"
            disabled={roomName.trim() === "" || creating}
            className="btn w-full"
          >
            {creating ? (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
              />
            ) : null}
            Create room
          </button>
        </form>
        {!configured ? (
          <p className="callout">
            Real rooms aren&apos;t switched on in this copy of the app yet. The{" "}
            <Link href="/room/DEMO26" className="font-bold underline">
              demo room
            </Link>{" "}
            works right now with pretend friends.
          </p>
        ) : null}
        {createError ? (
          <p role="alert" className="callout">
            {createError}
          </p>
        ) : null}
      </section>

      <Link
        href="/room/DEMO26"
        className="group flex min-h-14 items-center justify-between gap-3 border-y border-rule py-2"
      >
        <span className="flex flex-col">
          <span className="font-bold text-ink group-hover:underline">
            Judge Demo Sandbox
          </span>
          <span className="text-sm text-ink-soft">
            Just looking? Pretend friends, real flow, nothing saved.
          </span>
        </span>
        <span aria-hidden="true" className="font-mono text-ink-soft">
          →
        </span>
      </Link>

      <BottomNav />
    </main>
  );
}
