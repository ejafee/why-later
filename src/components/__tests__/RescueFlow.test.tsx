import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import RescueFlow from "../RescueFlow";
import { loadSoloWins, saveJoinedRoom } from "@/lib/storage";

// Component tests never touch the app router — stub next/navigation and
// next/link so no router context is required in jsdom.
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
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

const LEVEL_1_STEP = {
  microStep: "Write 3 ugly bullets",
  rationale: "Tiny beats scrolling.",
  reframe: "You care — that is enough.",
  estimatedMinutes: 5,
  source: "fallback",
};

const LEVEL_2_STEP = {
  microStep: "Write 1 ugly bullet title",
  rationale: "Even tinier beats tinier.",
  reframe: "You care — that is enough.",
  estimatedMinutes: 2,
  source: "fallback",
};

function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** Mock POST /api/micro-step; shrinkLevel 2 returns the 2-minute version. */
function stubMicroStepApi() {
  const fetchMock = vi.fn(
    async (_url: string, init?: RequestInit): Promise<Response> => {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        shrinkLevel?: number;
      };
      return jsonResponse(body.shrinkLevel === 2 ? LEVEL_2_STEP : LEVEL_1_STEP);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Drive home -> breaker -> triage -> micro-step -> sprint, then 05:00. */
async function advanceToSprintView(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Rescue Me Now" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "I'm ready — continue" }),
  );
  fireEvent.click(await screen.findByRole("button", { name: /Anxious/ }));
  fireEvent.click(screen.getByRole("button", { name: "Next: shrink the task" }));
  fireEvent.change(await screen.findByLabelText(/What are you avoiding/i), {
    target: { value: "Essay intro" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Shrink to 5-min step" }),
  );
  await screen.findByText("Write 3 ugly bullets");
  fireEvent.click(
    screen.getByRole("button", { name: "Start 5-min sprint" }),
  );
  await screen.findByText("05:00");
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RescueFlow — home view", () => {
  it("renders the exact Mel Robbins slogan plus primary actions", () => {
    render(<RescueFlow onRoomSprintStart={vi.fn()} />);

    expect(
      screen.getByText(/You're not a procrastinator, you have a HABIT of procrastinating/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Mel Robbins/)).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Rescue Me Now" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Personalize in 30s/ }),
    ).toHaveAttribute("href", "/profile");
    expect(
      screen.getByRole("link", { name: /Try Judge Demo/ }),
    ).toHaveAttribute("href", "/room/DEMO26");
    expect(
      screen.getByRole("link", { name: "Friend Room" }),
    ).toHaveAttribute("href", "/room");
    expect(
      screen.getByRole("link", { name: "Phone Hooks" }),
    ).toHaveAttribute("href", "/triggers#phone-hook");
  });
});

describe("RescueFlow — auto-entry from /?rescue=tiktok", () => {
  it("bypasses home into ScrollBreaker and never broadcasts during Steps 1–3", async () => {
    saveJoinedRoom({ code: "JOM402" });
    const startSpy = vi.fn(async () => "sprint-1");
    render(<RescueFlow initialRescueSource="tiktok" onRoomSprintStart={startSpy} />);

    // Lands directly in the Scroll Breaker with the TikTok badge.
    expect(await screen.findByText(/Caught a TikTok scroll/i)).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.queryByText(/Rescue Me Now/)).not.toBeInTheDocument();

    // Step 1 -> 2
    fireEvent.click(
      screen.getByRole("button", { name: "I'm ready — continue" }),
    );
    expect(
      await screen.findByText(/What is really going on right now/),
    ).toBeInTheDocument();

    // Step 2 -> 3
    fireEvent.click(screen.getByRole("button", { name: /Anxious/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next: shrink the task" }));
    expect(
      await screen.findByLabelText(/What are you avoiding/i),
    ).toBeInTheDocument();

    // Steps 1–3 stayed strictly private despite the joined room.
    expect(startSpy).not.toHaveBeenCalled();
  });
});

describe("RescueFlow — triage and micro-step shrinking", () => {
  it("advances through triage, calls the API, and shrinks to level 2", async () => {
    const fetchMock = stubMicroStepApi();
    render(<RescueFlow />);

    fireEvent.click(screen.getByRole("button", { name: "Rescue Me Now" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "I'm ready — continue" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: /Bored/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next: shrink the task" }));

    const textarea = await screen.findByLabelText(/What are you avoiding/i);
    fireEvent.change(textarea, { target: { value: "Finish assignment intro" } });
    fireEvent.click(screen.getByRole("button", { name: "Shrink to 5-min step" }));

    expect(await screen.findByText("Write 3 ugly bullets")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstBody = JSON.parse(
      String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body),
    ) as { shrinkLevel: number; task: string; emotion: string };
    expect(firstBody.shrinkLevel).toBe(1);
    expect(firstBody.task).toBe("Finish assignment intro");
    expect(firstBody.emotion).toBe("bored");

    // Shrink again to the 2-minute absurdly tiny version.
    fireEvent.click(
      screen.getByRole("button", { name: /Too big\? Shrink more/ }),
    );
    expect(await screen.findByText("Write 1 ugly bullet title")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(
      String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body),
    ) as { shrinkLevel: number };
    expect(secondBody.shrinkLevel).toBe(2);
    expect(
      screen.getByRole("button", { name: "Start 2-min sprint" }),
    ).toBeInTheDocument();
  });
});

describe("RescueFlow — Step 4 room sharing is strictly opt-in", () => {
  it("calls onRoomSprintStart once when the share toggle is ON", async () => {
    saveJoinedRoom({ code: "JOM402" });
    stubMicroStepApi();
    const startSpy = vi.fn(async () => "sprint-42");
    render(<RescueFlow onRoomSprintStart={startSpy} />);

    await advanceToSprintView();

    await waitFor(() => expect(startSpy).toHaveBeenCalledTimes(1));
    const [roomPayload] = startSpy.mock.calls[0] as unknown as [
      {
        emotion: string;
        taskLabel: string;
        microStep: string;
        durationSec: number;
      },
    ];
    expect(roomPayload).toMatchObject({
      emotion: "anxious",
      taskLabel: "Essay intro",
      microStep: "Write 3 ugly bullets",
      durationSec: 300,
    });
    expect(await screen.findByText(/Shared with Room JOM402/)).toBeInTheDocument();
  });

  it("stays strictly private when the share toggle is turned OFF", async () => {
    saveJoinedRoom({ code: "JOM402" });
    stubMicroStepApi();
    const startSpy = vi.fn(async () => "sprint-43");
    render(<RescueFlow onRoomSprintStart={startSpy} />);

    fireEvent.click(screen.getByRole("button", { name: "Rescue Me Now" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "I'm ready — continue" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: /Anxious/ }));
    fireEvent.click(screen.getByRole("button", { name: "Next: shrink the task" }));
    fireEvent.change(await screen.findByLabelText(/What are you avoiding/i), {
      target: { value: "Essay intro" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Shrink to 5-min step" }));
    await screen.findByText("Write 3 ugly bullets");

    // Toggle sharing OFF before starting the sprint.
    const sharePill = screen.getByRole("button", {
      name: /Share sprint with Room JOM402/,
    });
    fireEvent.click(sharePill);
    expect(screen.getByRole("button", { name: "Solo only" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Start 5-min sprint" }));
    await screen.findByText("05:00");

    expect(startSpy).not.toHaveBeenCalled();
    expect(screen.queryByText(/Shared with Room/)).not.toBeInTheDocument();
  });
});

describe("RescueFlow — sprint completion and win logging", () => {
  it("reveals extend/log options, extends +10 min, and persists a solo win", async () => {
    stubMicroStepApi();
    render(<RescueFlow />);

    await advanceToSprintView();

    // Finish early -> celebration with both options.
    fireEvent.click(screen.getByRole("button", { name: "I finished early" }));
    expect(
      await screen.findByRole("button", { name: /Keep going \(\+10 min\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Done! Log this micro-win/ }),
    ).toBeInTheDocument();

    // Extend: a clean fresh 10-minute block — never stale leftover time.
    fireEvent.click(screen.getByRole("button", { name: /Keep going \(\+10 min\)/ }));
    expect(await screen.findByText("10:00")).toBeInTheDocument();

    // Finish for real and log the micro-win.
    fireEvent.click(screen.getByRole("button", { name: "I finished early" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Done! Log this micro-win/ }),
    );
    const noteInput = await screen.findByLabelText(/What did you actually do/);
    expect((noteInput as HTMLInputElement).value).toBe("Write 3 ugly bullets");
    fireEvent.click(screen.getByRole("button", { name: "Save this micro-win" }));

    expect(await screen.findByText(/Micro-win logged/)).toBeInTheDocument();

    const wins = loadSoloWins();
    expect(wins).toHaveLength(1);
    expect(wins[0].note).toBe("Write 3 ugly bullets");
    expect(wins[0].minutesSaved).toBe(15);
    expect(wins[0].emotion).toBe("anxious");
  });
});

describe("RescueFlow — win logging and extension regressions", () => {
  it("defaults a blank minutes field to 15 and extends cleanly to 10:00", async () => {
    stubMicroStepApi();
    render(<RescueFlow />);

    await advanceToSprintView();

    // Finished early -> celebration.
    fireEvent.click(screen.getByRole("button", { name: "I finished early" }));

    // Keep going: a clean fresh 10-minute block, not stale leftover time.
    fireEvent.click(
      screen.getByRole("button", { name: /Keep going \(\+10 min\)/ }),
    );
    expect(await screen.findByText("10:00")).toBeInTheDocument();
    expect(screen.queryByText("15:00")).not.toBeInTheDocument();

    // Finish for real and log a win with a cleared minutes field.
    fireEvent.click(screen.getByRole("button", { name: "I finished early" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Done! Log this micro-win/ }),
    );
    const minutesInput = await screen.findByLabelText(
      /Estimated scroll minutes saved/,
    );
    fireEvent.change(minutesInput, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save this micro-win" }));

    expect(await screen.findByText(/Micro-win logged/)).toBeInTheDocument();
    const wins = loadSoloWins();
    expect(wins).toHaveLength(1);
    expect(wins[0].minutesSaved).toBe(15);
  });
});
