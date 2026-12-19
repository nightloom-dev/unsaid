// BeforeAfterTable: the smallest input and the other examples, one row each: input, main, PR.
import { canonical } from "@unsaid/codec";
import type { Example, Group } from "@unsaid/core";
import { OutcomeView, SideLabel, callText } from "./value.tsx";

const rowsOf = (group: Group): Example[] => {
  const key = (e: Example) => canonical(e.args);
  const first = key(group.minimal);
  return [group.minimal, ...group.examples.filter((e) => key(e) !== first)];
};

export function BeforeAfterTable({ group }: { group: Group }) {
  const rows = rowsOf(group);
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
    </div>
  );
}
