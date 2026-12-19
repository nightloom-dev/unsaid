// ValueDiff: the general case — what main did and what the PR did with the smallest input, side by side.
// Fits throws, timeouts and changes of type.
import type { Group } from "@unsaid/core";
import { OutcomeView, Sides } from "./value.tsx";

export function ValueDiff({ group }: { group: Group }) {
  return (
    <Sides
      old={<OutcomeView outcome={group.minimal.old} />}
      next={<OutcomeView outcome={group.minimal.new} />}
      changed
    />
  );
}
