// Calendar: for dates that parse differently. The month of each answer, the day each version returned,
// and the day the input asked for, even when that day does not exist (30 February).
import { isTagged } from "@unsaid/codec";
import type { Group, Outcome } from "@unsaid/core";
import { OutcomeView, SideLabel } from "./value.tsx";

interface Day {
  y: number;
  m: number;
  d: number;
}

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The local day of an instant, in the time zone of the run. */
function dayIn(iso: string, timeZone: string): Day {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" })
    .formatToParts(new Date(iso));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

const isoOf = (o: Outcome): string | null =>
  o.kind === "return" && isTagged(o.value) && o.value.$ === "date" ? o.value.iso : null;

/** The day a `YYYY-MM-DD` input asks for, read as written (it may not exist). */
function asked(group: Group): Day | null {
  const text = group.minimal.args.find((a): a is string => typeof a === "string");
  const match = text && /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? { y, m, d } : null;
}

const sameDay = (a: Day | null, y: number, m: number, d: number) => a !== null && a.y === y && a.m === m && a.d === d;

function Month({ y, m, old, next, ask }: { y: number; m: number; old: Day | null; next: Day | null; ask: Day | null }) {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const last = ask && ask.y === y && ask.m === m ? Math.max(days, ask.d) : days;
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: last }, (_, i) => i + 1)];
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => cells.slice(w * 7, w * 7 + 7));
  const title = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
  return (
    <table className="cal">
      <caption>{title}</caption>
      <thead>
        <tr>
          {WEEK.map((w) => (
            <th key={w} scope="col" abbr={w}>
              {w.slice(0, 2)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week, w) => (
          <tr key={w}>
            {week.map((d, i) =>
              d === null ? (
                <td key={i} />
              ) : (
                <td key={i}>
                  <span
                    className={[
                      "day",
                      d > days ? "day-ghost" : "",
                      sameDay(old, y, m, d) ? "day-old" : "",
                      sameDay(next, y, m, d) ? "day-new" : "",
                      sameDay(ask, y, m, d) ? "day-asked" : "",
                    ].join(" ")}
                  >
                    {d}
                    {d > days && <span className="sr-only"> (does not exist)</span>}
                    {sameDay(old, y, m, d) && <span className="sr-only"> (main)</span>}
                    {sameDay(next, y, m, d) && <span className="sr-only"> (PR)</span>}
                  </span>
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** `timeZone` defaults to this browser's, which is the zone every run here uses (`RunEnv.timeZone`). */
export function Calendar({ group, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone }: { group: Group; timeZone?: string }) {
  const { old: oldOutcome, new: newOutcome } = group.minimal;
  const oldIso = isoOf(oldOutcome);
  const newIso = isoOf(newOutcome);
  const old = oldIso ? dayIn(oldIso, timeZone) : null;
  const next = newIso ? dayIn(newIso, timeZone) : null;
  const ask = asked(group);
  const months = [...new Set([ask, old, next].flatMap((d) => (d ? [`${d.y}-${d.m}`] : [])))]
    .map((key) => key.split("-").map(Number) as [number, number])
    .sort(([ay, am], [by, bm]) => ay - by || am - bm)
    .slice(0, 3);
  return (
    <div className="cal-view">
      <div className="cal-months">
        {months.map(([y, m]) => (
          <Month key={`${y}-${m}`} y={y} m={m} old={old} next={next} ask={ask} />
        ))}
      </div>
      <dl className="cal-legend">
        {ask && (
          <div>
            <dt>
              <span className="key key-asked" aria-hidden="true" /> Input asks for
            </dt>
            <dd>
              <code>{`${ask.y}-${String(ask.m).padStart(2, "0")}-${String(ask.d).padStart(2, "0")}`}</code>
            </dd>
          </div>
        )}
        <div>
          <dt>
            <span className="key key-old" aria-hidden="true" /> <SideLabel side="old" />
          </dt>
          <dd>
            <OutcomeView outcome={oldOutcome} />
          </dd>
        </div>
        <div className="cal-legend-changed">
          <dt>
            <span className="key key-new" aria-hidden="true" /> <SideLabel side="new" />
          </dt>
          <dd>
            <OutcomeView outcome={newOutcome} />
          </dd>
        </div>
      </dl>
      <p className="faint cal-zone">Days shown in {timeZone}, the time zone of this run.</p>
    </div>
  );
}
