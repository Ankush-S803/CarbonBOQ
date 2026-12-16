import { Sparkle } from "@/components/ai/Sparkle";

/** What the two AI features do, drawn as the panels the person will meet in the app. */
export function AiSection() {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="max-w-prose space-y-5 text-ink-2">
        <div>
          <h3 className="text-xl text-ink">Check my matches</h3>
          <p className="mt-2">
            On the review step, Gemini reads the lines flagged for a check and
            suggests a material from CarbonBOQ&apos;s own catalogue, with a
            reason. Nothing changes until you accept a suggestion, one line at a
            time.
          </p>
        </div>
        <div>
          <h3 className="text-xl text-ink">Explain my results</h3>
          <p className="mt-2">
            On the results step, Gemini writes a short plain-English note for a
            client or a rating submission. Every number in it is checked against
            your results; a note with any other number is not shown.
          </p>
        </div>
        <p className="text-sm text-ink-3">
          The calculation never depends on AI. Without a key on the server,
          everything else works exactly the same.
        </p>
      </div>

      <div className="space-y-4" aria-hidden>
        <div className="panel px-4 py-4">
          <p className="flex items-center gap-2 font-serif text-ink">
            <Sparkle className="h-4 w-4 text-accent" />
            Check my matches with AI
          </p>
          <div className="mt-3 grid gap-3 border-t border-rule pt-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div>
              <p className="text-ink">
                RCC in slabs, design mix as per IS code
              </p>
              <p className="mt-1">
                <span className="text-ink-3">No match</span>
                <span className="px-1.5 text-ink-3">›</span>
                <span className="font-medium text-ink">
                  Ready-mix concrete M25, OPC
                </span>
              </p>
              <p className="mt-1 text-ink-2">
                The schedule names M25 for slabs.
              </p>
            </div>
            <div className="flex gap-2">
              <span className="btn btn-primary">Accept</span>
              <span className="btn btn-quiet">Dismiss</span>
            </div>
          </div>
        </div>
        <div className="panel px-4 py-4">
          <p className="flex items-center gap-2 font-serif text-ink">
            <Sparkle className="h-4 w-4 text-accent" />
            Explain my results
          </p>
          <div className="mt-3 space-y-2 border-t border-rule pt-3">
            {[96, 88, 92, 60].map((w, i) => (
              <div
                key={i}
                className="h-2.5 rounded-full bg-paper-3"
                style={{ width: `${w}%` }}
              />
            ))}
            <div className="h-2" />
            {[90, 70].map((w, i) => (
              <div
                key={i}
                className="h-2.5 rounded-full bg-paper-3"
                style={{ width: `${w}%` }}
              />
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-3">
            Written by Gemini from these results. Check before use.
          </p>
        </div>
      </div>
    </div>
  );
}
