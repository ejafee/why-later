import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import PhoneHookGuide from "../PhoneHookGuide";
import ProfileSurvey from "../ProfileSurvey";
import TriggersManager from "../TriggersManager";
import { buildRescueUrl } from "@/lib/triggers";
import { loadProfile, loadRules, saveProfile } from "@/lib/storage";
import type { AdaptiveProfile } from "@/lib/types";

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

const AI_PROFILE_RESPONSE = {
  archetype: "The Dopamine Drifter",
  insight:
    "Your brain is chasing quick rewards, so the feed keeps winning. We will turn starting into a small, winnable game.",
  scrollBreakerSeconds: 5,
  defaultEmotion: "bored",
  tone: "calm",
  microStepStyle: "novelty-challenge",
  starterIntention: {
    trigger: "I open TikTok in bed",
    action: "Write 3 ugly bullets",
  },
  source: "ilmu",
} as const;

const SAVED_PROFILE: AdaptiveProfile = {
  archetype: AI_PROFILE_RESPONSE.archetype,
  insight: AI_PROFILE_RESPONSE.insight,
  scrollBreakerSeconds: 5,
  defaultEmotion: "bored",
  tone: "calm",
  microStepStyle: "novelty-challenge",
  starterIntention: AI_PROFILE_RESPONSE.starterIntention,
};

function jsonResponse(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** Mock POST /api/profile-analyze returning the ILMU-shaped profile. */
function stubProfileApi() {
  const fetchMock = vi.fn(
    async (): Promise<Response> => jsonResponse(AI_PROFILE_RESPONSE),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ProfileSurvey — 3-tap adaptive profile", () => {
  it("completes the taps, calls the API, saves the profile, and adds the starter rule", async () => {
    const fetchMock = stubProfileApi();
    render(<ProfileSurvey />);

    // Tap 1 — where do you lose time most?
    fireEvent.click(
      await screen.findByRole("button", {
        name: "TikTok / Reels / Shorts",
      }),
    );
    // Tap 2 — what usually stops you from starting?
    fireEvent.click(
      screen.getByRole("button", { name: "Just bored / zero dopamine" }),
    );
    // Tap 3 — tone selection submits the survey.
    fireEvent.click(
      screen.getByRole("button", { name: /Calm & gentle/ }),
    );

    // Archetype result card with insight + customizations.
    expect(
      await screen.findByText("The Dopamine Drifter"),
    ).toBeInTheDocument();
    expect(screen.getByText(/quick rewards/)).toBeInTheDocument();
    expect(screen.getByText("5s snappy")).toBeInTheDocument();
    expect(screen.getByText("Bored")).toBeInTheDocument();
    expect(screen.getByText("Calm & gentle")).toBeInTheDocument();
    expect(
      screen.getByText("Timer races (beat the clock)"),
    ).toBeInTheDocument();

    // POSTed exactly the 3 taps.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("/api/profile-analyze");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      trap: "TikTok / Reels / Shorts",
      blocker: "Just bored / zero dopamine",
      tone: "calm",
    });

    // AdaptiveProfile persisted without the `source` field.
    const saved = loadProfile();
    expect(saved).not.toBeNull();
    expect(saved?.archetype).toBe("The Dopamine Drifter");
    expect(saved).not.toHaveProperty("source");
    expect(saved?.starterIntention.trigger).toBe("I open TikTok in bed");
    expect(loadRules()).toHaveLength(0);

    // 1-tap starter rule add -> saved to When-Then rules.
    fireEvent.click(
      screen.getByRole("button", { name: /Add starter rule to Triggers/ }),
    );
    const rules = loadRules();
    expect(rules).toHaveLength(1);
    expect(rules[0].trigger).toBe("I open TikTok in bed");
    expect(rules[0].action).toBe("Write 3 ugly bullets");
    expect(await screen.findByText("Added!")).toBeInTheDocument();
  });

  it("resetting the profile clears storage and returns to the 3-tap survey", async () => {
    saveProfile(SAVED_PROFILE);
    render(<ProfileSurvey />);

    // Existing profile card shows first (hydration-safe, after mount).
    expect(
      await screen.findByText(SAVED_PROFILE.archetype),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Reset profile/ }),
    );

    expect(loadProfile()).toBeNull();
    expect(
      await screen.findByText(/Where do you lose time most/i),
    ).toBeInTheDocument();
  });

  it("never renders 'I will I …' when the starter action starts with 'I '", async () => {
    const starterProfile = {
      ...AI_PROFILE_RESPONSE,
      starterIntention: {
        trigger: "I open TikTok in bed",
        action: "I open the FYP intro file",
      },
    };
    const fetchMock = vi.fn(
      async (): Promise<Response> => jsonResponse(starterProfile),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<ProfileSurvey />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "TikTok / Reels / Shorts",
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Just bored / zero dopamine" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Calm & gentle/ }));

    await screen.findByText("The Dopamine Drifter");

    // The starter card composes one clean sentence — never "I will I open…".
    const starterParagraph = screen.getByText(/open the FYP intro file/);
    expect(starterParagraph.textContent).not.toMatch(/I will I /i);
    expect(starterParagraph).toHaveTextContent(
      ", I will open the FYP intro file",
    );
  });
});

describe("TriggersManager — When-Then rule cards", () => {
  it("adds and deletes a rule, updating localStorage and linking to /?task=...", async () => {
    render(<TriggersManager />);

    fireEvent.change(await screen.findByLabelText(/When…/i), {
      target: { value: "I open TikTok in bed" },
    });
    fireEvent.change(screen.getByLabelText(/I will…/i), {
      target: { value: "Write 3 ugly bullets" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Add When-Then rule/ }),
    );

    const rules = loadRules();
    expect(rules).toHaveLength(1);
    expect(rules[0].trigger).toBe("I open TikTok in bed");
    expect(rules[0].action).toBe("Write 3 ugly bullets");
    expect(
      screen.getByText("Write 3 ugly bullets"),
    ).toBeInTheDocument();

    // 1-tap sprint link encodes the 5-minute action.
    const sprintLink = screen.getByRole("link", {
      name: /Start a rescue with this/,
    });
    expect(sprintLink).toHaveAttribute(
      "href",
      `/?task=${encodeURIComponent("Write 3 ugly bullets")}`,
    );

    // Accessible delete removes the rule from localStorage.
    fireEvent.click(
      screen.getByRole("button", { name: /^Delete rule/ }),
    );
    expect(loadRules()).toHaveLength(0);
    expect(
      screen.queryByText("Write 3 ugly bullets"),
    ).not.toBeInTheDocument();
  });
});

describe("PhoneHookGuide — rescue URL building and app switching", () => {
  it("builds clean rescue URLs and switches apps in the guide", async () => {
    expect(buildRescueUrl("https://why-later.vercel.app", "tiktok")).toBe(
      "https://why-later.vercel.app/?rescue=tiktok",
    );
    expect(
      buildRescueUrl("https://why-later.vercel.app/", " instagram "),
    ).toBe("https://why-later.vercel.app/?rescue=instagram");
    expect(buildRescueUrl("https://why-later.vercel.app", "")).toBe(
      "https://why-later.vercel.app/?rescue=tiktok",
    );

    render(<PhoneHookGuide />);
    expect(
      await screen.findByText(/\/\?rescue=tiktok/),
    ).toBeInTheDocument();

    // Switching the app chip swaps the generated URL cleanly.
    fireEvent.click(screen.getByRole("button", { name: "Instagram" }));
    expect(await screen.findByText(/\/\?rescue=instagram/)).toBeInTheDocument();
    expect(screen.queryByText(/\/\?rescue=tiktok/)).not.toBeInTheDocument();

    // The live test link follows the selected app.
    expect(
      screen.getByRole("link", { name: /Test this hook now/ }),
    ).toHaveAttribute("href", "/?rescue=instagram");
  });

  it("switches between the iPhone and Android 3-step guides cleanly", () => {
    render(<PhoneHookGuide />);

    // Default is the iPhone guide.
    expect(
      screen.getByText(/Create Personal Automation/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /^Android/ }));
    expect(screen.getByText(/New routine/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/Create Personal Automation/),
    ).not.toBeInTheDocument();

    // And back to the iPhone guide.
    fireEvent.click(screen.getByRole("tab", { name: /^iPhone/ }));
    expect(
      screen.getByText(/Create Personal Automation/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/New routine/i)).not.toBeInTheDocument();
  });
});
