"use client";

import type { ReactNode } from "react";
import { computeRemainingSeconds, formatCountdown } from "@/lib/rooms";
import type { RoomSprint, RoomWin } from "@/lib/types";

/**
 * Shared notebook pieces for the real Friend Room and the Judge Demo
 * sandbox, so both rooms read as the same place.
 */

/** "Sprinting now": who is mid-sprint, with their live countdown. */
export function SprintersCard({
  sprints,
  nowMs,
  emptyText,
}: {
  sprints: RoomSprint[];
  nowMs: number;
  emptyText: string;
}) {
  return (
    <section aria-label="Live sprinters" className="flex flex-col gap-2">
      <h2 className="section-title flex items-center gap-2">
        Sprinting now
        {sprints.length > 0 ? (
          <span className="font-mono text-sm text-ink-soft">
            ({sprints.length})
          </span>
        ) : null}
      </h2>
      {sprints.length > 0 ? (
        <ul className="sheet flex flex-col divide-y divide-rule">
          {sprints.map((sprint) => {
            const remaining = computeRemainingSeconds(
              sprint.started_at,
              sprint.duration_sec,
              nowMs,
            );
            return (
              <li
                key={sprint.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate font-bold text-ink">
                    {sprint.nickname}
                  </span>
                  <span className="truncate text-sm text-ink-soft">
                    {sprint.micro_step}
                  </span>
                </div>
                <span
                  role="timer"
                  suppressHydrationWarning
                  className="font-mono text-xl font-bold tabular-nums text-ink"
                >
                  {formatCountdown(remaining)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="note -rotate-1 text-lg">{emptyText}</p>
      )}
    </section>
  );
}

/** Preset nudge chips. `extra` sits beside the heading (e.g. a recipient picker). */
export function NudgeChips({
  messages,
  onSend,
  extra,
  children,
}: {
  messages: readonly string[];
  onSend: (message: string) => void;
  extra?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section aria-label="Gentle nudges" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="section-title">Send a nudge</h2>
          <p className="text-sm text-ink-soft">
            Tap one. It pops up for everyone in the room.
          </p>
        </div>
        {extra}
      </div>
      <div className="flex flex-wrap gap-2">
        {messages.map((message) => (
          <button
            key={message}
            type="button"
            onClick={() => onSend(message)}
            className="min-h-11 rounded-[3px] border-[1.5px] border-dashed border-ink-faint bg-sheet px-3 py-1.5 text-left text-sm text-ink transition-[border-color,transform] hover:-rotate-1 hover:border-ink active:scale-95"
          >
            {message}
          </button>
        ))}
      </div>
      {children}
    </section>
  );
}

/** The room's done list: concrete wins, newest first. */
export function WinsFeed({
  wins,
  emptyText,
}: {
  wins: RoomWin[];
  emptyText: ReactNode;
}) {
  return (
    <section
      aria-label="Concrete wins feed"
      className="sheet tape -rotate-[0.4deg] px-4 pb-4 pt-5"
    >
      <h2 className="section-title">Room done list</h2>
      {wins.length > 0 ? (
        <ul className="ruled mt-1">
          {wins.map((win) => (
            <li key={win.id} className="flex items-baseline gap-2 text-sm">
              <span aria-hidden="true" className="font-hand text-lg text-marker">
                ✓
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-bold text-ink">{win.nickname}</span>
                <span className="block leading-snug text-ink-soft">
                  {win.concrete_note} · +{win.minutes_saved} scroll minutes
                  reclaimed
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-2 text-sm text-ink-soft">{emptyText}</div>
      )}
    </section>
  );
}

/** A nudge that slides up above the bottom tabs, where you can see it. */
export function NudgeToast({
  from,
  to,
  message,
}: {
  from: string;
  to?: string | null;
  message: string;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 mx-auto w-full max-w-md px-6">
      <p
        role="status"
        aria-live="polite"
        className="reveal tape relative rotate-[-1deg] bg-hl px-4 pb-3 pt-4 text-sm leading-relaxed text-ink shadow-[3px_4px_0_rgb(27_35_64/0.25)]"
      >
        <span className="font-bold">{from}</span>
        {to ? ` (to ${to})` : ""}:{" "}
        <span className="font-hand text-base">{message}</span>
      </p>
    </div>
  );
}

/** "Hello, my name is" sticker wrapped around a nickname field. */
export function NameTag({
  inputId,
  value,
  onChange,
  onSubmit,
  submitLabel,
  submitDisabled,
}: {
  inputId: string;
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  submitLabel: ReactNode;
  submitDisabled: boolean;
}) {
  return (
    <form
      className="overflow-hidden rounded-xl border-2 border-ink bg-sheet shadow-[3px_3px_0_var(--color-ink)]"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="bg-pen px-4 py-2 text-center text-sheet">
        <p className="font-display text-2xl leading-none tracking-wide">
          HELLO
        </p>
        <label htmlFor={inputId} className="text-xs">
          my name is
        </label>
      </div>
      <div className="flex flex-col gap-2 p-3">
        <input
          id={inputId}
          name={inputId}
          type="text"
          value={value}
          maxLength={30}
          placeholder="Aiman"
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
          className="min-h-12 w-full border-b-2 border-dashed border-ink-faint bg-transparent text-center font-hand text-2xl text-ink placeholder:text-ink-faint focus:border-pen focus:outline-none"
        />
        <button
          type="submit"
          disabled={submitDisabled}
          className="btn btn-sm w-full"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
