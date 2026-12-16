import { formatPct, tonnes } from "@/lib/format";
import type { GroupTotal } from "@/lib/types";

/** Baseline vs scenario by element. Green marks a saving and nothing else. */
export function ScenarioTable({
  baseline,
  scenario,
}: {
  baseline: GroupTotal[];
  scenario: GroupTotal[];
}) {
  const after = new Map(scenario.map((g) => [g.key, g.total]));
  const rows = baseline.map((g) => ({ ...g, after: after.get(g.key) ?? 0 }));
  const b = rows.reduce((a, r) => a + r.total, 0);
  const s = rows.reduce((a, r) => a + r.after, 0);
  const cell = (before: number, now: number) => {
    const d = now - before;
    if (Math.abs(d) < 50) return <span className="text-ink-3">no change</span>;
    return (
      <span className={d < 0 ? "text-saved" : undefined}>
        {d < 0 ? "−" : "+"}
        {tonnes(Math.abs(d))} ({formatPct(before ? Math.abs(d) / before : 0, 0)}
        )
      </span>
    );
  };
  return (
    <table className="ledger" data-testid="scenario-table">
      <thead>
        <tr>
          <th scope="col">Element</th>
          <th scope="col" className="num">
            Baseline t
          </th>
          <th scope="col" className="num">
            With swaps t
          </th>
          <th scope="col" className="num">
            Change
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td>{r.label}</td>
            <td className="num">{tonnes(r.total)}</td>
            <td className="num">{tonnes(r.after)}</td>
            <td className="num">{cell(r.total, r.after)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>Total</td>
          <td className="num">{tonnes(b)}</td>
          <td className="num">{tonnes(s)}</td>
          <td className="num">{cell(b, s)}</td>
        </tr>
      </tfoot>
    </table>
  );
}
