import { expect, test } from "vitest";
import { readRoute } from "./link.ts";

test("the route of an address", () => {
  expect(readRoute("?pr=acme/web.app/12&fn=parseDay")).toEqual({ pr: { owner: "acme", repo: "web.app", number: 12 }, fn: "parseDay" });
  expect(readRoute("?pr=acme/web.app/12/extra")).toEqual({ pr: null, fn: null });
  expect(readRoute("")).toEqual({ pr: null, fn: null });
});

test("owner and repo follow the GitHub module's rules", () => {
  for (const pr of ["../repo/1", "acme/../1", "./repo/1", `${"a".repeat(101)}/repo/1`, "acme/repo/12#x", "acme/repo/0", "ac me/repo/1"]) {
    expect(readRoute(`?pr=${encodeURIComponent(pr)}`).pr, pr).toBeNull();
  }
});
