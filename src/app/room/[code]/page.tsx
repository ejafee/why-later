import type { Metadata } from "next";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import DemoRoomView from "@/components/DemoRoomView";
import FriendRoomView from "@/components/FriendRoomView";
import { DEMO_ROOM_CODE, normalizeRoomCode } from "@/lib/rooms";

export const metadata: Metadata = {
  title: "Room — Why Later?",
  description:
    "A Friend Body-Double sprint room — shared timers, gentle nudges, and concrete wins.",
};

/**
 * `/room/[code]` — Next.js 15 async params.
 *
 * - `DEMO26` always renders the isolated client-side DemoRoomView
 *   (regardless of Supabase configuration).
 * - Invalid codes get a calm card linking back to /room.
 * - Everything else renders a real Supabase-backed FriendRoomView.
 */
export default async function RoomCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  // Malformed percent-encoding (e.g. `/room/%E0%A4%A`) must show the calm
  // invalid-code card, not crash with a 500.
  let rawCode: string | null;
  try {
    rawCode = decodeURIComponent(code ?? "");
  } catch {
    rawCode = null;
  }
  const normalized = rawCode === null ? null : normalizeRoomCode(rawCode);

  if (normalized === DEMO_ROOM_CODE) {
    return <DemoRoomView />;
  }

  if (normalized === null) {
    return (
      <main className="flex flex-col gap-7">
        <section
          aria-label="Invalid room code"
          className="flex flex-col gap-4 pt-2"
        >
          <p className="typed border-b border-dashed border-ink-faint pb-2">
            Room code check
          </p>
          <h1 className="text-[2rem] leading-[1.05] text-ink">
            That room code doesn&apos;t look right
          </h1>
          <p className="text-base leading-relaxed text-ink-soft">
            Room codes are 4 to 8 letters and numbers, like{" "}
            <span className="font-mono font-bold tracking-widest text-ink">
              JOM402
            </span>
            . No symbols, no spaces.
          </p>
          <Link href="/room" className="btn btn-primary w-full">
            Back to Friend Rooms
          </Link>
        </section>
        <BottomNav />
      </main>
    );
  }

  return <FriendRoomView roomCode={normalized} />;
}
