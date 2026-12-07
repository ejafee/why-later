"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { buildRescueUrl, HOOK_APPS } from "@/lib/triggers";

type Platform = "ios" | "android";

/** Safe SSR fallback until the live origin is read after mount. */
const FALLBACK_ORIGIN = "https://why-later.vercel.app";

const GUIDE_STEPS: Record<
  Platform,
  readonly { title: string; body: string }[]
> = {
  ios: [
    {
      title: "Open the Shortcuts app",
      body: "Go to Automation, tap +, and choose Create Personal Automation.",
    },
    {
      title: "Pick the scroll app",
      body: "Choose App, select TikTok (or Instagram), set it to Is Opened, then choose Run Immediately.",
    },
    {
      title: "Open your Rescue URL",
      body: "Add the Open URLs action and paste your Rescue URL. Now tapping the app opens Why Later? first.",
    },
  ],
  android: [
    {
      title: "Open Modes & Routines",
      body: "In Settings, find Modes and Routines (Samsung) or Routine flow, then start a New routine.",
    },
    {
      title: "Set the trigger",
      body: "Choose When an app is opened and select TikTok (or Instagram).",
    },
    {
      title: "Set the action",
      body: "Add an action to open a link, paste your Rescue URL, then save the routine.",
    },
  ],
};

/**
 * The phone hook guide: pick a scroll app, copy the generated Rescue URL,
 * and follow a concise 3-step iOS Shortcuts or Android Modes & Routines
 * setup so Why Later? auto-opens the moment a scroll app is tapped.
 */
export default function PhoneHookGuide() {
  const [origin, setOrigin] = useState(FALLBACK_ORIGIN);
  const [selectedApp, setSelectedApp] = useState("tiktok");
  const [platform, setPlatform] = useState<Platform>("ios");
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  // Hydration-safe: swap the fallback origin for the live one after mount.
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const rescueUrl = buildRescueUrl(origin, selectedApp);

  const selectApp = (appId: string) => {
    setSelectedApp(appId);
    setCopied(false);
    setCopyFailed(false);
  };

  const copyUrl = async () => {
    setCopied(false);
    setCopyFailed(false);
    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.clipboard ||
        typeof navigator.clipboard.writeText !== "function"
      ) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(rescueUrl);
      setCopied(true);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };

  return (
    <section
      id="phone-hook"
      aria-labelledby="phone-hook-title"
      className="flex scroll-mt-6 flex-col gap-5"
    >
      <header className="flex flex-col gap-1">
        <h2 id="phone-hook-title" className="section-title">
          <span className="mr-1.5 font-display text-2xl text-marker">1</span>Phone hook
        </h2>
        <p className="text-sm leading-relaxed text-ink-soft">
          Make your phone open Why Later? the moment you tap a scroll app. Set
          it once, takes about a minute.
        </p>
      </header>

      <ol className="flex flex-col gap-6">
        <li className="flex flex-col gap-2.5">
          <p className="font-bold text-ink">
            <span className="note mr-1.5 text-lg">a.</span>Which app gets you?
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Target app">
            {HOOK_APPS.map((app) => {
              const selected = selectedApp === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectApp(app.id)}
                  className={`min-h-11 rounded-[3px] border-[1.5px] px-3.5 text-sm transition-colors ${
                    selected
                      ? "border-ink bg-hl font-bold text-ink shadow-[2px_2px_0_var(--color-ink)]"
                      : "border-dashed border-ink-faint bg-sheet text-ink hover:border-ink"
                  }`}
                >
                  {app.label}
                </button>
              );
            })}
          </div>
        </li>

        <li className="flex flex-col gap-2.5">
          <p className="font-bold text-ink">
            <span className="note mr-1.5 text-lg">b.</span>Copy your rescue link
          </p>
          <div className="sheet flex flex-col gap-3 p-3">
            <code className="block overflow-x-auto whitespace-nowrap border-b border-dashed border-ink-faint pb-2 font-mono text-sm text-ink">
              {rescueUrl}
            </code>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void copyUrl()}
                className="btn btn-primary btn-sm"
              >
                {copied ? "Copied!" : "Copy Rescue URL"}
              </button>
              <Link
                href={`/?rescue=${encodeURIComponent(selectedApp)}`}
                className="link-pencil"
              >
                Test this hook now
              </Link>
            </div>
            {copied ? (
              <p role="status" className="note text-base">
                Got it. Now paste it into your phone (step c).
              </p>
            ) : null}
            {copyFailed ? (
              <p role="status" className="callout">
                Copy isn&apos;t available here. Long-press the link above to
                copy it by hand.
              </p>
            ) : null}
          </div>
        </li>

        <li className="flex flex-col gap-2.5">
          <p className="font-bold text-ink">
            <span className="note mr-1.5 text-lg">c.</span>Paste it into your
            phone
          </p>
          <div
            className="flex gap-1.5 border-b-[1.5px] border-ink"
            role="tablist"
            aria-label="Phone platform guide"
          >
            {(
              [
                { id: "ios", label: "iPhone (iOS Shortcuts)" },
                { id: "android", label: "Android (Modes & Routines)" },
              ] as const
            ).map((tab) => {
              const active = platform === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPlatform(tab.id)}
                  className={`-mb-[1.5px] min-h-11 flex-1 rounded-t-md border-[1.5px] px-2 text-sm transition-colors ${
                    active
                      ? "border-ink border-b-sheet bg-sheet font-bold text-ink"
                      : "border-transparent text-ink-soft hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          <ol className="sheet -mt-2.5 flex flex-col divide-y divide-rule rounded-t-none border-t-0">
            {GUIDE_STEPS[platform].map((step, index) => (
              <li key={step.title} className="flex gap-3 px-4 py-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-marker font-display text-sm text-marker"
                >
                  {index + 1}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-bold text-ink">{step.title}</span>
                  <span className="text-sm leading-relaxed text-ink-soft">
                    {step.body}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </li>
      </ol>

      <p className="typed leading-relaxed">
        Tip: add Why Later? to your Home Screen (Share → Add to Home Screen on
        iPhone, browser menu → Add to Home screen on Android) so rescues open
        full-screen like a real app.
      </p>
    </section>
  );
}
