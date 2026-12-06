import type { Metadata } from "next";
import BottomNav from "@/components/BottomNav";
import PhoneHookGuide from "@/components/PhoneHookGuide";
import TriggersManager from "@/components/TriggersManager";

export const metadata: Metadata = {
  title: "When-Then Triggers — Why Later?",
  description:
    "Personal When-Then implementation intentions plus a phone hook that auto-opens a rescue whenever a scroll app is tapped.",
};

export default function TriggersPage() {
  return (
    <main className="flex flex-col gap-10">
      <header className="flex flex-col gap-3 pt-2">
        <p className="typed border-b border-dashed border-ink-faint pb-2">
          Tab 02: triggers
        </p>
        <h1 className="text-[2.4rem] leading-[1.02] text-ink">
          Catch yourself
          <br />
          before the scroll
        </h1>
        <p className="text-sm leading-relaxed text-ink-soft">
          Two tools, both set up once while you&apos;re calm:
        </p>
        <nav aria-label="On this page">
          <ul className="flex flex-col">
            <li className="border-b border-rule">
              <a
                href="#when-then"
                className="group flex min-h-12 items-center justify-between gap-3"
              >
                <span>
                  <span className="font-bold text-ink group-hover:underline">
                    When-Then cards
                  </span>
                  <span className="text-sm text-ink-soft">
                    {" "}
                    · a plan for the moment the urge hits
                  </span>
                </span>
                <span aria-hidden="true" className="font-mono text-ink-soft">
                  ↓
                </span>
              </a>
            </li>
            <li className="border-b border-rule">
              <a
                href="#phone-hook"
                className="group flex min-h-12 items-center justify-between gap-3"
              >
                <span>
                  <span className="font-bold text-ink group-hover:underline">
                    Phone hook
                  </span>
                  <span className="text-sm text-ink-soft">
                    {" "}
                    · TikTok opens this app first
                  </span>
                </span>
                <span aria-hidden="true" className="font-mono text-ink-soft">
                  ↓
                </span>
              </a>
            </li>
          </ul>
        </nav>
      </header>
      <TriggersManager />
      <hr className="border-t-2 border-dashed border-ink-faint" />
      <PhoneHookGuide />
      <BottomNav />
    </main>
  );
}
