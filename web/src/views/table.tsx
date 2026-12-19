// BeforeAfterTable: the smallest input and the other examples, one row each: input, main, PR.
import { canonical } from "@unsaid/codec";
import type { Example, Group } from "@unsaid/core";
import { useState } from "react";
import { OutcomeView, SideLabel, callText } from "./value.tsx";

/** Rows shown before "Show more": enough to see the pattern, short enough on a phone. */
const FIRST = 6;

const rowsOf = (group: Group): Example[] => {
  const key = (e: Example) => canonical(e.args);
  const first = key(group.minimal);
  return [group.minimal, ...group.examples.filter((e) => key(e) !== first)];
};

export function BeforeAfterTable({ group }: { group: Group }) {
  const all = rowsOf(group);
  const [open, setOpen] = useState(false);
  const rows = open ? all : all.slice(0, FIRST);
  return (
    <div className="ba-wrap">
      <table className="ba-table">
        <caption className="sr-only">Inputs and what each version returned</caption>
        <thead>
          <tr>
            <th scope="col">Input</th>
            <th scope="col">
              <SideLabel side="old" />
            </th>
            <th scope="col">
              <SideLabel side="new" />
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={canonical(row.args)} className={i === 0 ? "ba-smallest" : undefined}>
              <th scope="row" className="ba-input">
                <code>{callText(row.args)}</code>
                {i === 0 && <span className="chip">smallest</span>}
              </th>
              <td data-side="main">
                <OutcomeView outcome={row.old} />
              </td>
              <td data-side="PR" className="ba-changed">
                <OutcomeView outcome={row.new} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {all.length > FIRST && (
        <button type="button" className="btn btn-quiet ba-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Show fewer" : `Show ${all.length - FIRST} more`}
        </button>
      )}
    </div>
  );
}
