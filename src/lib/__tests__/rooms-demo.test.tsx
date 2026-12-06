import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import DemoRoomView from "@/components/DemoRoomView";
import { loadSoloWins } from "@/lib/storage";
import { createInitialDemoState } from "../demo-sandbox";
import { getSupabaseClient, isSupabaseConfigured } from "../supabase";
import {
  DEMO_ROOM_CODE,
  PRESET_NUDGES,
  computeRemainingSeconds,
  generateRoomCode,
  isRecentNudge,
  normalizeRoomCode,
} from "../rooms";

// Component tests never touch the app router — stub next/navigation and
// next/link so no router context is required in jsdom.
vi.mock("next/navigation", () => ({
  usePathname: () => "/room/DEMO26",
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: ComponentProps<"a"> & { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

beforeEach(() => {
  window.localStorage.clear();
  // Tests run with no Supabase project — the app must stay calm about it.
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("normalizeRoomCode", () => {
  it("strips spaces & hyphens, uppercases, and accepts 4–8 A–Z/0–9", () => {
    expect(normalizeRoomCode(" jom-402 ")).toBe("JOM402");
    expect(normalizeRoomCode("demo26")).toBe("DEMO26");
    expect(normalizeRoomCode("ABCD")).toBe("ABCD");
  });

  it("rejects empty, too short, too long, or symbolic codes", () => {
    expect(normalizeRoomCode("")).toBeNull();
    expect(normalizeRoomCode("   ")).toBeNull();
    expect(normalizeRoomCode("AB")).toBeNull();
    expect(normalizeRoomCode("ABCDEFGHI")).toBeNull();
    expect(normalizeRoomCode("JO$402")).toBeNull();
  });
});

describe("generateRoomCode", () => {
  it("returns 6 unambiguous alphanumeric chars and never the demo code", () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generateRoomCode();
      expect(code).toMatch(/^[A-Z0-9]{6}$/);
      expect(code).not.toBe(DEMO_ROOM_CODE);
      // The alphabet excludes lookalikes O/0/I/1.
      expect(code).not.toMatch(/[O0I1]/);
    }
  });
});

describe("computeRemainingSeconds", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");

  it("computes accurate positive remaining time", () => {
    const startedAt = new Date(now - 60_000).toISOString();
    expect(computeRemainingSeconds(startedAt, 300, now)).toBe(240);
    expect(computeRemainingSeconds(startedAt, 300, now - 60_000)).toBe(300);
  });

  it("returns 0 when expired or the timestamp is invalid", () => {
    const startedAt = new Date(now - 10 * 60_000).toISOString();
    expect(computeRemainingSeconds(startedAt, 60, now)).toBe(0);
    expect(computeRemainingSeconds("not-a-timestamp", 300, now)).toBe(0);
    expect(computeRemainingSeconds("", 300, now)).toBe(0);
  });
});

describe("isRecentNudge", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");

  it("is true within the last 15 minutes, false after 20", () => {
    expect(
      isRecentNudge(new Date(now - 5 * 60_000).toISOString(), now),
    ).toBe(true);
    expect(
      isRecentNudge(new Date(now - 20 * 60_000).toISOString(), now),
    ).toBe(false);
  });
});

describe("Supabase env guard", () => {
  it("returns false cleanly (never throws) when env vars are unset", () => {
    expect(isSupabaseConfigured()).toBe(false);
    expect(getSupabaseClient()).toBeNull();
  });
});

describe("createInitialDemoState", () => {
  const now = Date.parse("2026-12-05T12:00:00Z");

  it("returns clearly badged Sample Demo participants, wins, and a recent nudge", () => {
    const state = createInitialDemoState(now);

    expect(state.roomCode).toBe(DEMO_ROOM_CODE);
    expect(state.sprints).toHaveLength(2);
    expect(
      state.sprints.every((sprint) => sprint.nickname.includes("(Sample Demo)")),
    ).toBe(true);
    // Both sample sprints are active with realistic positive remaining time.
    expect(
      state.sprints.every(
        (sprint) =>
          computeRemainingSeconds(sprint.started_at, sprint.duration_sec, now) >
          0,
      ),
    ).toBe(true);

    expect(state.wins).toHaveLength(3);
    expect(
      state.wins.every((win) => win.nickname.includes("(Sample Demo)")),
    ).toBe(true);
    expect(state.wins[0].concrete_note).toBe(
      "Drafted 3 bullet points for FYP intro",
    );

    expect(state.nudges).toHaveLength(1);
    expect(isRecentNudge(state.nudges[0].created_at, now)).toBe(true);
  });
});

describe("DemoRoomView — isolated sandbox", () => {
  it("renders simulated data, toasts nudges, resets, and makes ZERO fetch calls", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<DemoRoomView />);

    // Prominent calm sandbox banner.
    expect(
      screen.getByText("Demo Sandbox (Simulated Data)"),
    ).toBeInTheDocument();

    // Clearly badged sample participants (sprinters + wins feed).
    expect(screen.getAllByText(/Aiman \(Sample Demo\)/).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getAllByText(/Mei Ling \(Sample Demo\)/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Priya \(Sample Demo\)/).length,
    ).toBeGreaterThan(0);

    expect(screen.getByRole("button", { name: "Reset Demo" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "1-Tap Launch Demo Rescue Flow" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Instant 5-Min Sprint Together" }),
    ).toBeInTheDocument();

    // Firing a preset nudge shows the live in-room toast banner.
    fireEvent.click(
      screen.getByRole("button", { name: PRESET_NUDGES[0] }),
    );
    const toast = await screen.findByRole("status");
    expect(toast).toHaveTextContent(PRESET_NUDGES[0]);

    // Resetting restores the pristine sandbox (toast cleared, sample data back).
    fireEvent.click(screen.getByRole("button", { name: "Reset Demo" }));
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
    );
    expect(
      screen.getAllByText(/Aiman \(Sample Demo\)/).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("Demo Sandbox (Simulated Data)"),
    ).toBeInTheDocument();

    // The sandbox never touches the network.
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("DemoRoomView — 1-Tap Launch Demo Rescue Flow", () => {
  const DEMO_STEP = {
    microStep: "Write 3 ugly bullets",
    rationale: "Tiny beats scrolling.",
    reframe: "You care — that is enough.",
    estimatedMinutes: 5,
    source: "fallback",
  };

  /** Mock POST /api/micro-step for the sandboxed rescue flow. */
  function stubMicroStepApi() {
    const fetchMock = vi.fn(
      async (): Promise<Response> =>
        new Response(JSON.stringify(DEMO_STEP), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("lands straight on the Scroll Breaker, records a demo win inside DEMO26, and leaves real solo wins empty", async () => {
    stubMicroStepApi();
    render(<DemoRoomView />);

    // 1-tap launch goes DIRECTLY to the Scroll Breaker — never the nested
    // Home screen (no "Rescue Me Now", no duplicate BottomNav).
    fireEvent.click(
      screen.getByRole("button", { name: "1-Tap Launch Demo Rescue Flow" }),
    );
    expect(await screen.findByText(/Caught a TikTok scroll/i)).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.queryByText(/Rescue Me Now/)).not.toBeInTheDocument();

    // Step 1 -> 2: emotion triage.
    fireEvent.click(
      screen.getByRole("button", { name: "I'm ready — continue" }),
    );
    expect(
      await screen.findByText(/What is really going on right now/),
    ).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: /Bored/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next: shrink the task" }));

    // Step 3: the DEMO26 share toggle shows even with empty localStorage.
    fireEvent.change(await screen.findByLabelText(/What are you avoiding/i), {
      target: { value: "Demo essay intro" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Shrink to 5-min step" }));
    await screen.findByText("Write 3 ugly bullets");
    expect(
      screen.getByRole("button", { name: /Share sprint with Room DEMO26/ }),
    ).toBeInTheDocument();

    // Step 4: the sprint broadcasts into the DEMO26 sandbox only.
    fireEvent.click(screen.getByRole("button", { name: "Start 5-min sprint" }));
    expect(await screen.findByText(/Shared with Room DEMO26/)).toBeInTheDocument();

    // Finish early and log the demo win.
    fireEvent.click(screen.getByRole("button", { name: "I finished early" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Done! Log this micro-win/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save this micro-win" }));
    expect(await screen.findByText(/Micro-win logged/)).toBeInTheDocument();

    // Finishing returns cleanly to the demo room (no nested Home screen).
    fireEvent.click(screen.getByRole("button", { name: /Back to demo room/ }));
    expect(
      await screen.findByText("Demo Sandbox (Simulated Data)"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Rescue Me Now/)).not.toBeInTheDocument();

    // The judge's win is recorded inside the DEMO26 sandbox feed...
    expect(
      screen.getAllByText(/You \(Sandbox\)/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Write 3 ugly bullets/)).toBeInTheDocument();

    // ...and the real localStorage solo-win history stays untouched.
    expect(loadSoloWins()).toEqual([]);
  });
});
