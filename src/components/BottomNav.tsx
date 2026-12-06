"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/", label: "Rescue", tab: "01" },
  { href: "/triggers", label: "Triggers", tab: "02" },
  { href: "/room", label: "Room", tab: "03" },
  { href: "/profile", label: "Profile", tab: "04" },
] as const;

/**
 * Notebook index tabs pinned to the bottom of the page. The active tab is
 * pulled up like the section you have open. Hidden during an active
 * rescue — only shown on resting views.
 */
export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]"
    >
      {/* Paper strip behind the tabs so content never shows through gaps */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[calc(100%-6px)] border-t-[1.5px] border-ink bg-paper"
      />
      <div className="relative mx-auto w-full max-w-md px-3">
        <div className="flex items-end gap-1.5">
          {NAV_ITEMS.map(({ href, label, tab }) => {
            // Nested routes (e.g. /room/DEMO26) highlight their tab too.
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-12 flex-1 flex-col items-center justify-center rounded-t-md border-[1.5px] border-b-0 border-ink px-1 transition-[padding,background-color] duration-150 ${
                  active
                    ? "z-10 -mb-px bg-sheet pb-4 pt-2.5 text-ink"
                    : "bg-paper pb-2 pt-1.5 text-ink-soft hover:bg-sheet hover:text-ink"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`font-mono text-[10px] leading-none ${
                    active ? "text-marker" : "text-ink-faint"
                  }`}
                >
                  {tab}
                </span>
                <span
                  className={`mt-1 text-[13px] leading-none ${
                    active ? "font-bold" : ""
                  }`}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
