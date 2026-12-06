const STEPS = ["breathe", "name it", "shrink it", "sprint"] as const;

interface RescueProgressProps {
  /** 1 = breaker, 2 = emotion, 3 = micro-step, 4 = sprint */
  step: 1 | 2 | 3 | 4;
}

/**
 * The rescue's four pages, written across the top of the notebook.
 * Done steps get a pen tick, the current one is circled, the rest wait in
 * pencil. Screen readers get one plain sentence instead.
 */
export default function RescueProgress({ step }: RescueProgressProps) {
  return (
    <div className="border-b border-dashed border-ink-faint pb-2">
      <p className="sr-only">
        Step {step} of 4: {STEPS[step - 1]}
      </p>
      <ol aria-hidden="true" className="flex items-center justify-between">
        {STEPS.map((label, index) => {
          const n = index + 1;
          const done = n < step;
          const current = n === step;
          return (
            <li
              key={label}
              className={`relative flex items-center gap-1 px-1.5 py-1 font-mono text-[11px] ${
                current
                  ? "font-bold text-ink"
                  : done
                    ? "text-ink-soft"
                    : "text-ink-faint"
              }`}
            >
              {done ? (
                <span className="font-hand text-sm leading-none text-marker">
                  ✓
                </span>
              ) : (
                <span>{n}</span>
              )}
              <span>{label}</span>
              {current ? (
                <svg
                  viewBox="0 0 100 40"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute -inset-x-1 -inset-y-0.5 h-[calc(100%+4px)] w-[calc(100%+8px)] overflow-visible"
                >
                  <path
                    d="M8 22 C 6 6, 60 2, 90 10 C 104 16, 96 36, 50 37 C 16 38, 2 30, 10 14"
                    fill="none"
                    stroke="var(--color-marker)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    strokeDasharray="300"
                    style={
                      {
                        "--len": 300,
                        animation: "draw-line 500ms ease-out both",
                      } as React.CSSProperties
                    }
                  />
                </svg>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
