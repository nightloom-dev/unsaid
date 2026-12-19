import { expect, test } from "vitest";
import { parseLink, readRoute } from "./route.tsx";

test("a pasted pull request link, with or without a tab, query or hash", () => {
  const ref = { owner: "acme", repo: "web.app", number: 12 };
  expect(parseLink("https://github.com/acme/web.app/pull/12")).toEqual(ref);
  expect(parseLink("  github.com/acme/web.app/pull/12/files?w=1#diff ")).toEqual(ref);
  expect(parseLink("https://github.com/acme/web.app/issues/12")).toBeNull();
  expect(parseLink("https://gitlab.com/acme/web.app/pull/12")).toBeNull();
  expect(parseLink("https://github.com/acme/web.app/pull/0")).toBeNull();
});

test("the route of an address", () => {
  expect(readRoute("?pr=acme/web.app/12&fn=parseDay")).toEqual({ pr: { owner: "acme", repo: "web.app", number: 12 }, fn: "parseDay" });
  expect(readRoute("?pr=acme/web.app/12/extra")).toEqual({ pr: null, fn: null });
  expect(readRoute("")).toEqual({ pr: null, fn: null });
});
