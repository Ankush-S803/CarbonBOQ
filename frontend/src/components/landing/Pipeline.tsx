"use client";

import { motion, useReducedMotion, useScroll, useSpring } from "motion/react";
import { useRef } from "react";

export interface PipelineStep {
  title: string;
  body: string;
  /** A real example from the sample BOQ, set in mono. */
  example: React.ReactNode;
}

/** The six steps as a vertical timeline; the rule fills as the reader scrolls through. */
export function Pipeline({ steps }: { steps: PipelineStep[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 75%", "end 60%"],
  });
  const fill = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 30,
    restDelta: 0.001,
  });
  return (
    <ol ref={ref} className="relative ml-3 sm:ml-4">
      <span
        aria-hidden
        className="absolute left-0 top-2 bottom-2 w-px bg-rule"
      />
      <motion.span
        aria-hidden
        className="absolute left-0 top-2 bottom-2 w-px origin-top bg-accent"
        style={{ scaleY: reduced ? 1 : fill }}
      />
      {steps.map((s, i) => (
        <li
          key={s.title}
          className="relative grid gap-3 pb-10 pl-8 last:pb-0 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-10 sm:pl-10"
        >
          <span
            aria-hidden
            className="absolute -left-[9px] top-1 flex h-[19px] w-[19px] items-center justify-center rounded-full border border-accent bg-paper font-mono text-[0.65rem] text-accent-ink"
          >
            {i + 1}
          </span>
          <div>
            <h3 className="text-xl">{s.title}</h3>
            <p className="mt-1 max-w-prose text-ink-2">{s.body}</p>
          </div>
          <div className="self-start border-l-2 border-rule bg-sheet px-4 py-3 font-mono text-[0.8rem] leading-relaxed text-ink-2">
            {s.example}
          </div>
        </li>
      ))}
    </ol>
  );
}
